export interface FetchJsonOptions {
  requireNonEmptyBody?: boolean;
  fallbackErrorPrefix?: string;
}

/** Executes `fetch` and parses JSON, throwing server error payloads or HTTP status errors. */
export async function fetchJsonOrThrow<T>(
  url: string,
  init?: RequestInit,
  options?: FetchJsonOptions,
): Promise<T> {
  if (typeof fetch === 'undefined') {
    throw new Error('Fetch API is unavailable');
  }
  const res = await fetch(url, init);
  if (!res.ok) {
    const errPayload = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(
      errPayload?.error || `${options?.fallbackErrorPrefix ?? 'Error HTTP'} ${res.status}`,
    );
  }
  const payload = (await res.json().catch(() => null)) as T | null;
  if (options?.requireNonEmptyBody && payload === null) {
    throw new Error('Respuesta vacía del servidor.');
  }
  return payload as T;
}
