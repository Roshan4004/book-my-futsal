/**
 * authStore.js
 * ------------
 * Simple localStorage-backed auth store.
 * Holds the JWT access token, refresh token, session ID, the "Me" user object,
 * and a computed refresh_expires_at timestamp for client-side expiry checks.
 *
 * Keys used in localStorage:
 *   bmf_access             — JWT access token
 *   bmf_refresh            — JWT refresh token
 *   bmf_session_id         — backend session UUID
 *   bmf_user               — serialised Me object (role, is_onboarding_required, etc.)
 *   bmf_refresh_expires_at — Unix timestamp (ms) when refresh token dies
 */

const KEYS = {
  ACCESS: 'bmf_access',
  REFRESH: 'bmf_refresh',
  SESSION_ID: 'bmf_session_id',
  USER: 'bmf_user',
  REFRESH_EXPIRES_AT: 'bmf_refresh_expires_at',
  ACCESS_EXPIRES_IN: 'bmf_access_expires_in',
};

// ─── Write ────────────────────────────────────────────────────────────────────

/**
 * Persist all auth data returned by the login endpoint.
 * @param {{ tokens: { access, refresh, refresh_expires_in }, session_id: string, user: object }} loginData
 */
export function saveAuth(loginData) {
  const { tokens, session_id, user } = loginData;
  localStorage.setItem(KEYS.ACCESS, tokens.access);
  localStorage.setItem(KEYS.REFRESH, tokens.refresh);
  localStorage.setItem(KEYS.SESSION_ID, session_id);
  localStorage.setItem(KEYS.USER, JSON.stringify(user));

  // Store access token lifetime (seconds) for proactive refresh timer
  if (tokens.expires_in) {
    localStorage.setItem(KEYS.ACCESS_EXPIRES_IN, String(tokens.expires_in));
  }

  // Compute absolute expiry timestamp from the relative seconds value
  if (tokens.refresh_expires_in) {
    const expiresAt = Date.now() + tokens.refresh_expires_in * 1000;
    localStorage.setItem(KEYS.REFRESH_EXPIRES_AT, String(expiresAt));
  }
}

/**
 * Update tokens (used after a token refresh).
 * Also resets the refresh expiry timestamp if refresh_expires_in is provided.
 * @param {{ access: string, refresh: string, refresh_expires_in?: number }} tokens
 */
export function updateTokens(tokens) {
  localStorage.setItem(KEYS.ACCESS, tokens.access);
  localStorage.setItem(KEYS.REFRESH, tokens.refresh);

  if (tokens.expires_in) {
    localStorage.setItem(KEYS.ACCESS_EXPIRES_IN, String(tokens.expires_in));
  }

  if (tokens.refresh_expires_in) {
    const expiresAt = Date.now() + tokens.refresh_expires_in * 1000;
    localStorage.setItem(KEYS.REFRESH_EXPIRES_AT, String(expiresAt));
  }
}

/** Remove all auth data (logout). */
export function clearAuth() {
  Object.values(KEYS).forEach((key) => localStorage.removeItem(key));
}

/**
 * Update the stored user object (e.g. after /me sync on reload).
 * Merges with existing to preserve any fields the /me response doesn't include.
 * @param {object} userData — fresh user object from /me endpoint
 */
export function updateUser(userData) {
  if (!userData) return;
  localStorage.setItem(KEYS.USER, JSON.stringify(userData));
}

// ─── Read ─────────────────────────────────────────────────────────────────────

export const getAccessToken  = () => localStorage.getItem(KEYS.ACCESS);
export const getRefreshToken = () => localStorage.getItem(KEYS.REFRESH);
export const getSessionId    = () => localStorage.getItem(KEYS.SESSION_ID);

/** @returns {object|null} Parsed Me object or null */
export function getUser() {
  try {
    const raw = localStorage.getItem(KEYS.USER);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/** Returns true if a valid access token exists in storage. */
export const isAuthenticated = () => Boolean(getAccessToken());

/**
 * Check if the refresh token has expired client-side.
 * Returns true if the stored expiry timestamp has passed.
 * If no timestamp is stored, returns false (assume valid — let the backend decide).
 */
export function isRefreshExpired() {
  const expiresAt = localStorage.getItem(KEYS.REFRESH_EXPIRES_AT);
  if (!expiresAt) return false;
  return Date.now() >= Number(expiresAt);
}

/**
 * Get the access token lifetime in seconds (from the backend response).
 * Returns null if not stored.
 */
export function getAccessExpiresIn() {
  const val = localStorage.getItem(KEYS.ACCESS_EXPIRES_IN);
  return val ? Number(val) : null;
}
