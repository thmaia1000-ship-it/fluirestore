export type QuoteStatus =
  | 'pendente'
  | 'enviado'
  | 'aprovado'
  | 'concluido'
  | 'recusado';

export interface QuoteItem {
  id: string;
  description: string;
  quantity: number;
  unitPrice: number;
}

export interface Quote {
  id: string;
  number: string;
  status: QuoteStatus;
  createdAt: string; // YYYY-MM-DD
  validUntil: string; // YYYY-MM-DD
  clientName: string;
  clientPhone: string;
  clientEmail: string;
  items: QuoteItem[];
  discount: number;
  shipping: number;
  deliveryTime: string;
  paymentTerms: string;
  notes: string;
  updatedAt: string; // ISO string
}

export interface QuoteStatusMeta {
  value: QuoteStatus;
  label: string;
  pluralLabel: string;
  bgClass: string;
  textClass: string;
  borderClass: string;
  pdfBg: [number, number, number];
  pdfText: [number, number, number];
}

export const QUOTE_STATUS_ORDER: readonly QuoteStatus[] = [
  'pendente',
  'enviado',
  'aprovado',
  'concluido',
  'recusado',
];

export const QUOTE_STATUS_META: Record<QuoteStatus, QuoteStatusMeta> = {
  pendente: {
    value: 'pendente',
    label: 'Pendente',
    pluralLabel: 'Pendentes',
    bgClass: 'bg-[#fdf5e8]',
    textClass: 'text-[#9c6621]',
    borderClass: 'border-[#edd1a4]',
    pdfBg: [253, 245, 232],
    pdfText: [156, 102, 33],
  },
  enviado: {
    value: 'enviado',
    label: 'Enviado',
    pluralLabel: 'Enviados',
    bgClass: 'bg-[#eef4f8]',
    textClass: 'text-[#3f6b84]',
    borderClass: 'border-[#c8dbe7]',
    pdfBg: [238, 244, 248],
    pdfText: [63, 107, 132],
  },
  aprovado: {
    value: 'aprovado',
    label: 'Aprovado',
    pluralLabel: 'Aprovados',
    bgClass: 'bg-[#f1f7f3]',
    textClass: 'text-[#3d6b52]',
    borderClass: 'border-[#c9dfd2]',
    pdfBg: [241, 247, 243],
    pdfText: [61, 107, 82],
  },
  concluido: {
    value: 'concluido',
    label: 'Concluído',
    pluralLabel: 'Concluídos',
    bgClass: 'bg-[#fbf0ee]',
    textClass: 'text-[#9c5360]',
    borderClass: 'border-[#ead0cb]',
    pdfBg: [251, 240, 238],
    pdfText: [156, 83, 96],
  },
  recusado: {
    value: 'recusado',
    label: 'Recusado',
    pluralLabel: 'Recusados',
    bgClass: 'bg-[#f5f2f0]',
    textClass: 'text-[#766864]',
    borderClass: 'border-[#dfd6d1]',
    pdfBg: [245, 242, 240],
    pdfText: [118, 104, 100],
  },
};

export const QUOTES_STORAGE_KEY = 'fluirestore_quotes_v1';
export const CUSTOM_LOGO_STORAGE_KEY = 'fluirestore_custom_logo_v1';

