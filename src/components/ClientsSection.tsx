import {
  AlertCircle,
  CheckCircle2,
  Cloud,
  HardDrive,
  Mail,
  MapPin,
  MessageCircle,
  Pencil,
  Phone,
  Plus,
  Power,
  RefreshCw,
  Search,
  Trash2,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import type { DatabaseBackend } from '../lib/apiClient';
import type { ClientRecord, CreateClientInput } from '../lib/catalog';
import { normalizeWhatsAppPhone } from '../lib/quotes';

type ClientFilter = 'todos' | 'ativos' | 'inativos';

export interface ClientsSectionProps {
  clients: ClientRecord[];
  storageMode: DatabaseBackend;
  isSyncing: boolean;
  onRefresh: () => Promise<void>;
  onCreateClient: (
    input: CreateClientInput,
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  onUpdateClient: (
    clientId: string,
    input: Partial<CreateClientInput>,
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  onDeleteClient: (clientId: string) => Promise<void>;
}

interface ClientFormState {
  id: string | null;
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

export const ClientsSection: React.FC<ClientsSectionProps> = ({
  clients,
  storageMode,
  isSyncing,
  onRefresh,
  onCreateClient,
  onUpdateClient,
  onDeleteClient,
}) => {
  const [filter, setFilter] = useState<ClientFilter>('todos');
  const [searchTerm, setSearchTerm] = useState('');
  const [formState, setFormState] = useState<ClientFormState | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const stats = useMemo(() => {
    let ativos = 0;
    let inativos = 0;
    let comWhatsapp = 0;
    for (const c of clients) {
      if (c.active) ativos += 1;
      else inativos += 1;
      if (normalizeWhatsAppPhone(c.phone)) comWhatsapp += 1;
    }
    return { total: clients.length, ativos, inativos, comWhatsapp };
  }, [clients]);

  const filteredClients = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return [...clients]
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
      .filter((c) => {
        if (filter === 'ativos' && !c.active) return false;
        if (filter === 'inativos' && c.active) return false;
        if (!query) return true;
        return (
          c.name.toLowerCase().includes(query) ||
          c.phone.toLowerCase().includes(query) ||
          c.email.toLowerCase().includes(query) ||
          c.instagram.toLowerCase().includes(query) ||
          c.city.toLowerCase().includes(query) ||
          c.document.toLowerCase().includes(query)
        );
      });
  }, [clients, filter, searchTerm]);

  const openNewModal = () => {
    setFormState({
      id: null,
      name: '',
      phone: '',
      email: '',
      document: '',
      instagram: '',
      address: '',
      city: '',
      notes: '',
      active: true,
    });
    setModalError(null);
  };

  const openEditModal = (client: ClientRecord) => {
    setFormState({
      id: client.id,
      name: client.name,
      phone: client.phone,
      email: client.email,
      document: client.document,
      instagram: client.instagram,
      address: client.address,
      city: client.city,
      notes: client.notes,
      active: client.active,
    });
    setModalError(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formState) return;
    if (!formState.name.trim()) {
      setModalError('Informe o nome do cliente.');
      return;
    }

    setModalError(null);
    setIsSaving(true);
    try {
      const payload: CreateClientInput = {
        name: formState.name.trim(),
        phone: formState.phone.trim(),
        email: formState.email.trim(),
        document: formState.document.trim(),
        instagram: formState.instagram.trim(),
        address: formState.address.trim(),
        city: formState.city.trim(),
        notes: formState.notes.trim(),
        active: formState.active,
      };
      const res = formState.id
        ? await onUpdateClient(formState.id, payload)
        : await onCreateClient(payload);
      if (!res.ok) {
        setModalError(res.error);
        return;
      }
      setFormState(null);
      setFeedback(
        formState.id
          ? 'Cliente atualizado com sucesso.'
          : 'Cliente cadastrado e disponível nos orçamentos.',
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleActive = async (client: ClientRecord) => {
    setErrorBanner(null);
    const res = await onUpdateClient(client.id, { active: !client.active });
    if (!res.ok) {
      setErrorBanner(res.error);
      return;
    }
    setFeedback(
      `Cliente “${client.name}” ${!client.active ? 'reativado' : 'desativado'}.`,
    );
  };

  const handleDelete = async (client: ClientRecord) => {
    const confirmed = window.confirm(
      `Deseja excluir o cliente “${client.name}”?`,
    );
    if (!confirmed) return;
    await onDeleteClient(client.id);
    setFeedback(`Cliente “${client.name}” removido.`);
  };

  const openWhatsApp = (client: ClientRecord) => {
    const phone = normalizeWhatsAppPhone(client.phone);
    if (!phone) return;
    const msg = `Olá, *${client.name}*! Tudo bem? ✨`;
    window.open(
      `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`,
      '_blank',
      'noopener,noreferrer',
    );
  };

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
              Cadastro de Clientes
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
            Mantenha contatos e endereços organizados para preencher orçamentos rapidamente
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
            onClick={openNewModal}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#b86b77] px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#a35a66]"
          >
            <Plus className="h-4 w-4" />
            Novo cliente
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-[#ebe0d7] bg-white p-4 shadow-2xs">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-[#7c6660]">
            Clientes cadastrados
          </span>
          <p className="mt-1 text-2xl font-bold tabular-nums text-[#3a2e2b]">
            {stats.total}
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
        <div className="rounded-2xl border border-[#bfe4ce] bg-[#eef9f2] p-4 shadow-2xs">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-[#1f7543]">
            Com WhatsApp
          </span>
          <p className="mt-1 text-2xl font-bold tabular-nums text-[#1f7543]">
            {stats.comWhatsapp}
          </p>
        </div>
      </div>

      {/* Filters & search */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'todos', label: `Todos (${stats.total})` },
              { id: 'ativos', label: `Ativos (${stats.ativos})` },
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
            placeholder="Buscar nome, telefone, e-mail, cidade..."
            className="w-full rounded-xl border border-[#e4d7ce] bg-white py-2 pl-9 pr-3 text-xs text-[#3a2e2b] outline-none transition focus:border-[#b86b77]"
          />
        </div>
      </div>

      {/* List */}
      {filteredClients.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#dfd2c8] bg-white px-6 py-12 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#f1f7f3] text-[#7e9a8b]">
            <Users className="h-6 w-6" />
          </div>
          <p className="mt-3 font-display text-2xl font-bold text-[#5a4540]">
            {clients.length === 0
              ? 'Nenhum cliente cadastrado ainda'
              : 'Nenhum cliente encontrado neste filtro'}
          </p>
          <p className="mt-1 text-xs text-[#8f756d]">
            {clients.length === 0
              ? 'Cadastre seus clientes para agilizar orçamentos e contato direto pelo WhatsApp.'
              : 'Tente trocar o filtro ou ajustar a busca.'}
          </p>
          {clients.length === 0 && (
            <button
              type="button"
              onClick={openNewModal}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#b86b77] px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#a35a66]"
            >
              <Plus className="h-4 w-4" />
              Cadastrar primeiro cliente
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {filteredClients.map((client) => {
            const hasWhatsApp = Boolean(normalizeWhatsAppPhone(client.phone));
            return (
              <article
                key={client.id}
                className={`flex flex-col justify-between gap-3 rounded-2xl border bg-white p-4 shadow-xs transition ${
                  client.active
                    ? 'border-[#ebe0d7] hover:border-[#dfc9c0]'
                    : 'border-[#e8e2dd] opacity-75'
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="text-sm font-bold text-[#3a2e2b]">
                      {client.name}
                    </p>
                    {!client.active && (
                      <span className="rounded-full bg-[#f5f2f0] px-2 py-0.5 text-[10px] font-semibold text-[#766864] ring-1 ring-[#dfd6d1]">
                        Inativo
                      </span>
                    )}
                    {client.instagram && (
                      <span className="rounded-full bg-[#fbf0ee] px-2 py-0.5 text-[10px] font-semibold text-[#a55966]">
                        {client.instagram.startsWith('@')
                          ? client.instagram
                          : `@${client.instagram}`}
                      </span>
                    )}
                  </div>

                  <div className="space-y-1 text-xs text-[#6c554f]">
                    {client.phone && (
                      <p className="flex items-center gap-1.5">
                        <Phone className="h-3.5 w-3.5 text-[#7e9a8b]" />
                        {client.phone}
                      </p>
                    )}
                    {client.email && (
                      <p className="flex items-center gap-1.5">
                        <Mail className="h-3.5 w-3.5 text-[#b86b77]" />
                        {client.email}
                      </p>
                    )}
                    {(client.address || client.city) && (
                      <p className="flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 text-[#9e7052]" />
                        {[client.address, client.city].filter(Boolean).join(' · ')}
                      </p>
                    )}
                    {client.document && (
                      <p className="text-[11px] text-[#8f756d]">
                        CPF/CNPJ: {client.document}
                      </p>
                    )}
                    {client.notes && (
                      <p className="text-[11px] italic text-[#8f756d]">
                        {client.notes}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-1.5 border-t border-[#f3ebe4] pt-3">
                  {hasWhatsApp && (
                    <button
                      type="button"
                      onClick={() => openWhatsApp(client)}
                      className="inline-flex items-center gap-1 rounded-xl border border-[#bfe4ce] bg-[#eef9f2] px-2.5 py-1.5 text-xs font-semibold text-[#1f7543] transition hover:bg-[#e1f4e8]"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      WhatsApp
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openEditModal(client)}
                    className="inline-flex items-center gap-1 rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] px-2.5 py-1.5 text-xs font-semibold text-[#5a4540] transition hover:bg-[#f4ece6]"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Editar
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleToggleActive(client)}
                    title={client.active ? 'Desativar cliente' : 'Ativar cliente'}
                    className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] text-[#6c554f] transition hover:bg-[#f4ece6]"
                  >
                    <Power className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(client)}
                    aria-label={`Excluir cliente ${client.name}`}
                    className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#edd5d3] bg-[#fdf4f3] text-[#a54b47] transition hover:bg-[#fae6e4]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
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
          aria-labelledby="client-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#3a2e2b]/45 p-4 backdrop-blur-[2px]"
        >
          <form
            onSubmit={(e) => void handleSave(e)}
            className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-3xl border border-[#ebe0d7] bg-white p-6 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3">
              <h3
                id="client-modal-title"
                className="font-display text-2xl font-bold text-[#3a2e2b]"
              >
                {formState.id ? 'Editar cliente' : 'Novo cliente'}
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
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5a4540]">
                  Nome completo
                </label>
                <input
                  type="text"
                  value={formState.name}
                  onChange={(e) =>
                    setFormState((prev) =>
                      prev ? { ...prev, name: e.target.value } : prev,
                    )
                  }
                  placeholder="Ex.: Maria Clara Silva"
                  className="w-full rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] px-3 py-2 text-xs outline-none focus:border-[#b86b77] focus:bg-white"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#5a4540]">
                    Telefone / WhatsApp
                  </label>
                  <input
                    type="text"
                    value={formState.phone}
                    onChange={(e) =>
                      setFormState((prev) =>
                        prev ? { ...prev, phone: e.target.value } : prev,
                      )
                    }
                    placeholder="(00) 00000-0000"
                    className="w-full rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] px-3 py-2 text-xs outline-none focus:border-[#b86b77] focus:bg-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#5a4540]">
                    Instagram
                  </label>
                  <input
                    type="text"
                    value={formState.instagram}
                    onChange={(e) =>
                      setFormState((prev) =>
                        prev ? { ...prev, instagram: e.target.value } : prev,
                      )
                    }
                    placeholder="@cliente"
                    className="w-full rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] px-3 py-2 text-xs outline-none focus:border-[#b86b77] focus:bg-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#5a4540]">
                    E-mail
                  </label>
                  <input
                    type="email"
                    value={formState.email}
                    onChange={(e) =>
                      setFormState((prev) =>
                        prev ? { ...prev, email: e.target.value } : prev,
                      )
                    }
                    placeholder="cliente@exemplo.com"
                    className="w-full rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] px-3 py-2 text-xs outline-none focus:border-[#b86b77] focus:bg-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#5a4540]">
                    CPF / CNPJ
                  </label>
                  <input
                    type="text"
                    value={formState.document}
                    onChange={(e) =>
                      setFormState((prev) =>
                        prev ? { ...prev, document: e.target.value } : prev,
                      )
                    }
                    placeholder="Opcional"
                    className="w-full rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] px-3 py-2 text-xs outline-none focus:border-[#b86b77] focus:bg-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="mb-1 block text-xs font-medium text-[#5a4540]">
                    Endereço
                  </label>
                  <input
                    type="text"
                    value={formState.address}
                    onChange={(e) =>
                      setFormState((prev) =>
                        prev ? { ...prev, address: e.target.value } : prev,
                      )
                    }
                    placeholder="Rua, nº, bairro"
                    className="w-full rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] px-3 py-2 text-xs outline-none focus:border-[#b86b77] focus:bg-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#5a4540]">
                    Cidade
                  </label>
                  <input
                    type="text"
                    value={formState.city}
                    onChange={(e) =>
                      setFormState((prev) =>
                        prev ? { ...prev, city: e.target.value } : prev,
                      )
                    }
                    placeholder="Manaus/AM"
                    className="w-full rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] px-3 py-2 text-xs outline-none focus:border-[#b86b77] focus:bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#5a4540]">
                  Observações
                </label>
                <textarea
                  rows={2}
                  value={formState.notes}
                  onChange={(e) =>
                    setFormState((prev) =>
                      prev ? { ...prev, notes: e.target.value } : prev,
                    )
                  }
                  placeholder="Preferências de entrega, data comemorativa..."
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
                Cliente ativo (visível nos orçamentos)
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
