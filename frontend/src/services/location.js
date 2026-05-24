/**
 * Location Service — Get user's coordinates for nearest futsal.
 *
 * Strategy:
 * 1. Try browser GPS (precise, ~10m accuracy) — only if already granted
 * 2. If GPS denied/prompt → return IP location first, offer GPS upgrade via requestGPS()
 * 3. Cache GPS result, never cache IP (IP changes per session)
 *
 * Functions:
 * - getUserLocation()   → { lat, lng, source } or null  (non-blocking, fast)
 * - requestGPS()        → { lat, lng, source:'gps' } or null  (triggers browser prompt)
 * - clearLocationCache()
 */

const GPS_CACHE_KEY = 'bmf_gps_location';

/**
 * Get user's coordinates — fast, non-blocking.
 * Returns GPS if previously granted, otherwise tries IP from session.
 *
 * @returns {Promise<{lat: number, lng: number, source: string}|null>}
 */
export async function getUserLocation() {
  // 1. Check GPS cache from previous grant
  const cached = sessionStorage.getItem(GPS_CACHE_KEY);
  if (cached) {
    try {
      return JSON.parse(cached);
    } catch { /* ignore */ }
  }

  // 2. Check if GPS permission is already granted (no prompt)
  if (navigator.permissions) {
    try {
      const perm = await navigator.permissions.query({ name: 'geolocation' });
      if (perm.state === 'granted') {
        const gps = await _getGPSPosition(false);
        if (gps) {
          const loc = { lat: gps.lat, lng: gps.lng, source: 'gps' };
          sessionStorage.setItem(GPS_CACHE_KEY, JSON.stringify(loc));
          return loc;
        }
      }
    } catch { /* permissions API not supported, skip */ }
  }

  // 3. Fallback: IP location from session (don't cache — it's approximate)
  const ip = await _getSessionIPLocation();
  return ip;
}

/**
 * Explicitly request GPS permission (triggers browser prompt).
 * Call this when user clicks "Allow location" button.
 *
 * @returns {Promise<{lat: number, lng: number, source: string}|null>}
 */
export async function requestGPS() {
  if (!navigator.geolocation) return null;

  // Try low accuracy first (cell/WiFi — fast, works on all mobiles)
  // Then upgrade to high accuracy if available
  const gps = await _getGPSPosition(false) || await _getGPSPosition(true);
  if (gps) {
    const loc = { lat: gps.lat, lng: gps.lng, source: 'gps' };
    sessionStorage.setItem(GPS_CACHE_KEY, JSON.stringify(loc));
    return loc;
  }
  return null;
}

/**
 * Check if GPS permission is already granted.
 * @returns {Promise<boolean>}
 */
export async function isGPSGranted() {
  if (!navigator.permissions) return false;
  try {
    const perm = await navigator.permissions.query({ name: 'geolocation' });
    return perm.state === 'granted';
  } catch {
    return false;
  }
}

/* ── Internal helpers ────────────────────────────────────────── */

function _getGPSPosition(highAccuracy = false) {
  return new Promise((resolve) => {
    if (!navigator.geolocation) {
      resolve(null);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      (err) => {
        console.warn('[Location] GPS failed:', err.code, err.message);
        resolve(null);
      },
      {
        enableHighAccuracy: highAccuracy,
        timeout: highAccuracy ? 15000 : 30000,  // Low accuracy gets longer timeout (covers permission prompt)
        maximumAge: 60000,
      }
    );
  });
}

async function _getSessionIPLocation() {
  try {
    const { default: api } = await import('./api');
    const sessionId = localStorage.getItem('bmf_session_id');
    if (!sessionId) return null;

    const { data: res } = await api.get('/accounts/sessions/');
    if (res.success && res.data) {
      const sessions = res.data.sessions || res.data;
      const current = Array.isArray(sessions)
        ? sessions.find(s => s.id === sessionId || s.is_current)
        : null;

      if (current?.location?.latitude && current?.location?.longitude) {
        return {
          lat: current.location.latitude,
          lng: current.location.longitude,
          source: 'ip',
        };
      }
    }
  } catch { /* silently fail */ }
  return null;
}

/**
 * Clear cached location (e.g., on logout).
 */
export function clearLocationCache() {
  sessionStorage.removeItem(GPS_CACHE_KEY);
}
