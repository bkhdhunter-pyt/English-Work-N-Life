import { isAllowedImageUrl } from "@/lib/images";

const UA = "EWL-dictionary/1.0";
const MAX_BYTES = 2 * 1024 * 1024;
const MAX_REDIRECTS = 3;

const fail = (status: number, error: string) => Response.json({ error }, { status });

/** GET ?u=<image url> → the picture's bytes, only from the allowed free-image hosts, at most 2 MB. */
export async function GET(req: Request) {
  let url = new URL(req.url).searchParams.get("u") ?? "";
  if (!isAllowedImageUrl(url)) return fail(400, "Địa chỉ ảnh không được phép.");

  let res: Response | null = null;
  for (let i = 0; i <= MAX_REDIRECTS; i++) {
    try {
      res = await fetch(url, { headers: { "User-Agent": UA }, redirect: "manual", signal: AbortSignal.timeout(8000), cache: "no-store" });
    } catch {
      return fail(502, "Không tải được ảnh.");
    }
    if (res.status < 300 || res.status >= 400) break;
    const next = res.headers.get("location");
    if (!next) return fail(502, "Không tải được ảnh.");
    url = new URL(next, url).toString();
    if (!isAllowedImageUrl(url)) return fail(400, "Ảnh chuyển hướng tới địa chỉ không được phép.");
    res = null;
  }
  if (!res || !res.ok || !res.body) return fail(502, "Không tải được ảnh.");

  const type = (res.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
  if (!type.startsWith("image/") || type === "image/svg+xml") return fail(415, "Không phải file ảnh.");
  if (Number(res.headers.get("content-length") ?? 0) > MAX_BYTES) return fail(413, "Ảnh quá lớn.");

  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BYTES) {
      await reader.cancel();
      return fail(413, "Ảnh quá lớn.");
    }
    chunks.push(value);
  }
  return new Response(new Blob(chunks as BlobPart[], { type }), {
    headers: { "Content-Type": type, "Cache-Control": "private, max-age=86400", "X-Content-Type-Options": "nosniff" },
  });
}
