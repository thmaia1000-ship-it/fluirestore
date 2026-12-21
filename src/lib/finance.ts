import {
  calculateQuoteTotals,
  createQuoteId,
  getTodayIsoDate,
  type Quote,
  type QuoteItem,
} from './quotes';

export type OrderStatus = 'em_producao' | 'pronto' | 'finalizado' | 'cancelado';

export interface Order {
  id: string;
  orderNumber: string;
  quoteId: string;
  quoteNumber: string;
  clientName: string;
  clientPhone: string;
  clientEmail: string;
  items: QuoteItem[];
  totalAmount: number;
  downPaymentAmount: number;
  paidAmount: number;
  remainingAmount: number;
  status: OrderStatus;
  paymentMethod: string;
  deliveryTime: string;
  notes: string;
  acceptedAt: string; // YYYY-MM-DD
  dueDate: string; // YYYY-MM-DD
  finishedAt: string | null; // ISO string or null
  createdAt: string; // ISO string
  updatedAt: string; // ISO string
}

export type FinancialEntryKind = 'recebido' | 'a_receber' | 'a_pagar';
export type FinancialEntryStatus = 'pendente' | 'pago';

export interface FinancialEntry {
  id: string;
  kind: FinancialEntryKind;
  status: FinancialEntryStatus;
  category: string;
  description: string;
  counterparty: string;
  amount: number;
  dueDate: string; // YYYY-MM-DD
  paidAt: string | null; // YYYY-MM-DD or null
  paymentMethod: string;
  orderId: string | null;
  quoteId: string | null;
  quoteNumber: string;
  notes: string;
  createdAt: string; // ISO string
  updatedAt: string; // ISO string
}

export interface AcceptQuoteInput {
  downPaymentAmount: number;
  paymentMethod: string;
  paymentDate: string;
  dueDate: string;
  notes?: string;
}

export interface FinishOrderInput {
  finalPaymentAmount: number;
  paymentMethod: string;
  paymentDate: string;
  notes?: string;
}

export interface CreateFinancialEntryInput {
  kind: FinancialEntryKind;
  status?: FinancialEntryStatus;
  category: string;
  description: string;
  counterparty: string;
  amount: number;
  dueDate: string;
  paidAt?: string | null;
  paymentMethod: string;
  notes?: string;
}

export interface SettleFinancialEntryInput {
  paymentMethod?: string;
  paymentDate?: string;
  reopen?: boolean;
}

export interface FinanceSummary {
  totalRecebidos: number;
  countRecebidos: number;
  totalAReceber: number;
  countAReceber: number;
  totalAPagarAberto: number;
  countAPagarAberto: number;
  totalPagoSaidas: number;
  countPagoSaidas: number;
  saldoCaixa: number;
  saldoProjetado: number;
}

export interface OrderStatusMeta {
  value: OrderStatus;
  label: string;
  pluralLabel: string;
  bgClass: string;
  textClass: string;
  borderClass: string;
}

export const ORDER_STATUS_ORDER: readonly OrderStatus[] = [
  'em_producao',
  'pronto',
  'finalizado',
  'cancelado',
];

export const ORDER_STATUS_META: Record<OrderStatus, OrderStatusMeta> = {
  em_producao: {
    value: 'em_producao',
    label: 'Em produção',
    pluralLabel: 'Em produção',
    bgClass: 'bg-[#fdf5e8]',
    textClass: 'text-[#9c6621]',
    borderClass: 'border-[#edd1a4]',
  },
  pronto: {
    value: 'pronto',
    label: 'Pronto p/ entrega',
    pluralLabel: 'Prontos',
    bgClass: 'bg-[#eef4f8]',
    textClass: 'text-[#3f6b84]',
    borderClass: 'border-[#c8dbe7]',
  },
  finalizado: {
    value: 'finalizado',
    label: 'Finalizado',
    pluralLabel: 'Finalizados',
    bgClass: 'bg-[#f1f7f3]',
    textClass: 'text-[#3d6b52]',
    borderClass: 'border-[#c9dfd2]',
  },
  cancelado: {
    value: 'cancelado',
    label: 'Cancelado',
    pluralLabel: 'Cancelados',
    bgClass: 'bg-[#f5f2f0]',
    textClass: 'text-[#766864]',
    borderClass: 'border-[#dfd6d1]',
  },
};

export const PAYMENT_METHODS: readonly string[] = [
  'Pix',
  'Cartão de crédito',
  'Cartão de débito',
  'Dinheiro',
  'Transferência',
  'Boleto',
];

