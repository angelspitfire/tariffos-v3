async function readErrorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const body = (await res.json()) as { error?: string; message?: string };
    return body.error ?? body.message ?? fallback;
  } catch {
    return fallback;
  }
}

/**
 * Requests a tenant-scoped Supabase signed upload URL via `/api/batch/upload-url`
 * and streams the file binary directly to Storage. Returns `{ storageKey }`, or `null` in offline mode.
 */
export async function trySignedBatchUpload(
  file: File,
  signal?: AbortSignal,
): Promise<{ storageKey: string } | null> {
  const contentType = file.type || 'application/octet-stream';
  const urlRes = await fetch('/api/batch/upload-url', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fileName: file.name, contentType, sizeBytes: file.size }),
    signal,
  });
  if (!urlRes.ok) {
    throw new Error(await readErrorMessage(urlRes, `Error al preparar subida (HTTP ${urlRes.status}).`));
  }

  const urlJson = (await urlRes.json()) as {
    mode?: string;
    directInline?: boolean;
    storageKey?: string;
    signedUrl?: string;
  };
  if (urlJson.directInline || urlJson.mode === 'offline' || !urlJson.signedUrl || !urlJson.storageKey) {
    return null;
  }

  const putRes = await fetch(urlJson.signedUrl, {
    method: 'PUT',
    headers: { 'Content-Type': contentType },
    body: file,
    signal,
  });
  if (!putRes.ok) {
    throw new Error(`No se pudo subir el archivo a Storage (HTTP ${putRes.status}).`);
  }

  return { storageKey: urlJson.storageKey };
}
