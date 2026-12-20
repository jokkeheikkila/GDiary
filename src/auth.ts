const DRIVE_FILE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
const GIS_LOAD_TIMEOUT_MS = 10_000;
const TOKEN_EXPIRY_BUFFER_MS = 60_000;
const STORAGE_TOKEN_KEY = 'gdiary_oauth_token';
// Experimental: cached email passed as GIS `login_hint` on automatic token refreshes
// to skip the account picker. Remove if it causes stale-session or account-switching issues.
export const STORAGE_LOGIN_HINT_KEY = 'gdiary_login_hint';

interface PendingRequest {
  resolve: (token: string) => void;
  reject: (err: Error) => void;
}

interface StoredToken {
  token: string;
  expiresAt: number;
}

let tokenClient: google.accounts.oauth2.TokenClient | null = null;
let accessToken: string | null = null;
let expiresAt = 0;
let pending: PendingRequest | null = null;

function loadStoredToken(): void {
  try {
    const raw = localStorage.getItem(STORAGE_TOKEN_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Partial<StoredToken>;
    if (typeof parsed.token === 'string' && typeof parsed.expiresAt === 'number') {
      if (Date.now() < parsed.expiresAt - TOKEN_EXPIRY_BUFFER_MS) {
        accessToken = parsed.token;
        expiresAt = parsed.expiresAt;
      } else {
        localStorage.removeItem(STORAGE_TOKEN_KEY);
      }
    }
  } catch {
    // ignore storage errors
  }
}

function saveStoredToken(token: string, exp: number): void {
  try {
    localStorage.setItem(STORAGE_TOKEN_KEY, JSON.stringify({ token, expiresAt: exp }));
  } catch {
    // ignore storage errors
  }
}

loadStoredToken();

function waitForGis(): Promise<void> {
  if (window.google?.accounts?.oauth2) {
    return Promise.resolve();
  }

  return new Promise((resolve, reject) => {
    const start = Date.now();
    const timer = window.setInterval(() => {
      if (window.google?.accounts?.oauth2) {
        window.clearInterval(timer);
        resolve();
      } else if (Date.now() - start > GIS_LOAD_TIMEOUT_MS) {
        window.clearInterval(timer);
        reject(new Error('Google Identity Services failed to load. Check your connection and reload.'));
      }
    }, 50);
  });
}

async function getTokenClient(clientId: string): Promise<google.accounts.oauth2.TokenClient> {
  if (tokenClient) return tokenClient;

  await waitForGis();

  tokenClient = window.google.accounts.oauth2.initTokenClient({
    client_id: clientId,
    scope: DRIVE_FILE_SCOPE,
    callback: (response) => {
      const current = pending;
      pending = null;
      if (!current) return;

      if (response.error || !response.access_token) {
        current.reject(
          new Error(response.error_description || response.error || 'Google sign-in failed.')
        );
        return;
      }

      const token = response.access_token;
      accessToken = token;
      const expiresInSec = Number(response.expires_in) || 3600;
      expiresAt = Date.now() + expiresInSec * 1000;
      saveStoredToken(token, expiresAt);
      current.resolve(token);
    },
    error_callback: (err) => {
      const current = pending;
      pending = null;
      if (!current) return;

      const reason =
        err.type === 'popup_closed'
          ? 'Sign-in window was closed.'
          : err.type === 'popup_failed_to_open'
            ? 'Sign-in popup was blocked by your browser.'
            : err.message || 'Authentication error.';
      current.reject(new Error(reason));
    },
  });

  return tokenClient;
}

export function getCachedToken(): string | null {
  if (!accessToken) {
    loadStoredToken();
  }
  if (accessToken && Date.now() < expiresAt - TOKEN_EXPIRY_BUFFER_MS) {
    return accessToken;
  }
  return null;
}

export function getTokenRemainingMinutes(): number {
  if (!getCachedToken()) return 0;
  return Math.max(1, Math.round((expiresAt - Date.now()) / 60_000));
}

export function getLoginHint(): string | null {
  try {
    return localStorage.getItem(STORAGE_LOGIN_HINT_KEY)?.trim() || null;
  } catch {
    return null;
  }
}

export function setLoginHint(email: string | null): void {
  try {
    const trimmed = email?.trim();
    if (trimmed) {
      localStorage.setItem(STORAGE_LOGIN_HINT_KEY, trimmed);
    } else {
      localStorage.removeItem(STORAGE_LOGIN_HINT_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function clearToken(): void {
  accessToken = null;
  expiresAt = 0;
  try {
    localStorage.removeItem(STORAGE_TOKEN_KEY);
  } catch {
    // ignore storage errors
  }
}

export async function requestToken(
  clientId: string,
  prompt: '' | 'consent' | 'select_account' = '',
  options?: { useLoginHint?: boolean }
): Promise<string> {
  const client = await getTokenClient(clientId);

  if (pending) {
    throw new Error('Authentication is already in progress.');
  }

  const loginHint = options?.useLoginHint ? getLoginHint() : null;

  return new Promise<string>((resolve, reject) => {
    pending = { resolve, reject };
    const config: google.accounts.oauth2.OverridableTokenClientConfig = { prompt };
    if (loginHint) {
      config.login_hint = loginHint;
    }
    client.requestAccessToken(config);
  });
}

export async function getValidToken(clientId: string): Promise<string> {
  const cached = getCachedToken();
  if (cached) return cached;
  return requestToken(clientId, '', { useLoginHint: true });
}

export function signOut(): void {
  const token = accessToken;
  clearToken();
  setLoginHint(null);
  if (token && window.google?.accounts?.oauth2) {
    window.google.accounts.oauth2.revoke(token, () => {});
  }
}