export const FINANCE_CATEGORIES_IN: readonly string[] = [
  'Entrada de pedido',
  'Quitação de pedido',
  'Saldo de pedido',
  'Venda avulsa',
  'Outras receitas',
];

export const FINANCE_CATEGORIES_OUT: readonly string[] = [
  'Insumos e papéis',
  'Ímãs e mantas',
  'Tinta e impressão',
  'Embalagens',
  'Frete e envio',
  'Marketing',
  'Fixas / Aluguel',
  'Outras despesas',
];

export const ORDERS_STORAGE_KEY = 'fluirestore_orders_v1';
export const FINANCE_ENTRIES_STORAGE_KEY = 'fluirestore_finance_entries_v1';

export function roundMoney(value: number): number {
  const safe = Number.isFinite(value) ? Math.max(0, value) : 0;
  return Number(safe.toFixed(2));
}

export function formatOrderNumber(year: number, sequence: number): string {
  return `PED-${year}-${String(sequence).padStart(3, '0')}`;
}

export function generateNextOrderNumber(
  existingOrders: readonly Pick<Order, 'orderNumber'>[],
  year = new Date().getFullYear(),
): string {
  let maxSeq = 0;
  for (const order of existingOrders) {
    const match = /^PED-(\d{4})-(\d+)$/i.exec(order.orderNumber.trim());
    if (match && Number(match[1]) === year) {
      const seq = Number(match[2]);
      if (Number.isFinite(seq) && seq > maxSeq) {
        maxSeq = seq;
      }
    }
  }
  return formatOrderNumber(year, maxSeq + 1);
}

export function calculateFinanceSummary(
  entries: readonly FinancialEntry[],
): FinanceSummary {
  let totalRecebidos = 0;
  let countRecebidos = 0;
  let totalAReceber = 0;
  let countAReceber = 0;
  let totalAPagarAberto = 0;
  let countAPagarAberto = 0;
  let totalPagoSaidas = 0;
  let countPagoSaidas = 0;

  for (const entry of entries) {
    const amount = roundMoney(entry.amount);
    if (entry.kind === 'recebido') {
      totalRecebidos += amount;
      countRecebidos += 1;
    } else if (entry.kind === 'a_receber' && entry.status === 'pendente') {
      totalAReceber += amount;
      countAReceber += 1;
    } else if (entry.kind === 'a_pagar') {
      if (entry.status === 'pago') {
        totalPagoSaidas += amount;
        countPagoSaidas += 1;
      } else {
        totalAPagarAberto += amount;
        countAPagarAberto += 1;
      }
    }
  }

  totalRecebidos = Number(totalRecebidos.toFixed(2));
  totalAReceber = Number(totalAReceber.toFixed(2));
  totalAPagarAberto = Number(totalAPagarAberto.toFixed(2));
  totalPagoSaidas = Number(totalPagoSaidas.toFixed(2));
  const saldoCaixa = Number((totalRecebidos - totalPagoSaidas).toFixed(2));
  const saldoProjetado = Number(
    (saldoCaixa + totalAReceber - totalAPagarAberto).toFixed(2),
  );

  return {
    totalRecebidos,
    countRecebidos,
    totalAReceber,
    countAReceber,
    totalAPagarAberto,
    countAPagarAberto,
    totalPagoSaidas,
    countPagoSaidas,
    saldoCaixa,
    saldoProjetado,
  };
}

