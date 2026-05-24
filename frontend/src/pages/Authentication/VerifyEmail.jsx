import React, { useState } from 'react';
import { useNavigate, useLocation, useSearchParams } from 'react-router-dom';
import api from '../../services/api';
import { getUser, clearAuth } from '../../store/authStore';
import logo from '../../assets/logo.jpeg';

const VerifyEmail = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token'); // From /verify-email?token=... (email link)

  const user = getUser();
  const emailFromState = location.state?.email || user?.email || '';

  const [code, setCode] = useState('');
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendMsg, setResendMsg] = useState(null);

  // Determine if we have a link token
  const hasLinkToken = Boolean(token);

  /**
   * Verify using 6-digit code (requires authentication).
   */
  const handleCodeVerify = async () => {
    if (code.length !== 6) {
      setError('Please enter the 6-digit code.');
      return;
    }

    setError(null);
    setLoading(true);

    try {
      const res = await api.post('/accounts/auth/verify_email_code/', { code });

      if (res.data?.success) {
        setSuccess(true);
        setTimeout(() => {
          clearAuth();
          navigate('/login', { state: { verified: true } });
        }, 2500);
      } else {
        setError(res.data?.message || 'Verification failed.');
      }
    } catch (err) {
      setError(
        err?.response?.data?.message ||
        err?.response?.data?.detail ||
        'Invalid verification code.'
      );
    } finally {
      setLoading(false);
    }
  };

  /**
   * Verify using link token (public endpoint).
   */
  const handleLinkVerify = async () => {
    setError(null);
    setLoading(true);

    try {
      const res = await api.post('/accounts/auth/verify_email_link/', { token });

      if (res.data?.success) {
        setSuccess(true);
        setTimeout(() => {
          clearAuth();
          navigate('/login', { state: { verified: true } });
        }, 2500);
      } else {
        setError(res.data?.message || 'Verification failed.');
      }
    } catch (err) {
      setError(
        err?.response?.data?.message ||
        err?.response?.data?.detail ||
        'Invalid or expired verification link.'
      );
    } finally {
      setLoading(false);
    }
  };

  /**
   * Submit handler — picks the right verify method.
   */
  const handleSubmit = (e) => {
    e.preventDefault();
    if (hasLinkToken) {
      handleLinkVerify();
    } else {
      handleCodeVerify();
    }
  };

  /**
   * Resend verification email (requires authentication).
   */
  const handleResend = async () => {
    setResending(true);
    setResendMsg(null);
    setError(null);

    try {
      const res = await api.post('/accounts/auth/resend_verification_email/');
      if (res.data?.success) {
        setResendMsg('Verification email sent! Check your inbox.');
      } else {
        setError(res.data?.message || 'Failed to resend.');
      }
    } catch (err) {
      setError(
        err?.response?.data?.message ||
        err?.response?.data?.detail ||
        'Failed to resend verification email.'
      );
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-white via-green-50 to-green-100 px-4 py-8">
      <div className="w-full max-w-md">
        <div className="bg-white rounded-3xl shadow-2xl p-8 sm:p-10">

          {/* Logo */}
          <div className="flex justify-center mb-6">
            <div className="h-16 w-16 bg-white rounded-2xl p-2 shadow-lg border border-green-100">
              <img src={logo} alt="BookMyFutsal" className="h-full w-full object-contain" />
            </div>
          </div>

          {/* Header */}
          <div className="text-center mb-8">
            <h1 className="text-3xl font-extrabold bg-gradient-to-r from-green-600 to-green-800 bg-clip-text text-transparent">
              {success ? 'Email Verified!' : 'Verify Your Email'}
            </h1>
            {!success && emailFromState && (
              <p className="mt-3 text-gray-500 text-sm">
                We sent a verification email to{' '}
                <span className="font-semibold text-gray-700">{emailFromState}</span>
              </p>
            )}
          </div>

          {/* ── Success State ─────────────────────────────────── */}
          {success && (
            <div className="text-center space-y-4">
              <div className="flex justify-center">
                <svg className="h-16 w-16 text-green-500" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
              <p className="text-gray-600">Your email has been verified successfully.</p>
              <p className="text-sm text-gray-400">Redirecting to login…</p>
            </div>
          )}

          {/* ── Verify Form ───────────────────────────────────── */}
          {!success && (
            <form onSubmit={handleSubmit} className="space-y-6">

              {/* Token loaded from link */}
              {hasLinkToken && (
                <div className="flex items-start gap-2 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
                  <svg className="mt-0.5 h-4 w-4 flex-shrink-0 stroke-green-500" fill="none" strokeWidth="2" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  <span>Token loaded from email link. Click verify to continue.</span>
                </div>
              )}

              {/* 6-digit code input (always shown) */}
              <div className="relative">
                <input
                  type="text"
                  value={code}
                  onChange={(e) => {
                    const val = e.target.value.replace(/\D/g, '').slice(0, 6);
                    setCode(val);
                  }}
                  placeholder=" "
                  className="peer w-full rounded-xl bg-white/80 px-4 py-4 border border-green-300 focus:outline-none focus:ring-2 focus:ring-green-500 text-center text-2xl tracking-[0.5em] font-mono"
                  maxLength={6}
                  autoFocus={!hasLinkToken}
                  disabled={hasLinkToken}
                />
                <label className="absolute left-4 top-4 text-gray-500 text-sm bg-white px-1 transition-all peer-focus:-top-2 peer-focus:text-green-600 peer-[:not(:placeholder-shown)]:-top-2 peer-[:not(:placeholder-shown)]:text-green-600">
                  6-Digit Code
                </label>
              </div>

              {/* Show token below code field if from link */}
              {hasLinkToken && (
                <div className="text-center">
                  <p className="text-xs text-gray-400 mb-1">Verification Token</p>
                  <p className="text-xs font-mono text-gray-500 bg-gray-50 rounded-lg px-3 py-2 break-all select-all">
                    {token}
                  </p>
                </div>
              )}

              {/* Error */}
              {error && (
                <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                  <svg className="mt-0.5 h-4 w-4 flex-shrink-0 stroke-red-500" fill="none" strokeWidth="2" viewBox="0 0 24 24">
                    <circle cx="12" cy="12" r="10" />
                    <path strokeLinecap="round" d="M12 8v4m0 4h.01" />
                  </svg>
                  <span className="whitespace-pre-line">{error}</span>
                </div>
              )}

              {/* Resend success */}
              {resendMsg && (
                <div className="flex items-start gap-2 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
                  <svg className="mt-0.5 h-4 w-4 flex-shrink-0 stroke-green-500" fill="none" strokeWidth="2" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  <span>{resendMsg}</span>
                </div>
              )}

              {/* Submit */}
              <button
                type="submit"
                disabled={loading || (!hasLinkToken && code.length !== 6)}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-green-600 to-green-700 text-white text-lg font-bold shadow-lg hover:shadow-2xl hover:scale-[1.02] transition-all disabled:opacity-60 disabled:cursor-not-allowed disabled:scale-100"
              >
                {loading ? (
                  <span className="flex items-center justify-center gap-2">
                    <svg className="h-5 w-5 animate-spin" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                    </svg>
                    Verifying…
                  </span>
                ) : (
                  'Verify Email'
                )}
              </button>

              {/* Resend */}
              <div className="text-center">
                <p className="text-sm text-gray-500">
                  Didn't receive the email?{' '}
                  <button
                    type="button"
                    onClick={handleResend}
                    disabled={resending}
                    className="text-green-700 font-semibold hover:underline disabled:opacity-50"
                  >
                    {resending ? 'Sending…' : 'Resend'}
                  </button>
                </p>
              </div>

              {/* Hint */}
              {!hasLinkToken && (
                <p className="text-center text-xs text-gray-400">
                  Or click the verification link we sent to your email.
                </p>
              )}
            </form>
          )}

          {/* Use different account */}
          {!success && (
            <div className="mt-6 text-center">
              <button
                type="button"
                onClick={() => {
                  clearAuth();
                  navigate('/login');
                }}
                className="text-sm text-gray-800 hover:text-green-700 hover:underline transition-colors"
              >
                Go back to login
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default VerifyEmail;
