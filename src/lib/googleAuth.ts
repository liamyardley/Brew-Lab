// Google Identity Services token flow for the web: a popup returns a
// short-lived access token (about an hour) straight to the page. There is no
// refresh token and no client secret. A popup can only open from a real tap,
// so background (auto) backups only run while a token from an earlier tap is
// still valid.

import { GOOGLE_CLIENT_ID } from '../config';
import { DRIVE_SCOPE, SCOPE_MESSAGE } from './drive';

interface TokenResponse { access_token?: string; expires_in?: number; scope?: string; error?: string; error_description?: string }
interface TokenClient { requestAccessToken: (o?: { prompt?: string }) => void }
interface GoogleOAuth2 {
  initTokenClient: (cfg: {
    client_id: string; scope: string; prompt?: string;
    callback: (r: TokenResponse) => void; error_callback?: (e: { type?: string; message?: string }) => void;
  }) => TokenClient;
  revoke: (token: string, done?: () => void) => void;
}
declare global {
  interface Window { google?: { accounts?: { oauth2?: GoogleOAuth2 } } }
}

const GIS_SRC = 'https://accounts.google.com/gsi/client';
const TOKEN_KEY = 'brewlab:drive-token';

let gisLoading: Promise<GoogleOAuth2> | null = null;

const loadGis = (): Promise<GoogleOAuth2> => {
  if (window.google?.accounts?.oauth2) return Promise.resolve(window.google.accounts.oauth2);
  if (!gisLoading) {
    gisLoading = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = GIS_SRC;
      s.async = true;
      s.onload = () => (window.google?.accounts?.oauth2 ? resolve(window.google.accounts.oauth2) : reject(new Error('Google sign-in did not load.')));
      s.onerror = () => {
        gisLoading = null;
        reject(new Error('Could not reach Google — check your connection.'));
      };
      document.head.appendChild(s);
    });
  }
  return gisLoading;
};

/** Start loading the sign-in script early so a tap can open the popup straight away. */
export const preloadGoogle = () => {
  loadGis().catch(() => {});
};

interface Cached { token: string; expiresAt: number }

const readCached = (): Cached | null => {
  try {
    const raw = sessionStorage.getItem(TOKEN_KEY);
    const c = raw ? (JSON.parse(raw) as Cached) : null;
    return c && c.expiresAt > Date.now() ? c : null;
  } catch {
    return null;
  }
};

/** A still-valid token from an earlier sign-in in this tab, if any. */
export const cachedToken = (): string | null => readCached()?.token ?? null;

export const forgetToken = () => {
  try { sessionStorage.removeItem(TOKEN_KEY); } catch { /* ignore */ }
};

/**
 * Get a token, opening Google's popup if needed. Must be called from a tap.
 * `consent` forces the account/consent screen (used for the first connect).
 */
export const signIn = async (opts: { consent?: boolean } = {}): Promise<string> => {
  const cached = !opts.consent && readCached();
  if (cached) return cached.token;
  const oauth2 = await loadGis();
  return new Promise((resolve, reject) => {
    const client = oauth2.initTokenClient({
      client_id: GOOGLE_CLIENT_ID,
      scope: DRIVE_SCOPE,
      callback: (r) => {
        if (r.error || !r.access_token) {
          reject(new Error(r.error_description || r.error || 'Google sign-in was cancelled.'));
          return;
        }
        // Google lets people untick individual permissions; without this one every Drive call fails.
        if (r.scope && !r.scope.split(' ').includes(DRIVE_SCOPE)) {
          reject(new Error(SCOPE_MESSAGE));
          return;
        }
        const expiresAt = Date.now() + Math.max(60, (r.expires_in ?? 3600) - 60) * 1000;
        try { sessionStorage.setItem(TOKEN_KEY, JSON.stringify({ token: r.access_token, expiresAt })); } catch { /* private mode */ }
        resolve(r.access_token);
      },
      error_callback: (e) =>
        reject(new Error(e.type === 'popup_closed' ? 'Google sign-in was closed.' : e.type === 'popup_failed_to_open' ? 'The sign-in popup was blocked — allow popups for this site.' : e.message || 'Google sign-in failed.')),
    });
    client.requestAccessToken({ prompt: opts.consent ? 'consent' : '' });
  });
};

/** Sign out of Drive in this app: revoke the grant and drop the token. */
export const signOut = async () => {
  const token = cachedToken();
  forgetToken();
  if (!token) return;
  try {
    const oauth2 = await loadGis();
    await new Promise<void>((done) => oauth2.revoke(token, () => done()));
  } catch { /* already gone */ }
};
