import {
  AlertCircle,
  Briefcase,
  CheckCircle2,
  Cloud,
  HardDrive,
  Package,
  Pencil,
  Plus,
  Power,
  RefreshCw,
  Search,
  Tag,
  Trash2,
  WifiOff,
  X,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import type { DatabaseBackend } from '../lib/apiClient';
import {
  calculateProductMargin,
  PRODUCT_CATEGORIES,
  PRODUCT_UNITS,
  type CatalogProduct,
  type CreateProductInput,
  type ProductKind,
} from '../lib/catalog';
import { roundMoney } from '../lib/finance';
import { formatCurrencyBRL } from '../lib/quotes';

type ProductFilter = 'todos' | 'produto' | 'servico' | 'inativos';

export interface ProductsSectionProps {
  products: CatalogProduct[];
  storageMode: DatabaseBackend;
  isSyncing: boolean;
  onRefresh: () => Promise<void>;
  onCreateProduct: (
    input: CreateProductInput,
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  onUpdateProduct: (
    productId: string,
    input: Partial<CreateProductInput>,
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  onDeleteProduct: (productId: string) => Promise<void>;
}

interface ProductFormState {
  id: string | null;
  kind: ProductKind;
  name: string;
  category: string;
  unit: string;
  unitPrice: string;
  costPrice: string;
  description: string;
  active: boolean;
}

export const ProductsSection: React.FC<ProductsSectionProps> = ({
  products,
  storageMode,
  isSyncing,
  onRefresh,
  onCreateProduct,
  onUpdateProduct,
  onDeleteProduct,
}) => {
  const [filter, setFilter] = useState<ProductFilter>('todos');
  const [searchTerm, setSearchTerm] = useState('');
  const [formState, setFormState] = useState<ProductFormState | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const stats = useMemo(() => {
    let produtos = 0;
    let servicos = 0;
    let ativos = 0;
    let inativos = 0;
    for (const p of products) {
      if (p.kind === 'servico') servicos += 1;
      else produtos += 1;
      if (p.active) ativos += 1;
      else inativos += 1;
    }
    return { total: products.length, produtos, servicos, ativos, inativos };
  }, [products]);

  const filteredProducts = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return [...products]
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
      .filter((p) => {
        if (filter === 'produto' && p.kind !== 'produto') return false;
        if (filter === 'servico' && p.kind !== 'servico') return false;
        if (filter === 'inativos' && p.active) return false;
        if (!query) return true;
        return (
          p.name.toLowerCase().includes(query) ||
          p.category.toLowerCase().includes(query) ||
          p.description.toLowerCase().includes(query)
        );
      });
  }, [products, filter, searchTerm]);

  const openNewModal = (defaultKind: ProductKind = 'produto') => {
    setFormState({
      id: null,
      kind: defaultKind,
      name: '',
      category: defaultKind === 'servico' ? 'Serviço de Arte' : PRODUCT_CATEGORIES[0],
      unit: defaultKind === 'servico' ? 'serviço' : 'un',
      unitPrice: '',
      costPrice: '',
      description: '',
      active: true,
    });
    setModalError(null);
  };

  const openEditModal = (product: CatalogProduct) => {
    setFormState({
      id: product.id,
      kind: product.kind,
      name: product.name,
      category: product.category || PRODUCT_CATEGORIES[0],
      unit: product.unit || 'un',
      unitPrice: roundMoney(product.unitPrice).toFixed(2),
      costPrice: product.costPrice > 0 ? roundMoney(product.costPrice).toFixed(2) : '',
      description: product.description,
      active: product.active,
    });
    setModalError(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formState) return;
    if (!formState.name.trim()) {
      setModalError('Informe o nome do produto ou serviço.');
      return;
    }
    const parsedPrice = parseFloat(formState.unitPrice.replace(',', '.'));
    const parsedCost = parseFloat(formState.costPrice.replace(',', '.'));
    if (formState.unitPrice.trim() && (!Number.isFinite(parsedPrice) || parsedPrice < 0)) {
      setModalError('Informe um preço de venda válido.');
      return;
    }

    setModalError(null);
    setIsSaving(true);
    try {
      const payload: CreateProductInput = {
        kind: formState.kind,
        name: formState.name.trim(),
        category: formState.category.trim(),
        unit: formState.unit.trim() || 'un',
        unitPrice: Number.isFinite(parsedPrice) ? roundMoney(parsedPrice) : 0,
        costPrice: Number.isFinite(parsedCost) ? roundMoney(parsedCost) : 0,
        description: formState.description.trim(),
        active: formState.active,
      };
      const res = formState.id
        ? await onUpdateProduct(formState.id, payload)
        : await onCreateProduct(payload);
      if (!res.ok) {
        setModalError(res.error);
        return;
      }
      setFormState(null);
      setFeedback(
        formState.id
          ? 'Produto/serviço atualizado com sucesso.'
          : 'Produto/serviço cadastrado e disponível nos orçamentos.',
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleActive = async (product: CatalogProduct) => {
    setErrorBanner(null);
    const res = await onUpdateProduct(product.id, { active: !product.active });
    if (!res.ok) {
      setErrorBanner(res.error);
      return;
    }
    setFeedback(
      `“${product.name}” ${!product.active ? 'reativado' : 'desativado'}.`,
    );
  };

  const handleDelete = async (product: CatalogProduct) => {
    const confirmed = window.confirm(
      `Deseja excluir “${product.name}” do catálogo?`,
    );
    if (!confirmed) return;
    await onDeleteProduct(product.id);
    setFeedback(`“${product.name}” removido do catálogo.`);
  };

  const liveMargin = formState
    ? calculateProductMargin(
        parseFloat(formState.unitPrice.replace(',', '.')) || 0,
        parseFloat(formState.costPrice.replace(',', '.')) || 0,
      )
    : null;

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
              Produtos e Serviços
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
            Catálogo com preços e custos reutilizável diretamente nos orçamentos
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
            onClick={() => openNewModal(filter === 'servico' ? 'servico' : 'produto')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#b86b77] px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#a35a66]"
          >
            <Plus className="h-4 w-4" />
            Novo produto / serviço
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#ebe0d7] bg-white p-4 shadow-2xs">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-[#7c6660]">
            Total cadastrado
          </span>
          <p className="mt-1 text-2xl font-bold tabular-nums text-[#3a2e2b]">
            {stats.total}
          </p>
        </div>
        <div className="rounded-2xl border border-[#e8cfc9] bg-[#fbf0ee] p-4 shadow-2xs">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-[#a55966]">
            Produtos
          </span>
          <p className="mt-1 text-2xl font-bold tabular-nums text-[#8f4452]">
            {stats.produtos}
          </p>
        </div>
        <div className="rounded-2xl border border-[#c8dbe7] bg-[#eef4f8] p-4 shadow-2xs">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-[#3f6b84]">
            Serviços
          </span>
          <p className="mt-1 text-2xl font-bold tabular-nums text-[#2f5368]">
            {stats.servicos}
          </p>
        </div>
        <div className="rounded-2xl border border-[#c9dfd2] bg-[#f1f7f3] p-4 shadow-2xs">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-[#3d6b52]">
            Ativos
          </span>
          <p className="mt-1 text-2xl font-bold tabular-nums text-[#2c523d]">
            {stats.ativos}
          </p>
        </div>
      </div>

      {/* Filters & search */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'todos', label: `Todos (${stats.total})` },
              { id: 'produto', label: `Produtos (${stats.produtos})` },
              { id: 'servico', label: `Serviços (${stats.servicos})` },
              { id: 'inativos', label: `Inativos (${stats.inativos})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                filter === tab.id
                  ? 'bg-[#3a2e2b] text-white'
                  : 'border border-[#e6dad0] bg-white text-[#6c554f] hover:bg-[#f5eee8]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#a08881]" />
          <input
            type="search"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar produto, serviço ou categoria..."
            className="w-full rounded-xl border border-[#e4d7ce] bg-white py-2 pl-9 pr-3 text-xs text-[#3a2e2b] outline-none transition focus:border-[#b86b77]"
          />
        </div>
      </div>

      {/* List */}
      {filteredProducts.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#dfd2c8] bg-white px-6 py-12 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#fbf0ee] text-[#b86b77]">
            <Tag className="h-6 w-6" />
          </div>
          <p className="mt-3 font-display text-2xl font-bold text-[#5a4540]">
            {products.length === 0
              ? 'Nenhum produto ou serviço cadastrado'
              : 'Nenhum item encontrado neste filtro'}
          </p>
          <p className="mt-1 text-xs text-[#8f756d]">
            {products.length === 0
              ? 'Cadastre seus kits de foto-ímã, fotinhas retrô e serviços para preencher orçamentos em 1 clique.'
              : 'Tente trocar o filtro ou ajustar a busca.'}
          </p>
          {products.length === 0 && (
            <button
              type="button"
              onClick={() => openNewModal('produto')}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#b86b77] px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#a35a66]"
            >
              <Plus className="h-4 w-4" />
              Cadastrar primeiro item
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {filteredProducts.map((product) => {
            const margin = calculateProductMargin(
              product.unitPrice,
              product.costPrice,
            );
            return (
              <article
                key={product.id}
                className={`flex flex-col justify-between gap-3 rounded-2xl border bg-white p-4 shadow-xs transition ${
                  product.active
                    ? 'border-[#ebe0d7] hover:border-[#dfc9c0]'
                    : 'border-[#e8e2dd] opacity-75'
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                        product.kind === 'servico'
                          ? 'border-[#c8dbe7] bg-[#eef4f8] text-[#3f6b84]'
                          : 'border-[#e8cfc9] bg-[#fbf0ee] text-[#a55966]'
                      }`}
                    >
                      {product.kind === 'servico' ? (
                        <Briefcase className="h-3 w-3" />
                      ) : (
                        <Package className="h-3 w-3" />
                      )}
                      {product.kind === 'servico' ? 'Serviço' : 'Produto'}
                    </span>
                    {product.category && (
                      <span className="rounded-full bg-[#faf7f4] px-2 py-0.5 text-[10px] font-medium text-[#6c554f] ring-1 ring-[#e6dad0]">
                        {product.category}
                      </span>
                    )}
                    {!product.active && (
                      <span className="rounded-full bg-[#f5f2f0] px-2 py-0.5 text-[10px] font-semibold text-[#766864] ring-1 ring-[#dfd6d1]">
                        Inativo
                      </span>
                    )}
                  </div>

                  <p className="text-sm font-bold text-[#3a2e2b]">
                    {product.name}
                  </p>
                  {product.description && (
                    <p className="text-xs leading-relaxed text-[#7c6660]">
                      {product.description}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-end justify-between gap-2 border-t border-[#f3ebe4] pt-3">
                  <div>
                    <span className="block text-[10px] uppercase tracking-wider text-[#8f756d]">
                      Preço ({product.unit})
                    </span>
                    <span className="text-base font-bold tabular-nums text-[#b86b77]">
                      {formatCurrencyBRL(product.unitPrice)}
                    </span>
                    {product.costPrice > 0 && (
                      <span className="ml-2 text-[11px] text-[#7c6660]">
                        Custo: {formatCurrencyBRL(product.costPrice)}
                        {margin.marginPercent !== null
                          ? ` (${margin.marginPercent}%)`
                          : ''}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEditModal(product)}
                      className="inline-flex items-center gap-1 rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] px-2.5 py-1.5 text-xs font-semibold text-[#5a4540] transition hover:bg-[#f4ece6]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Editar
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleToggleActive(product)}
                      title={product.active ? 'Desativar item' : 'Ativar item'}
                      className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] text-[#6c554f] transition hover:bg-[#f4ece6]"
                    >
                      <Power className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(product)}
                      aria-label={`Excluir ${product.name}`}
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

      {/* Modal */}
      {formState && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="product-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#3a2e2b]/45 p-4 backdrop-blur-[2px]"
        >
          <form
            onSubmit={(e) => void handleSave(e)}
            className="w-full max-w-md rounded-3xl border border-[#ebe0d7] bg-white p-6 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3">
              <h3
                id="product-modal-title"
                className="font-display text-2xl font-bold text-[#3a2e2b]"
              >
                {formState.id ? 'Editar produto / serviço' : 'Novo produto / serviço'}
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
              <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#faf7f4] p-1 ring-1 ring-[#ebe0d7]">
                {(
                  [
                    { id: 'produto', label: 'Produto' },
                    { id: 'servico', label: 'Serviço' },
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
                              unit: opt.id === 'servico' ? 'serviço' : 'un',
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
                  Nome
                </label>
                <input
                  type="text"
                  value={formState.name}
                  onChange={(e) =>
                    setFormState((prev) =>
                      prev ? { ...prev, name: e.target.value } : prev,
                    )
                  }
                  placeholder="Ex.: Kit Foto-Ímã Personalizado (12 un.)"
                  className="w-full rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] px-3 py-2 text-xs outline-none focus:border-[#b86b77] focus:bg-white"
                  required
                />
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
                    {PRODUCT_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#5a4540]">
                    Unidade
                  </label>
                  <select
                    value={formState.unit}
                    onChange={(e) =>
                      setFormState((prev) =>
                        prev ? { ...prev, unit: e.target.value } : prev,
                      )
                    }
                    className="w-full rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] px-3 py-2 text-xs outline-none focus:border-[#b86b77] focus:bg-white"
                  >
                    {PRODUCT_UNITS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#5a4540]">
                    Preço de venda (R$)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={formState.unitPrice}
                    onChange={(e) =>
                      setFormState((prev) =>
                        prev ? { ...prev, unitPrice: e.target.value } : prev,
                      )
                    }
                    placeholder="0,00"
                    className="w-full rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] px-3 py-2 text-xs font-semibold tabular-nums outline-none focus:border-[#b86b77] focus:bg-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#5a4540]">
                    Custo (R$, opcional)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={formState.costPrice}
                    onChange={(e) =>
                      setFormState((prev) =>
                        prev ? { ...prev, costPrice: e.target.value } : prev,
                      )
                    }
                    placeholder="0,00"
                    className="w-full rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] px-3 py-2 text-xs tabular-nums outline-none focus:border-[#b86b77] focus:bg-white"
                  />
                </div>
              </div>

              {liveMargin && formState.unitPrice.trim() && formState.costPrice.trim() && (
                <div className="rounded-xl border border-[#c9dfd2] bg-[#f1f7f3] px-3 py-2 text-[11px] text-[#3d6b52]">
                  Lucro estimado: <strong>{formatCurrencyBRL(liveMargin.profit)}</strong>
                  {liveMargin.marginPercent !== null
                    ? ` (${liveMargin.marginPercent}% de margem)`
                    : ''}
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-medium text-[#5a4540]">
                  Descrição (opcional)
                </label>
                <textarea
                  rows={2}
                  value={formState.description}
                  onChange={(e) =>
                    setFormState((prev) =>
                      prev ? { ...prev, description: e.target.value } : prev,
                    )
                  }
                  placeholder="Detalhes, medidas, prazo ou observações..."
                  className="w-full rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] px-3 py-2 text-xs outline-none focus:border-[#b86b77] focus:bg-white"
                />
              </div>

              <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[#5a4540]">
                <input
                  type="checkbox"
                  checked={formState.active}
                  onChange={(e) =>
                    setFormState((prev) =>
                      prev ? { ...prev, active: e.target.checked } : prev,
                    )
                  }
                  className="h-4 w-4 accent-[#7e9a8b]"
                />
                Item ativo (visível nos orçamentos)
              </label>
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
                {isSaving ? 'Salvando...' : 'Salvar'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
