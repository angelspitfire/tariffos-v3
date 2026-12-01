/** Typed JSON fetch helper for admin panels that throws server error messages cleanly. */
export async function adminFetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  if (!res.ok) {
    const errPayload = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(errPayload?.error || `Error HTTP ${res.status}`);
  }
  const payload = (await res.json().catch(() => null)) as T | null;
  if (payload === null) {
    throw new Error('Respuesta vacía del servidor.');
  }
  return payload;
}
