import { cookies } from "next/headers";
import { getBackendUrl, SESSION_COOKIE } from "@/lib/backend";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const PASS_THROUGH = [
  "content-type",
  "content-length",
  "content-disposition",
  "cache-control",
  "x-content-type-options",
  "content-security-policy",
];

function json(body: Record<string, unknown>, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string; fileId: string }> },
) {
  const { id, fileId } = await params;
  if (!UUID.test(id) || !UUID.test(fileId)) return json({ ok: false, error: "File not found." }, 404);

  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return json({ ok: false, error: "Not signed in." }, 401);

  const url = getBackendUrl(`/api/radiology/studies/${id}/files/${fileId}`);
  if (new URL(request.url).searchParams.get("download") === "1") {
    url.searchParams.set("download", "1");
  }

  const upstream = await fetch(url, {
    headers: { cookie: `${SESSION_COOKIE}=${token}` },
    cache: "no-store",
    signal: request.signal,
  });

  const headers = new Headers();
  for (const name of PASS_THROUGH) {
    const value = upstream.headers.get(name);
    if (value) headers.set(name, value);
  }
  return new Response(upstream.body, { status: upstream.status, headers });
}