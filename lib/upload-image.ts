export async function uploadEditorImage(file: File) {
  const chunkSize = 1280 * 1024;
  const parts = Math.ceil(file.size / chunkSize);
  const createResponse = await fetch("/api/media?action=create", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      contentType: file.type,
      fileName: file.name,
      size: file.size,
      parts,
    }),
  });
  const created = (await createResponse.json()) as {
    direct?: boolean;
    key?: string;
    uploadId?: string;
    error?: string;
  };
  if (createResponse.ok && created.direct) {
    const response = await fetch("/api/media?action=upload", {
      method: "PUT",
      headers: { "content-type": file.type },
      body: file,
    });
    const result = (await response.json()) as { url?: string; error?: string };
    if (!response.ok || !result.url) throw new Error(result.error || "Image upload failed.");
    return result.url;
  }
  if (!createResponse.ok || !created.key || !created.uploadId) {
    throw new Error(created.error || "Upload could not be started.");
  }

  for (let index = 0; index < parts; index += 1) {
    const chunk = file.slice(
      index * chunkSize,
      Math.min(file.size, (index + 1) * chunkSize),
    );
    const partResponse = await fetch(
      `/api/media?uploadId=${encodeURIComponent(created.uploadId)}&part=${index + 1}`,
      {
        method: "PUT",
        headers: { "content-type": "application/octet-stream" },
        body: chunk,
      },
    );
    if (!partResponse.ok) {
      const result = (await partResponse.json()) as { error?: string };
      throw new Error(result.error || "An upload piece failed.");
    }
  }

  const completeResponse = await fetch("/api/media?action=complete", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      key: created.key,
      uploadId: created.uploadId,
      contentType: file.type,
      fileName: file.name,
      size: file.size,
      parts,
    }),
  });
  const completed = (await completeResponse.json()) as {
    url?: string;
    error?: string;
  };
  if (!completeResponse.ok || !completed.url) {
    throw new Error(completed.error || "Upload could not be completed.");
  }
  return completed.url;
}
