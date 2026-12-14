import "server-only";
import { cookies } from "next/headers";
import { getBackendUrl, SESSION_COOKIE } from "@/lib/backend";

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

/** Forwards a GET to the backend with the session cookie and streams the answer back. */
export async function forwardDownload(backendPath: string, request: Request): Promise<Response> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return json({ ok: false, error: "Not signed in." }, 401);

  const upstream = await fetch(getBackendUrl(backendPath), {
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