export function acceptQuoteLocally(
  quote: Quote,
  input: AcceptQuoteInput,
  existingOrders: readonly Order[],
  existingEntries: readonly FinancialEntry[],
  existingQuotes: readonly Quote[],
): {
  ok: true;
  order: Order;
  quote: Quote;
  orders: Order[];
  entries: FinancialEntry[];
  quotes: Quote[];
} | {
  ok: false;
  error: string;
} {
  if (existingOrders.some((o) => o.quoteId === quote.id)) {
    return {
      ok: false,
      error: `O orçamento #${quote.number} já foi aceito e convertido em pedido.`,
    };
  }

  const totalAmount = calculateQuoteTotals(quote).total;
  const paidAmount = roundMoney(input.downPaymentAmount);

  if (paidAmount <= 0) {
    return {
      ok: false,
      error: 'Informe um valor de entrada maior que zero para iniciar a produção.',
    };
  }
  if (totalAmount > 0 && paidAmount > totalAmount + 0.005) {
    return {
      ok: false,
      error: 'O valor de entrada não pode ultrapassar o total do orçamento.',
    };
  }

  const remainingAmount = roundMoney(Math.max(0, totalAmount - paidAmount));
  const now = new Date().toISOString();
  const paymentDate = input.paymentDate || getTodayIsoDate();
  const dueDate = input.dueDate || paymentDate;
  const orderNumber = generateNextOrderNumber(existingOrders);
  const orderId = createQuoteId('ped');

  const order: Order = {
    id: orderId,
    orderNumber,
    quoteId: quote.id,
    quoteNumber: quote.number,
    clientName: quote.clientName,
    clientPhone: quote.clientPhone,
    clientEmail: quote.clientEmail,
    items: quote.items.map((it) => ({ ...it })),
    totalAmount,
    downPaymentAmount: paidAmount,
    paidAmount,
    remainingAmount,
    status: 'em_producao',
    paymentMethod: input.paymentMethod || 'Pix',
    deliveryTime: quote.deliveryTime,
    notes: input.notes ?? quote.notes,
    acceptedAt: paymentDate,
    dueDate,
    finishedAt: null,
    createdAt: now,
    updatedAt: now,
  };

  const downEntry: FinancialEntry = {
    id: createQuoteId('fin'),
    kind: 'recebido',
    status: 'pago',
    category: 'Entrada de pedido',
    description: `Entrada pedido #${orderNumber} (Orç. #${quote.number})`,
    counterparty: quote.clientName,
    amount: paidAmount,
    dueDate: paymentDate,
    paidAt: paymentDate,
    paymentMethod: input.paymentMethod || 'Pix',
    orderId,
    quoteId: quote.id,
    quoteNumber: quote.number,
    notes: input.notes ?? '',
    createdAt: now,
    updatedAt: now,
  };

  const newEntries: FinancialEntry[] = [downEntry];
  if (remainingAmount > 0) {
    newEntries.push({
      id: createQuoteId('fin'),
      kind: 'a_receber',
      status: 'pendente',
      category: 'Saldo de pedido',
      description: `Saldo restante pedido #${orderNumber} (Orç. #${quote.number})`,
      counterparty: quote.clientName,
      amount: remainingAmount,
      dueDate,
      paidAt: null,
      paymentMethod: '',
      orderId,
      quoteId: quote.id,
      quoteNumber: quote.number,
      notes: '',
      createdAt: now,
      updatedAt: now,
    });
  }

  const updatedQuote: Quote = {
    ...quote,
    status: 'aprovado',
    updatedAt: now,
  };

  return {
    ok: true,
    order,
    quote: updatedQuote,
    orders: [order, ...existingOrders],
    entries: [...newEntries, ...existingEntries],
    quotes: existingQuotes.map((q) => (q.id === quote.id ? updatedQuote : q)),
  };
}

export function finishOrderLocally(
  order: Order,
  input: FinishOrderInput,
  existingOrders: readonly Order[],
  existingEntries: readonly FinancialEntry[],
  existingQuotes: readonly Quote[],
): {
  ok: true;
  order: Order;
  orders: Order[];
  entries: FinancialEntry[];
  quotes: Quote[];
} | {
  ok: false;
  error: string;
} {
  if (order.status === 'finalizado') {
    return { ok: false, error: 'Este pedido já está finalizado.' };
  }
  if (order.status === 'cancelado') {
    return { ok: false, error: 'Não é possível finalizar um pedido cancelado.' };
  }

  const now = new Date().toISOString();
  const paymentDate = input.paymentDate || getTodayIsoDate();
  const paymentMethod = input.paymentMethod || 'Pix';
  const finalPaymentAmount = roundMoney(input.finalPaymentAmount);
  const newPaidAmount = roundMoney(order.paidAmount + finalPaymentAmount);
  const newRemainingAmount = roundMoney(
    Math.max(0, order.totalAmount - newPaidAmount),
  );

  const updatedOrder: Order = {
    ...order,
    status: 'finalizado',
    paidAmount: newPaidAmount,
    remainingAmount: newRemainingAmount,
    notes: input.notes !== undefined ? input.notes : order.notes,
    finishedAt: now,
    updatedAt: now,
  };

  let updatedEntries = [...existingEntries];
  if (finalPaymentAmount > 0) {
    const openIdx = updatedEntries.findIndex(
      (e) =>
        e.orderId === order.id &&
        e.kind === 'a_receber' &&
        e.status === 'pendente',
    );
    if (openIdx >= 0) {
      const openEntry = updatedEntries[openIdx];
      if (finalPaymentAmount >= openEntry.amount - 0.005) {
        updatedEntries[openIdx] = {
          ...openEntry,
          kind: 'recebido',
          status: 'pago',
          category: 'Quitação de pedido',
          description: `Quitação pedido #${order.orderNumber} (Orç. #${order.quoteNumber})`,
          amount: finalPaymentAmount,
          dueDate: paymentDate,
          paidAt: paymentDate,
          paymentMethod,
          updatedAt: now,
        };
      } else {
        updatedEntries[openIdx] = {
          ...openEntry,
          amount: roundMoney(openEntry.amount - finalPaymentAmount),
          updatedAt: now,
        };
        updatedEntries = [
          {
            id: createQuoteId('fin'),
            kind: 'recebido',
            status: 'pago',
            category: 'Quitação de pedido',
            description: `Pagamento pedido #${order.orderNumber} (Orç. #${order.quoteNumber})`,
            counterparty: order.clientName,
            amount: finalPaymentAmount,
            dueDate: paymentDate,
            paidAt: paymentDate,
            paymentMethod,
            orderId: order.id,
            quoteId: order.quoteId,
            quoteNumber: order.quoteNumber,
            notes: input.notes ?? '',
            createdAt: now,
            updatedAt: now,
          },
          ...updatedEntries,
        ];
      }
    } else {
      updatedEntries = [
        {
          id: createQuoteId('fin'),
          kind: 'recebido',
          status: 'pago',
          category: 'Quitação de pedido',
          description: `Quitação pedido #${order.orderNumber} (Orç. #${order.quoteNumber})`,
          counterparty: order.clientName,
          amount: finalPaymentAmount,
          dueDate: paymentDate,
          paidAt: paymentDate,
          paymentMethod,
          orderId: order.id,
          quoteId: order.quoteId,
          quoteNumber: order.quoteNumber,
          notes: input.notes ?? '',
          createdAt: now,
          updatedAt: now,
        },
        ...updatedEntries,
      ];
    }
  }

  const updatedQuotes = existingQuotes.map((q) =>
    q.id === order.quoteId ? { ...q, status: 'concluido' as const, updatedAt: now } : q,
  );

  return {
    ok: true,
    order: updatedOrder,
    orders: existingOrders.map((o) => (o.id === order.id ? updatedOrder : o)),
    entries: updatedEntries,
    quotes: updatedQuotes,
  };
}

