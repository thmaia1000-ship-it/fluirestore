import {
  AlertCircle,
  CheckCircle2,
  Cloud,
  HardDrive,
  MessageCircle,
  Package,
  PackageCheck,
  RefreshCw,
  Search,
  Trash2,
  WifiOff,
  X,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import type { DatabaseBackend } from '../lib/apiClient';
import {
  ORDER_STATUS_META,
  ORDER_STATUS_ORDER,
  PAYMENT_METHODS,
  roundMoney,
  type FinishOrderInput,
  type Order,
  type OrderStatus,
} from '../lib/finance';
import {
  formatCurrencyBRL,
  formatDateBR,
  getTodayIsoDate,
  normalizeWhatsAppPhone,
} from '../lib/quotes';

type OrderFilter = 'todos' | OrderStatus;

export interface OrdersSectionProps {
  orders: Order[];
  storageMode: DatabaseBackend;
  isSyncing: boolean;
  onRefresh: () => Promise<void>;
  onUpdateStatus: (
    orderId: string,
    status: OrderStatus,
  ) => Promise<{ ok: true; order: Order } | { ok: false; error: string }>;
  onFinishOrder: (
    order: Order,
    input: FinishOrderInput,
  ) => Promise<{ ok: true; order: Order } | { ok: false; error: string }>;
  onDeleteOrder: (orderId: string) => Promise<void>;
  onNavigateToFinance: () => void;
}

export const OrdersSection: React.FC<OrdersSectionProps> = ({
  orders,
  storageMode,
  isSyncing,
  onRefresh,
  onUpdateStatus,
  onFinishOrder,
  onDeleteOrder,
  onNavigateToFinance,
}) => {
  const [statusFilter, setStatusFilter] = useState<OrderFilter>('todos');
  const [searchTerm, setSearchTerm] = useState('');
  const [finishingOrder, setFinishingOrder] = useState<Order | null>(null);
  const [finalPaymentAmount, setFinalPaymentAmount] = useState('');
  const [finalPaymentMethod, setFinalPaymentMethod] = useState<string>('Pix');
  const [finalPaymentDate, setFinalPaymentDate] = useState(getTodayIsoDate());
  const [finalNotes, setFinalNotes] = useState('');
  const [modalError, setModalError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const counts = useMemo(() => {
    const map: Record<OrderFilter, number> = {
      todos: orders.length,
      em_producao: 0,
      pronto: 0,
      finalizado: 0,
      cancelado: 0,
    };
    let openBalance = 0;
    for (const order of orders) {
      map[order.status] += 1;
      if (order.status !== 'cancelado') {
        openBalance += roundMoney(order.remainingAmount);
      }
    }
    return { ...map, openBalance: Number(openBalance.toFixed(2)) };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return [...orders]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .filter((o) => {
        if (statusFilter !== 'todos' && o.status !== statusFilter) return false;
        if (!query) return true;
        return (
          o.orderNumber.toLowerCase().includes(query) ||
          o.quoteNumber.toLowerCase().includes(query) ||
          o.clientName.toLowerCase().includes(query) ||
          o.clientPhone.toLowerCase().includes(query)
        );
      });
  }, [orders, statusFilter, searchTerm]);

  const openFinishModal = (order: Order) => {
    setFinishingOrder(order);
    setFinalPaymentAmount(roundMoney(order.remainingAmount).toFixed(2));
    setFinalPaymentMethod(order.paymentMethod || 'Pix');
    setFinalPaymentDate(getTodayIsoDate());
    setFinalNotes('');
    setModalError(null);
  };

  const handleConfirmFinish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!finishingOrder) return;
    const parsedAmount = parseFloat(finalPaymentAmount.replace(',', '.'));
    const safeAmount = Number.isFinite(parsedAmount) ? roundMoney(parsedAmount) : 0;

    if (finishingOrder.remainingAmount > 0 && safeAmount < 0) {
      setModalError('Informe um valor válido.');
      return;
    }

    setModalError(null);
    setIsSubmitting(true);
    try {
      const res = await onFinishOrder(finishingOrder, {
        finalPaymentAmount: safeAmount,
        paymentMethod: finalPaymentMethod,
        paymentDate: finalPaymentDate || getTodayIsoDate(),
        notes: finalNotes.trim() || finishingOrder.notes,
      });
      if (!res.ok) {
        setModalError(res.error);
        return;
      }
      const orderNum = finishingOrder.orderNumber;
      setFinishingOrder(null);
      setFeedback(
        safeAmount > 0
          ? `Pedido #${orderNum} finalizado! ${formatCurrencyBRL(safeAmount)} registrado em Recebidos.`
          : `Pedido #${orderNum} finalizado com sucesso.`,
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleQuickStatus = async (order: Order, nextStatus: OrderStatus) => {
    setErrorBanner(null);
    const res = await onUpdateStatus(order.id, nextStatus);
    if (!res.ok) {
      setErrorBanner(res.error);
      return;
    }
    setFeedback(
      `Status do pedido #${order.orderNumber} alterado para ${ORDER_STATUS_META[nextStatus].label}.`,
    );
  };

  const handleDelete = async (order: Order) => {
    const confirmed = window.confirm(
      `Deseja excluir o pedido #${order.orderNumber} (${order.clientName || 'sem cliente'})? Lançamentos já recebidos serão mantidos no Financeiro.`,
    );
    if (!confirmed) return;
    await onDeleteOrder(order.id);
    setFeedback(`Pedido #${order.orderNumber} removido.`);
  };

  const openOrderWhatsApp = (order: Order) => {
    const phone = normalizeWhatsAppPhone(order.clientPhone);
    const client = order.clientName.trim();
    const statusText =
      order.status === 'pronto'
        ? 'está *pronto para entrega/retirada*! 🎉'
        : order.status === 'finalizado'
          ? 'foi *finalizado*! Muito obrigado pela preferência! 💕'
          : 'está *em produção* com todo carinho! ✨';
    const remainingLine =
      order.remainingAmount > 0
        ? `\nSaldo restante: *${formatCurrencyBRL(order.remainingAmount)}*`
        : '';
    const msg = `${client ? `Olá, *${client}*!` : 'Olá!'} Seu pedido *#${order.orderNumber}* (Orç. #${order.quoteNumber}) da *FluireStore* ${statusText}${remainingLine}`;
    const url = phone
      ? `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`
      : `https://wa.me/?text=${encodeURIComponent(msg)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="space-y-5">
      {feedback && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#d2e2d8] bg-[#f2f8f4] px-4 py-2.5 text-xs font-medium text-[#3d644f]">
          <span>{feedback}</span>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onNavigateToFinance}
              className="rounded-lg border border-[#c9dfd2] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#3d6b52] transition hover:bg-[#e7f3ec]"
            >
              Ver Financeiro
            </button>
            <button
              type="button"
              onClick={() => setFeedback(null)}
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

      {/* Header */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[#ebe0d7] bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-2xl font-bold text-[#3a2e2b]">
              Pedidos FluireStore
            </h2>
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${
                storageMode === 'postgres'
                  ? 'border-[#c9dfd2] bg-[#f1f7f3] text-[#3d6b52]'
                  : storageMode === 'sqlite'
                    ? 'border-[#c8dbe7] bg-[#eef4f8] text-[#3f6b84]'
                    : 'border-[#edd1a4] bg-[#fdf5e8] text-[#9c6621]'
              }`}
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
            Gerados automaticamente ao aceitar e registrar a entrada de um orçamento
          </p>
        </div>

        <button
          type="button"
          disabled={isSyncing}
          onClick={() => void onRefresh()}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] px-3.5 py-2.5 text-xs font-semibold text-[#5a4540] transition hover:bg-[#f4ece6] disabled:opacity-50"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 text-[#7e9a8b] ${isSyncing ? 'animate-spin' : ''}`}
          />
          Atualizar
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#edd1a4] bg-[#fdf8ef] p-4 shadow-2xs">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-[#9c6621]">
            Em produção
          </span>
          <p className="mt-1 text-2xl font-bold tabular-nums text-[#7c5018]">
            {counts.em_producao}
          </p>
        </div>
        <div className="rounded-2xl border border-[#c8dbe7] bg-[#f2f7fb] p-4 shadow-2xs">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-[#3f6b84]">
            Prontos p/ entrega
          </span>
          <p className="mt-1 text-2xl font-bold tabular-nums text-[#2f5368]">
            {counts.pronto}
          </p>
        </div>
        <div className="rounded-2xl border border-[#c9dfd2] bg-[#f1f7f3] p-4 shadow-2xs">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-[#3d6b52]">
            Finalizados
          </span>
          <p className="mt-1 text-2xl font-bold tabular-nums text-[#2c523d]">
            {counts.finalizado}
          </p>
        </div>
        <div className="rounded-2xl border border-[#e8cfc9] bg-[#fbf0ee] p-4 shadow-2xs">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-[#a55966]">
            Saldo a receber
          </span>
          <p className="mt-1 text-xl font-bold tabular-nums text-[#8f4452] sm:text-2xl">
            {formatCurrencyBRL(counts.openBalance)}
          </p>
        </div>
      </div>

      {/* Filters */}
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
            Todos ({counts.todos})
          </button>
          {ORDER_STATUS_ORDER.map((st) => {
            const meta = ORDER_STATUS_META[st];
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
                {meta.pluralLabel} ({counts[st]})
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
            placeholder="Buscar pedido, orçamento ou cliente..."
            className="w-full rounded-xl border border-[#e4d7ce] bg-white py-2 pl-9 pr-3 text-xs text-[#3a2e2b] outline-none transition focus:border-[#b86b77]"
          />
        </div>
      </div>

      {/* Orders List */}
      {filteredOrders.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#dfd2c8] bg-white px-6 py-12 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#fbf0ee] text-[#b86b77]">
            <Package className="h-6 w-6" />
          </div>
          <p className="mt-3 font-display text-2xl font-bold text-[#5a4540]">
            {orders.length === 0
              ? 'Nenhum pedido em produção ainda'
              : 'Nenhum pedido encontrado neste filtro'}
          </p>
          <p className="mt-1 text-xs text-[#8f756d]">
            {orders.length === 0
              ? 'Acesse Orçamentos e clique em “Aceitar e faturar” informando o valor de entrada para gerar o primeiro pedido.'
              : 'Tente trocar o filtro de status ou ajustar a busca.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredOrders.map((order) => {
            const meta = ORDER_STATUS_META[order.status];
            const isPaidFull = order.remainingAmount <= 0.005;
            return (
              <article
                key={order.id}
                className="rounded-2xl border border-[#ebe0d7] bg-white p-4 shadow-xs transition hover:border-[#dfc9c0]"
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-lg bg-[#fbf0ee] px-2.5 py-0.5 text-xs font-bold text-[#a55966]">
                        #{order.orderNumber}
                      </span>
                      <span className="rounded-lg border border-[#ebe0d7] bg-[#fcfaf8] px-2 py-0.5 text-[11px] font-semibold text-[#6c554f]">
                        Orç. #{order.quoteNumber}
                      </span>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${meta.bgClass} ${meta.textClass} ${meta.borderClass}`}
                      >
                        {meta.label}
                      </span>
                      <span className="text-[11px] text-[#8f756d]">
                        Aceite: {formatDateBR(order.acceptedAt)}
                        {order.dueDate ? ` · Previsão: ${formatDateBR(order.dueDate)}` : ''}
                      </span>
                    </div>

                    <div>
                      <p className="text-sm font-bold text-[#3a2e2b]">
                        {order.clientName.trim() || 'Cliente não informado'}
                      </p>
                      <p className="text-xs text-[#7c6660]">
                        {order.items.length} {order.items.length === 1 ? 'item' : 'itens'}
                        {order.clientPhone.trim() ? ` · ${order.clientPhone.trim()}` : ''}
                        {order.paymentMethod ? ` · Entrada via ${order.paymentMethod}` : ''}
                      </p>
                    </div>

                    {order.items.length > 0 && (
                      <ul className="flex flex-wrap gap-1.5 pt-0.5">
                        {order.items.slice(0, 4).map((item, idx) => (
                          <li
                            key={`${order.id}-it-${item.id || idx}`}
                            className="rounded-lg bg-[#faf7f4] px-2 py-1 text-[11px] text-[#5a4540] ring-1 ring-[#efe5dd]"
                          >
                            {item.quantity}× {item.description || 'Item personalizado'}
                          </li>
                        ))}
                        {order.items.length > 4 && (
                          <li className="rounded-lg bg-[#faf7f4] px-2 py-1 text-[11px] text-[#8f756d]">
                            +{order.items.length - 4} item(ns)
                          </li>
                        )}
                      </ul>
                    )}
                  </div>

                  <div className="flex flex-col gap-3 lg:items-end">
                    <div className="grid grid-cols-3 gap-2 rounded-xl border border-[#f2e9e2] bg-[#fcfaf8] px-3 py-2 text-center sm:min-w-[270px]">
                      <div>
                        <span className="block text-[10px] uppercase text-[#8f756d]">
                          Total
                        </span>
                        <span className="text-xs font-bold tabular-nums text-[#3a2e2b]">
                          {formatCurrencyBRL(order.totalAmount)}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] uppercase text-[#3d6b52]">
                          Pago
                        </span>
                        <span className="text-xs font-bold tabular-nums text-[#3d6b52]">
                          {formatCurrencyBRL(order.paidAmount)}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] uppercase text-[#9c6621]">
                          {isPaidFull ? 'Situação' : 'Restante'}
                        </span>
                        <span
                          className={`text-xs font-bold tabular-nums ${
                            isPaidFull ? 'text-[#3d6b52]' : 'text-[#b86b77]'
                          }`}
                        >
                          {isPaidFull ? 'Quitado' : formatCurrencyBRL(order.remainingAmount)}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {order.status === 'em_producao' && (
                        <button
                          type="button"
                          onClick={() => void handleQuickStatus(order, 'pronto')}
                          className="inline-flex items-center gap-1 rounded-xl border border-[#c8dbe7] bg-[#eef4f8] px-3 py-2 text-xs font-semibold text-[#3f6b84] transition hover:bg-[#e1edf5]"
                        >
                          <PackageCheck className="h-3.5 w-3.5" />
                          Marcar pronto
                        </button>
                      )}

                      {(order.status === 'em_producao' || order.status === 'pronto') && (
                        <button
                          type="button"
                          onClick={() => openFinishModal(order)}
                          className="inline-flex items-center gap-1 rounded-xl bg-[#7e9a8b] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#6d8879]"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Finalizar pedido
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => openOrderWhatsApp(order)}
                        title="Avisar cliente no WhatsApp"
                        className="inline-flex items-center gap-1 rounded-xl border border-[#bfe4ce] bg-[#eef9f2] px-3 py-2 text-xs font-semibold text-[#1f7543] transition hover:bg-[#e1f4e8]"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        WhatsApp
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleDelete(order)}
                        aria-label={`Excluir pedido ${order.orderNumber}`}
                        title="Excluir pedido"
                        className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#edd5d3] bg-[#fdf4f3] text-[#a54b47] transition hover:bg-[#fae6e4]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Finish Order Modal */}
      {finishingOrder && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="finish-order-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#3a2e2b]/45 p-4 backdrop-blur-[2px]"
        >
          <form
            onSubmit={(e) => void handleConfirmFinish(e)}
            className="w-full max-w-md rounded-3xl border border-[#ebe0d7] bg-white p-6 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3
                  id="finish-order-title"
                  className="font-display text-2xl font-bold text-[#3a2e2b]"
                >
                  Finalizar pedido #{finishingOrder.orderNumber}
                </h3>
                <p className="mt-0.5 text-xs text-[#7c6660]">
                  {finishingOrder.clientName || 'Cliente não informado'} · Orç. #
                  {finishingOrder.quoteNumber}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFinishingOrder(null)}
                className="rounded-xl p-1.5 text-[#8f756d] transition hover:bg-[#faf7f4]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2 rounded-2xl border border-[#ebe0d7] bg-[#fcfaf8] p-3 text-center">
              <div>
                <span className="block text-[10px] uppercase text-[#8f756d]">
                  Total
                </span>
                <span className="text-xs font-bold tabular-nums text-[#3a2e2b]">
                  {formatCurrencyBRL(finishingOrder.totalAmount)}
                </span>
              </div>
              <div>
                <span className="block text-[10px] uppercase text-[#3d6b52]">
                  Já recebido
                </span>
                <span className="text-xs font-bold tabular-nums text-[#3d6b52]">
                  {formatCurrencyBRL(finishingOrder.paidAmount)}
                </span>
              </div>
              <div>
                <span className="block text-[10px] uppercase text-[#b86b77]">
                  Restante
                </span>
                <span className="text-xs font-bold tabular-nums text-[#b86b77]">
                  {formatCurrencyBRL(finishingOrder.remainingAmount)}
                </span>
              </div>
            </div>

            {modalError && (
              <div className="mt-3 rounded-xl border border-[#ebd0c7] bg-[#fdf3f0] px-3 py-2 text-xs text-[#94473e]">
                {modalError}
              </div>
            )}

            <div className="mt-4 space-y-3">
              {finishingOrder.remainingAmount > 0 ? (
                <>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#5a4540]">
                      Valor restante pago (R$)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      value={finalPaymentAmount}
                      onChange={(e) => setFinalPaymentAmount(e.target.value)}
                      className="w-full rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] px-3 py-2 text-sm font-semibold tabular-nums outline-none focus:border-[#7e9a8b] focus:bg-white"
                      required
                    />
                    <p className="mt-1 text-[11px] text-[#3d6b52]">
                      Este valor será transferido de <strong>Contas a Receber</strong> para{' '}
                      <strong>Recebidos</strong> no menu Financeiro.
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#5a4540]">
                        Forma de pagamento
                      </label>
                      <select
                        value={finalPaymentMethod}
                        onChange={(e) => setFinalPaymentMethod(e.target.value)}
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
                        Data do recebimento
                      </label>
                      <input
                        type="date"
                        value={finalPaymentDate}
                        onChange={(e) => setFinalPaymentDate(e.target.value)}
                        className="w-full rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] px-3 py-2 text-xs outline-none focus:border-[#7e9a8b] focus:bg-white"
                        required
                      />
                    </div>
                  </div>
                </>
              ) : (
                <div className="rounded-xl border border-[#c9dfd2] bg-[#f1f7f3] px-3.5 py-3 text-xs text-[#3d6b52]">
                  Este pedido já está 100% quitado! Ao confirmar, o pedido será marcado como{' '}
                  <strong>Finalizado</strong> e o orçamento #{finishingOrder.quoteNumber}{' '}
                  como <strong>Concluído</strong>.
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-medium text-[#5a4540]">
                  Observações da entrega (opcional)
                </label>
                <input
                  type="text"
                  value={finalNotes}
                  onChange={(e) => setFinalNotes(e.target.value)}
                  placeholder="Ex.: Retirado no ateliê"
                  className="w-full rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] px-3 py-2 text-xs outline-none focus:border-[#7e9a8b] focus:bg-white"
                />
              </div>
            </div>

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setFinishingOrder(null)}
                className="rounded-xl border border-[#e4d7ce] bg-white px-4 py-2 text-xs font-semibold text-[#5a4540] transition hover:bg-[#faf7f4]"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#7e9a8b] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#6d8879] disabled:opacity-60"
              >
                <CheckCircle2 className="h-4 w-4" />
                {isSubmitting ? 'Finalizando...' : 'Confirmar finalização'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
