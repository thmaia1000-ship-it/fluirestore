import { apiRequest, saveAuthToken, type DatabaseBackend } from './apiClient';

export const DEFAULT_ADMIN_USERNAME = 'fluire';
export const DEFAULT_ADMIN_PASSWORD = '240424';
export const PASSWORD_RECOVERY_EMAIL = 'br3tech.am@gmail.com';

export const AUTH_STORAGE_KEY = 'fluirestore_auth_session_v2';
export const USERS_STORAGE_KEY = 'fluirestore_users_v1';
export const RESET_REQUESTS_STORAGE_KEY = 'fluirestore_reset_requests_v1';

export type UserRole = 'admin' | 'operador';

export interface UserAccount {
  id: string;
  name: string;
  username: string;
  password?: string;
  email: string;
  role: UserRole;
  active: boolean;
  isPrimaryAdmin?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AuthSession {
  userId: string;
  username: string;
  name: string;
  role: UserRole;
}

export interface PasswordResetRequest {
  id: string;
  username: string;
  contact: string;
  note: string;
  status: 'pendente' | 'atendida';
  createdAt: string;
}

export interface AuthResult {
  ok: boolean;
  user?: UserAccount;
  error?: string;
}

export type UserMutationResult =
  | { ok: true; users: UserAccount[]; user?: UserAccount }
  | { ok: false; error: string };

function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function normalizeUsername(username: string): string {
  return username.trim().toLowerCase();
}

export function createDefaultAdminAccount(): UserAccount {
  const now = new Date().toISOString();
  return {
    id: 'user-admin-fluire',
    name: 'Administrador FluireStore',
    username: DEFAULT_ADMIN_USERNAME,
    password: DEFAULT_ADMIN_PASSWORD,
    email: PASSWORD_RECOVERY_EMAIL,
    role: 'admin',
    active: true,
    isPrimaryAdmin: true,
    createdAt: now,
    updatedAt: now,
  };
}

export function loadUsers(): UserAccount[] {
  try {
    if (typeof localStorage === 'undefined') {
      return [createDefaultAdminAccount()];
    }
    const raw = localStorage.getItem(USERS_STORAGE_KEY);
    if (!raw) {
      const defaults = [createDefaultAdminAccount()];
      localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(defaults));
      return defaults;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return [createDefaultAdminAccount()];
    }
    const valid: UserAccount[] = parsed
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .map((item) => ({
        id: typeof item.id === 'string' && item.id ? item.id : createId('user'),
        name: typeof item.name === 'string' && item.name.trim() ? item.name.trim() : 'Usuário',
        username: typeof item.username === 'string' ? item.username.trim() : '',
        password: typeof item.password === 'string' ? item.password : '',
        email: typeof item.email === 'string' ? item.email.trim() : '',
        role: (item.role === 'admin' ? 'admin' : 'operador') as UserRole,
        active: item.active !== false,
        isPrimaryAdmin: item.isPrimaryAdmin === true,
        createdAt: typeof item.createdAt === 'string' ? item.createdAt : new Date().toISOString(),
        updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : new Date().toISOString(),
      }))
      .filter((u) => u.username.length > 0 && u.password.length > 0);

    return valid.length > 0 ? valid : [createDefaultAdminAccount()];
  } catch {
    return [createDefaultAdminAccount()];
  }
}

export function saveUsers(users: readonly UserAccount[]): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(users));
    }
  } catch {
    // Ignore storage unavailability
  }
}

export function authenticateUser(
  username: string,
  password: string,
  users: readonly UserAccount[] = loadUsers(),
): AuthResult {
  const normalized = normalizeUsername(username);
  if (!normalized || !password) {
    return { ok: false, error: 'Informe o usuário e a senha.' };
  }

  const found = users.find((u) => normalizeUsername(u.username) === normalized);
  if (!found || found.password !== password) {
    return {
      ok: false,
      error: 'Usuário ou senha inválidos. Verifique os dados e tente novamente.',
    };
  }

  if (!found.active) {
    return {
      ok: false,
      error: 'Este acesso está desativado. Procure o administrador.',
    };
  }

  return { ok: true, user: found };
}

