import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireApiRole } from "@/auth/api";
import { getRequestMeta } from "@/auth/audit";
import { orthancRequest } from "@/viewer/orthanc";
import { UID_SOURCE } from "@/viewer/uid";

const U = UID_SOURCE;
const SERIES = `^studies/(${U})/series/${U}`;
const INSTANCE = `${SERIES}/instances/${U}`;

// The first capture group of every pattern is the study UID that gets authorized.
// Anything that matches none of these is refused, which keeps Orthanc's own REST API unreachable.
const PATTERNS = [
  new RegExp(`^studies/(${U})$`),
  new RegExp(`^studies/(${U})/metadata$`),
  new RegExp(`^studies/(${U})/series$`),
  new RegExp(`${SERIES}$`),
  new RegExp(`${SERIES}/metadata$`),
  new RegExp(`${SERIES}/instances$`),
  new RegExp(`${INSTANCE}$`),
  new RegExp(`${INSTANCE}/metadata$`),
  new RegExp(`${INSTANCE}/(?:rendered|thumbnail)$`),
  new RegExp(`${INSTANCE}/frames/[0-9]+(?:,[0-9]+)*(?:/(?:rendered|thumbnail))?$`),
  new RegExp(`${INSTANCE}/bulk(?:data)?/[A-Za-z0-9_-][A-Za-z0-9_.-]*(?:/[A-Za-z0-9_-][A-Za-z0-9_.-]*)*$`),
];

const QUERY_RULES = new Map<string, RegExp>([
  ["StudyInstanceUID", new RegExp(`^${U}$`)],
  ["includefield", /^[0-9A-Za-z,]{1,200}$/],
  ["limit", /^\d{1,6}$/],
  ["offset", /^\d{1,6}$/],
  ["fuzzymatching", /^(?:true|false)$/],
]);
const COMMON_PARAMS = ["includefield", "limit", "offset", "fuzzymatching"];

const VIEWABLE = ["SUBMITTED", "IN_REVIEW", "REPORTED"] as const;
const MAX_PATH_LENGTH = 400;

function deny(error: string, status = 403) {
  return NextResponse.json({ ok: false, error }, { status });
}

function cleanQuery(search: URLSearchParams, allowed: string[]): URLSearchParams | string {
  const clean = new URLSearchParams();
  for (const [key, value] of search) {
    const rule = QUERY_RULES.get(key);
    if (!rule || !allowed.includes(key)) {
      return `Query parameter "${key.slice(0, 40)}" is not allowed.`;
    }
    if (clean.has(key)) return `Query parameter "${key}" was repeated.`;
    if (value.length > 200 || !rule.test(value)) {
      return `Query parameter "${key}" has an invalid value.`;
    }
    clean.set(key, value);
  }
  return clean;
}

async function findStudyId(studyUid: string): Promise<string | null> {
  const hit = await prisma.studyFile.findFirst({
    where: {
      dicomStudyUid: studyUid,
      kind: "DICOM",
      study: { status: { in: [...VIEWABLE] } },
    },
    select: { studyId: true },
  });
  return hit?.studyId ?? null;
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ path: string[] }> },
) {
  const auth = await requireApiRole("RADIOLOGIST");
  if (!auth.ok) return auth.response;

  const viewerUrl = process.env.VIEWER_PUBLIC_URL;
  if (!viewerUrl) throw new Error("VIEWER_PUBLIC_URL is not configured");
  const publicBase = `${viewerUrl.replace(/\/+$/, "")}/dicom-web`;

  const { path: segments } = await params;
  const rel = segments.join("/");
  if (rel.length > MAX_PATH_LENGTH) return deny("Request not allowed.");
  const search = new URL(request.url).searchParams;

  let studyUid: string;
  let query = "";
  let isStudySearch = false;

  if (rel === "studies") {
    const parsed = cleanQuery(search, ["StudyInstanceUID", ...COMMON_PARAMS]);
    if (typeof parsed === "string") return deny(parsed);
    const uid = parsed.get("StudyInstanceUID");
    if (!uid) {
      // The viewer's own study list must never reveal anything.
      return new Response("[]", {
        headers: {
          "content-type": "application/dicom+json",
          "cache-control": "private, no-store",
        },
      });
    }
    studyUid = uid;
    query = `?${parsed.toString()}`;
    isStudySearch = true;
  } else {
    let uid: string | null = null;
    for (const pattern of PATTERNS) {
      const match = pattern.exec(rel);
      if (match) {
        uid = match[1];
        break;
      }
    }
    if (!uid) return deny("Request not allowed.");
    const parsed = cleanQuery(search, COMMON_PARAMS);
    if (typeof parsed === "string") return deny(parsed);
    studyUid = uid;
    const text = parsed.toString();
    query = text ? `?${text}` : "";
  }

  const ourStudyId = await findStudyId(studyUid);
  if (!ourStudyId) return deny("Study not found.", 404);

  // Once per viewer open (the study search), not once per image frame.
  if (isStudySearch) {
    const { ipAddress, userAgent } = await getRequestMeta();
    await prisma.auditLog.create({
      data: {
        userId: auth.user.id,
        action: "VIEW",
        entityType: "Study",
        entityId: ourStudyId,
        metadata: { via: "viewer" },
        ipAddress,
        userAgent,
      },
    });
  }

  const accept = request.headers.get("accept");
  let upstream: Response;
  try {
    upstream = await orthancRequest(`/dicom-web/${rel}${query}`, {
      headers: accept ? { accept: accept.slice(0, 300) } : undefined,
      signal: request.signal,
    });
  } catch {
    return deny("The image service is unavailable.", 503);
  }

  if (upstream.status === 401 || upstream.status === 403 || upstream.status >= 500) {
    console.error("The image service answered", upstream.status);
    await upstream.body?.cancel();
    return deny("The image service is unavailable.", 502);
  }

  const contentType = upstream.headers.get("content-type") ?? "application/octet-stream";
  const headers = new Headers({
    "content-type": contentType,
    "cache-control": "private, no-store",
    "x-content-type-options": "nosniff",
  });

  if (upstream.status === 204 || upstream.status === 304) {
    return new Response(null, { status: upstream.status, headers });
  }

  if (/json/i.test(contentType)) {
    // Orthanc writes its own address into the links inside metadata. Point them at the viewer origin.
    const text = await upstream.text();
    return new Response(text.replace(/https?:\/\/[^/"\\\s]+\/dicom-web/g, publicBase), {
      status: upstream.status,
      headers,
    });
  }

  const length = upstream.headers.get("content-length");
  if (length) headers.set("content-length", length);
  return new Response(upstream.body, { status: upstream.status, headers });
}