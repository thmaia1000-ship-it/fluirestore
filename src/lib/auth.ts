export const AUTH_STORAGE_KEY = 'fluirestore_auth_session';

export function validateCredentials(username: string, password: string): boolean {
  return username.trim().toLowerCase() === 'fluire' && password === '2404';
}

export function isAuthenticated(): boolean {
  try {
    return typeof sessionStorage !== 'undefined' &&
      sessionStorage.getItem(AUTH_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveAuthSession(): void {
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(AUTH_STORAGE_KEY, '1');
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
}