export function validateCredentials(
  username: string,
  password: string,
  users: readonly UserAccount[] = [createDefaultAdminAccount()],
): boolean {
  return authenticateUser(username, password, users).ok;
}

export function createSessionFromUser(user: UserAccount): AuthSession {
  return {
    userId: user.id,
    username: user.username,
    name: user.name,
    role: user.role,
  };
}

export function loadAuthSession(): AuthSession | null {
  try {
    if (typeof sessionStorage === 'undefined') return null;
    const raw = sessionStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed === 'object' &&
      typeof parsed.userId === 'string' &&
      typeof parsed.username === 'string'
    ) {
      return {
        userId: parsed.userId,
        username: parsed.username,
        name: typeof parsed.name === 'string' ? parsed.name : parsed.username,
        role: parsed.role === 'admin' ? 'admin' : 'operador',
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function isAuthenticated(): boolean {
  return loadAuthSession() !== null;
}

export function saveAuthSession(session: AuthSession): void {
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
    }
  } catch {
    // Ignore storage unavailability
  }
}

export function clearAuthSession(): void {
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.removeItem(AUTH_STORAGE_KEY);
    }
  } catch {
    // Ignore storage unavailability
  }
  saveAuthToken(null);
}

// ==================== REMOTE DATABASE API ====================

export interface LoginApiResponse {
  session: AuthSession;
  token: string;
  backend: Exclude<DatabaseBackend, 'local'>;
}

export async function loginWithServer(
  username: string,
  password: string,
): Promise<LoginApiResponse> {
  return apiRequest<LoginApiResponse>('/api/auth/login', {
    method: 'POST',
    auth: false,
    body: JSON.stringify({ username, password }),
  });
}

export async function fetchUsersFromServer(): Promise<{
  users: UserAccount[];
  backend: Exclude<DatabaseBackend, 'local'>;
}> {
  return apiRequest('/api/users', { method: 'GET' });
}