export function createQuoteId(prefix = 'q'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDaysIsoDate(baseDate: string, days: number): string {
  const parts = baseDate.split('-').map((p) => Number(p));
  const date =
    parts.length === 3 && parts.every((n) => Number.isFinite(n))
      ? new Date(parts[0], parts[1] - 1, parts[2])
      : new Date();
  date.setDate(date.getDate() + days);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function calculateItemSubtotal(item: Pick<QuoteItem, 'quantity' | 'unitPrice'>): number {
  const qty = Number.isFinite(item.quantity) ? Math.max(0, item.quantity) : 0;
  const price = Number.isFinite(item.unitPrice) ? Math.max(0, item.unitPrice) : 0;
  return Number((qty * price).toFixed(2));
}

export interface QuoteTotals {
  subtotal: number;
  discount: number;
  shipping: number;
  total: number;
}

export function calculateQuoteTotals(
  quote: Pick<Quote, 'items' | 'discount' | 'shipping'>,
): QuoteTotals {
  const subtotal = Number(
    quote.items
      .reduce((acc, item) => acc + calculateItemSubtotal(item), 0)
      .toFixed(2),
  );
  const rawDiscount = Number.isFinite(quote.discount) ? Math.max(0, quote.discount) : 0;
  const discount = Number(Math.min(subtotal, rawDiscount).toFixed(2));
  const shipping = Number(
    (Number.isFinite(quote.shipping) ? Math.max(0, quote.shipping) : 0).toFixed(2),
  );
  const total = Number(Math.max(0, subtotal - discount + shipping).toFixed(2));

  return { subtotal, discount, shipping, total };
}

export function formatCurrencyBRL(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(safe);
}

export function formatDateBR(isoDate: string): string {
  if (!isoDate) return '-';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) return isoDate;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function normalizeWhatsAppPhone(phone: string): string | null {
  const trimmed = phone.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith('+')) {
    const intlDigits = trimmed.replace(/\D/g, '');
    return intlDigits.length >= 8 && intlDigits.length <= 15 ? intlDigits : null;
  }

  const digits = trimmed.replace(/\D/g, '').replace(/^0+/, '');
  if (digits.length < 8 || digits.length > 15) return null;

  if (digits.length === 10 || digits.length === 11) {
    return `55${digits}`;
  }

  return digits;
}

export function buildQuoteWhatsAppMessage(quote: Quote): string {
  const totals = calculateQuoteTotals(quote);
  const clientName = quote.clientName.trim();
  const lines: string[] = [
    clientName ? `Olá, *${clientName}*! ✨` : 'Olá! ✨',
    'Segue o seu orçamento da *FluireStore* (papelaria personalizada feita com carinho):',
    '',
    `📄 *Orçamento #${quote.number}*`,
    `📅 Emissão: ${formatDateBR(quote.createdAt)} | Válido até: ${formatDateBR(quote.validUntil)}`,
    '',
    '*Itens:*',
  ];

  if (quote.items.length === 0) {
    lines.push('• (Nenhum item informado)');
  } else {
    for (const item of quote.items) {
      const qty = Number.isFinite(item.quantity) ? Math.max(0, item.quantity) : 0;
      const desc = item.description.trim() || 'Item personalizado';
      lines.push(`• ${qty}x ${desc} — ${formatCurrencyBRL(calculateItemSubtotal(item))}`);
    }
  }

  lines.push('');
  lines.push(`Subtotal: ${formatCurrencyBRL(totals.subtotal)}`);
  if (totals.discount > 0) {
    lines.push(`Desconto: - ${formatCurrencyBRL(totals.discount)}`);
  }
  if (totals.shipping > 0) {
    lines.push(`Frete / Entrega: ${formatCurrencyBRL(totals.shipping)}`);
  }
  lines.push(`💰 *Total: ${formatCurrencyBRL(totals.total)}*`);

  const details: string[] = [];
  if (quote.deliveryTime.trim()) {
    details.push(`⏱️ *Prazo:* ${quote.deliveryTime.trim()}`);
  }
  if (quote.paymentTerms.trim()) {
    details.push(`💳 *Pagamento:* ${quote.paymentTerms.trim()}`);
  }
  if (quote.notes.trim()) {
    details.push(`📝 *Observações:* ${quote.notes.trim()}`);
  }
  if (details.length > 0) {
    lines.push('', ...details);
  }

  lines.push('', 'Qualquer dúvida ou ajuste, fico à disposição! 💕');
  return lines.join('\n');
}

export function buildQuoteWhatsAppUrl(quote: Quote): string {
  const phone = normalizeWhatsAppPhone(quote.clientPhone);
  const encodedText = encodeURIComponent(buildQuoteWhatsAppMessage(quote));
  return phone
    ? `https://wa.me/${phone}?text=${encodedText}`
    : `https://wa.me/?text=${encodedText}`;
}

export function generateNextQuoteNumber(existingQuotes: readonly Pick<Quote, 'number'>[]): string {
  const year = new Date().getFullYear();
  let maxSeq = 0;

  for (const quote of existingQuotes) {
    const match = /^(\d{4})-(\d+)$/.exec(quote.number.trim());
    if (match && Number(match[1]) === year) {
      const seq = Number(match[2]);
      if (Number.isFinite(seq) && seq > maxSeq) {
        maxSeq = seq;
      }
    }
  }

  return `${year}-${String(maxSeq + 1).padStart(3, '0')}`;
}

export function createEmptyQuoteItem(
  overrides?: Partial<Omit<QuoteItem, 'id'>>,
): QuoteItem {
  return {
    id: createQuoteId('item'),
    description: overrides?.description ?? '',
    quantity: overrides?.quantity ?? 1,
    unitPrice: overrides?.unitPrice ?? 0,
  };
}

export function createEmptyQuote(
  existingQuotes: readonly Pick<Quote, 'number'>[],
): Quote {
  const today = getTodayIsoDate();
  return {
    id: createQuoteId('quote'),
    number: generateNextQuoteNumber(existingQuotes),
    status: 'pendente',
    createdAt: today,
    validUntil: addDaysIsoDate(today, 7),
    clientName: '',
    clientPhone: '',
    clientEmail: '',
    items: [
      createEmptyQuoteItem({
        description: 'Kit Foto-Ímã Personalizado (12 unidades)',
        quantity: 1,
        unitPrice: 0,
      }),
    ],
    discount: 0,
    shipping: 0,
    deliveryTime: '5 dias úteis após confirmação do pagamento e envio das fotos',
    paymentTerms: 'Pix (50% no pedido e 50% na entrega) ou cartão',
    notes: 'As artes são conferidas antes da produção para garantir o melhor enquadramento.',
    updatedAt: new Date().toISOString(),
  };
}

export function duplicateQuote(
  source: Quote,
  existingQuotes: readonly Pick<Quote, 'number'>[],
): Quote {
  const today = getTodayIsoDate();
  return {
    ...source,
    id: createQuoteId('quote'),
    number: generateNextQuoteNumber(existingQuotes),
    status: 'pendente',
    createdAt: today,
    validUntil: addDaysIsoDate(today, 7),
    items: source.items.map((item) => ({ ...item, id: createQuoteId('item') })),
    updatedAt: new Date().toISOString(),
  };
}

function isValidStatus(value: unknown): value is QuoteStatus {
  return (
    value === 'pendente' ||
    value === 'enviado' ||
    value === 'aprovado' ||
    value === 'concluido' ||
    value === 'recusado'
  );
}

export function loadQuotes(): Quote[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(QUOTES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .map((item) => ({
        id: typeof item.id === 'string' ? item.id : createQuoteId('quote'),
        number: typeof item.number === 'string' ? item.number : generateNextQuoteNumber([]),
        status: isValidStatus(item.status) ? item.status : 'pendente',
        createdAt: typeof item.createdAt === 'string' ? item.createdAt : getTodayIsoDate(),
        validUntil: typeof item.validUntil === 'string' ? item.validUntil : addDaysIsoDate(getTodayIsoDate(), 7),
        clientName: typeof item.clientName === 'string' ? item.clientName : '',
        clientPhone: typeof item.clientPhone === 'string' ? item.clientPhone : '',
        clientEmail: typeof item.clientEmail === 'string' ? item.clientEmail : '',
        items: Array.isArray(item.items)
          ? item.items.map((it) => ({
              id: typeof it?.id === 'string' ? it.id : createQuoteId('item'),
              description: typeof it?.description === 'string' ? it.description : '',
              quantity: Number.isFinite(Number(it?.quantity)) ? Number(it.quantity) : 1,
              unitPrice: Number.isFinite(Number(it?.unitPrice)) ? Number(it.unitPrice) : 0,
            }))
          : [],
        discount: Number.isFinite(Number(item.discount)) ? Number(item.discount) : 0,
        shipping: Number.isFinite(Number(item.shipping)) ? Number(item.shipping) : 0,
        deliveryTime: typeof item.deliveryTime === 'string' ? item.deliveryTime : '',
        paymentTerms: typeof item.paymentTerms === 'string' ? item.paymentTerms : '',
        notes: typeof item.notes === 'string' ? item.notes : '',
        updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : new Date().toISOString(),
      }));
  } catch {
    return [];
  }
}

export function saveQuotes(quotes: readonly Quote[]): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(QUOTES_STORAGE_KEY, JSON.stringify(quotes));
    }
  } catch {
    // Ignore storage quota or unavailability errors
  }
}

export function loadCustomLogo(): string | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(CUSTOM_LOGO_STORAGE_KEY);
    return raw && raw.startsWith('data:image/') ? raw : null;
  } catch {
    return null;
  }
}

export function saveCustomLogo(dataUrl: string | null): void {
  try {
    if (typeof localStorage === 'undefined') return;
    if (dataUrl) {
      localStorage.setItem(CUSTOM_LOGO_STORAGE_KEY, dataUrl);
    } else {
      localStorage.removeItem(CUSTOM_LOGO_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota or unavailability errors
  }
}
