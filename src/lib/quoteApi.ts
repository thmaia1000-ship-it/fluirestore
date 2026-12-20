import { ApiError, apiRequest, type DatabaseBackend } from './apiClient';
import type { Quote } from './quotes';

export type QuoteStorageMode = DatabaseBackend;

export class QuoteConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'QuoteConflictError';
  }
}

export interface SharedQuotesResponse {
  quotes: Quote[];
  counters: Record<string, number>;
  backend: 'postgres' | 'sqlite';
}

export interface ReserveNumberResponse {
  number: string;
  year: number;
  sequence: number;
  backend: 'postgres' | 'sqlite';
}

export interface SyncQuotesResponse extends SharedQuotesResponse {
  reassigned: Array<{ id: string; oldNumber: string; newNumber: string }>;
}

export async function fetchSharedQuotes(): Promise<SharedQuotesResponse> {
  return apiRequest<SharedQuotesResponse>('/api/quotes', { method: 'GET' });
}

export async function reserveSharedQuoteNumber(
  year?: number,
): Promise<ReserveNumberResponse> {
  return apiRequest<ReserveNumberResponse>('/api/quotes/reserve-number', {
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
  try {
    return await apiRequest<SharedQuotesResponse & { quote: Quote }>(url, {
      method: isExisting ? 'PUT' : 'POST',
      body: JSON.stringify(quote),
    });
  } catch (err) {
    if (err instanceof ApiError && err.status === 409) {
      throw new QuoteConflictError(err.message);
    }
    throw err;
  }
}

export async function deleteSharedQuote(id: string): Promise<SharedQuotesResponse> {
  return apiRequest<SharedQuotesResponse>(
    `/api/quotes/${encodeURIComponent(id)}`,
    { method: 'DELETE' },
  );
}

export async function syncLocalQuotesToServer(
  quotes: readonly Quote[],
): Promise<SyncQuotesResponse> {
  return apiRequest<SyncQuotesResponse>('/api/quotes/sync', {
    method: 'POST',
    body: JSON.stringify({ quotes }),
  });
}
