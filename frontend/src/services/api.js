/**
 * services/api.js
 * ---------------
 * Pre-configured Axios instance with:
 *   1. Automatic Authorization header injection (Bearer <access>)
 *   2. 401 response interceptor → refreshes tokens and retries failed request
 *   3. Concurrent-safe refresh (queues parallel requests while refreshing)
 *
 * Usage in any component/service:
 *   import api from '@/services/api';
 *   const res = await api.get('/accounts/auth/me/');
 */

import axios from 'axios';
import { API_BASE_URL } from '../config/api';
import {
  getAccessToken,
  getRefreshToken,
  updateTokens,
  clearAuth,
  isRefreshExpired,
} from '../store/authStore';

// ─── Create instance ──────────────────────────────────────────────────────────

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: { 'Content-Type': 'application/json' },
});

// ─── Request interceptor ──────────────────────────────────────────────────────
// Attach the current access token to every request.

api.interceptors.request.use(
  (config) => {
    const token = getAccessToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error),
);

// ─── Response interceptor — auto-refresh on 401 ──────────────────────────────
// If a request comes back 401, we attempt a single token refresh.
// While the refresh is in-flight, all other 401'd requests are queued and
// replayed once the new token arrives.

let isRefreshing = false;
let failedQueue = [];

/**
 * Process queued requests after a token refresh attempt.
 * @param {string|null} newToken  — null means refresh failed
 */
function processQueue(newToken) {
  failedQueue.forEach(({ resolve, reject, config }) => {
    if (newToken) {
      config.headers.Authorization = `Bearer ${newToken}`;
      resolve(api(config));
    } else {
      reject(new Error('Token refresh failed'));
    }
  });
  failedQueue = [];
}

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    // Only handle 401 and only retry once
    if (error.response?.status !== 401 || originalRequest._retry) {
      return Promise.reject(error);
    }

    // Don't retry auth endpoints — their 401s are expected (wrong credentials, expired tokens)
    const authPaths = ['/accounts/auth/login/', '/accounts/auth/register/', '/accounts/auth/refresh/', '/accounts/auth/oauth_login/'];
    if (authPaths.some((p) => originalRequest.url?.includes(p))) {
      return Promise.reject(error);
    }

    originalRequest._retry = true;

    // If already refreshing, queue this request
    if (isRefreshing) {
      return new Promise((resolve, reject) => {
        failedQueue.push({ resolve, reject, config: originalRequest });
      });
    }

    isRefreshing = true;

    try {
      const refreshToken = getRefreshToken();
      if (!refreshToken) throw new Error('No refresh token');

      // If we know client-side that the refresh token is expired, skip the call
      if (isRefreshExpired()) throw new Error('Refresh token expired');

      const res = await axios.post(`${API_BASE_URL}/accounts/auth/refresh/`, {
        refresh: refreshToken,
      });

      if (res.data?.success) {
        const { tokens, session_id } = res.data.data;
        updateTokens(tokens);

        // Also update session_id if returned
        if (session_id) {
          localStorage.setItem('bmf_session_id', session_id);
        }

        // Replay the original request with new token
        originalRequest.headers.Authorization = `Bearer ${tokens.access}`;
        processQueue(tokens.access);
        return api(originalRequest);
      } else {
        throw new Error('Refresh response not successful');
      }
    } catch (refreshError) {
      processQueue(null);
      clearAuth();
      window.location.href = '/login';
      return Promise.reject(refreshError);
    } finally {
      isRefreshing = false;
    }
  },
);

export default api;
