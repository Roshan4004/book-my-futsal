/**
 * AuthProvider.jsx
 * ----------------
 * React context + provider that:
 *   1. Proactively refreshes the access token before it expires
 *      (timer interval is computed from the backend's expires_in value)
 *   2. Clears auth + redirects to /login on refresh failure
 *   3. Exposes auth state to the component tree via useAuthContext()
 *
 * Wrap your <BrowserRouter> (or its children) with <AuthProvider>.
 */

import React, { createContext, useContext, useEffect, useRef, useCallback, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import axios from 'axios';
import { API_BASE_URL } from '../config/api';
import {
  getAccessToken,
  getRefreshToken,
  updateTokens,
  clearAuth,
  getUser,
  updateUser,
  isAuthenticated as checkAuth,
  isRefreshExpired,
  getAccessExpiresIn,
} from '../store/authStore';

// Fallback: 25 minutes (for a 30-min token) if no expires_in is stored
const FALLBACK_REFRESH_INTERVAL_MS = 25 * 60 * 1000;

// Refresh this many seconds before the token actually expires
const REFRESH_MARGIN_SECONDS = 30;

const AuthContext = createContext(null);

/**
 * Compute the refresh interval from the stored access token lifetime.
 * Refreshes REFRESH_MARGIN_SECONDS before actual expiry.
 * Minimum interval clamped to 10 seconds to avoid hammering the backend.
 */
function getRefreshIntervalMs() {
  const expiresIn = getAccessExpiresIn(); // seconds, from backend
  if (!expiresIn) return FALLBACK_REFRESH_INTERVAL_MS;

  const intervalSec = Math.max(expiresIn - REFRESH_MARGIN_SECONDS, 10);
  return intervalSec * 1000;
}

export function AuthProvider({ children }) {
  const timerRef = useRef(null);
  const navigate = useNavigate();
  const location = useLocation();
  const [userSynced, setUserSynced] = useState(false);

  /**
   * Attempt a silent token refresh.
   * Returns true on success, false on failure.
   */
  const silentRefresh = useCallback(async () => {
    const refreshToken = getRefreshToken();
    if (!refreshToken) {
      clearAuth();
      return false;
    }

    // Skip doomed call if refresh token is expired client-side
    if (isRefreshExpired()) {
      clearAuth();
      navigate('/login', { replace: true });
      return false;
    }

    try {
      const res = await axios.post(`${API_BASE_URL}/accounts/auth/refresh/`, {
        refresh: refreshToken,
      });

      if (res.data?.success) {
        const { tokens, session_id } = res.data.data;
        updateTokens(tokens);

        if (session_id) {
          localStorage.setItem('bmf_session_id', session_id);
        }

        return true;
      }

      throw new Error('Refresh not successful');
    } catch {
      clearAuth();
      navigate('/login', { replace: true });
      return false;
    }
  }, [navigate]);

  /**
   * Start the proactive refresh timer.
   * Interval is computed dynamically from the backend's expires_in.
   * Resets any existing timer first.
   */
  const startTimer = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);

    const intervalMs = getRefreshIntervalMs();

    timerRef.current = setInterval(async () => {
      // Only refresh if we still have a token (user might have logged out)
      if (!getAccessToken()) {
        clearInterval(timerRef.current);
        return;
      }
      await silentRefresh();
    }, intervalMs);
  }, [silentRefresh]);

  /**
   * Stop the timer (on unmount or logout).
   */
  const stopTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  // ── On mount: validate session against backend, then start timer ─────────────
  useEffect(() => {
    let cancelled = false;

    if (!checkAuth()) {
      setUserSynced(true);
      return;
    }

    // Pages that handle their own auth flow — don't redirect on failure
    const skipRedirectPaths = ['/login', '/register', '/verify-email'];
    const shouldSkipRedirect = skipRedirectPaths.some((p) => location.pathname.startsWith(p));

    const validateSession = async () => {
      try {
        // Try /me with current access token
        const res = await axios.get(`${API_BASE_URL}/accounts/auth/me/`, {
          headers: { Authorization: `Bearer ${getAccessToken()}` },
        });

        if (cancelled) return;

        // Sync user data from /me (handles role changes by admin)
        if (res.data?.success && res.data?.data) {
          const oldUser = getUser();
          const newUser = res.data.data;
          updateUser(newUser);

          // If role changed, redirect to correct dashboard
          if (oldUser && oldUser.role !== newUser.role) {
            const dest = newUser.role === 'owner' ? '/owner/dashboard' : '/home';
            navigate(dest, { replace: true });
          }
        }

        // Session is valid — start the refresh timer
        startTimer();
      } catch (err) {
        if (cancelled) return;

        // /me failed (likely 401 — access token expired)
        // Check if refresh token is still alive before giving up
        if (!isRefreshExpired() && getRefreshToken()) {
          // Attempt silent refresh
          const refreshed = await silentRefresh();
          if (cancelled) return;
          if (refreshed) {
            // Retry /me with the new access token
            try {
              const retryRes = await axios.get(`${API_BASE_URL}/accounts/auth/me/`, {
                headers: { Authorization: `Bearer ${getAccessToken()}` },
              });
              if (cancelled) return;
              if (retryRes.data?.success && retryRes.data?.data) {
                updateUser(retryRes.data.data);
              }
              startTimer();
              return; // Success — don't clear auth
            } catch {
              if (cancelled) return;
              // Retry also failed — session is truly dead
            }
          }
        }

        // Refresh failed or refresh token expired — clean up
        clearAuth();
        if (!shouldSkipRedirect) {
          navigate('/login', { replace: true });
        }
      } finally {
        if (!cancelled) setUserSynced(true);
      }
    };

    validateSession();

    return () => { cancelled = true; stopTimer(); };
    // Only run on mount — NOT on every location change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Listen for auth changes (login/logout) from other tabs ──────────────────
  useEffect(() => {
    const handleStorage = (e) => {
      if (e.key === 'bmf_access') {
        if (e.newValue) {
          startTimer();  // Another tab logged in
        } else {
          stopTimer();   // Another tab logged out
          navigate('/login', { replace: true });
        }
      }
    };

    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [startTimer, stopTimer, navigate]);

  const value = {
    startTimer,
    stopTimer,
    silentRefresh,
    userSynced,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

/**
 * Hook to access the AuthProvider internals.
 * Call startTimer() after login and stopTimer() on logout.
 */
export function useAuthContext() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuthContext must be used within <AuthProvider>');
  }
  return ctx;
}
