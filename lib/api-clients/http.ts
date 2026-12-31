// lib/api-clients/http.ts
// Wspolne pobieranie z zewnetrznych API: limit czasu i jeden rodzaj bledu.
// Adresow nie logujemy i nie wkladamy do komunikatow — zawieraja klucze API.

const DEFAULT_TIMEOUT_MS = 8000;

export class ApiError extends Error {
  constructor(
    source: string,
    reason: string,
    readonly status?: number
  ) {
    super(`${source}: ${reason}`);
    this.name = 'ApiError';
  }
}

interface FetchJsonOptions extends RequestInit {
  timeoutMs?: number;
}

export async function fetchJson<T>(
  source: string,
  url: string,
  { timeoutMs = DEFAULT_TIMEOUT_MS, ...init }: FetchJsonOptions = {}
): Promise<T> {
  try {
    const response = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
    if (!response.ok) {
      throw new ApiError(source, `HTTP ${response.status}`, response.status);
    }
    return (await response.json()) as T;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    const isTimeout = error instanceof Error && error.name === 'TimeoutError';
    throw new ApiError(source, isTimeout ? `brak odpowiedzi w ${timeoutMs} ms` : 'błąd połączenia');
  }
}
