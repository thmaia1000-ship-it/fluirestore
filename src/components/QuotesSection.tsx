import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Cloud,
  Copy,
  Download,
  Eye,
  FilePlus2,
  HardDrive,
  ImageUp,
  MessageCircle,
  Package,
  Pencil,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Share2,
  Sparkles,
  Trash2,
  WifiOff,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { CatalogProduct, ClientRecord } from '../lib/catalog';
import {
  PAYMENT_METHODS,
  roundMoney,
  type AcceptQuoteInput,
  type Order,
} from '../lib/finance';
import type { QuoteStorageMode } from '../lib/quoteApi';
import {
  addDaysIsoDate,
  buildQuoteWhatsAppMessage,
  buildQuoteWhatsAppUrl,
  calculateItemSubtotal,
  calculateQuoteTotals,
  createEmptyQuote,
  createEmptyQuoteItem,
  duplicateQuote,
  formatCurrencyBRL,
  formatDateBR,
  getTodayIsoDate,
  normalizeWhatsAppPhone,
  QUOTE_STATUS_META,
  QUOTE_STATUS_ORDER,
  type Quote,
  type QuoteStatus,
} from '../lib/quotes';
import { downloadQuotePdf, generateQuotePdfFile } from '../lib/quotePdfExport';
import { QuoteDocument } from './QuoteDocument';

type QuoteView = 'list' | 'edit' | 'preview';
type StatusFilter = 'todos' | QuoteStatus;

export interface QuotesSectionProps {
  quotes: Quote[];
  orders: Order[];
  clients: ClientRecord[];
  products: CatalogProduct[];
  customLogoDataUrl: string | null;
  storageMode: QuoteStorageMode;
  isSyncing: boolean;
  onRefreshQuotes: () => Promise<void>;
  onReserveNumber: () => Promise<string | null>;
  onSaveQuote: (
    quote: Quote,
    isExisting: boolean,
  ) => Promise<{ ok: true; quote: Quote } | { ok: false; error: string }>;
  onAcceptQuote: (
    quote: Quote,
    input: AcceptQuoteInput,
  ) => Promise<{ ok: true; order: Order } | { ok: false; error: string }>;
  onDeleteQuote: (quoteId: string) => Promise<void>;
  onChangeCustomLogo: (dataUrl: string | null) => void;
  onActivePrintQuoteChange: (quote: Quote | null) => void;
  onNavigateToOrders: () => void;
}

