import "server-only";
import { createHmac } from "node:crypto";
import { SignJWT, jwtVerify, type JWTPayload } from "jose";
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireApiRole } from "./api";

const TTL_SECONDS = 15 * 60;

function uploadKey(): Uint8Array {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("SESSION_SECRET must be set to a random string of at least 32 characters");
  }
  return new Uint8Array(createHmac("sha256", secret).update("tr-upload-token-v1").digest());
}

/** A short-lived pass that lets one user upload files to one study straight from the browser. */
export async function signUploadToken(userId: string, studyId: string): Promise<string> {
  return new SignJWT({ purpose: "upload", study: studyId })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(Math.floor(Date.now() / 1000) + TTL_SECONDS)
    .sign(uploadKey());
}

type UploadAuth =
  | { ok: true; user: { id: string; facility: { id: string; name: string } | null } }
  | { ok: false; response: NextResponse };

function unauthorized(): UploadAuth {
  return {
    ok: false,
    response: NextResponse.json({ ok: false, error: "Not signed in." }, { status: 401 }),
  };
}

/**
 * Accepts either the normal session cookie (same-origin, local development)
 * or a Bearer upload token (browser straight to this server in production).
 */
export async function authenticateUpload(
  request: Request,
  studyId: string,
): Promise<UploadAuth> {
  const header = request.headers.get("authorization");
  if (!header) return requireApiRole("FACILITY_STAFF");

  const match = /^Bearer ([A-Za-z0-9._-]{20,2000})$/.exec(header);
  if (!match) return unauthorized();

  const key = uploadKey(); // outside the try: a missing secret should crash loudly
  let payload: JWTPayload;
  try {
    ({ payload } = await jwtVerify(match[1], key, { algorithms: ["HS256"] }));
  } catch {
    return unauthorized();
  }
  if (
    payload.purpose !== "upload" ||
    payload.study !== studyId ||
    typeof payload.sub !== "string"
  ) {
    return unauthorized();
  }

  // The token proves who asked. The database decides whether they may still upload.
  const user = await prisma.user.findUnique({
    where: { id: payload.sub },
    select: {
      id: true,
      role: true,
      isActive: true,
      passwordChangedAt: true,
      facility: { select: { id: true, name: true, status: true } },
    },
  });
  if (
    !user ||
    !user.isActive ||
    user.role !== "FACILITY_STAFF" ||
    user.facility?.status !== "ACTIVE"
  ) {
    return unauthorized();
  }
  if (user.passwordChangedAt && typeof payload.iat === "number") {
    if (payload.iat < Math.floor(user.passwordChangedAt.getTime() / 1000)) return unauthorized();
  }

  return {
    ok: true,
    user: { id: user.id, facility: { id: user.facility.id, name: user.facility.name } },
  };
}