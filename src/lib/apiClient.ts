export type DatabaseBackend = 'postgres' | 'sqlite' | 'local';

export const AUTH_TOKEN_STORAGE_KEY = 'fluirestore_auth_token_v1';

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(status: number, message: string, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

export function loadAuthToken(): string | null {
  try {
    if (typeof sessionStorage === 'undefined') return null;
    return sessionStorage.getItem(AUTH_TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function saveAuthToken(token: string | null): void {
  try {
    if (typeof sessionStorage === 'undefined') return;
    if (token) {
      sessionStorage.setItem(AUTH_TOKEN_STORAGE_KEY, token);
    } else {
      sessionStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage unavailability
  }
}

const REQUEST_TIMEOUT_MS = 8000;

export async function apiRequest<T>(
  url: string,
  init?: RequestInit & { auth?: boolean },
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((init?.headers as Record<string, string> | undefined) ?? {}),
  };

  if (init?.auth !== false) {
    const token = loadAuthToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }

  try {
    const res = await fetch(url, {
      ...init,
      signal: controller.signal,
      headers,
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new ApiError(
        res.status,
        typeof data?.error === 'string'
          ? data.error
          : `Erro de comunicação com o servidor (${res.status}).`,
        typeof data?.code === 'string' ? data.code : undefined,
      );
    }

    return data as T;
  } finally {
    clearTimeout(timer);
  }
}
