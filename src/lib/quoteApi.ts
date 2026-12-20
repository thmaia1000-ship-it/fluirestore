import type { Quote } from './quotes';

export type QuoteStorageMode = 'file' | 'upstash' | 'local';

export class QuoteConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'QuoteConflictError';
  }
}

export interface SharedQuotesResponse {
  quotes: Quote[];
  counters: Record<string, number>;
  backend: 'file' | 'upstash';
}

export interface ReserveNumberResponse {
  number: string;
  year: number;
  sequence: number;
  backend: 'file' | 'upstash';
}

export interface SyncQuotesResponse extends SharedQuotesResponse {
  reassigned: Array<{ id: string; oldNumber: string; newNumber: string }>;
}

const REQUEST_TIMEOUT_MS = 5000;

async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const res = await fetch(url, {
      ...init,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
    });

    const data = await res.json().catch(() => ({}));

    if (res.status === 409) {
      throw new QuoteConflictError(
        typeof data?.error === 'string'
          ? data.error
          : 'Este número de orçamento já foi utilizado por outro dispositivo.',
      );
    }

    if (!res.ok) {
      throw new Error(
        typeof data?.error === 'string'
          ? data.error
          : `Erro de comunicação com o armazenamento (${res.status}).`,
      );
    }

    return data as T;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchSharedQuotes(): Promise<SharedQuotesResponse> {
  return apiFetch<SharedQuotesResponse>('/api/quotes', { method: 'GET' });
}

export async function reserveSharedQuoteNumber(
  year?: number,
): Promise<ReserveNumberResponse> {
  return apiFetch<ReserveNumberResponse>('/api/quotes/reserve-number', {
    method: 'POST',
    body: JSON.stringify(year ? { year } : {}),
  });
}

export async function saveSharedQuote(
  quote: Quote,
  isExisting: boolean,
): Promise<SharedQuotesResponse & { quote: Quote }> {
  const url = isExisting
    ? `/api/quotes/${encodeURIComponent(quote.id)}`
    : '/api/quotes';
  return apiFetch<SharedQuotesResponse & { quote: Quote }>(url, {
    method: isExisting ? 'PUT' : 'POST',
    body: JSON.stringify(quote),
  });
}

export async function deleteSharedQuote(id: string): Promise<SharedQuotesResponse> {
  return apiFetch<SharedQuotesResponse>(`/api/quotes/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function syncLocalQuotesToServer(
  quotes: readonly Quote[],
): Promise<SyncQuotesResponse> {
  return apiFetch<SyncQuotesResponse>('/api/quotes/sync', {
    method: 'POST',
    body: JSON.stringify({ quotes }),
  });
}
