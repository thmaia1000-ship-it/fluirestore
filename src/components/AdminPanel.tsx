import {
  AlertCircle,
  CheckCircle2,
  Cloud,
  Eye,
  EyeOff,
  HardDrive,
  KeyRound,
  Mail,
  Pencil,
  Power,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import type { DatabaseBackend } from '../lib/apiClient';
import {
  buildPasswordRecoveryMailto,
  normalizeUsername,
  PASSWORD_RECOVERY_EMAIL,
  type AuthSession,
  type CreateUserInput,
  type PasswordResetRequest,
  type UpdateUserPatch,
  type UserAccount,
  type UserMutationResult,
  type UserRole,
} from '../lib/auth';

export interface AdminPanelProps {
  users: UserAccount[];
  currentSession: AuthSession;
  resetRequests: PasswordResetRequest[];
  storageMode: DatabaseBackend;
  onCreateUser: (input: CreateUserInput) => Promise<UserMutationResult>;
  onUpdateUser: (id: string, patch: UpdateUserPatch) => Promise<UserMutationResult>;
  onDeleteUser: (id: string) => Promise<UserMutationResult>;
  onUpdateResetStatus: (id: string, status: 'pendente' | 'atendida') => Promise<void>;
  onDeleteResetRequest: (id: string) => Promise<void>;
}

interface FormState {
  editingId: string | null;
  name: string;
  username: string;
  password: string;
  email: string;
  role: UserRole;
  active: boolean;
}

const EMPTY_FORM: FormState = {
  editingId: null,
  name: '',
  username: '',
  password: '',
  email: '',
  role: 'operador',
  active: true,
};

export const AdminPanel: React.FC<AdminPanelProps> = ({
  users,
  currentSession,
  resetRequests,
  storageMode,
  onCreateUser,
  onUpdateUser,
  onDeleteUser,
  onUpdateResetStatus,
  onDeleteResetRequest,
}) => {
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [showPassword, setShowPassword] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'warning'; text: string } | null>(
    null,
  );

  const stats = useMemo(() => {
    const active = users.filter((u) => u.active).length;
    const admins = users.filter((u) => u.role === 'admin' && u.active).length;
    const pendingResets = resetRequests.filter((r) => r.status === 'pendente').length;
    return { total: users.length, active, admins, pendingResets };
  }, [users, resetRequests]);

  const openCreateForm = () => {
    setForm(EMPTY_FORM);
    setShowPassword(false);
    setFormError(null);
    setFormOpen(true);
  };

  const openEditForm = (user: UserAccount) => {
    setForm({
      editingId: user.id,
      name: user.name,
      username: user.username,
      password: '',
      email: user.email,
      role: user.role,
      active: user.active,
    });
    setShowPassword(false);
    setFormError(null);
    setFormOpen(true);
  };

  const closeForm = () => {
    setFormOpen(false);
    setForm(EMPTY_FORM);
    setFormError(null);
  };

  const handleSave = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError(null);
    setIsSaving(true);
    try {
      if (form.editingId) {
        const result = await onUpdateUser(form.editingId, {
          name: form.name,
          username: form.username,
          password: form.password.length > 0 ? form.password : undefined,
          email: form.email,
          role: form.role,
          active: form.active,
        });
        if (!result.ok) {
          setFormError(result.error);
          return;
        }
        setNotice({
          type: 'success',
          text: `Acesso "${result.user?.username}" atualizado com sucesso.`,
        });
        closeForm();
      } else {
        const result = await onCreateUser({
          name: form.name,
          username: form.username,
          password: form.password,
          email: form.email,
          role: form.role,
          active: form.active,
        });
        if (!result.ok) {
          setFormError(result.error);
          return;
        }
        setNotice({
          type: 'success',
          text: `Novo acesso "${result.user?.username}" criado com sucesso.`,
        });
        closeForm();
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleActive = async (user: UserAccount) => {
    const result = await onUpdateUser(user.id, { active: !user.active });
    if (!result.ok) {
      setNotice({ type: 'warning', text: result.error });
      return;
    }
    setNotice({
      type: 'success',
      text: `Acesso "${user.username}" ${
        !user.active ? 'ativado' : 'desativado'
      } com sucesso.`,
    });
  };

  const handleDeleteUser = async (user: UserAccount) => {
    const confirmed = window.confirm(
      `Deseja excluir o acesso "${user.username}" (${user.name})?`,
    );
    if (!confirmed) return;

    const result = await onDeleteUser(user.id);
    if (!result.ok) {
      setNotice({ type: 'warning', text: result.error });
      return;
    }
    if (form.editingId === user.id) {
      closeForm();
    }
    setNotice({
      type: 'success',
      text: `Acesso "${user.username}" excluído.`,
    });
  };

  const handleMarkRequestDone = async (id: string) => {
    await onUpdateResetStatus(id, 'atendida');
  };

  const handleDeleteRequest = async (id: string) => {
    await onDeleteResetRequest(id);
  };

  const handleEditFromRequest = (req: PasswordResetRequest) => {
    const found = users.find(
      (u) => normalizeUsername(u.username) === normalizeUsername(req.username),
    );
    if (!found) {
      setNotice({
        type: 'warning',
        text: `Nenhum usuário cadastrado encontrado com "${req.username}".`,
      });
      return;
    }
    openEditForm(found);
  };

  return (
    <div className="space-y-6">
      {notice && (
        <div
          role="status"
          className={`flex items-center justify-between gap-2 rounded-2xl border px-4 py-3 text-xs font-medium ${
            notice.type === 'warning'
              ? 'border-[#ebd0c7] bg-[#fdf3f0] text-[#94473e]'
              : 'border-[#d2e2d8] bg-[#f2f8f4] text-[#3d644f]'
          }`}
        >
          <div className="flex items-center gap-2">
            {notice.type === 'warning' ? (
              <AlertCircle className="h-4 w-4 shrink-0" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            )}
            <span>{notice.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-[11px] underline opacity-80 hover:opacity-100"
          >
            Fechar
          </button>
        </div>
      )}

      {/* Header & stats */}
      <div className="flex flex-col gap-4 rounded-2xl border border-[#ebe0d7] bg-white p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display flex items-center gap-2 text-2xl font-bold text-[#3a2e2b]">
              <ShieldCheck className="h-5 w-5 text-[#b86b77]" />
              Painel Administrativo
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
          <p className="mt-0.5 text-xs text-[#7c6660]">
            Gerencie usuários, senhas (criptografadas com scrypt) e solicitações de recuperação ({PASSWORD_RECOVERY_EMAIL})
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateForm}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#b86b77] px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#a35a66]"
        >
          <UserPlus className="h-4 w-4" />
          Novo acesso
        </button>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-[#ebe0d7] bg-white p-4 shadow-2xs">
          <p className="text-[11px] font-medium text-[#8f756d]">Total de acessos</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-[#3a2e2b]">
            {stats.total}
          </p>
        </div>
        <div className="rounded-2xl border border-[#ebe0d7] bg-white p-4 shadow-2xs">
          <p className="text-[11px] font-medium text-[#8f756d]">Acessos ativos</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-[#3d6b52]">
            {stats.active}
          </p>
        </div>
        <div className="rounded-2xl border border-[#ebe0d7] bg-white p-4 shadow-2xs">
          <p className="text-[11px] font-medium text-[#8f756d]">Administradores</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-[#b86b77]">
            {stats.admins}
          </p>
        </div>
        <div className="rounded-2xl border border-[#ebe0d7] bg-white p-4 shadow-2xs">
          <p className="text-[11px] font-medium text-[#8f756d]">Pedidos de senha</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-[#9c6621]">
            {stats.pendingResets}
          </p>
        </div>
      </div>

      {/* Create / Edit form */}
      {formOpen && (
        <form
          onSubmit={(e) => void handleSave(e)}
          className="rounded-2xl border border-[#e4c9c3] bg-white p-5 shadow-xs"
        >
          <div className="flex items-center justify-between border-b border-[#f2e9e2] pb-3">
            <h3 className="text-sm font-bold text-[#3a2e2b]">
              {form.editingId ? 'Editar acesso' : 'Criar novo acesso'}
            </h3>
            <button
              type="button"
              onClick={closeForm}
              aria-label="Fechar formulário"
              className="flex h-7 w-7 items-center justify-center rounded-lg text-[#8f756d] hover:bg-[#f4ece6]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {formError && (
            <div
              role="alert"
              className="mt-4 flex items-center gap-2 rounded-xl border border-[#ebd0c7] bg-[#fdf3f0] px-3 py-2 text-xs font-medium text-[#94473e]"
            >
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#5a4540]">
                Nome completo
              </label>
              <input
                type="text"
                value={form.name}
                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                placeholder="Ex.: Mariana Souza"
                className="w-full rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] px-3 py-2 text-sm outline-none focus:border-[#b86b77] focus:bg-white"
                required
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#5a4540]">
                Usuário de login
              </label>
              <input
                type="text"
                value={form.username}
                onChange={(e) => setForm((p) => ({ ...p, username: e.target.value }))}
                placeholder="Ex.: mariana"
                className="w-full rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] px-3 py-2 text-sm outline-none focus:border-[#b86b77] focus:bg-white"
                required
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#5a4540]">
                {form.editingId ? 'Nova senha (opcional)' : 'Senha'}
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={form.password}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, password: e.target.value }))
                  }
                  placeholder={
                    form.editingId ? 'Manter senha atual' : 'Mínimo 4 caracteres'
                  }
                  className="w-full rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] py-2 pl-3 pr-10 text-sm outline-none focus:border-[#b86b77] focus:bg-white"
                  required={!form.editingId}
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-[#8f756d] hover:bg-[#f2e8e2]"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#5a4540]">
                E-mail (opcional)
              </label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                placeholder="email@exemplo.com"
                className="w-full rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] px-3 py-2 text-sm outline-none focus:border-[#b86b77] focus:bg-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#5a4540]">
                Perfil
              </label>
              <select
                value={form.role}
                onChange={(e) =>
                  setForm((p) => ({ ...p, role: e.target.value as UserRole }))
                }
                className="w-full rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] px-3 py-2 text-sm outline-none focus:border-[#b86b77] focus:bg-white"
              >
                <option value="operador">Operador</option>
                <option value="admin">Administrador</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#5a4540]">
                Status
              </label>
              <select
                value={form.active ? 'ativo' : 'inativo'}
                onChange={(e) =>
                  setForm((p) => ({ ...p, active: e.target.value === 'ativo' }))
                }
                className="w-full rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] px-3 py-2 text-sm outline-none focus:border-[#b86b77] focus:bg-white"
              >
                <option value="ativo">Ativo</option>
                <option value="inativo">Inativo</option>
              </select>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap justify-end gap-2 border-t border-[#f2e9e2] pt-3">
            <button
              type="button"
              onClick={closeForm}
              className="rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] px-4 py-2 text-xs font-semibold text-[#5a4540] transition hover:bg-[#f4ece6]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="rounded-xl bg-[#b86b77] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#a35a66] disabled:opacity-60"
            >
              {isSaving
                ? 'Salvando...'
                : form.editingId
                  ? 'Salvar alterações'
                  : 'Criar acesso'}
            </button>
          </div>
        </form>
      )}

      {/* Users list */}
      <section className="rounded-2xl border border-[#ebe0d7] bg-white p-5 shadow-xs">
        <div className="mb-4 flex items-center gap-2">
          <Users className="h-4 w-4 text-[#7e9a8b]" />
          <h3 className="text-sm font-bold text-[#3a2e2b]">
            Acessos cadastrados
          </h3>
        </div>

        <div className="space-y-3">
          {users.map((user) => {
            const isCurrent = user.id === currentSession.userId;
            return (
              <article
                key={user.id}
                className="flex flex-col gap-3 rounded-2xl border border-[#f2e9e2] bg-[#fcfaf8] p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-[#3a2e2b]">
                      {user.name}
                    </span>
                    <span className="rounded-lg bg-white px-2 py-0.5 text-xs font-semibold text-[#7c6660] ring-1 ring-[#e6dad0]">
                      @{user.username}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                        user.role === 'admin'
                          ? 'bg-[#fbf0ee] text-[#a55966]'
                          : 'bg-[#eef4f8] text-[#3f6b84]'
                      }`}
                    >
                      {user.role === 'admin' ? 'Administrador' : 'Operador'}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                        user.active
                          ? 'bg-[#f1f7f3] text-[#3d6b52]'
                          : 'bg-[#f5f2f0] text-[#766864]'
                      }`}
                    >
                      {user.active ? 'Ativo' : 'Inativo'}
                    </span>
                    {isCurrent && (
                      <span className="rounded-full bg-[#fdf5e8] px-2 py-0.5 text-[10px] font-semibold text-[#9c6621]">
                        Sessão atual
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#7c6660]">
                    {user.email || 'Sem e-mail cadastrado'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openEditForm(user)}
                    className="inline-flex items-center gap-1 rounded-xl border border-[#e4d7ce] bg-white px-3 py-1.5 text-xs font-semibold text-[#5a4540] transition hover:bg-[#f4ece6]"
                  >
                    <Pencil className="h-3.5 w-3.5 text-[#b86b77]" />
                    Editar
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleActive(user)}
                    title={user.active ? 'Desativar acesso' : 'Ativar acesso'}
                    className="inline-flex items-center gap-1 rounded-xl border border-[#e4d7ce] bg-white px-3 py-1.5 text-xs font-semibold text-[#5a4540] transition hover:bg-[#f4ece6]"
                  >
                    <Power className="h-3.5 w-3.5 text-[#7e9a8b]" />
                    {user.active ? 'Desativar' : 'Ativar'}
                  </button>
                  {!user.isPrimaryAdmin && !isCurrent && (
                    <button
                      type="button"
                      onClick={() => handleDeleteUser(user)}
                      aria-label={`Excluir acesso ${user.username}`}
                      className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#edd5d3] bg-[#fdf4f3] text-[#a54b47] transition hover:bg-[#fae6e4]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Password reset requests */}
      <section className="rounded-2xl border border-[#ebe0d7] bg-white p-5 shadow-xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-[#b86b77]" />
            <h3 className="text-sm font-bold text-[#3a2e2b]">
              Solicitações de recuperação de senha
            </h3>
          </div>
          <span className="text-[11px] text-[#7c6660]">
            Destino de e-mail: <strong>{PASSWORD_RECOVERY_EMAIL}</strong>
          </span>
        </div>

        {resetRequests.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[#e4d7ce] bg-[#fcfaf8] py-6 text-center text-xs text-[#8f756d]">
            Nenhuma solicitação registrada neste navegador.
          </p>
        ) : (
          <div className="space-y-2.5">
            {[...resetRequests]
              .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
              .map((req) => {
                const mail = buildPasswordRecoveryMailto({
                  username: req.username,
                  contact: req.contact,
                  note: req.note,
                  requestedAt: req.createdAt,
                });
                return (
                  <article
                    key={req.id}
                    className="flex flex-col gap-3 rounded-xl border border-[#f2e9e2] bg-[#fcfaf8] p-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="space-y-1 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-[#3a2e2b]">
                          @{req.username}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                            req.status === 'pendente'
                              ? 'bg-[#fdf5e8] text-[#9c6621]'
                              : 'bg-[#f1f7f3] text-[#3d6b52]'
                          }`}
                        >
                          {req.status === 'pendente' ? 'Pendente' : 'Atendida'}
                        </span>
                        <span className="text-[11px] text-[#8f756d]">
                          {new Date(req.createdAt).toLocaleString('pt-BR')}
                        </span>
                      </div>
                      {req.contact && (
                        <p className="text-[#6c554f]">Retorno: {req.contact}</p>
                      )}
                      {req.note && (
                        <p className="text-[#7c6660]">Obs.: {req.note}</p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleEditFromRequest(req)}
                        className="inline-flex items-center gap-1 rounded-xl border border-[#e4d7ce] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#5a4540] transition hover:bg-[#f4ece6]"
                      >
                        <KeyRound className="h-3.5 w-3.5 text-[#b86b77]" />
                        Redefinir senha
                      </button>
                      <a
                        href={mail.mailtoUrl}
                        className="inline-flex items-center gap-1 rounded-xl border border-[#e4d7ce] bg-white px-2.5 py-1.5 text-xs font-medium text-[#5a4540] transition hover:bg-[#f4ece6]"
                      >
                        <Mail className="h-3.5 w-3.5 text-[#7e9a8b]" />
                        E-mail
                      </a>
                      {req.status === 'pendente' && (
                        <button
                          type="button"
                          onClick={() => handleMarkRequestDone(req.id)}
                          className="inline-flex items-center gap-1 rounded-xl bg-[#7e9a8b] px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#6d8879]"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Concluir
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDeleteRequest(req.id)}
                        aria-label="Excluir solicitação"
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
      </section>

      <section className="rounded-2xl border border-[#ebe0d7] bg-[#fcf8f5] p-4 text-[11px] leading-relaxed text-[#7c6660]">
        <p className="font-semibold text-[#5a4540]">
          Banco de dados e segurança das senhas
        </p>
        <p className="mt-1">
          {storageMode === 'postgres'
            ? 'Os acessos, senhas (hash scrypt), orçamentos, logo e pedidos de recuperação estão salvos no banco PostgreSQL compartilhado.'
            : storageMode === 'sqlite'
              ? 'Os acessos, senhas (hash scrypt), orçamentos, logo e pedidos de recuperação estão salvos no banco SQLite do servidor (data/fluirestore.db).'
              : 'Servidor indisponível no momento — operando em modo local neste navegador.'}{' '}
          As solicitações de “Esqueci a senha” abrem seu cliente de e-mail para{' '}
          <strong>{PASSWORD_RECOVERY_EMAIL}</strong> e também ficam listadas acima.
        </p>
      </section>
    </div>
  );
};
