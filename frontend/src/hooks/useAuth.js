/**
 * useAuth.js
 * ----------
 * Hook that encapsulates auth state reads, post-login redirect, and logout.
 *
 * Redirect logic (matches backend Me schema):
 *   1. is_onboarding_required === true  → /onboarding         (for both roles)
 *   2. role === 'owner'                 → /owner/dashboard
 *   3. role === 'user'  (default)       → /home
 */

import { useNavigate } from 'react-router-dom';
import { getUser, isAuthenticated, clearAuth } from '../store/authStore';
import api from '../services/api';

export function useAuth() {
  const navigate = useNavigate();
  const user = getUser();

  /**
   * Decide where to redirect after a successful login.
   * Call this immediately after saveAuth().
   */
  function redirectAfterLogin(userObj) {
    const u = userObj ?? user;
    if (!u) {
      navigate('/login');
      return;
    }

    // Onboarding takes highest priority regardless of role
    if (u.is_onboarding_required) {
      navigate('/onboarding');
      return;
    }

    // Route by role
    if (u.role === 'owner') {
      navigate('/owner/dashboard');
    } else {
      navigate('/home');
    }
  }

  /**
   * Log out: call backend to revoke session, then clear local state.
   * If the backend call fails (e.g. already expired), we still clear locally.
   */
  async function logout() {
    try {
      await api.post('/accounts/auth/logout/');
    } catch {
      // Backend might fail if token is already expired — that's fine
    } finally {
      clearAuth();
      navigate('/login');
    }
  }

  return {
    user,
    isAuthenticated: isAuthenticated(),
    redirectAfterLogin,
    logout,
  };
}
