"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createUploadTokenAction } from "./actions";

const MAX_FILE_BYTES = 500 * 1024 * 1024;
const HEADER_BYTES = 132;
const CONCURRENCY = 3;
// Set in production: files then go straight to the server, because Vercel functions cannot take large bodies.
const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL?.replace(/\/+$/, "") ?? "";

type Item = {
  key: string;
  name: string;
  size: number;
  state: "queued" | "uploading" | "done" | "error";
  progress: number;
  error?: string;
};

// Mirrors the server's check so a wrong file is refused before it is uploaded.
// The server repeats this check; this one is only a convenience.
function looksSupported(h: Uint8Array): boolean {
  const ascii = (from: number, to: number) =>
    String.fromCharCode(...Array.from(h.subarray(from, to)));
  if (h.length >= 132 && ascii(128, 132) === "DICM") return true; // DICOM
  if (h.length >= 3 && h[0] === 0xff && h[1] === 0xd8 && h[2] === 0xff) return true; // JPEG
  if (
    h.length >= 8 &&
    h[0] === 0x89 && h[1] === 0x50 && h[2] === 0x4e && h[3] === 0x47 &&
    h[4] === 0x0d && h[5] === 0x0a && h[6] === 0x1a && h[7] === 0x0a
  ) {
    return true; // PNG
  }
  if (h.length >= 5 && ascii(0, 5) === "%PDF-") return true; // PDF
  return false;
}

async function precheck(file: File): Promise<string | null> {
  if (file.size === 0) return "The file is empty.";
  if (file.size > MAX_FILE_BYTES) return "The file is larger than the 500 MB limit.";
  const header = new Uint8Array(await file.slice(0, HEADER_BYTES).arrayBuffer());
  return looksSupported(header)
    ? null
    : "Unsupported file type. Upload DICOM, JPEG, PNG or PDF files.";
}

export function FileUploader({ studyId }: { studyId: string }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [busy, setBusy] = useState(false);

  function patch(key: string, changes: Partial<Item>) {
    setItems((previous) => previous.map((i) => (i.key === key ? { ...i, ...changes } : i)));
  }

    function sendOne(file: File, key: string, token: string | null): Promise<void> {
    return new Promise((resolve) => {
      const xhr = new XMLHttpRequest();
      if (token) {
        xhr.open("POST", `${BACKEND_URL}/api/studies/${studyId}/files`);
        xhr.setRequestHeader("authorization", `Bearer ${token}`);
      } else {
        xhr.open("POST", `/api/studies/${studyId}/files`);
      }
      xhr.setRequestHeader("content-type", "application/octet-stream");
      xhr.setRequestHeader("x-file-name", encodeURIComponent(file.name));
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) {
          patch(key, { progress: Math.round((event.loaded / event.total) * 100) });
        }
      };
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          patch(key, { state: "done", progress: 100 });
        } else {
          let message = `Upload failed (${xhr.status}).`;
          try {
            const parsed = JSON.parse(xhr.responseText) as { error?: string };
            if (parsed.error) message = parsed.error;
          } catch {
            // keep the generic message
          }
          patch(key, { state: "error", error: message });
        }
        resolve();
      };
      xhr.onerror = () => {
        patch(key, { state: "error", error: "Network error. Please try again." });
        resolve();
      };
      xhr.send(file);
    });
  }

    async function uploadOne(file: File, key: string): Promise<void> {
    let token: string | null = null;
    if (BACKEND_URL) {
      const result = await createUploadTokenAction(studyId);
      if (!result.token) {
        patch(key, { state: "error", error: result.error ?? "Could not start the upload." });
        return;
      }
      token = result.token;
    }
    await sendOne(file, key, token);
  }

  async function handleFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0 || busy) return;
    const files = Array.from(fileList);
    if (inputRef.current) inputRef.current.value = "";

    setBusy(true);
    const batch = Date.now();
    const initial: Item[] = files.map((file, index) => ({
      key: `${batch}-${index}`,
      name: file.name,
      size: file.size,
      state: "queued",
      progress: 0,
    }));
    setItems(initial);

    const queue: { file: File; key: string }[] = [];
    for (let index = 0; index < files.length; index += 1) {
      const problem = await precheck(files[index]);
      if (problem) patch(initial[index].key, { state: "error", error: problem });
      else queue.push({ file: files[index], key: initial[index].key });
    }

    async function worker() {
      for (let next = queue.shift(); next; next = queue.shift()) {
        patch(next.key, { state: "uploading" });
        await uploadOne(next.file, next.key);
      }
    }
    await Promise.all(
      Array.from({ length: Math.min(CONCURRENCY, queue.length) }, () => worker()),
    );

    setBusy(false);
    router.refresh(); // shows the newly stored files in the list below
  }

  const failed = items.filter((i) => i.state === "error").length;

  return (
    <div className="space-y-3">
      <input
        ref={inputRef}
        type="file"
        multiple
        disabled={busy}
        onChange={(event) => void handleFiles(event.target.files)}
        className="block w-full text-sm text-slate-700 file:mr-4 file:rounded-md file:border-0 file:bg-sky-700 file:px-4 file:py-2 file:text-sm file:font-medium file:text-white hover:file:bg-sky-800"
      />
      <p className="text-xs text-slate-500">
        DICOM (primary), JPEG, PNG or PDF. Up to 500 MB per file. Select several files at once.
      </p>

      {items.length > 0 && (
        <ul className="space-y-2 text-sm">
          {items.map((item) => (
            <li key={item.key} className="rounded-md border border-slate-200 px-3 py-2">
              <div className="flex items-center justify-between gap-4">
                <span className="truncate">{item.name}</span>
                <span
                  className={
                    item.state === "error"
                      ? "text-red-600"
                      : item.state === "done"
                        ? "text-green-700"
                        : "text-slate-500"
                  }
                >
                  {item.state === "queued" && "Waiting"}
                  {item.state === "uploading" && `${item.progress}%`}
                  {item.state === "done" && "Uploaded"}
                  {item.state === "error" && "Failed"}
                </span>
              </div>
              {item.state === "uploading" && (
                <div className="mt-2 h-1.5 overflow-hidden rounded bg-slate-200">
                  <div className="h-full bg-sky-600" style={{ width: `${item.progress}%` }} />
                </div>
              )}
              {item.state === "error" && (
                <p className="mt-1 text-xs text-red-600">{item.error}</p>
              )}
            </li>
          ))}
        </ul>
      )}

      {!busy && failed > 0 && (
        <p className="text-sm text-red-600">
          {failed} file(s) failed. Fix the problem and select those files again.
        </p>
      )}
    </div>
  );
}