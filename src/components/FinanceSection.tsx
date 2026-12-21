import {
  AlertCircle,
  ArrowDownCircle,
  ArrowUpCircle,
  CheckCircle2,
  Clock,
  Cloud,
  HardDrive,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  Wallet,
  WifiOff,
  X,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import type { DatabaseBackend } from '../lib/apiClient';
import {
  calculateFinanceSummary,
  FINANCE_CATEGORIES_IN,
  FINANCE_CATEGORIES_OUT,
  PAYMENT_METHODS,
  roundMoney,
  type CreateFinancialEntryInput,
  type FinancialEntry,
  type FinancialEntryKind,
  type SettleFinancialEntryInput,
} from '../lib/finance';
import { formatCurrencyBRL, formatDateBR, getTodayIsoDate } from '../lib/quotes';

type FinanceTab = 'recebido' | 'a_receber' | 'a_pagar';
type PayableFilter = 'pendente' | 'pago' | 'todas';

export interface FinanceSectionProps {
  entries: FinancialEntry[];
  storageMode: DatabaseBackend;
  isSyncing: boolean;
  onRefresh: () => Promise<void>;
  onCreateEntry: (
    input: CreateFinancialEntryInput,
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  onUpdateEntry: (
    entryId: string,
    input: Partial<CreateFinancialEntryInput>,
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  onSettleEntry: (
    entryId: string,
    payload: SettleFinancialEntryInput,
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  onDeleteEntry: (entryId: string) => Promise<void>;
}

interface EntryFormState {
  id: string | null;
  kind: FinancialEntryKind;
  status: 'pendente' | 'pago';
  category: string;
  description: string;
  counterparty: string;
  amount: string;
  dueDate: string;
  paymentMethod: string;
  notes: string;
}

export const FinanceSection: React.FC<FinanceSectionProps> = ({
  entries,
  storageMode,
  isSyncing,
  onRefresh,
  onCreateEntry,
  onUpdateEntry,
  onSettleEntry,
  onDeleteEntry,
}) => {
  const [activeTab, setActiveTab] = useState<FinanceTab>('recebido');
  const [payableFilter, setPayableFilter] = useState<PayableFilter>('pendente');
  const [searchTerm, setSearchTerm] = useState('');
  const [formState, setFormState] = useState<EntryFormState | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const summary = useMemo(() => calculateFinanceSummary(entries), [entries]);

  const filteredEntries = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return [...entries]
      .filter((entry) => {
        if (entry.kind !== activeTab) return false;
        if (activeTab === 'a_receber' && entry.status !== 'pendente') return false;
        if (activeTab === 'a_pagar' && payableFilter !== 'todas' && entry.status !== payableFilter) {
          return false;
        }
        if (!query) return true;
        return (
          entry.description.toLowerCase().includes(query) ||
          entry.counterparty.toLowerCase().includes(query) ||
          entry.category.toLowerCase().includes(query) ||
          entry.quoteNumber.toLowerCase().includes(query)
        );
      })
      .sort((a, b) => {
        const dateA = a.paidAt || a.dueDate || a.createdAt;
        const dateB = b.paidAt || b.dueDate || b.createdAt;
        return dateB.localeCompare(dateA);
      });
  }, [entries, activeTab, payableFilter, searchTerm]);

  const openNewModal = (kind: FinancialEntryKind = activeTab) => {
    const defaultCategory =
      kind === 'a_pagar' ? FINANCE_CATEGORIES_OUT[0] : FINANCE_CATEGORIES_IN[3];
    setFormState({
      id: null,
      kind,
      status: kind === 'recebido' ? 'pago' : 'pendente',
      category: defaultCategory,
      description: '',
      counterparty: '',
      amount: '',
      dueDate: getTodayIsoDate(),
      paymentMethod: 'Pix',
      notes: '',
    });
    setModalError(null);
  };

  const openEditModal = (entry: FinancialEntry) => {
    setFormState({
      id: entry.id,
      kind: entry.kind,
      status: entry.status,
      category: entry.category,
      description: entry.description,
      counterparty: entry.counterparty,
      amount: roundMoney(entry.amount).toFixed(2),
      dueDate: entry.dueDate || getTodayIsoDate(),
      paymentMethod: entry.paymentMethod || 'Pix',
      notes: entry.notes,
    });
    setModalError(null);
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formState) return;
    const parsedAmount = parseFloat(formState.amount.replace(',', '.'));
    if (!formState.description.trim()) {
      setModalError('Informe uma descrição para o lançamento.');
      return;
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setModalError('Informe um valor maior que zero.');
      return;
    }

    setModalError(null);
    setIsSaving(true);
    try {
      const payload: CreateFinancialEntryInput = {
        kind: formState.kind,
        status: formState.kind === 'recebido' ? 'pago' : formState.status,
        category: formState.category.trim(),
        description: formState.description.trim(),
        counterparty: formState.counterparty.trim(),
        amount: roundMoney(parsedAmount),
        dueDate: formState.dueDate || getTodayIsoDate(),
        paidAt:
          formState.kind === 'recebido' || formState.status === 'pago'
            ? formState.dueDate || getTodayIsoDate()
            : null,
        paymentMethod: formState.paymentMethod,
        notes: formState.notes.trim(),
      };

      const res = formState.id
        ? await onUpdateEntry(formState.id, payload)
        : await onCreateEntry(payload);

      if (!res.ok) {
        setModalError(res.error);
        return;
      }
      setActiveTab(formState.kind);
      setFormState(null);
      setFeedback(
        formState.id
          ? 'Lançamento atualizado com sucesso.'
          : 'Lançamento registrado no Financeiro.',
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleSettle = async (
    entry: FinancialEntry,
    options: SettleFinancialEntryInput = {},
  ) => {
    setErrorBanner(null);
    const res = await onSettleEntry(entry.id, {
      paymentDate: getTodayIsoDate(),
      paymentMethod: entry.paymentMethod || 'Pix',
      ...options,
    });
    if (!res.ok) {
      setErrorBanner(res.error);
      return;
    }
    if (entry.kind === 'a_receber') {
      setFeedback(
        `Recebimento de ${formatCurrencyBRL(entry.amount)} confirmado e movido para Recebidos!`,
      );
    } else if (options.reopen) {
      setFeedback(`Conta “${entry.description}” reaberta em Contas a Pagar.`);
    } else {
      setFeedback(`Conta “${entry.description}” marcada como paga.`);
    }
  };

  const handleDelete = async (entry: FinancialEntry) => {
    const confirmed = window.confirm(
      `Deseja excluir o lançamento “${entry.description}” (${formatCurrencyBRL(entry.amount)})?`,
    );
    if (!confirmed) return;
    await onDeleteEntry(entry.id);
    setFeedback('Lançamento removido.');
  };

  const categorySuggestions =
    formState?.kind === 'a_pagar' ? FINANCE_CATEGORIES_OUT : FINANCE_CATEGORIES_IN;

  return (
    <div className="space-y-5">
      {feedback && (
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#d2e2d8] bg-[#f2f8f4] px-4 py-2.5 text-xs font-medium text-[#3d644f]">
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-[11px] underline opacity-80 hover:opacity-100"
          >
            Fechar
          </button>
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
              Financeiro FluireStore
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
            Acompanhe recebimentos, saldos a receber de pedidos e suas contas a pagar
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isSyncing}
            onClick={() => void onRefresh()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] px-3 py-2.5 text-xs font-semibold text-[#5a4540] transition hover:bg-[#f4ece6] disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 text-[#7e9a8b] ${isSyncing ? 'animate-spin' : ''}`}
            />
            Atualizar
          </button>
          <button
            type="button"
            onClick={() => openNewModal(activeTab)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#b86b77] px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#a35a66]"
          >
            <Plus className="h-4 w-4" />
            Novo lançamento
          </button>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#c9dfd2] bg-[#f1f7f3] p-4 shadow-2xs">
          <div className="flex items-center justify-between text-[#3d6b52]">
            <span className="text-[11px] font-semibold uppercase tracking-wide">
              Recebidos
            </span>
            <ArrowDownCircle className="h-4 w-4" />
          </div>
          <p className="mt-1.5 text-2xl font-bold tabular-nums text-[#2c523d]">
            {formatCurrencyBRL(summary.totalRecebidos)}
          </p>
          <p className="mt-0.5 text-[11px] text-[#527862]">
            {summary.countRecebidos}{' '}
            {summary.countRecebidos === 1 ? 'recebimento' : 'recebimentos'}
          </p>
        </div>

        <div className="rounded-2xl border border-[#c8dbe7] bg-[#eef4f8] p-4 shadow-2xs">
          <div className="flex items-center justify-between text-[#3f6b84]">
            <span className="text-[11px] font-semibold uppercase tracking-wide">
              Contas a Receber
            </span>
            <Clock className="h-4 w-4" />
          </div>
          <p className="mt-1.5 text-2xl font-bold tabular-nums text-[#2f5368]">
            {formatCurrencyBRL(summary.totalAReceber)}
          </p>
          <p className="mt-0.5 text-[11px] text-[#50788f]">
            {summary.countAReceber} em aberto
          </p>
        </div>

        <div className="rounded-2xl border border-[#e8cfc9] bg-[#fbf0ee] p-4 shadow-2xs">
          <div className="flex items-center justify-between text-[#a55966]">
            <span className="text-[11px] font-semibold uppercase tracking-wide">
              Contas a Pagar
            </span>
            <ArrowUpCircle className="h-4 w-4" />
          </div>
          <p className="mt-1.5 text-2xl font-bold tabular-nums text-[#8f4452]">
            {formatCurrencyBRL(summary.totalAPagarAberto)}
          </p>
          <p className="mt-0.5 text-[11px] text-[#9b616b]">
            {summary.countAPagarAberto} em aberto · Pago:{' '}
            {formatCurrencyBRL(summary.totalPagoSaidas)}
          </p>
        </div>

        <div className="rounded-2xl border border-[#e6d6c8] bg-[#fcf6f0] p-4 shadow-2xs">
          <div className="flex items-center justify-between text-[#9e7052]">
            <span className="text-[11px] font-semibold uppercase tracking-wide">
              Saldo em Caixa
            </span>
            <Wallet className="h-4 w-4" />
          </div>
          <p
            className={`mt-1.5 text-2xl font-bold tabular-nums ${
              summary.saldoCaixa >= 0 ? 'text-[#5b4130]' : 'text-[#a54b47]'
            }`}
          >
            {formatCurrencyBRL(summary.saldoCaixa)}
          </p>
          <p className="mt-0.5 text-[11px] text-[#8a6a54]">
            Projetado: {formatCurrencyBRL(summary.saldoProjetado)}
          </p>
        </div>
      </div>

      {/* Tabs & Search */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveTab('recebido')}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
              activeTab === 'recebido'
                ? 'bg-[#7e9a8b] text-white shadow-2xs'
                : 'border border-[#e6dad0] bg-white text-[#6c554f] hover:bg-[#f5eee8]'
            }`}
          >
            Recebidos ({summary.countRecebidos})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('a_receber')}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
              activeTab === 'a_receber'
                ? 'bg-[#3f6b84] text-white shadow-2xs'
                : 'border border-[#e6dad0] bg-white text-[#6c554f] hover:bg-[#f5eee8]'
            }`}
          >
            Contas a Receber ({summary.countAReceber})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('a_pagar')}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
              activeTab === 'a_pagar'
                ? 'bg-[#b86b77] text-white shadow-2xs'
                : 'border border-[#e6dad0] bg-white text-[#6c554f] hover:bg-[#f5eee8]'
            }`}
          >
            Contas a Pagar ({summary.countAPagarAberto})
          </button>
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#a08881]" />
          <input
            type="search"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar descrição, cliente ou fornecedor..."
            className="w-full rounded-xl border border-[#e4d7ce] bg-white py-2 pl-9 pr-3 text-xs text-[#3a2e2b] outline-none transition focus:border-[#b86b77]"
          />
        </div>
      </div>

      {/* Subfilter for Contas a Pagar */}
      {activeTab === 'a_pagar' && (
        <div className="flex flex-wrap items-center gap-1.5">
          {(['pendente', 'pago', 'todas'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setPayableFilter(st)}
              className={`rounded-full border px-3 py-1 text-[11px] font-semibold transition ${
                payableFilter === st
                  ? 'border-[#e8cfc9] bg-[#fbf0ee] text-[#a55966]'
                  : 'border-[#ebe0d7] bg-white text-[#7c6660] hover:bg-[#faf7f4]'
              }`}
            >
              {st === 'pendente'
                ? `Em aberto (${summary.countAPagarAberto})`
                : st === 'pago'
                  ? `Pagas (${summary.countPagoSaidas})`
                  : 'Todas'}
            </button>
          ))}
        </div>
      )}

      {/* Entries List */}
      {filteredEntries.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#dfd2c8] bg-white px-6 py-12 text-center">
          <p className="font-display text-2xl font-bold text-[#5a4540]">
            {activeTab === 'recebido'
              ? 'Nenhum recebimento registrado'
              : activeTab === 'a_receber'
                ? 'Nenhuma conta a receber em aberto'
                : 'Nenhuma conta a pagar neste filtro'}
          </p>
          <p className="mt-1 text-xs text-[#8f756d]">
            {activeTab === 'a_pagar'
              ? 'Clique em “Novo lançamento” para cadastrar uma despesa ou fornecedor.'
              : 'Os valores de entrada e quitação de orçamentos aceitos aparecem aqui automaticamente.'}
          </p>
          <button
            type="button"
            onClick={() => openNewModal(activeTab)}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#b86b77] px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#a35a66]"
          >
            <Plus className="h-4 w-4" />
            Adicionar{' '}
            {activeTab === 'recebido'
              ? 'recebimento'
              : activeTab === 'a_receber'
                ? 'conta a receber'
                : 'conta a pagar'}
          </button>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredEntries.map((entry) => (
            <article
              key={entry.id}
              className="flex flex-col gap-3 rounded-2xl border border-[#ebe0d7] bg-white p-4 shadow-xs transition hover:border-[#dfc9c0] lg:flex-row lg:items-center lg:justify-between"
            >
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  {entry.category && (
                    <span className="rounded-full bg-[#faf7f4] px-2.5 py-0.5 text-[10px] font-semibold text-[#6c554f] ring-1 ring-[#e6dad0]">
                      {entry.category}
                    </span>
                  )}
                  {entry.quoteNumber && (
                    <span className="rounded-lg bg-[#fbf0ee] px-2 py-0.5 text-[10px] font-bold text-[#a55966]">
                      Orç. #{entry.quoteNumber}
                    </span>
                  )}
                  {entry.kind === 'a_pagar' && (
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                        entry.status === 'pago'
                          ? 'border-[#c9dfd2] bg-[#f1f7f3] text-[#3d6b52]'
                          : 'border-[#edd1a4] bg-[#fdf5e8] text-[#9c6621]'
                      }`}
                    >
                      {entry.status === 'pago' ? 'Paga' : 'Em aberto'}
                    </span>
                  )}
                  <span className="text-[11px] text-[#8f756d]">
                    {entry.paidAt
                      ? `Pago em ${formatDateBR(entry.paidAt)}`
                      : `Vencimento: ${formatDateBR(entry.dueDate)}`}
                    {entry.paymentMethod ? ` · ${entry.paymentMethod}` : ''}
                  </span>
                </div>

                <p className="text-sm font-bold text-[#3a2e2b]">
                  {entry.description}
                </p>
                {(entry.counterparty || entry.notes) && (
                  <p className="text-xs text-[#7c6660]">
                    {entry.counterparty}
                    {entry.counterparty && entry.notes ? ' · ' : ''}
                    {entry.notes}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 lg:justify-end">
                <span
                  className={`text-base font-bold tabular-nums ${
                    entry.kind === 'recebido'
                      ? 'text-[#3d6b52]'
                      : entry.kind === 'a_receber'
                        ? 'text-[#3f6b84]'
                        : entry.status === 'pago'
                          ? 'text-[#7c6660]'
                          : 'text-[#a55966]'
                  }`}
                >
                  {entry.kind === 'a_pagar' ? '- ' : ''}
                  {formatCurrencyBRL(entry.amount)}
                </span>

                <div className="flex flex-wrap items-center gap-1.5">
                  {entry.kind === 'a_receber' && (
                    <button
                      type="button"
                      onClick={() => void handleSettle(entry)}
                      className="inline-flex items-center gap-1 rounded-xl bg-[#7e9a8b] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#6d8879]"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Confirmar recebimento
                    </button>
                  )}

                  {entry.kind === 'a_pagar' && entry.status === 'pendente' && (
                    <button
                      type="button"
                      onClick={() => void handleSettle(entry)}
                      className="inline-flex items-center gap-1 rounded-xl bg-[#7e9a8b] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#6d8879]"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Marcar paga
                    </button>
                  )}

                  {entry.kind === 'a_pagar' && entry.status === 'pago' && (
                    <button
                      type="button"
                      onClick={() => void handleSettle(entry, { reopen: true })}
                      className="inline-flex items-center gap-1 rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] px-2.5 py-1.5 text-xs font-semibold text-[#5a4540] transition hover:bg-[#f4ece6]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Reabrir
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => openEditModal(entry)}
                    aria-label={`Editar lançamento ${entry.description}`}
                    className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] text-[#5a4540] transition hover:bg-[#f4ece6]"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(entry)}
                    aria-label={`Excluir lançamento ${entry.description}`}
                    className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#edd5d3] bg-[#fdf4f3] text-[#a54b47] transition hover:bg-[#fae6e4]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Entry Create/Edit Modal */}
      {formState && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="finance-entry-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#3a2e2b]/45 p-4 backdrop-blur-[2px]"
        >
          <form
            onSubmit={(e) => void handleSaveForm(e)}
            className="w-full max-w-md rounded-3xl border border-[#ebe0d7] bg-white p-6 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3">
              <h3
                id="finance-entry-title"
                className="font-display text-2xl font-bold text-[#3a2e2b]"
              >
                {formState.id ? 'Editar lançamento' : 'Novo lançamento'}
              </h3>
              <button
                type="button"
                onClick={() => setFormState(null)}
                className="rounded-xl p-1.5 text-[#8f756d] transition hover:bg-[#faf7f4]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {modalError && (
              <div className="mt-3 rounded-xl border border-[#ebd0c7] bg-[#fdf3f0] px-3 py-2 text-xs text-[#94473e]">
                {modalError}
              </div>
            )}

            <div className="mt-4 space-y-3">
              <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-[#faf7f4] p-1 ring-1 ring-[#ebe0d7]">
                {(
                  [
                    { id: 'recebido', label: 'Recebido' },
                    { id: 'a_receber', label: 'A Receber' },
                    { id: 'a_pagar', label: 'A Pagar' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      setFormState((prev) =>
                        prev
                          ? {
                              ...prev,
                              kind: opt.id,
                              status: opt.id === 'recebido' ? 'pago' : 'pendente',
                              category:
                                opt.id === 'a_pagar'
                                  ? FINANCE_CATEGORIES_OUT[0]
                                  : FINANCE_CATEGORIES_IN[3],
                            }
                          : prev,
                      )
                    }
                    className={`rounded-lg py-1.5 text-xs font-semibold transition ${
                      formState.kind === opt.id
                        ? 'bg-white text-[#b86b77] shadow-2xs ring-1 ring-[#ebe0d7]'
                        : 'text-[#7c6660] hover:text-[#3a2e2b]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#5a4540]">
                  Descrição
                </label>
                <input
                  type="text"
                  value={formState.description}
                  onChange={(e) =>
                    setFormState((prev) =>
                      prev ? { ...prev, description: e.target.value } : prev,
                    )
                  }
                  placeholder={
                    formState.kind === 'a_pagar'
                      ? 'Ex.: Compra de papel fotográfico'
                      : 'Ex.: Venda kit foto-ímã'
                  }
                  className="w-full rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] px-3 py-2 text-xs outline-none focus:border-[#b86b77] focus:bg-white"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#5a4540]">
                    Valor (R$)
                  </label>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={formState.amount}
                    onChange={(e) =>
                      setFormState((prev) =>
                        prev ? { ...prev, amount: e.target.value } : prev,
                      )
                    }
                    placeholder="0,00"
                    className="w-full rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] px-3 py-2 text-xs font-semibold tabular-nums outline-none focus:border-[#b86b77] focus:bg-white"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#5a4540]">
                    {formState.kind === 'recebido' ? 'Data recebimento' : 'Vencimento'}
                  </label>
                  <input
                    type="date"
                    value={formState.dueDate}
                    onChange={(e) =>
                      setFormState((prev) =>
                        prev ? { ...prev, dueDate: e.target.value } : prev,
                      )
                    }
                    className="w-full rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] px-3 py-2 text-xs outline-none focus:border-[#b86b77] focus:bg-white"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#5a4540]">
                    Categoria
                  </label>
                  <select
                    value={formState.category}
                    onChange={(e) =>
                      setFormState((prev) =>
                        prev ? { ...prev, category: e.target.value } : prev,
                      )
                    }
                    className="w-full rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] px-3 py-2 text-xs outline-none focus:border-[#b86b77] focus:bg-white"
                  >
                    {categorySuggestions.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                    {formState.category &&
                      !categorySuggestions.includes(formState.category) && (
                        <option value={formState.category}>{formState.category}</option>
                      )}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#5a4540]">
                    Forma de pagamento
                  </label>
                  <select
                    value={formState.paymentMethod}
                    onChange={(e) =>
                      setFormState((prev) =>
                        prev ? { ...prev, paymentMethod: e.target.value } : prev,
                      )
                    }
                    className="w-full rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] px-3 py-2 text-xs outline-none focus:border-[#b86b77] focus:bg-white"
                  >
                    {PAYMENT_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#5a4540]">
                  {formState.kind === 'a_pagar' ? 'Fornecedor (opcional)' : 'Cliente (opcional)'}
                </label>
                <input
                  type="text"
                  value={formState.counterparty}
                  onChange={(e) =>
                    setFormState((prev) =>
                      prev ? { ...prev, counterparty: e.target.value } : prev,
                    )
                  }
                  placeholder={
                    formState.kind === 'a_pagar' ? 'Ex.: Kalunga' : 'Ex.: Ana Paula'
                  }
                  className="w-full rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] px-3 py-2 text-xs outline-none focus:border-[#b86b77] focus:bg-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#5a4540]">
                  Observações (opcional)
                </label>
                <input
                  type="text"
                  value={formState.notes}
                  onChange={(e) =>
                    setFormState((prev) =>
                      prev ? { ...prev, notes: e.target.value } : prev,
                    )
                  }
                  className="w-full rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] px-3 py-2 text-xs outline-none focus:border-[#b86b77] focus:bg-white"
                />
              </div>
            </div>

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setFormState(null)}
                className="rounded-xl border border-[#e4d7ce] bg-white px-4 py-2 text-xs font-semibold text-[#5a4540] transition hover:bg-[#faf7f4]"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#b86b77] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#a35a66] disabled:opacity-60"
              >
                <CheckCircle2 className="h-4 w-4" />
                {isSaving ? 'Salvando...' : 'Salvar lançamento'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
