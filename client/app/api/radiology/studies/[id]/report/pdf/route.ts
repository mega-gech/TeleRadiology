import { forwardDownload } from "@/lib/forward-download";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!UUID.test(id)) {
    return new Response(JSON.stringify({ ok: false, error: "Report not found." }), {
      status: 404,
      headers: { "content-type": "application/json" },
    });
  }
  return forwardDownload(`/api/radiology/studies/${id}/report/pdf`, request);
}