export async function createUserOnServer(input: CreateUserInput): Promise<{
  user: UserAccount;
  users: UserAccount[];
  backend: Exclude<DatabaseBackend, 'local'>;
}> {
  return apiRequest('/api/users', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function updateUserOnServer(
  id: string,
  patch: UpdateUserPatch,
): Promise<{
  user: UserAccount;
  users: UserAccount[];
  backend: Exclude<DatabaseBackend, 'local'>;
}> {
  return apiRequest(`/api/users/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(patch),
  });
}

export async function deleteUserOnServer(id: string): Promise<{
  deleted: boolean;
  users: UserAccount[];
  backend: Exclude<DatabaseBackend, 'local'>;
}> {
  return apiRequest(`/api/users/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function submitResetRequestOnServer(input: {
  username: string;
  contact?: string;
  note?: string;
}): Promise<{
  request: PasswordResetRequest;
  backend: Exclude<DatabaseBackend, 'local'>;
}> {
  return apiRequest('/api/auth/reset-requests', {
    method: 'POST',
    auth: false,
    body: JSON.stringify(input),
  });
}

export async function fetchResetRequestsFromServer(): Promise<{
  requests: PasswordResetRequest[];
  backend: Exclude<DatabaseBackend, 'local'>;
}> {
  return apiRequest('/api/auth/reset-requests', { method: 'GET' });
}

export async function updateResetRequestStatusOnServer(
  id: string,
  status: 'pendente' | 'atendida',
): Promise<{
  requests: PasswordResetRequest[];
  backend: Exclude<DatabaseBackend, 'local'>;
}> {
  return apiRequest(`/api/auth/reset-requests/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify({ status }),
  });
}

export async function deleteResetRequestOnServer(id: string): Promise<{
  requests: PasswordResetRequest[];
  backend: Exclude<DatabaseBackend, 'local'>;
}> {
  return apiRequest(`/api/auth/reset-requests/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function fetchLogoFromServer(): Promise<{
  logoDataUrl: string | null;
  backend: Exclude<DatabaseBackend, 'local'>;
}> {
  return apiRequest('/api/settings/logo', { method: 'GET', auth: false });
}

export async function saveLogoOnServer(logoDataUrl: string | null): Promise<{
  logoDataUrl: string | null;
  backend: Exclude<DatabaseBackend, 'local'>;
}> {
  return apiRequest('/api/settings/logo', {
    method: 'PUT',
    body: JSON.stringify({ logoDataUrl }),
  });
}

export interface CreateUserInput {
  name: string;
  username: string;
  password: string;
  email: string;
  role: UserRole;
  active: boolean;
}

export function createUserAccount(
  users: readonly UserAccount[],
  input: CreateUserInput,
): UserMutationResult {
  const name = input.name.trim();
  const username = input.username.trim();
  const normalized = normalizeUsername(username);
  const password = input.password;
  const email = input.email.trim();

  if (!name) return { ok: false, error: 'Informe o nome completo.' };
  if (!username) return { ok: false, error: 'Informe o nome de usuário.' };
  if (/\s/.test(username)) {
    return { ok: false, error: 'O nome de usuário não pode conter espaços.' };
  }
  if (password.length < 4) {
    return { ok: false, error: 'A senha deve ter pelo menos 4 caracteres.' };
  }
  if (users.some((u) => normalizeUsername(u.username) === normalized)) {
    return { ok: false, error: `Já existe um acesso com o usuário "${username}".` };
  }

  const now = new Date().toISOString();
  const newUser: UserAccount = {
    id: createId('user'),
    name,
    username,
    password,
    email,
    role: input.role,
    active: input.active,
    isPrimaryAdmin: false,
    createdAt: now,
    updatedAt: now,
  };

  return { ok: true, users: [...users, newUser], user: newUser };
}

export interface UpdateUserPatch {
  name?: string;
  username?: string;
  password?: string;
  email?: string;
  role?: UserRole;
  active?: boolean;
}

export function updateUserAccount(
  users: readonly UserAccount[],
  id: string,
  patch: UpdateUserPatch,
): UserMutationResult {
  const target = users.find((u) => u.id === id);
  if (!target) {
    return { ok: false, error: 'Usuário não encontrado.' };
  }

  const nextName = patch.name !== undefined ? patch.name.trim() : target.name;
  const nextUsername = patch.username !== undefined ? patch.username.trim() : target.username;
  const nextNormalized = normalizeUsername(nextUsername);
  const nextPassword =
    patch.password !== undefined && patch.password.length > 0
      ? patch.password
      : (target.password ?? '');
  const nextEmail = patch.email !== undefined ? patch.email.trim() : target.email;
  const nextRole = patch.role ?? target.role;
  const nextActive = patch.active ?? target.active;

  if (!nextName) return { ok: false, error: 'Informe o nome completo.' };
  if (!nextUsername) return { ok: false, error: 'Informe o nome de usuário.' };
  if (/\s/.test(nextUsername)) {
    return { ok: false, error: 'O nome de usuário não pode conter espaços.' };
  }
  if (nextPassword.length < 4) {
    return { ok: false, error: 'A senha deve ter pelo menos 4 caracteres.' };
  }
  if (
    users.some(
      (u) => u.id !== id && normalizeUsername(u.username) === nextNormalized,
    )
  ) {
    return { ok: false, error: `Já existe outro acesso com o usuário "${nextUsername}".` };
  }

  const updatedUser: UserAccount = {
    ...target,
    name: nextName,
    username: nextUsername,
    password: nextPassword,
    email: nextEmail,
    role: nextRole,
    active: nextActive,
    updatedAt: new Date().toISOString(),
  };

  const nextUsers = users.map((u) => (u.id === id ? updatedUser : u));
  const activeAdmins = nextUsers.filter((u) => u.role === 'admin' && u.active);
  if (activeAdmins.length === 0) {
    return {
      ok: false,
      error: 'É necessário manter pelo menos um administrador ativo.',
    };
  }

  return { ok: true, users: nextUsers, user: updatedUser };
}

export function deleteUserAccount(
  users: readonly UserAccount[],
  id: string,
  currentUserId?: string,
): UserMutationResult {
  const target = users.find((u) => u.id === id);
  if (!target) {
    return { ok: false, error: 'Usuário não encontrado.' };
  }
  if (target.isPrimaryAdmin) {
    return { ok: false, error: 'O administrador principal não pode ser excluído.' };
  }
  if (currentUserId && target.id === currentUserId) {
    return { ok: false, error: 'Você não pode excluir o próprio acesso em uso.' };
  }

  const nextUsers = users.filter((u) => u.id !== id);
  const activeAdmins = nextUsers.filter((u) => u.role === 'admin' && u.active);
  if (activeAdmins.length === 0) {
    return {
      ok: false,
      error: 'É necessário manter pelo menos um administrador ativo.',
    };
  }

  return { ok: true, users: nextUsers };
}

export function loadResetRequests(): PasswordResetRequest[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(RESET_REQUESTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .map((item) => ({
        id: typeof item.id === 'string' ? item.id : createId('reset'),
        username: typeof item.username === 'string' ? item.username : '',
        contact: typeof item.contact === 'string' ? item.contact : '',
        note: typeof item.note === 'string' ? item.note : '',
        status: (item.status === 'atendida' ? 'atendida' : 'pendente') as PasswordResetRequest['status'],
        createdAt: typeof item.createdAt === 'string' ? item.createdAt : new Date().toISOString(),
      }))
      .filter((req) => req.username.length > 0);
  } catch {
    return [];
  }
}

export function saveResetRequests(requests: readonly PasswordResetRequest[]): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(RESET_REQUESTS_STORAGE_KEY, JSON.stringify(requests));
    }
  } catch {
    // Ignore storage unavailability
  }
}

export function createResetRequest(input: {
  username: string;
  contact?: string;
  note?: string;
}): PasswordResetRequest {
  return {
    id: createId('reset'),
    username: input.username.trim(),
    contact: (input.contact ?? '').trim(),
    note: (input.note ?? '').trim(),
    status: 'pendente',
    createdAt: new Date().toISOString(),
  };
}

export interface RecoveryMailData {
  to: string;
  subject: string;
  body: string;
  mailtoUrl: string;
}

export function buildPasswordRecoveryMailto(input: {
  username: string;
  contact?: string;
  note?: string;
  requestedAt?: string;
}): RecoveryMailData {
  const timestamp = input.requestedAt
    ? new Date(input.requestedAt).toLocaleString('pt-BR')
    : new Date().toLocaleString('pt-BR');
  const subject = `FluireStore - Solicitação de recuperação de senha (${input.username.trim()})`;
  const lines = [
    'Olá,',
    '',
    'Foi solicitada a recuperação de senha para acesso ao sistema FluireStore.',
    '',
    `Usuário: ${input.username.trim()}`,
    `Contato para retorno: ${input.contact?.trim() || 'Não informado'}`,
    `Observação: ${input.note?.trim() || 'Nenhuma'}`,
    `Data/Hora: ${timestamp}`,
    '',
    'Por favor, realize a redefinição ou informe a nova senha no Painel Administrativo.',
  ];
  const body = lines.join('\n');
  const mailtoUrl = `mailto:${PASSWORD_RECOVERY_EMAIL}?subject=${encodeURIComponent(
    subject,
  )}&body=${encodeURIComponent(body)}`;

  return {
    to: PASSWORD_RECOVERY_EMAIL,
    subject,
    body,
    mailtoUrl,
  };
}
