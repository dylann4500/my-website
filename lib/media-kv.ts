// Leave room for metadata and uploads that have not propagated to KV list yet.
const GALLERY_BUDGET = 950_000_000;
const MAX_VALUE = 25 * 1024 * 1024;
const extensions = new Map([
  ["image/png", "png"], ["image/jpeg", "jpg"], ["image/webp", "webp"], ["image/gif", "gif"],
]);
type ImageInfo = { type: string; bytes: number };

export async function imageStorage(namespace: KVNamespace) {
  let cursor: string | undefined;
  let bytes = 0;
  do {
    const page = await namespace.list<ImageInfo>({ cursor });
    for (const key of page.keys) {
      // Never underestimate storage for objects with missing metadata.
      bytes += key.metadata?.bytes ?? MAX_VALUE;
    }
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  return bytes;
}

export async function putImage(namespace: KVNamespace, request: Request) {
  const type = request.headers.get("content-type")?.split(";")[0] ?? "";
  const extension = extensions.get(type);
  if (!extension) return Response.json({ error: "Unsupported image type." }, { status: 415 });
  const bytes = Number(request.headers.get("content-length"));
  if (!Number.isSafeInteger(bytes) || bytes < 1 || bytes > MAX_VALUE) {
    return Response.json({ error: "Choose an image up to 25 MiB." }, { status: 413 });
  }
  if ((await imageStorage(namespace)) + bytes > GALLERY_BUDGET) {
    return Response.json({ error: "Gallery storage is nearly full. Reduce the image size or free up space." }, { status: 507 });
  }
  const body = await request.arrayBuffer();
  if (body.byteLength !== bytes) return Response.json({ error: "Incomplete image." }, { status: 400 });
  const key = crypto.randomUUID() + "." + extension;
  await namespace.put(key, body, { metadata: { type, bytes } });
  return Response.json({ url: "/api/media/" + key }, { status: 201 });
}

export async function getImage(namespace: KVNamespace, key: string) {
  const { value, metadata } = await namespace.getWithMetadata<ImageInfo>(key, "stream");
  if (!value || !metadata || !extensions.has(metadata.type)) {
    return new Response("Not found", { status: 404, headers: { "cache-control": "no-store" } });
  }
  return new Response(value, {
    headers: {
      "content-type": metadata.type,
      "content-length": String(metadata.bytes),
      "x-content-type-options": "nosniff",
      "cache-control": "public, max-age=31536000, immutable",
      etag: '"' + key + '"',
    },
  });
}
