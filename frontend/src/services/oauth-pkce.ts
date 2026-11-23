/**
 * PKCE (Proof Key for Code Exchange) helpers for Google OAuth native app flow.
 *
 * Implements RFC 7636 as required by Google's OAuth 2.0 for Native Apps:
 * https://developers.google.com/identity/protocols/oauth2/native-app
 *
 * The code verifier is a high-entropy random string stored temporarily so it can
 * be sent to Google's token endpoint when exchanging the authorization code.
 * The code challenge is the SHA-256 hash of the verifier, sent in the
 * authorization request so Google can bind the code to the original request.
 */

/** Alphabet allowed in a PKCE code verifier (RFC 7636 section 4.1). */
const VERIFIER_CHARS =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~';

/**
 * Generate a cryptographically random code verifier (43–128 characters).
 * Generates 64 random bytes to produce 64 verifier characters (within RFC 7636 range).
 */
export function generateCodeVerifier(): string {
  const array = new Uint8Array(64);
  crypto.getRandomValues(array);
  let verifier = '';
  for (let i = 0; i < array.length; i++) {
    verifier += VERIFIER_CHARS[array[i] % VERIFIER_CHARS.length];
  }
  return verifier;
}

/**
 * Generate a code challenge from a code verifier using SHA-256.
 * Returns the base64url-encoded hash (no padding).
 */
export async function generateCodeChallenge(
  verifier: string
): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(verifier);
  const digest = await crypto.subtle.digest('SHA-256', data);
  const digestArray = new Uint8Array(digest);
  let challenge = '';
  for (let i = 0; i < digestArray.length; i++) {
    challenge += String.fromCharCode(digestArray[i]);
  }
  return btoa(challenge)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

/**
 * Generate a random state parameter for CSRF protection.
 */
export function generateState(): string {
  const array = new Uint8Array(16);
  crypto.getRandomValues(array);
  return btoa(String.fromCharCode(...array))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

/**
 * Pending OAuth state stored in localStorage while waiting for the redirect.
 */
export interface PendingOAuthState {
  codeVerifier: string;
  state: string;
  redirectUri: string;
  clientId: string;
  timestamp: number;
}

/** Maximum age of a pending OAuth state before it is considered expired (10 minutes). */
export const PENDING_OAUTH_TTL_MS = 10 * 60 * 1000;

const PENDING_OAUTH_KEY = 'auraos:pending_google_oauth';

/** In-memory fallback for environments without localStorage (e.g. Node.js tests). */
const inMemoryStore = new Map<string, string>();

function storageGetItem(key: string): string | null {
  try {
    if (typeof localStorage !== 'undefined' && localStorage) {
      return localStorage.getItem(key);
    }
  } catch {}
  return inMemoryStore.get(key) ?? null;
}

function storageSetItem(key: string, value: string): void {
  try {
    if (typeof localStorage !== 'undefined' && localStorage) {
      localStorage.setItem(key, value);
      return;
    }
  } catch {}
  inMemoryStore.set(key, value);
}

function storageRemoveItem(key: string): void {
  try {
    if (typeof localStorage !== 'undefined' && localStorage) {
      localStorage.removeItem(key);
      return;
    }
  } catch {}
  inMemoryStore.delete(key);
}

/**
 * Store pending OAuth state before opening the authorization URL.
 */
export function storePendingOAuth(pending: PendingOAuthState): void {
  try {
    storageSetItem(PENDING_OAUTH_KEY, JSON.stringify(pending));
  } catch (error) {
    console.error('[OAuth-PKCE] Failed to store pending OAuth state:', error);
  }
}

/**
 * Retrieve and remove the pending OAuth state for a given state value.
 * Returns null if no matching state exists or if it has expired.
 */
export function consumePendingOAuth(
  state: string
): PendingOAuthState | null {
  try {
    const raw = storageGetItem(PENDING_OAUTH_KEY);
    if (!raw) return null;

    const pending: PendingOAuthState = JSON.parse(raw);

    // Validate state matches
    if (pending.state !== state) {
      console.error(
        '[OAuth-PKCE] State mismatch: expected',
        pending.state,
        'received',
        state
      );
      // Clear the stored state on mismatch to prevent replay attacks
      storageRemoveItem(PENDING_OAUTH_KEY);
      return null;
    }

    // Validate TTL
    const now = Date.now();
    if (now - pending.timestamp > PENDING_OAUTH_TTL_MS) {
      console.error('[OAuth-PKCE] Pending OAuth state expired');
      storageRemoveItem(PENDING_OAUTH_KEY);
      return null;
    }

    // Remove after consuming (single-use)
    storageRemoveItem(PENDING_OAUTH_KEY);
    return pending;
  } catch (error) {
    console.error('[OAuth-PKCE] Failed to consume pending OAuth state:', error);
    storageRemoveItem(PENDING_OAUTH_KEY);
    return null;
  }
}

/**
 * Clear any pending OAuth state (e.g. on logout or flow cancellation).
 */
export function clearPendingOAuth(): void {
  try {
    storageRemoveItem(PENDING_OAUTH_KEY);
  } catch (error) {
    console.error('[OAuth-PKCE] Failed to clear pending OAuth state:', error);
  }
}
