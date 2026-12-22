import { apiRequest } from './apiClient';
import type {
  CatalogProduct,
  ClientRecord,
  CreateClientInput,
  CreateProductInput,
} from './catalog';

export interface ProductsListResponse {
  products: CatalogProduct[];
  backend: 'postgres' | 'sqlite';
}

export interface ProductMutationResponse extends ProductsListResponse {
  product: CatalogProduct;
}

export interface ClientsListResponse {
  clients: ClientRecord[];
  backend: 'postgres' | 'sqlite';
}

export interface ClientMutationResponse extends ClientsListResponse {
  client: ClientRecord;
}

export async function fetchProducts(): Promise<ProductsListResponse> {
  return apiRequest<ProductsListResponse>('/api/products', { method: 'GET' });
}

export async function createProductOnServer(
  input: CreateProductInput,
): Promise<ProductMutationResponse> {
  return apiRequest<ProductMutationResponse>('/api/products', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function updateProductOnServer(
  productId: string,
  input: Partial<CreateProductInput>,
): Promise<ProductMutationResponse> {
  return apiRequest<ProductMutationResponse>(
    `/api/products/${encodeURIComponent(productId)}`,
    {
      method: 'PUT',
      body: JSON.stringify(input),
    },
  );
}

export async function deleteProductOnServer(
  productId: string,
): Promise<{ deleted: boolean } & ProductsListResponse> {
  return apiRequest(`/api/products/${encodeURIComponent(productId)}`, {
    method: 'DELETE',
  });
}

export async function fetchClients(): Promise<ClientsListResponse> {
  return apiRequest<ClientsListResponse>('/api/clients', { method: 'GET' });
}

export async function createClientOnServer(
  input: CreateClientInput,
): Promise<ClientMutationResponse> {
  return apiRequest<ClientMutationResponse>('/api/clients', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function updateClientOnServer(
  clientId: string,
  input: Partial<CreateClientInput>,
): Promise<ClientMutationResponse> {
  return apiRequest<ClientMutationResponse>(
    `/api/clients/${encodeURIComponent(clientId)}`,
    {
      method: 'PUT',
      body: JSON.stringify(input),
    },
  );
}

export async function deleteClientOnServer(
  clientId: string,
): Promise<{ deleted: boolean } & ClientsListResponse> {
  return apiRequest(`/api/clients/${encodeURIComponent(clientId)}`, {
    method: 'DELETE',
  });
}
