import { roundMoney } from './finance';

export type ProductKind = 'produto' | 'servico';

export interface CatalogProduct {
  id: string;
  kind: ProductKind;
  name: string;
  category: string;
  unit: string;
  unitPrice: number;
  costPrice: number;
  description: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateProductInput {
  kind: ProductKind;
  name: string;
  category: string;
  unit: string;
  unitPrice: number;
  costPrice: number;
  description: string;
  active: boolean;
}

export interface ClientRecord {
  id: string;
  name: string;
  phone: string;
  email: string;
  document: string;
  instagram: string;
  address: string;
  city: string;
  notes: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateClientInput {
  name: string;
  phone: string;
  email: string;
  document: string;
  instagram: string;
  address: string;
  city: string;
  notes: string;
  active: boolean;
}

export const PRODUCT_CATEGORIES: readonly string[] = [
  'Foto-Ímã',
  'Fotinhas Retrô',
  'Calendários',
  'Papelaria Personalizada',
  'Embalagens',
  'Serviço de Arte',
  'Frete / Entrega',
  'Outros',
];

export const PRODUCT_UNITS: readonly string[] = [
  'un',
  'kit',
  'folha',
  'pacote',
  'serviço',
];

export const PRODUCTS_STORAGE_KEY = 'fluirestore_products_v1';
export const CLIENTS_STORAGE_KEY = 'fluirestore_clients_v1';

export function calculateProductMargin(
  unitPrice: number,
  costPrice: number,
): { profit: number; marginPercent: number | null } {
  const safePrice = roundMoney(unitPrice);
  const safeCost = roundMoney(costPrice);
  const profit = Number((safePrice - safeCost).toFixed(2));
  if (safePrice <= 0) {
    return { profit, marginPercent: null };
  }
  const marginPercent = Number(((profit / safePrice) * 100).toFixed(1));
  return { profit, marginPercent };
}

export function loadProducts(): CatalogProduct[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(PRODUCTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CatalogProduct[]) : [];
  } catch {
    return [];
  }
}

export function saveProducts(products: readonly CatalogProduct[]): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(PRODUCTS_STORAGE_KEY, JSON.stringify(products));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function loadClients(): ClientRecord[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(CLIENTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ClientRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveClients(clients: readonly ClientRecord[]): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(CLIENTS_STORAGE_KEY, JSON.stringify(clients));
    }
  } catch {
    // Ignore storage quota errors
  }
}
