import { cookies } from "next/headers";
import { getBackendUrl, SESSION_COOKIE } from "@/lib/backend";

const MAX_FILE_BYTES = 500 * 1024 * 1024;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function json(body: Record<string, unknown>, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!UUID.test(id)) return json({ ok: false, error: "Study not found." }, 404);

  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return json({ ok: false, error: "Not signed in." }, 401);

  // The backend compares this with CLIENT_ORIGIN, which blocks cross-site uploads.
  const origin = request.headers.get("origin");
  if (!origin) return json({ ok: false, error: "Invalid request." }, 400);

  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > MAX_FILE_BYTES) {
    return json({ ok: false, error: "The file is larger than the 500 MB limit." }, 413);
  }
  if (!request.body) return json({ ok: false, error: "No file received." }, 400);

  const headers = new Headers({
    cookie: `${SESSION_COOKIE}=${token}`,
    origin,
    "content-type": "application/octet-stream",
    "x-file-name": request.headers.get("x-file-name") ?? "",
  });
  for (const name of ["x-forwarded-for", "x-real-ip", "user-agent"]) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }

  // The body is streamed straight through; the file is never buffered in this process.
  const init: RequestInit & { duplex: "half" } = {
    method: "POST",
    headers,
    body: request.body,
    duplex: "half",
    cache: "no-store",
  };
  const response = await fetch(getBackendUrl(`/api/studies/${id}/files`), init);

  return new Response(await response.text(), {
    status: response.status,
    headers: { "content-type": "application/json" },
  });
}