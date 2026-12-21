import { apiRequest } from './apiClient';
import type {
  AcceptQuoteInput,
  CreateFinancialEntryInput,
  FinancialEntry,
  FinishOrderInput,
  Order,
  OrderStatus,
  SettleFinancialEntryInput,
} from './finance';
import type { Quote } from './quotes';

export interface OrdersListResponse {
  orders: Order[];
  backend: 'postgres' | 'sqlite';
}

export interface FinanceEntriesResponse {
  entries: FinancialEntry[];
  backend: 'postgres' | 'sqlite';
}

export interface AcceptQuoteResponse {
  order: Order;
  quote: Quote;
  quotes: Quote[];
  orders: Order[];
  entries: FinancialEntry[];
  backend: 'postgres' | 'sqlite';
}

export interface FinishOrderResponse {
  order: Order;
  quotes: Quote[];
  orders: Order[];
  entries: FinancialEntry[];
  backend: 'postgres' | 'sqlite';
}

export interface SettleEntryResponse {
  entry: FinancialEntry;
  entries: FinancialEntry[];
  orders: Order[];
  backend: 'postgres' | 'sqlite';
}

export async function fetchOrders(): Promise<OrdersListResponse> {
  return apiRequest<OrdersListResponse>('/api/orders', { method: 'GET' });
}

export async function acceptQuoteOnServer(
  quoteId: string,
  input: AcceptQuoteInput,
): Promise<AcceptQuoteResponse> {
  return apiRequest<AcceptQuoteResponse>(
    `/api/quotes/${encodeURIComponent(quoteId)}/accept`,
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
  );
}

export async function updateOrderStatusOnServer(
  orderId: string,
  status: OrderStatus,
): Promise<{ order: Order; orders: Order[]; backend: 'postgres' | 'sqlite' }> {
  return apiRequest<{ order: Order; orders: Order[]; backend: 'postgres' | 'sqlite' }>(
    `/api/orders/${encodeURIComponent(orderId)}/status`,
    {
      method: 'PUT',
      body: JSON.stringify({ status }),
    },
  );
}

export async function finishOrderOnServer(
  orderId: string,
  input: FinishOrderInput,
): Promise<FinishOrderResponse> {
  return apiRequest<FinishOrderResponse>(
    `/api/orders/${encodeURIComponent(orderId)}/finish`,
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
  );
}

export async function deleteOrderOnServer(
  orderId: string,
): Promise<{
  deleted: boolean;
  orders: Order[];
  entries: FinancialEntry[];
  backend: 'postgres' | 'sqlite';
}> {
  return apiRequest(
    `/api/orders/${encodeURIComponent(orderId)}`,
    { method: 'DELETE' },
  );
}

export async function fetchFinancialEntries(): Promise<FinanceEntriesResponse> {
  return apiRequest<FinanceEntriesResponse>('/api/finance/entries', {
    method: 'GET',
  });
}

export async function createFinancialEntryOnServer(
  input: CreateFinancialEntryInput,
): Promise<{ entry: FinancialEntry; entries: FinancialEntry[]; backend: 'postgres' | 'sqlite' }> {
  return apiRequest('/api/finance/entries', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function updateFinancialEntryOnServer(
  entryId: string,
  input: Partial<CreateFinancialEntryInput>,
): Promise<{ entry: FinancialEntry; entries: FinancialEntry[]; backend: 'postgres' | 'sqlite' }> {
  return apiRequest(`/api/finance/entries/${encodeURIComponent(entryId)}`, {
    method: 'PUT',
    body: JSON.stringify(input),
  });
}

export async function settleFinancialEntryOnServer(
  entryId: string,
  payload: SettleFinancialEntryInput,
): Promise<SettleEntryResponse> {
  return apiRequest<SettleEntryResponse>(
    `/api/finance/entries/${encodeURIComponent(entryId)}/settle`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}

export async function deleteFinancialEntryOnServer(
  entryId: string,
): Promise<{ deleted: boolean; entries: FinancialEntry[]; backend: 'postgres' | 'sqlite' }> {
  return apiRequest(`/api/finance/entries/${encodeURIComponent(entryId)}`, {
    method: 'DELETE',
  });
}