export const QuotesSection: React.FC<QuotesSectionProps> = ({
  quotes,
  orders,
  clients,
  products,
  customLogoDataUrl,
  storageMode,
  isSyncing,
  onRefreshQuotes,
  onReserveNumber,
  onSaveQuote,
  onAcceptQuote,
  onDeleteQuote,
  onChangeCustomLogo,
  onActivePrintQuoteChange,
  onNavigateToOrders,
}) => {
  const [view, setView] = useState<QuoteView>('list');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('todos');
  const [searchTerm, setSearchTerm] = useState('');
  const [draft, setDraft] = useState<Quote | null>(null);
  const [previewQuoteId, setPreviewQuoteId] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [isReserving, setIsReserving] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [lastWhatsAppLink, setLastWhatsAppLink] = useState<string | null>(null);
  const [lastCreatedOrderNumber, setLastCreatedOrderNumber] = useState<string | null>(null);
  const [isSendingWhatsApp, setIsSendingWhatsApp] = useState(false);
  const [acceptingQuote, setAcceptingQuote] = useState<Quote | null>(null);
  const [acceptDownPayment, setAcceptDownPayment] = useState('');
  const [acceptPaymentMethod, setAcceptPaymentMethod] = useState<string>('Pix');
  const [acceptPaymentDate, setAcceptPaymentDate] = useState(getTodayIsoDate());
  const [acceptDueDate, setAcceptDueDate] = useState(addDaysIsoDate(getTodayIsoDate(), 7));
  const [acceptNotes, setAcceptNotes] = useState('');
  const [acceptError, setAcceptError] = useState<string | null>(null);
  const [isAccepting, setIsAccepting] = useState(false);
  const logoInputRef = useRef<HTMLInputElement>(null);

  const orderByQuoteId = useMemo(() => {
    const map = new Map<string, Order>();
    for (const order of orders) {
      map.set(order.quoteId, order);
    }
    return map;
  }, [orders]);

  const activePreviewQuote = useMemo(
    () => quotes.find((q) => q.id === previewQuoteId) ?? null,
    [quotes, previewQuoteId],
  );

  useEffect(() => {
    if (view === 'preview' && activePreviewQuote) {
      onActivePrintQuoteChange(activePreviewQuote);
    } else if (view === 'edit' && draft) {
      onActivePrintQuoteChange(draft);
    } else {
      onActivePrintQuoteChange(null);
    }
  }, [view, activePreviewQuote, draft, onActivePrintQuoteChange]);

  const statusCounts = useMemo(() => {
    const counts: Record<StatusFilter, number> = {
      todos: quotes.length,
      pendente: 0,
      enviado: 0,
      aprovado: 0,
      concluido: 0,
      recusado: 0,
    };
    for (const q of quotes) {
      counts[q.status] += 1;
    }
    return counts;
  }, [quotes]);

  const filteredQuotes = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return [...quotes]
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .filter((q) => {
        if (statusFilter !== 'todos' && q.status !== statusFilter) return false;
        if (!query) return true;
        return (
          q.number.toLowerCase().includes(query) ||
          q.clientName.toLowerCase().includes(query) ||
          q.clientPhone.toLowerCase().includes(query) ||
          q.clientEmail.toLowerCase().includes(query)
        );
      });
  }, [quotes, statusFilter, searchTerm]);

  const showNotice = (
    text: string,
    whatsAppLink: string | null = null,
    createdOrderNumber: string | null = null,
  ) => {
    setFeedback(text);
    setLastWhatsAppLink(whatsAppLink);
    setLastCreatedOrderNumber(createdOrderNumber);
  };

  const openAcceptModal = (quote: Quote) => {
    const totals = calculateQuoteTotals(quote);
    const today = getTodayIsoDate();
    setAcceptingQuote(quote);
    setAcceptDownPayment(totals.total > 0 ? roundMoney(totals.total * 0.5).toFixed(2) : '');
    setAcceptPaymentMethod('Pix');
    setAcceptPaymentDate(today);
    setAcceptDueDate(addDaysIsoDate(today, 7));
    setAcceptNotes('');
    setAcceptError(null);
  };

  const handleConfirmAccept = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!acceptingQuote) return;
    const total = calculateQuoteTotals(acceptingQuote).total;
    const parsedDown = parseFloat(acceptDownPayment.replace(',', '.'));
    if (!Number.isFinite(parsedDown) || parsedDown <= 0) {
      setAcceptError('Informe o valor de entrada (maior que zero) para iniciar a produção.');
      return;
    }
    if (total > 0 && parsedDown > total + 0.005) {
      setAcceptError('O valor de entrada não pode ultrapassar o valor total do orçamento.');
      return;
    }

    setAcceptError(null);
    setIsAccepting(true);
    try {
      const res = await onAcceptQuote(acceptingQuote, {
        downPaymentAmount: roundMoney(parsedDown),
        paymentMethod: acceptPaymentMethod,
        paymentDate: acceptPaymentDate || getTodayIsoDate(),
        dueDate: acceptDueDate || acceptPaymentDate || getTodayIsoDate(),
        notes: acceptNotes.trim(),
      });
      if (!res.ok) {
        setAcceptError(res.error);
        return;
      }
      const orderNum = res.order.orderNumber;
      const quoteNum = acceptingQuote.number;
      const remaining = res.order.remainingAmount;
      setAcceptingQuote(null);
      showNotice(
        remaining > 0
          ? `Orçamento #${quoteNum} aceito! Pedido #${orderNum} criado em produção. ${formatCurrencyBRL(res.order.paidAmount)} em Recebidos e ${formatCurrencyBRL(remaining)} em Contas a Receber.`
          : `Orçamento #${quoteNum} aceito e quitado! Pedido #${orderNum} criado em produção e ${formatCurrencyBRL(res.order.paidAmount)} enviado para Recebidos.`,
        null,
        orderNum,
      );
    } finally {
      setIsAccepting(false);
    }
  };

  const openWhatsAppUrl = (url: string, preopenedPopup?: Window | null) => {
    if (preopenedPopup && !preopenedPopup.closed) {
      try {
        preopenedPopup.opener = null;
        preopenedPopup.location.href = url;
      } catch {
        window.open(url, '_blank', 'noopener,noreferrer');
      }
    } else {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
    setLastWhatsAppLink(url);
  };

  const handleSendQuoteWhatsApp = (quote: Quote) => {
    const url = buildQuoteWhatsAppUrl(quote);
    const normalizedPhone = normalizeWhatsAppPhone(quote.clientPhone);
    openWhatsAppUrl(url);

    const becameSent = quote.status === 'pendente';
    if (becameSent) {
      void handleQuickStatusChange(quote.id, 'enviado');
    }

    const targetLabel = normalizedPhone
      ? `para ${quote.clientPhone.trim()}`
      : '(escolha o contato no WhatsApp)';
    const statusSuffix = becameSent ? ' Status atualizado para Enviado.' : '';
    showNotice(
      `WhatsApp aberto com o orçamento #${quote.number} ${targetLabel}.${statusSuffix}`,
      url,
    );
  };

  const handleSaveAndSendWhatsApp = async () => {
    if (!draft) return;
    setErrorBanner(null);
    setIsSaving(true);
    setIsSendingWhatsApp(true);
    const popup = window.open('', '_blank');
    try {
      const exists = quotes.some((q) => q.id === draft.id);
      const becameSent = draft.status === 'pendente';
      const updated: Quote = {
        ...draft,
        number: draft.number.trim(),
        status: becameSent ? 'enviado' : draft.status,
        updatedAt: new Date().toISOString(),
      };
      const res = await onSaveQuote(updated, exists);
      if (!res.ok) {
        if (popup && !popup.closed) popup.close();
        setErrorBanner(res.error);
        return;
      }
      setDraft(res.quote);
      setPreviewQuoteId(res.quote.id);
      setView('preview');

      const url = buildQuoteWhatsAppUrl(res.quote);
      const normalizedPhone = normalizeWhatsAppPhone(res.quote.clientPhone);
      openWhatsAppUrl(url, popup);

      const targetLabel = normalizedPhone
        ? `para ${res.quote.clientPhone.trim()}`
        : '(escolha o contato no WhatsApp)';
      const statusSuffix = becameSent ? ' Status atualizado para Enviado.' : '';
      showNotice(
        `Orçamento #${res.quote.number} salvo e WhatsApp aberto ${targetLabel}.${statusSuffix}`,
        url,
      );
    } finally {
      setIsSaving(false);
      setIsSendingWhatsApp(false);
    }
  };

  const handleSendWhatsAppWithPdf = async (quote: Quote) => {
    setErrorBanner(null);
    setIsSendingWhatsApp(true);
    const canShareFiles =
      typeof navigator !== 'undefined' &&
      typeof navigator.canShare === 'function' &&
      typeof File !== 'undefined' &&
      navigator.canShare({
        files: [new File([], 'orcamento.pdf', { type: 'application/pdf' })],
      });

    if (canShareFiles) {
      try {
        const pdfFile = await generateQuotePdfFile(quote, customLogoDataUrl);
        await navigator.share({
          title: `Orçamento #${quote.number} - FluireStore`,
          text: buildQuoteWhatsAppMessage(quote),
          files: [pdfFile],
        });

        const becameSent = quote.status === 'pendente';
        if (becameSent) {
          void handleQuickStatusChange(quote.id, 'enviado');
        }
        showNotice(
          `Orçamento #${quote.number} compartilhado com PDF.${becameSent ? ' Status atualizado para Enviado.' : ''}`,
        );
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return;
        }
        setErrorBanner('Não foi possível compartilhar o PDF diretamente neste dispositivo.');
      } finally {
        setIsSendingWhatsApp(false);
      }
      return;
    }

    const popup = window.open('', '_blank');
    try {
      await downloadQuotePdf(quote, customLogoDataUrl);
      const url = buildQuoteWhatsAppUrl(quote);
      openWhatsAppUrl(url, popup);

      const becameSent = quote.status === 'pendente';
      if (becameSent) {
        void handleQuickStatusChange(quote.id, 'enviado');
      }
      showNotice(
        `PDF do orçamento #${quote.number} baixado e WhatsApp aberto! Basta anexar o arquivo na conversa.${becameSent ? ' Status atualizado para Enviado.' : ''}`,
        url,
      );
    } catch {
      if (popup && !popup.closed) popup.close();
      setErrorBanner('Não foi possível gerar o PDF para envio no WhatsApp.');
    } finally {
      setIsSendingWhatsApp(false);
    }
  };

  const handleNewQuote = async () => {
    setErrorBanner(null);
    setFeedback(null);
    setLastWhatsAppLink(null);
    setIsReserving(true);
    try {
      const nextQuote = createEmptyQuote(quotes);
      const reserved = await onReserveNumber();
      if (reserved) {
        nextQuote.number = reserved;
      }
      setDraft(nextQuote);
      setView('edit');
    } finally {
      setIsReserving(false);
    }
  };

  const handleEditQuote = (quote: Quote) => {
    setErrorBanner(null);
    setDraft({
      ...quote,
      items: quote.items.map((item) => ({ ...item })),
    });
    setFeedback(null);
    setLastWhatsAppLink(null);
    setView('edit');
  };

  const handleOpenPreview = (quoteId: string) => {
    setErrorBanner(null);
    setPreviewQuoteId(quoteId);
    setFeedback(null);
    setLastWhatsAppLink(null);
    setView('preview');
  };

  const handleQuickStatusChange = async (quoteId: string, nextStatus: QuoteStatus) => {
    const target = quotes.find((q) => q.id === quoteId);
    if (!target) return;
    const updated: Quote = {
      ...target,
      status: nextStatus,
      updatedAt: new Date().toISOString(),
    };
    const res = await onSaveQuote(updated, true);
    if (!res.ok) {
      setErrorBanner(res.error);
    }
  };

  const handleDuplicate = async (quote: Quote) => {
    setErrorBanner(null);
    setIsReserving(true);
    try {
      const copy = duplicateQuote(quote, quotes);
      const reserved = await onReserveNumber();
      if (reserved) {
        copy.number = reserved;
      }
      const res = await onSaveQuote(copy, false);
      if (!res.ok) {
        setErrorBanner(res.error);
        return;
      }
      showNotice(`Orçamento #${quote.number} duplicado como #${res.quote.number}.`);
    } finally {
      setIsReserving(false);
    }
  };

  const handleDelete = async (quote: Quote) => {
    const confirmed = window.confirm(
      `Deseja excluir o orçamento #${quote.number} (${quote.clientName || 'sem cliente'})?`,
    );
    if (!confirmed) return;
    await onDeleteQuote(quote.id);
    if (previewQuoteId === quote.id) {
      setPreviewQuoteId(null);
      setView('list');
    }
    showNotice(`Orçamento #${quote.number} excluído (numeração preservada para não repetir).`);
  };

  const persistDraft = async (openPreviewAfter: boolean) => {
    if (!draft) return;
    setErrorBanner(null);
    setIsSaving(true);
    try {
      const exists = quotes.some((q) => q.id === draft.id);
      const updated: Quote = {
        ...draft,
        number: draft.number.trim(),
        updatedAt: new Date().toISOString(),
      };
      const res = await onSaveQuote(updated, exists);
      if (!res.ok) {
        setErrorBanner(res.error);
        return;
      }
      setDraft(res.quote);

      if (openPreviewAfter) {
        setPreviewQuoteId(res.quote.id);
        setView('preview');
        showNotice(`Orçamento #${res.quote.number} salvo e pronto para impressão ou PDF.`);
      } else {
        setView('list');
        showNotice(`Orçamento #${res.quote.number} salvo.`);
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleReserveNewNumberForDraft = async () => {
    if (!draft) return;
    setErrorBanner(null);
    setIsReserving(true);
    try {
      const reserved = await onReserveNumber();
      if (reserved) {
        setDraft((prev) => (prev ? { ...prev, number: reserved } : prev));
        showNotice(`Novo número único reservado: #${reserved}.`);
      } else {
        setErrorBanner('Servidor de numeração indisponível no momento.');
      }
    } finally {
      setIsReserving(false);
    }
  };

  const handleLogoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showNotice('Selecione um arquivo de imagem (PNG, JPG ou WebP) para o logo.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onChangeCustomLogo(reader.result);
        showNotice('Logo personalizado da FluireStore aplicado aos orçamentos.');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleDownloadPdf = async (quote: Quote) => {
    setIsExporting(true);
    try {
      await downloadQuotePdf(quote, customLogoDataUrl);
      showNotice(`PDF do orçamento #${quote.number} baixado com sucesso.`);
    } catch {
      showNotice('Não foi possível gerar o PDF do orçamento.');
    } finally {
      setIsExporting(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  // Hidden custom logo file input shared across views
  const logoInput = (
    <input
      ref={logoInputRef}
      type="file"
      accept="image/png,image/jpeg,image/webp"
      className="hidden"
      onChange={handleLogoFileChange}
    />
  );

  const acceptModal = acceptingQuote ? (() => {
    const modalTotal = calculateQuoteTotals(acceptingQuote).total;
    const parsedDown = parseFloat(acceptDownPayment.replace(',', '.'));
    const validDown = Number.isFinite(parsedDown) ? roundMoney(parsedDown) : 0;
    const remainingPreview = roundMoney(Math.max(0, modalTotal - validDown));
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="accept-quote-title"
        className="fixed inset-0 z-50 flex items-center justify-center bg-[#3a2e2b]/45 p-4 backdrop-blur-[2px]"
      >
        <form
          onSubmit={(e) => void handleConfirmAccept(e)}
          className="w-full max-w-md rounded-3xl border border-[#ebe0d7] bg-white p-6 shadow-xl"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3
                id="accept-quote-title"
                className="font-display text-2xl font-bold text-[#3a2e2b]"
              >
                Aceitar e faturar #{acceptingQuote.number}
              </h3>
              <p className="mt-0.5 text-xs text-[#7c6660]">
                {acceptingQuote.clientName.trim() || 'Cliente não informado'} · Total:{' '}
                <strong className="text-[#b86b77]">{formatCurrencyBRL(modalTotal)}</strong>
              </p>
            </div>
            <button
              type="button"
              onClick={() => setAcceptingQuote(null)}
              className="rounded-xl p-1.5 text-[#8f756d] transition hover:bg-[#faf7f4]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {modalTotal <= 0 && (
            <div className="mt-3 rounded-xl border border-[#edd1a4] bg-[#fdf5e8] px-3 py-2 text-xs text-[#9c6621]">
              Este orçamento está com valor total R$ 0,00. Edite os itens antes de faturar, se preferir.
            </div>
          )}

          {acceptError && (
            <div className="mt-3 rounded-xl border border-[#ebd0c7] bg-[#fdf3f0] px-3 py-2 text-xs text-[#94473e]">
              {acceptError}
            </div>
          )}

          <div className="mt-4 space-y-3">
            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label className="text-xs font-semibold text-[#5a4540]">
                  Valor de entrada p/ produção (R$)
                </label>
                {modalTotal > 0 && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        setAcceptDownPayment(roundMoney(modalTotal * 0.5).toFixed(2))
                      }
                      className="rounded-lg border border-[#e4d7ce] bg-[#fcfaf8] px-2 py-0.5 text-[10px] font-semibold text-[#6c554f] hover:bg-[#f4ece6]"
                    >
                      50%
                    </button>
                    <button
                      type="button"
                      onClick={() => setAcceptDownPayment(roundMoney(modalTotal).toFixed(2))}
                      className="rounded-lg border border-[#e4d7ce] bg-[#fcfaf8] px-2 py-0.5 text-[10px] font-semibold text-[#6c554f] hover:bg-[#f4ece6]"
                    >
                      100%
                    </button>
                  </div>
                )}
              </div>
              <input
                type="number"
                min="0.01"
                step="0.01"
                value={acceptDownPayment}
                onChange={(e) => setAcceptDownPayment(e.target.value)}
                placeholder="0,00"
                className="w-full rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] px-3 py-2 text-sm font-bold tabular-nums outline-none focus:border-[#7e9a8b] focus:bg-white"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5 rounded-2xl border border-[#ebe0d7] bg-[#fcfaf8] p-3">
              <div>
                <span className="block text-[10px] font-semibold uppercase text-[#3d6b52]">
                  Vai para Recebidos
                </span>
                <span className="text-sm font-bold tabular-nums text-[#3d6b52]">
                  {formatCurrencyBRL(validDown)}
                </span>
              </div>
              <div>
                <span className="block text-[10px] font-semibold uppercase text-[#3f6b84]">
                  Contas a Receber
                </span>
                <span className="text-sm font-bold tabular-nums text-[#3f6b84]">
                  {formatCurrencyBRL(remainingPreview)}
                </span>
              </div>
              <p className="col-span-2 text-[10px] text-[#7c6660]">
                Um novo <strong>Pedido em produção</strong> será criado automaticamente no menu Pedidos.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5a4540]">
                  Forma da entrada
                </label>
                <select
                  value={acceptPaymentMethod}
                  onChange={(e) => setAcceptPaymentMethod(e.target.value)}
                  className="w-full rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] px-3 py-2 text-xs outline-none focus:border-[#7e9a8b] focus:bg-white"
                >
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5a4540]">
                  Data da entrada
                </label>
                <input
                  type="date"
                  value={acceptPaymentDate}
                  onChange={(e) => setAcceptPaymentDate(e.target.value)}
                  className="w-full rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] px-3 py-2 text-xs outline-none focus:border-[#7e9a8b] focus:bg-white"
                  required
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#5a4540]">
                Previsão de entrega / vencimento do saldo
              </label>
              <input
                type="date"
                value={acceptDueDate}
                onChange={(e) => setAcceptDueDate(e.target.value)}
                className="w-full rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] px-3 py-2 text-xs outline-none focus:border-[#7e9a8b] focus:bg-white"
                required
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#5a4540]">
                Observações do pedido (opcional)
              </label>
              <input
                type="text"
                value={acceptNotes}
                onChange={(e) => setAcceptNotes(e.target.value)}
                placeholder="Ex.: Aguardar envio das fotos"
                className="w-full rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] px-3 py-2 text-xs outline-none focus:border-[#7e9a8b] focus:bg-white"
              />
            </div>
          </div>

          <div className="mt-5 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setAcceptingQuote(null)}
              className="rounded-xl border border-[#e4d7ce] bg-white px-4 py-2 text-xs font-semibold text-[#5a4540] transition hover:bg-[#faf7f4]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isAccepting}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#b86b77] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#a35a66] disabled:opacity-60"
            >
              <CheckCircle2 className="h-4 w-4" />
              {isAccepting ? 'Gerando pedido...' : 'Confirmar aceite e entrada'}
            </button>
          </div>
        </form>
      </div>
    );
  })() : null;

  // ============== VIEW: PREVIEW / PRINT / PDF ==============
  if (view === 'preview' && activePreviewQuote) {
    const statusMeta = QUOTE_STATUS_META[activePreviewQuote.status];
    const linkedOrder = orderByQuoteId.get(activePreviewQuote.id) ?? null;
    return (
      <div className="space-y-5">
        {logoInput}
        {acceptModal}

        {feedback && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#d2e2d8] bg-[#f2f8f4] px-4 py-2.5 text-xs font-medium text-[#3d644f]">
            <span>{feedback}</span>
            <div className="flex items-center gap-3">
              {lastCreatedOrderNumber && (
                <button
                  type="button"
                  onClick={onNavigateToOrders}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#c9dfd2] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#3d6b52] transition hover:bg-[#e7f3ec]"
                >
                  <Package className="h-3.5 w-3.5" />
                  Ver pedido #{lastCreatedOrderNumber}
                </button>
              )}
              {lastWhatsAppLink && (
                <a
                  href={lastWhatsAppLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-[#bfe4ce] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#1f7543] transition hover:bg-[#e8f6ee]"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  Abrir WhatsApp novamente
                </a>
              )}
              <button
                type="button"
                onClick={() => {
                  setFeedback(null);
                  setLastWhatsAppLink(null);
                  setLastCreatedOrderNumber(null);
                }}
                className="text-[11px] underline opacity-80 hover:opacity-100"
              >
                Fechar
              </button>
            </div>
          </div>
        )}

        <div className="flex flex-col gap-3 rounded-2xl border border-[#ebe0d7] bg-white p-4 shadow-xs lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setLastWhatsAppLink(null);
                setView('list');
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] px-3 py-2 text-xs font-semibold text-[#5a4540] transition hover:bg-[#f4ece6]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Voltar
            </button>
            <button
              type="button"
              onClick={() => handleEditQuote(activePreviewQuote)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#e4d7ce] bg-white px-3 py-2 text-xs font-semibold text-[#5a4540] transition hover:bg-[#f4ece6]"
            >
              <Pencil className="h-3.5 w-3.5 text-[#b86b77]" />
              Editar
            </button>
            <select
              aria-label="Status do orçamento"
              value={activePreviewQuote.status}
              onChange={(e) =>
                handleQuickStatusChange(
                  activePreviewQuote.id,
                  e.target.value as QuoteStatus,
                )
              }
              className={`rounded-xl border px-3 py-2 text-xs font-semibold outline-none ${statusMeta.bgClass} ${statusMeta.textClass} ${statusMeta.borderClass}`}
            >
              {QUOTE_STATUS_ORDER.map((st) => (
                <option key={st} value={st}>
                  Status: {QUOTE_STATUS_META[st].label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => logoInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] px-3 py-2 text-xs font-medium text-[#6c554f] transition hover:bg-[#f4ece6]"
            >
              <ImageUp className="h-3.5 w-3.5" />
              {customLogoDataUrl ? 'Trocar logo' : 'Enviar logo'}
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#d9cac0] bg-white px-4 py-2 text-xs font-semibold text-[#443430] transition hover:bg-[#f7f1ec]"
            >
              <Printer className="h-4 w-4 text-[#7e9a8b]" />
              Imprimir A4
            </button>
            <button
              type="button"
              onClick={() => void handleDownloadPdf(activePreviewQuote)}
              disabled={isExporting}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#7e9a8b] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#6d8879] disabled:opacity-60"
            >
              <Download className="h-4 w-4" />
              {isExporting ? 'Gerando PDF...' : 'Baixar PDF A4'}
            </button>
            <button
              type="button"
              onClick={() => void handleSendWhatsAppWithPdf(activePreviewQuote)}
              disabled={isSendingWhatsApp}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#bfe4ce] bg-[#eef9f2] px-3.5 py-2 text-xs font-semibold text-[#1f7543] transition hover:bg-[#e1f4e8] disabled:opacity-60"
            >
              <Share2 className="h-3.5 w-3.5" />
              {isSendingWhatsApp ? 'Preparando...' : 'PDF + WhatsApp'}
            </button>
            <button
              type="button"
              onClick={() => handleSendQuoteWhatsApp(activePreviewQuote)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#259b56] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#1f8449]"
            >
              <MessageCircle className="h-4 w-4" />
              Enviar no WhatsApp
            </button>
            {linkedOrder ? (
              <button
                type="button"
                onClick={onNavigateToOrders}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#c9dfd2] bg-[#f1f7f3] px-3.5 py-2 text-xs font-semibold text-[#3d6b52] transition hover:bg-[#e3f0e8]"
              >
                <Package className="h-3.5 w-3.5" />
                Pedido #{linkedOrder.orderNumber}
              </button>
            ) : (
              activePreviewQuote.status !== 'recusado' && (
                <button
                  type="button"
                  onClick={() => openAcceptModal(activePreviewQuote)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#b86b77] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#a35a66]"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Aceitar e faturar
                </button>
              )
            )}
          </div>
        </div>

        <QuoteDocument
          quote={activePreviewQuote}
          customLogoDataUrl={customLogoDataUrl}
          mode="preview"
        />
      </div>
    );
  }

  // ============== VIEW: CREATE / EDIT FORM ==============
  if (view === 'edit' && draft) {
    const totals = calculateQuoteTotals(draft);

    const updateDraftField = <K extends keyof Quote>(key: K, value: Quote[K]) => {
      setDraft((prev) => (prev ? { ...prev, [key]: value } : prev));
    };

    const updateItem = (
      itemId: string,
      patch: Partial<{ description: string; quantity: number; unitPrice: number }>,
    ) => {
      setDraft((prev) =>
        prev
          ? {
              ...prev,
              items: prev.items.map((it) =>
                it.id === itemId ? { ...it, ...patch } : it,
              ),
            }
          : prev,
      );
    };

    const addItem = (description = '') => {
      setDraft((prev) =>
        prev
          ? {
              ...prev,
              items: [
                ...prev.items,
                createEmptyQuoteItem({ description, quantity: 1, unitPrice: 0 }),
              ],
            }
          : prev,
      );
    };

    const removeItem = (itemId: string) => {
      setDraft((prev) =>
        prev
          ? {
              ...prev,
              items: prev.items.filter((it) => it.id !== itemId),
            }
          : prev,
      );
    };

    return (
        <form
        onSubmit={(e) => {
          e.preventDefault();
          void persistDraft(true);
        }}
        className="space-y-5"
      >
        {logoInput}

        {errorBanner && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#ebd0c7] bg-[#fdf3f0] px-4 py-3 text-xs font-medium text-[#94473e]"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{errorBanner}</span>
            </div>
            <button
              type="button"
              onClick={() => void handleReserveNewNumberForDraft()}
              disabled={isReserving}
              className="rounded-lg border border-[#dfb4a6] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#94473e] transition hover:bg-[#faf0ed] disabled:opacity-50"
            >
              {isReserving ? 'Gerando...' : 'Gerar próximo número único'}
            </button>
          </div>
        )}

        <div className="flex flex-col gap-3 rounded-2xl border border-[#ebe0d7] bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setView('list')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] px-3 py-2 text-xs font-semibold text-[#5a4540] transition hover:bg-[#f4ece6]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Voltar
            </button>
            <div>
              <h2 className="text-sm font-bold text-[#3a2e2b]">
                {quotes.some((q) => q.id === draft.id)
                  ? `Editar orçamento #${draft.number}`
                  : `Novo orçamento #${draft.number}`}
              </h2>
              <p className="text-[11px] text-[#7c6660]">
                Preencha os dados para gerar o arquivo A4 personalizado da FluireStore
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isSaving}
              onClick={() => void persistDraft(false)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#d9cac0] bg-white px-4 py-2 text-xs font-semibold text-[#443430] transition hover:bg-[#f7f1ec] disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              {isSaving ? 'Salvando...' : 'Salvar rascunho'}
            </button>
            <button
              type="button"
              disabled={isSaving || isSendingWhatsApp}
              onClick={() => void handleSaveAndSendWhatsApp()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#259b56] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#1f8449] disabled:opacity-50"
            >
              <MessageCircle className="h-4 w-4" />
              {isSendingWhatsApp ? 'Abrindo...' : 'Salvar e WhatsApp'}
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#b86b77] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#a35a66] disabled:opacity-50"
            >
              <Printer className="h-4 w-4" />
              {isSaving ? 'Salvando...' : 'Salvar e gerar A4 / PDF'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="space-y-5">
            {/* Quote metadata & client */}
            <section className="rounded-2xl border border-[#ebe0d7] bg-white p-5 shadow-xs">
              <h3 className="text-sm font-semibold text-[#3a2e2b]">
                Identificação e cliente
              </h3>
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-4">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#5a4540]">
                    Nº do orçamento
                  </label>
                  <input
                    type="text"
                    value={draft.number}
                    onChange={(e) => updateDraftField('number', e.target.value)}
                    className="w-full rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] px-3 py-2 text-sm outline-none focus:border-[#b86b77] focus:bg-white"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#5a4540]">
                    Status
                  </label>
                  <select
                    value={draft.status}
                    onChange={(e) =>
                      updateDraftField('status', e.target.value as QuoteStatus)
                    }
                    className="w-full rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] px-3 py-2 text-sm outline-none focus:border-[#b86b77] focus:bg-white"
                  >
                    {QUOTE_STATUS_ORDER.map((st) => (
                      <option key={st} value={st}>
                        {QUOTE_STATUS_META[st].label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#5a4540]">
                    Emissão
                  </label>
                  <input
                    type="date"
                    value={draft.createdAt}
                    onChange={(e) => updateDraftField('createdAt', e.target.value)}
                    className="w-full rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] px-3 py-2 text-sm outline-none focus:border-[#b86b77] focus:bg-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#5a4540]">
                    Válido até
                  </label>
                  <input
                    type="date"
                    value={draft.validUntil}
                    onChange={(e) => updateDraftField('validUntil', e.target.value)}
                    className="w-full rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] px-3 py-2 text-sm outline-none focus:border-[#b86b77] focus:bg-white"
                  />
                </div>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                {clients.some((c) => c.active) && (
                  <div className="sm:col-span-3">
                    <label className="mb-1 block text-xs font-medium text-[#7e9a8b]">
                      Preencher cliente cadastrado (opcional)
                    </label>
                    <select
                      defaultValue=""
                      onChange={(e) => {
                        const selected = clients.find((c) => c.id === e.target.value);
                        if (selected) {
                          updateDraftField('clientName', selected.name);
                          updateDraftField('clientPhone', selected.phone);
                          updateDraftField('clientEmail', selected.email);
                        }
                        e.target.value = '';
                      }}
                      className="w-full rounded-xl border border-[#c9dfd2] bg-[#f5faf7] px-3 py-2 text-xs font-medium text-[#3d6b52] outline-none focus:border-[#7e9a8b]"
                    >
                      <option value="">Selecionar cliente da agenda...</option>
                      {clients
                        .filter((c) => c.active)
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                            {c.phone ? ` · ${c.phone}` : ''}
                          </option>
                        ))}
                    </select>
                  </div>
                )}
                <div className="sm:col-span-3">
                  <label className="mb-1 block text-xs font-medium text-[#5a4540]">
                    Nome do cliente
                  </label>
                  <input
                    type="text"
                    value={draft.clientName}
                    onChange={(e) => updateDraftField('clientName', e.target.value)}
                    placeholder="Ex.: Maria Clara Silva"
                    className="w-full rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] px-3 py-2 text-sm outline-none focus:border-[#b86b77] focus:bg-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#5a4540]">
                    Telefone / WhatsApp
                  </label>
                  <input
                    type="text"
                    value={draft.clientPhone}
                    onChange={(e) => updateDraftField('clientPhone', e.target.value)}
                    placeholder="(00) 00000-0000"
                    className="w-full rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] px-3 py-2 text-sm outline-none focus:border-[#b86b77] focus:bg-white"
                  />
                  <p
                    className={`mt-1 text-[10px] ${
                      normalizeWhatsAppPhone(draft.clientPhone)
                        ? 'text-[#2b7a4b]'
                        : 'text-[#8f756d]'
                    }`}
                  >
                    {normalizeWhatsAppPhone(draft.clientPhone)
                      ? 'Abre direto na conversa do cliente'
                      : 'Informe DDD + número para abrir direto no WhatsApp do cliente'}
                  </p>
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-[#5a4540]">
                    E-mail (opcional)
                  </label>
                  <input
                    type="email"
                    value={draft.clientEmail}
                    onChange={(e) => updateDraftField('clientEmail', e.target.value)}
                    placeholder="cliente@exemplo.com"
                    className="w-full rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] px-3 py-2 text-sm outline-none focus:border-[#b86b77] focus:bg-white"
                  />
                </div>
              </div>
            </section>

            {/* Items */}
            <section className="rounded-2xl border border-[#ebe0d7] bg-white p-5 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-[#3a2e2b]">
                  Itens e serviços
                </h3>
                <div className="flex flex-wrap items-center gap-2">
                  {products.some((p) => p.active) && (
                    <select
                      defaultValue=""
                      aria-label="Adicionar produto ou serviço cadastrado"
                      onChange={(e) => {
                        const selected = products.find((p) => p.id === e.target.value);
                        if (selected) {
                          setDraft((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  items: [
                                    ...prev.items,
                                    createEmptyQuoteItem({
                                      description: selected.name,
                                      quantity: 1,
                                      unitPrice: selected.unitPrice,
                                    }),
                                  ],
                                }
                              : prev,
                          );
                        }
                        e.target.value = '';
                      }}
                      className="max-w-[230px] rounded-xl border border-[#c9dfd2] bg-[#f5faf7] px-2.5 py-1.5 text-xs font-semibold text-[#3d6b52] outline-none focus:border-[#7e9a8b]"
                    >
                      <option value="">+ Adicionar do catálogo...</option>
                      {products
                        .filter((p) => p.active)
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} — {formatCurrencyBRL(p.unitPrice)}
                          </option>
                        ))}
                    </select>
                  )}
                  <button
                    type="button"
                    onClick={() => addItem('Kit Foto-Ímã Personalizado (12 unidades)')}
                    className="inline-flex items-center gap-1 rounded-xl border border-[#e8cfc9] bg-[#fbf0ee] px-2.5 py-1.5 text-xs font-semibold text-[#a55966] transition hover:bg-[#f6e3df]"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    + Kit Foto-Ímã
                  </button>
                  <button
                    type="button"
                    onClick={() => addItem('')}
                    className="inline-flex items-center gap-1 rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] px-2.5 py-1.5 text-xs font-semibold text-[#5a4540] transition hover:bg-[#f4ece6]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Adicionar item
                  </button>
                </div>
              </div>

              <div className="mt-4 space-y-3">
                {draft.items.map((item, idx) => (
                  <div
                    key={item.id}
                    className="grid grid-cols-1 gap-2 rounded-xl border border-[#f2e9e2] bg-[#fcfaf8] p-3 sm:grid-cols-[minmax(0,1fr)_82px_118px_100px_36px] sm:items-end"
                  >
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-[#7c6660]">
                        Descrição #{idx + 1}
                      </label>
                      <input
                        type="text"
                        value={item.description}
                        onChange={(e) =>
                          updateItem(item.id, { description: e.target.value })
                        }
                        placeholder="Descreva o produto ou serviço"
                        className="w-full rounded-lg border border-[#e4d7ce] bg-white px-2.5 py-1.5 text-sm outline-none focus:border-[#b86b77]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-[#7c6660]">
                        Qtd.
                      </label>
                      <input
                        type="number"
                        min={1}
                        step={1}
                        value={item.quantity}
                        onChange={(e) =>
                          updateItem(item.id, {
                            quantity: Math.max(0, parseInt(e.target.value, 10) || 0),
                          })
                        }
                        className="w-full rounded-lg border border-[#e4d7ce] bg-white px-2.5 py-1.5 text-sm tabular-nums outline-none focus:border-[#b86b77]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-[#7c6660]">
                        Valor unit. (R$)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step={0.01}
                        value={item.unitPrice}
                        onChange={(e) =>
                          updateItem(item.id, {
                            unitPrice: Math.max(0, parseFloat(e.target.value) || 0),
                          })
                        }
                        className="w-full rounded-lg border border-[#e4d7ce] bg-white px-2.5 py-1.5 text-sm tabular-nums outline-none focus:border-[#b86b77]"
                      />
                    </div>
                    <div className="sm:pb-1.5 sm:text-right">
                      <span className="block text-[10px] text-[#8f756d] sm:hidden">
                        Subtotal
                      </span>
                      <span className="text-sm font-semibold tabular-nums text-[#3a2e2b]">
                        {formatCurrencyBRL(calculateItemSubtotal(item))}
                      </span>
                    </div>
                    <button
                      type="button"
                      aria-label={`Remover item ${idx + 1}`}
                      onClick={() => removeItem(item.id)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#edd5d3] bg-[#fdf4f3] text-[#a54b47] transition hover:bg-[#fae6e4]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}

                {draft.items.length === 0 && (
                  <p className="rounded-xl border border-dashed border-[#e4d7ce] bg-[#fcfaf8] py-5 text-center text-xs text-[#8f756d]">
                    Nenhum item adicionado. Clique em “Adicionar item” acima.
                  </p>
                )}
              </div>
            </section>

            {/* Conditions & notes */}
            <section className="rounded-2xl border border-[#ebe0d7] bg-white p-5 shadow-xs">
              <h3 className="text-sm font-semibold text-[#3a2e2b]">
                Condições e observações
              </h3>
              <div className="mt-4 space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#5a4540]">
                    Prazo de produção / entrega
                  </label>
                  <input
                    type="text"
                    value={draft.deliveryTime}
                    onChange={(e) => updateDraftField('deliveryTime', e.target.value)}
                    className="w-full rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] px-3 py-2 text-sm outline-none focus:border-[#b86b77] focus:bg-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#5a4540]">
                    Condições de pagamento
                  </label>
                  <input
                    type="text"
                    value={draft.paymentTerms}
                    onChange={(e) => updateDraftField('paymentTerms', e.target.value)}
                    className="w-full rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] px-3 py-2 text-sm outline-none focus:border-[#b86b77] focus:bg-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#5a4540]">
                    Observações adicionais
                  </label>
                  <textarea
                    rows={3}
                    value={draft.notes}
                    onChange={(e) => updateDraftField('notes', e.target.value)}
                    className="w-full rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] px-3 py-2 text-sm outline-none focus:border-[#b86b77] focus:bg-white"
                  />
                </div>
              </div>
            </section>
          </div>

          {/* Right summary sidebar */}
          <aside className="space-y-4">
            <section className="rounded-2xl border border-[#ebe0d7] bg-white p-5 shadow-xs">
              <h3 className="text-sm font-semibold text-[#3a2e2b]">
                Resumo financeiro
              </h3>

              <div className="mt-4 space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#5a4540]">
                    Desconto (R$)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={0.01}
                    value={draft.discount}
                    onChange={(e) =>
                      updateDraftField(
                        'discount',
                        Math.max(0, parseFloat(e.target.value) || 0),
                      )
                    }
                    className="w-full rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] px-3 py-2 text-sm tabular-nums outline-none focus:border-[#b86b77] focus:bg-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#5a4540]">
                    Frete / Entrega (R$)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={0.01}
                    value={draft.shipping}
                    onChange={(e) =>
                      updateDraftField(
                        'shipping',
                        Math.max(0, parseFloat(e.target.value) || 0),
                      )
                    }
                    className="w-full rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] px-3 py-2 text-sm tabular-nums outline-none focus:border-[#b86b77] focus:bg-white"
                  />
                </div>

                <div className="space-y-1.5 border-t border-[#f2e9e2] pt-3 text-xs">
                  <div className="flex justify-between">
                    <span className="text-[#7c6660]">Subtotal</span>
                    <span className="font-medium tabular-nums">
                      {formatCurrencyBRL(totals.subtotal)}
                    </span>
                  </div>
                  {totals.discount > 0 && (
                    <div className="flex justify-between text-[#5e7a6b]">
                      <span>Desconto</span>
                      <span className="font-medium tabular-nums">
                        - {formatCurrencyBRL(totals.discount)}
                      </span>
                    </div>
                  )}
                  {totals.shipping > 0 && (
                    <div className="flex justify-between">
                      <span className="text-[#7c6660]">Frete / Entrega</span>
                      <span className="font-medium tabular-nums">
                        {formatCurrencyBRL(totals.shipping)}
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between rounded-xl bg-[#fbf0ee] px-3.5 py-3">
                  <span className="text-xs font-bold uppercase text-[#3a2e2b]">
                    Total
                  </span>
                  <span className="text-lg font-bold tabular-nums text-[#b86b77]">
                    {formatCurrencyBRL(totals.total)}
                  </span>
                </div>

                <button
                  type="submit"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#b86b77] px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#a35a66]"
                >
                  <Printer className="h-4 w-4" />
                  Salvar e visualizar A4 / PDF
                </button>
                <button
                  type="button"
                  disabled={isSaving || isSendingWhatsApp}
                  onClick={() => void handleSaveAndSendWhatsApp()}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#259b56] px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#1f8449] disabled:opacity-50"
                >
                  <MessageCircle className="h-4 w-4" />
                  {isSendingWhatsApp ? 'Abrindo WhatsApp...' : 'Salvar e enviar no WhatsApp'}
                </button>
              </div>
            </section>

            <section className="rounded-2xl border border-[#ebe0d7] bg-[#fcf8f5] p-4 text-[11px] leading-relaxed text-[#7c6660]">
              <p className="font-semibold text-[#5a4540]">Logo personalizado</p>
              <p className="mt-1">
                O logo oficial da Fluire já é usado por padrão. Se preferir, envie
                outro arquivo (PNG/JPG/WebP) para sair no A4 e no PDF.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => logoInputRef.current?.click()}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#e4d7ce] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#5a4540] transition hover:bg-[#f4ece6]"
                >
                  <ImageUp className="h-3.5 w-3.5 text-[#b86b77]" />
                  {customLogoDataUrl ? 'Trocar logo' : 'Enviar logo'}
                </button>
                {customLogoDataUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      onChangeCustomLogo(null);
                      showNotice('Logo padrão da FluireStore restaurado.');
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#e4d7ce] bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#7c6660] transition hover:bg-[#f4ece6]"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Usar padrão
                  </button>
                )}
              </div>
            </section>
          </aside>
        </div>
      </form>
    );
  }

  // ============== VIEW: LIST ==============
  return (
    <div className="space-y-5">
      {logoInput}
      {acceptModal}

      {feedback && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#d2e2d8] bg-[#f2f8f4] px-4 py-2.5 text-xs font-medium text-[#3d644f]">
          <span>{feedback}</span>
          <div className="flex items-center gap-3">
            {lastCreatedOrderNumber && (
              <button
                type="button"
                onClick={onNavigateToOrders}
                className="inline-flex items-center gap-1 rounded-lg border border-[#c9dfd2] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#3d6b52] transition hover:bg-[#e7f3ec]"
              >
                <Package className="h-3.5 w-3.5" />
                Ver pedido #{lastCreatedOrderNumber}
              </button>
            )}
            {lastWhatsAppLink && (
              <a
                href={lastWhatsAppLink}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-[#bfe4ce] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#1f7543] transition hover:bg-[#e8f6ee]"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                Abrir WhatsApp novamente
              </a>
            )}
            <button
              type="button"
              onClick={() => {
                setFeedback(null);
                setLastWhatsAppLink(null);
                setLastCreatedOrderNumber(null);
              }}
              className="text-[11px] underline opacity-80 hover:opacity-100"
            >
              Fechar
            </button>
          </div>
        </div>
      )}

      {errorBanner && (
        <div
          role="alert"
          className="flex items-center justify-between gap-2 rounded-2xl border border-[#ebd0c7] bg-[#fdf3f0] px-4 py-2.5 text-xs font-medium text-[#94473e]"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{errorBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorBanner(null)}
            className="text-[11px] underline opacity-80 hover:opacity-100"
          >
            Fechar
          </button>
        </div>
      )}

      {/* Top toolbar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[#ebe0d7] bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-2xl font-bold text-[#3a2e2b]">
              Orçamentos FluireStore
            </h2>
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${
                storageMode === 'postgres'
                  ? 'border-[#c9dfd2] bg-[#f1f7f3] text-[#3d6b52]'
                  : storageMode === 'sqlite'
                    ? 'border-[#c8dbe7] bg-[#eef4f8] text-[#3f6b84]'
                    : 'border-[#edd1a4] bg-[#fdf5e8] text-[#9c6621]'
              }`}
              title={
                storageMode === 'postgres'
                  ? 'Banco PostgreSQL na nuvem — dados e numeração compartilhados entre dispositivos'
                  : storageMode === 'sqlite'
                    ? 'Banco SQLite no servidor — dados e numeração compartilhados na rede'
                    : 'Servidor indisponível — usando armazenamento local deste navegador'
              }
            >
              {storageMode === 'postgres' ? (
                <>
                  <Cloud className="h-3 w-3" />
                  PostgreSQL
                </>
              ) : storageMode === 'sqlite' ? (
                <>
                  <HardDrive className="h-3 w-3" />
                  SQLite
                </>
              ) : (
                <>
                  <WifiOff className="h-3 w-3" />
                  Modo local
                </>
              )}
            </span>
          </div>
          <p className="text-xs text-[#7c6660]">
            Crie, acompanhe pendentes e gere folhas A4 personalizadas com numeração única (YYYY-NNN)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isSyncing}
            onClick={() => void onRefreshQuotes()}
            title="Buscar orçamentos mais recentes de outros dispositivos"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] px-3 py-2.5 text-xs font-semibold text-[#5a4540] transition hover:bg-[#f4ece6] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-[#7e9a8b] ${isSyncing ? 'animate-spin' : ''}`} />
            Atualizar
          </button>
          <button
            type="button"
            onClick={() => logoInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] px-3 py-2.5 text-xs font-semibold text-[#5a4540] transition hover:bg-[#f4ece6]"
          >
            <ImageUp className="h-4 w-4 text-[#7e9a8b]" />
            {customLogoDataUrl ? 'Trocar logo' : 'Logo da Fluire'}
          </button>
          <button
            type="button"
            disabled={isReserving}
            onClick={() => void handleNewQuote()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#b86b77] px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#a35a66] disabled:opacity-60"
          >
            <FilePlus2 className="h-4 w-4" />
            {isReserving ? 'Reservando nº...' : 'Novo orçamento'}
          </button>
        </div>
      </div>

      {/* Filters & search */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setStatusFilter('todos')}
            className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
              statusFilter === 'todos'
                ? 'bg-[#3a2e2b] text-white'
                : 'border border-[#e6dad0] bg-white text-[#6c554f] hover:bg-[#f5eee8]'
            }`}
          >
            Todos ({statusCounts.todos})
          </button>
          {QUOTE_STATUS_ORDER.map((st) => {
            const meta = QUOTE_STATUS_META[st];
            const active = statusFilter === st;
            return (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? `${meta.bgClass} ${meta.textClass} ${meta.borderClass} ring-1 ring-current/30`
                    : 'border-[#e6dad0] bg-white text-[#6c554f] hover:bg-[#f5eee8]'
                }`}
              >
                {meta.pluralLabel} ({statusCounts[st]})
              </button>
            );
          })}
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#a08881]" />
          <input
            type="search"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar por cliente ou nº..."
            className="w-full rounded-xl border border-[#e4d7ce] bg-white py-2 pl-9 pr-3 text-xs text-[#3a2e2b] outline-none transition focus:border-[#b86b77]"
          />
        </div>
      </div>

      {/* Quote list */}
      {filteredQuotes.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#dfd2c8] bg-white px-6 py-12 text-center">
          <p className="font-display text-2xl font-bold text-[#5a4540]">
            {quotes.length === 0
              ? 'Nenhum orçamento criado ainda'
              : 'Nenhum orçamento encontrado neste filtro'}
          </p>
          <p className="mt-1 text-xs text-[#8f756d]">
            {quotes.length === 0
              ? 'Clique em “Novo orçamento” para criar o primeiro orçamento personalizado da FluireStore.'
              : 'Tente trocar o filtro de status ou ajustar a busca.'}
          </p>
          {quotes.length === 0 && (
            <button
              type="button"
              onClick={handleNewQuote}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#b86b77] px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#a35a66]"
            >
              <Plus className="h-4 w-4" />
              Criar primeiro orçamento
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {filteredQuotes.map((quote) => {
            const totals = calculateQuoteTotals(quote);
            const meta = QUOTE_STATUS_META[quote.status];
            const linkedOrder = orderByQuoteId.get(quote.id) ?? null;
            return (
              <article
                key={quote.id}
                className="flex flex-col gap-4 rounded-2xl border border-[#ebe0d7] bg-white p-4 shadow-xs transition hover:border-[#dfc9c0] lg:flex-row lg:items-center lg:justify-between"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-lg bg-[#fbf0ee] px-2.5 py-0.5 text-xs font-bold text-[#a55966]">
                      #{quote.number}
                    </span>
                    <select
                      aria-label={`Alterar status do orçamento ${quote.number}`}
                      value={quote.status}
                      onChange={(e) =>
                        handleQuickStatusChange(
                          quote.id,
                          e.target.value as QuoteStatus,
                        )
                      }
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold outline-none ${meta.bgClass} ${meta.textClass} ${meta.borderClass}`}
                    >
                      {QUOTE_STATUS_ORDER.map((st) => (
                        <option key={st} value={st}>
                          {QUOTE_STATUS_META[st].label}
                        </option>
                      ))}
                    </select>
                    <span className="text-[11px] text-[#8f756d]">
                      Emissão: {formatDateBR(quote.createdAt)} · Válido até{' '}
                      {formatDateBR(quote.validUntil)}
                    </span>
                  </div>

                  <p className="truncate text-sm font-bold text-[#3a2e2b]">
                    {quote.clientName.trim() || 'Cliente não informado'}
                  </p>
                  <p className="text-xs text-[#7c6660]">
                    {quote.items.length}{' '}
                    {quote.items.length === 1 ? 'item' : 'itens'}
                    {quote.clientPhone.trim() ? ` · ${quote.clientPhone.trim()}` : ''}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 lg:justify-end">
                  <div className="text-left lg:text-right">
                    <span className="block text-[10px] uppercase tracking-wider text-[#8f756d]">
                      Valor total
                    </span>
                    <span className="text-base font-bold tabular-nums text-[#b86b77]">
                      {formatCurrencyBRL(totals.total)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleOpenPreview(quote.id)}
                      className="inline-flex items-center gap-1 rounded-xl bg-[#7e9a8b] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#6d8879]"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Ver / PDF
                    </button>
                    {linkedOrder ? (
                      <button
                        type="button"
                        onClick={onNavigateToOrders}
                        className="inline-flex items-center gap-1 rounded-xl border border-[#c9dfd2] bg-[#f1f7f3] px-3 py-2 text-xs font-semibold text-[#3d6b52] transition hover:bg-[#e3f0e8]"
                      >
                        <Package className="h-3.5 w-3.5" />
                        Pedido #{linkedOrder.orderNumber}
                      </button>
                    ) : (
                      quote.status !== 'recusado' && (
                        <button
                          type="button"
                          onClick={() => openAcceptModal(quote)}
                          aria-label={`Aceitar e faturar orçamento ${quote.number}`}
                          className="inline-flex items-center gap-1 rounded-xl bg-[#b86b77] px-3 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#a35a66]"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Aceitar e faturar
                        </button>
                      )
                    )}
                    <button
                      type="button"
                      onClick={() => handleSendQuoteWhatsApp(quote)}
                      aria-label={`Enviar orçamento ${quote.number} no WhatsApp`}
                      title="Enviar orçamento por WhatsApp"
                      className="inline-flex items-center gap-1 rounded-xl border border-[#bfe4ce] bg-[#eef9f2] px-3 py-2 text-xs font-semibold text-[#1f7543] transition hover:bg-[#e1f4e8]"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      WhatsApp
                    </button>
                    <button
                      type="button"
                      onClick={() => handleEditQuote(quote)}
                      aria-label={`Editar orçamento ${quote.number}`}
                      className="inline-flex items-center gap-1 rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] px-3 py-2 text-xs font-semibold text-[#5a4540] transition hover:bg-[#f4ece6]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Editar
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDuplicate(quote)}
                      aria-label={`Duplicar orçamento ${quote.number}`}
                      title="Duplicar orçamento"
                      className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] text-[#6c554f] transition hover:bg-[#f4ece6]"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(quote)}
                      aria-label={`Excluir orçamento ${quote.number}`}
                      title="Excluir orçamento"
                      className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#edd5d3] bg-[#fdf4f3] text-[#a54b47] transition hover:bg-[#fae6e4]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