export function settleFinancialEntryLocally(
  entryId: string,
  payload: SettleFinancialEntryInput,
  existingEntries: readonly FinancialEntry[],
  existingOrders: readonly Order[],
): {
  entry: FinancialEntry | null;
  entries: FinancialEntry[];
  orders: Order[];
} {
  const target = existingEntries.find((e) => e.id === entryId);
  if (!target) {
    return { entry: null, entries: [...existingEntries], orders: [...existingOrders] };
  }

  const now = new Date().toISOString();
  const paymentDate = payload.paymentDate || getTodayIsoDate();
  let updatedEntry: FinancialEntry = target;
  let updatedOrders = [...existingOrders];

  if (target.kind === 'a_receber') {
    updatedEntry = {
      ...target,
      kind: 'recebido',
      status: 'pago',
      paidAt: paymentDate,
      paymentMethod: payload.paymentMethod || target.paymentMethod || 'Pix',
      updatedAt: now,
    };
    if (target.orderId) {
      updatedOrders = updatedOrders.map((o) => {
        if (o.id !== target.orderId) return o;
        const newPaid = roundMoney(o.paidAmount + target.amount);
        return {
          ...o,
          paidAmount: newPaid,
          remainingAmount: roundMoney(Math.max(0, o.totalAmount - newPaid)),
          updatedAt: now,
        };
      });
    }
  } else if (target.kind === 'a_pagar') {
    if (payload.reopen) {
      updatedEntry = {
        ...target,
        status: 'pendente',
        paidAt: null,
        updatedAt: now,
      };
    } else {
      updatedEntry = {
        ...target,
        status: 'pago',
        paidAt: paymentDate,
        paymentMethod: payload.paymentMethod || target.paymentMethod || 'Pix',
        updatedAt: now,
      };
    }
  }

  return {
    entry: updatedEntry,
    entries: existingEntries.map((e) => (e.id === entryId ? updatedEntry : e)),
    orders: updatedOrders,
  };
}

export function loadOrders(): Order[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(ORDERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Order[]) : [];
  } catch {
    return [];
  }
}

export function saveOrders(orders: readonly Order[]): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(orders));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function loadFinancialEntries(): FinancialEntry[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(FINANCE_ENTRIES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as FinancialEntry[]) : [];
  } catch {
    return [];
  }
}

export function saveFinancialEntries(entries: readonly FinancialEntry[]): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(FINANCE_ENTRIES_STORAGE_KEY, JSON.stringify(entries));
    }
  } catch {
    // Ignore storage quota errors
  }
}
