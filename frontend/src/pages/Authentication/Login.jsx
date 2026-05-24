import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../services/api';
import { saveAuth, getAccessToken, getRefreshToken, getUser } from '../../store/authStore';
import { useAuth } from '../../hooks/useAuth';
import { useAuthContext } from '../../providers/AuthProvider';
import { renderGoogleButton, initFacebookSDK, triggerFacebookLogin } from '../../services/oauthService';
import Auth from './auth_component/Auth';

const Login = () => {
  const navigate = useNavigate();
  const { redirectAfterLogin } = useAuth();
  const { startTimer } = useAuthContext();

  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  // Shows a full-screen loader while we check if user is already logged in
  const [checking, setChecking] = useState(true);

  /**
   * On page load / refresh: check if user already has a valid session.
   *
   * Flow:
   *   1. No access AND no refresh token → skip check, show login form
   *   2. Tokens exist → call GET /accounts/auth/me/
   *      - 200 → user is valid, redirect them to their dashboard
   *      - 401 → the axios interceptor tries refresh automatically
   *        - refresh succeeds → interceptor retries /me → 200 → redirect
   *        - refresh fails → interceptor clears auth → show login form
   */
  useEffect(() => {
    const checkExistingSession = async () => {
      const access = getAccessToken();
      const refresh = getRefreshToken();

      // No tokens at all — nothing to check
      if (!access && !refresh) {
        setChecking(false);
        return;
      }

      try {
        // The 401 interceptor in services/api.js handles refresh automatically
        const res = await api.get('/accounts/auth/me/');

        if (res.data?.success && res.data?.data) {
          // Session is valid — start refresh timer and redirect
          startTimer();
          redirectAfterLogin(res.data.data);
          return; // Don't setChecking(false) — we're navigating away
        }
      } catch {
        // Interceptor already tried refresh and failed → auth cleared
        // Just show the login form
      }

      setChecking(false);
    };

    checkExistingSession();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ─── Initialize OAuth SDKs ──────────────────────────────────────────────────

  useEffect(() => {
    // Google: render real button into the invisible overlay container
    // Small delay to ensure the DOM container exists after Auth renders
    const timer = setTimeout(() => {
      renderGoogleButton('google-signin-container', handleOAuthSuccess);
    }, 100);

    // Facebook: initialize SDK
    initFacebookSDK();

    return () => clearTimeout(timer);
  }, [checking]); // Re-run after checking completes (Auth mounts)

  // ─── OAuth handlers ─────────────────────────────────────────────────────────

  /**
   * Called when Google/Facebook returns a token.
   * Sends it to the backend, saves auth, and redirects.
   */
  const handleOAuthSuccess = async (token, provider) => {
    setError(null);
    setLoading(true);

    try {
      const response = await api.post('/accounts/auth/oauth_login/', {
        token,
        provider,
      });

      if (response.data?.success) {
        const { user, tokens, session_id } = response.data.data;

        // Save auth (same format as regular login now)
        saveAuth({ user, tokens, session_id });

        // Start the proactive refresh timer
        startTimer();

        // Redirect (handles onboarding, email verification, role-based)
        redirectAfterLogin(user);
      } else {
        setError(response.data?.message || 'OAuth login failed.');
      }
    } catch (err) {
      const errorData = err?.response?.data;

      // Handle 409 Conflict (email already linked to another provider)
      if (err?.response?.status === 409) {
        setError(errorData?.message || 'This email is already linked to another account.');
      } else if (errorData?.message) {
        setError(errorData.message);
      } else {
        setError('OAuth login failed. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  /** Facebook button click → trigger FB.login popup */
  const handleFacebookClick = () => {
    setError(null);
    triggerFacebookLogin(
      handleOAuthSuccess,
      (errorMsg) => setError(errorMsg)
    );
  };

  // ─── Regular login ──────────────────────────────────────────────────────────

  /**
   * Called by <Auth> on form submit.
   */
  const handleLogin = async (formData) => {
    setError(null);
    setLoading(true);

    try {
      const identifier = (formData.email || '').trim();
      const payload = { password: formData.password };

      // Auto-detect: "@" present → email field, otherwise → username field
      if (identifier.includes('@')) {
        payload.email = identifier;
      } else {
        payload.username = identifier;
      }

      const response = await api.post('/accounts/auth/login/', payload);

      if (response.data?.success) {
        const { user, tokens, session_id } = response.data.data;

        // Persist tokens + user in localStorage
        saveAuth({ user, tokens, session_id });

        // Start the proactive refresh timer
        startTimer();

        // Role-based + onboarding-aware redirect
        redirectAfterLogin(user);
      } else {
        setError(response.data?.message || 'Login failed. Please try again.');
      }
    } catch (err) {
      const serverMessage =
        err?.response?.data?.message ||
        err?.response?.data?.detail ||
        null;

      if (err?.response?.status === 401) {
        setError('Invalid credentials. Please check your email and password.');
      } else if (err?.response?.status === 403) {
        setError(serverMessage || 'Account is not active.');
      } else if (serverMessage) {
        setError(serverMessage);
      } else {
        setError('Unable to connect. Please check your internet connection.');
      }
    } finally {
      setLoading(false);
    }
  };

  // While checking existing session, show a minimal loading state
  if (checking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-white via-green-50 to-green-100">
        <div className="flex flex-col items-center gap-4">
          <svg className="h-8 w-8 animate-spin text-green-600" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
          </svg>
          <p className="text-sm text-gray-500 font-medium">Checking session…</p>
        </div>
      </div>
    );
  }

  return (
    <Auth
      type="LOGIN"
      onClick={handleLogin}
      error={error}
      loading={loading}
      onFacebookClick={handleFacebookClick}
    />
  );
};

export default Login;