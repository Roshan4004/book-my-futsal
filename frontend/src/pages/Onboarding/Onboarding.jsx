/**
 * Onboarding/Onboarding.jsx
 * -------------------------
 * Placeholder onboarding page. Full implementation will come in the next phase.
 * Shown when is_onboarding_required === true after login (for both roles).
 */
import React from 'react';
import { getUser } from '../../store/authStore';
import { useAuth } from '../../hooks/useAuth';

const Onboarding = () => {
  const user = getUser();
  const { logout } = useAuth();

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-green-500 via-green-600 to-green-700">
      {/* Decorative blobs */}
      <div className="pointer-events-none absolute -top-20 -right-24 h-[500px] w-[500px] rounded-full bg-white/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 -left-20 h-[420px] w-[420px] rounded-full bg-indigo-600/20 blur-3xl" />

      <div className="relative z-10 w-full max-w-md mx-auto px-8 text-center space-y-8">
        {/* Icon */}
        <div className="mx-auto h-24 w-24 rounded-3xl bg-white/20 backdrop-blur-sm border border-white/30 flex items-center justify-center shadow-2xl">
          <svg className="h-12 w-12 text-white" fill="none" strokeWidth="1.8" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
          </svg>
        </div>

        <div>
          <h1 className="text-4xl font-extrabold text-white leading-tight">
            Complete Your Profile
          </h1>
          <p className="mt-4 text-green-100 text-base leading-relaxed">
            Hey <span className="font-semibold text-white">{user?.full_name || user?.username || 'there'}</span>!
            A few more details are needed to get you set up on BookMyFutsal.
          </p>
        </div>

        <div className="rounded-2xl border border-white/20 bg-white/10 backdrop-blur-sm px-6 py-5 text-left space-y-3">
          <p className="text-xs font-semibold uppercase tracking-widest text-green-200">Coming soon</p>
          <p className="text-white/80 text-sm leading-relaxed">
            The full onboarding form (profile photo, phone number, etc.) will be built in the next phase. For now this page confirms your redirect is working correctly.
          </p>
        </div>

        <button
          onClick={logout}
          className="w-full py-3 rounded-xl bg-white text-green-700 font-bold text-lg shadow-lg hover:shadow-2xl hover:scale-[1.02] transition-all"
        >
          Back to Login
        </button>
      </div>
    </div>
  );
};

export default Onboarding;
