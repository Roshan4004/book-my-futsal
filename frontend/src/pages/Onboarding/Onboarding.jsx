/**
 * Onboarding/Onboarding.jsx
 * -------------------------
 * User profile onboarding — matches the Register page design exactly.
 * GET  /accounts/auth/onboarding/        → current data + required flags
 * PATCH /accounts/auth/onboarding_update/ → submit + mark complete
 */
import React, { useState, useEffect, useRef } from 'react';
import { FiAlertCircle, FiEye, FiEyeOff } from 'react-icons/fi';
import logo from '../../assets/logo.jpeg';
import { getUser, updateUser } from '../../store/authStore';
import { useAuth } from '../../hooks/useAuth';
import api from '../../services/api';
// ── Floating label input (matches Auth.jsx style) ──
const FloatingInput = ({ id, label, value, onChange, type = 'text', required = false, disabled = false, error: fe, note, right }) => (
  <div>
    <div className="relative">
      <input
        id={id} type={type} value={value} onChange={onChange} placeholder=" " disabled={disabled}
        className={`peer w-full rounded-xl px-4 py-3 border focus:outline-none focus:ring-2 text-sm ${
          fe ? 'border-red-300 focus:ring-red-300 bg-red-50/30' :
          disabled ? 'bg-gray-100 border-gray-200 text-gray-500 cursor-not-allowed' :
          'bg-white/80 border-green-300 focus:ring-green-500'
        }`}
      />
      <label
        htmlFor={id}
        className={`absolute left-4 top-3 text-sm bg-white px-1 transition-all pointer-events-none ${
          fe ? 'text-red-400 peer-focus:-top-2 peer-focus:text-red-500 peer-[:not(:placeholder-shown)]:-top-2 peer-[:not(:placeholder-shown)]:text-red-500' :
          'text-gray-500 peer-focus:-top-2 peer-focus:text-green-600 peer-[:not(:placeholder-shown)]:-top-2 peer-[:not(:placeholder-shown)]:text-green-600'
        }`}
      >
        {label}{required && <span className="text-red-400"> *</span>}
      </label>
      {right && <div className="absolute right-3 top-1/2 -translate-y-1/2">{right}</div>}
    </div>
    {fe && <p className="text-xs text-red-500 mt-1 flex items-center gap-1"><FiAlertCircle size={11} />{fe}</p>}
    {note && !fe && <p className="text-[11px] text-gray-500 mt-1">{note}</p>}
  </div>
);

const Onboarding = () => {
  const user = getUser();
  const { redirectAfterLogin, logout } = useAuth();
  const avatarRef = useRef(null);

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [formErrors, setFormErrors] = useState({});
  const [success, setSuccess] = useState(false);
  const [meta, setMeta] = useState(null);

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [avatarFile, setAvatarFile] = useState(null);
  const [avatarPreview, setAvatarPreview] = useState(null);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  // ── Fetch onboarding data ──────────────────────────
  useEffect(() => {
    (async () => {
      try {
        const res = await api.get('/accounts/auth/onboarding/');
        if (res.data?.success) {
          const d = res.data.data;
          setMeta(d);
          setFullName(d.full_name || '');
          setPhone(d.phone_number || '');
          setAddress(d.address || '');
          if (d.profile_photo_url) setAvatarPreview(d.profile_photo_url);
        } else if (res.data?.data?.error_reason === 'onboarding_completed') {
          redirectAfterLogin();
          return;
        }
      } catch {
        setError('Failed to load onboarding data.');
      }
      setLoading(false);
    })();
  }, []);

  // ── Validation ─────────────────────────────────────
  const validate = () => {
    const errs = {};
    if (meta?.full_name_required && !fullName.trim()) errs.fullName = 'Full name is required';
    if (meta?.phone_required && !phone.trim()) errs.phone = 'Phone number is required';
    if (phone.trim() && !/^\d{10}$/.test(phone.trim())) errs.phone = 'Must be exactly 10 digits';
    if (meta?.address_required && !address.trim()) errs.address = 'Address is required';
    if (password && password.length < 8) errs.password = 'Minimum 8 characters';
    if (password && password !== confirmPassword) errs.confirmPassword = 'Passwords do not match';
    setFormErrors(errs);
    return Object.keys(errs).length === 0;
  };

  // ── Avatar handler ─────────────────────────────────
  const handleAvatarChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setFormErrors(prev => ({ ...prev, avatar: 'Max 5MB.' }));
      return;
    }
    setAvatarFile(file);
    setAvatarPreview(URL.createObjectURL(file));
    setFormErrors(prev => { const { avatar, ...rest } = prev; return rest; });
  };

  // ── Submit ─────────────────────────────────────────
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;
    setSubmitting(true);
    setError(null);
    const formData = new FormData();
    if (fullName.trim()) formData.append('full_name', fullName.trim());
    if (phone.trim()) formData.append('phone_number', phone.trim());
    if (address.trim()) formData.append('address', address.trim());
    if (avatarFile) formData.append('avatar', avatarFile);
    if (password) formData.append('password', password);
    try {
      const res = await api.patch('/accounts/auth/onboarding_update/', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      if (res.data?.success) {
        setSuccess(true);
        if (res.data.data?.user) updateUser(res.data.data.user);
        setTimeout(() => redirectAfterLogin(res.data.data?.user), 1200);
      }
    } catch (err) {
      const errData = err?.response?.data;
      if (errData?.data?.errors) {
        const be = {};
        Object.entries(errData.data.errors).forEach(([k, v]) => { be[k] = Array.isArray(v) ? v.join(' ') : v; });
        setFormErrors(be);
      } else {
        setError(errData?.message || 'Something went wrong.');
      }
    }
    setSubmitting(false);
  };

  // ── Loading ────────────────────────────────────────
  if (loading) return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="h-10 w-10 rounded-full border-4 border-green-200 border-t-green-600 animate-spin" />
    </div>
  );

  // ── Success ────────────────────────────────────────
  if (success) return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-green-500 via-green-600 to-green-700">
      <div className="text-center space-y-4">
        <div className="mx-auto h-16 w-16 rounded-full bg-white/20 flex items-center justify-center">
          <svg className="h-8 w-8 text-white" fill="none" strokeWidth="2.5" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>
        </div>
        <h2 className="text-2xl font-bold text-white">You're all set!</h2>
        <p className="text-green-100">Redirecting...</p>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-8 md:py-16">
      <div className="relative w-full max-w-5xl">
        {/* MAIN CARD */}
        <div className="grid md:grid-cols-2 bg-white rounded-3xl shadow-2xl overflow-hidden">

          {/* LEFT GREEN PANEL */}
          <div className="hidden md:flex flex-col justify-between bg-gradient-to-br from-green-500 via-green-600 to-green-700 p-10 text-white">
            {/* Logo */}
            <div className="flex items-center gap-4">
              <div className="h-20 w-20 bg-white rounded-2xl p-3 shadow-xl">
                <img src={logo} alt="Book My Futsal Logo" className="h-full w-full object-contain" />
              </div>
              <span className="text-2xl font-extrabold tracking-wide">BookMyFutsal</span>
            </div>

            {/* Hero */}
            <div className="space-y-4">
              <h2 className="text-4xl font-extrabold leading-tight">
                Almost There!
              </h2>
              <p className="text-green-100 text-lg leading-relaxed">
                Complete your profile to unlock bookings, notifications, and the full futsal experience.
              </p>
            </div>

            {/* Footer */}
            <div className="text-sm text-green-200">
              A few details. Then you're ready to play.
            </div>
          </div>

          {/* RIGHT FORM PANEL */}
          <div className="relative p-8 sm:p-14 bg-gradient-to-br from-white via-green-50 to-green-100 min-h-[650px]">

            {/* Mobile Logo */}
            <div className="md:hidden flex items-center gap-4 mb-8">
              <div className="h-20 w-20 bg-white rounded-2xl p-3 shadow-xl">
                <img src={logo} alt="Book My Futsal Logo" className="h-full w-full object-contain" />
              </div>
              <span className="text-2xl font-extrabold text-gray-800">BookMyFutsal</span>
            </div>

            {/* Header */}
            <div className="mb-10">
              <h1 className="text-4xl font-extrabold bg-gradient-to-r from-green-600 to-green-800 bg-clip-text text-transparent tracking-tight">
                Complete Profile
              </h1>
              <p className="mt-3 text-gray-600 text-sm max-w-sm">
                Hey <span className="font-semibold text-green-700">{user?.full_name || user?.username || 'there'}</span>, fill in the details below to get started.
              </p>
            </div>

            <form className="space-y-7 max-w-md" onSubmit={handleSubmit}>

              {/* AVATAR UPLOAD */}
              <div className="flex flex-col items-center gap-2">
                <p className="text-sm font-medium text-gray-600">Profile Photo{meta?.avatar_required ? <span className="text-red-400"> *</span> : ''}</p>
                <input ref={avatarRef} name="avatar" type="file" accept="image/*" className="hidden" onChange={handleAvatarChange} />
                <label
                  onClick={() => avatarRef.current?.click()}
                  className={`h-32 w-32 rounded-full flex flex-col items-center justify-center cursor-pointer transition-all overflow-hidden ${
                    avatarPreview
                      ? 'border-2 border-green-400 shadow-lg'
                      : 'border-2 border-dashed border-green-400 bg-white/70 text-green-700 text-sm font-medium hover:bg-green-100'
                  }`}
                >
                  {avatarPreview ? (
                    <img src={avatarPreview} alt="Profile preview" className="h-full w-full object-cover" />
                  ) : (
                    <span>Upload</span>
                  )}
                </label>
                <p className="text-[11px] text-gray-500">Click to {avatarPreview ? 'change' : 'upload'} photo (max 5MB)</p>
              </div>
              {formErrors.avatar && <p className="text-xs text-red-500 text-center flex items-center justify-center gap-1"><FiAlertCircle size={11} />{formErrors.avatar}</p>}

              {/* READ-ONLY FIELDS */}
              {meta?.username && (
                <FloatingInput id="username" label="Username" value={meta.username} onChange={() => {}} disabled note="Auto-generated. Cannot be changed here." />
              )}

              {meta?.email && (
                <FloatingInput id="email" label="Email" value={meta.email} onChange={() => {}} disabled />
              )}

              {/* FULL NAME */}
              <FloatingInput
                id="full_name" label="Full Name" required={meta?.full_name_required}
                value={fullName} onChange={(e) => setFullName(e.target.value)}
                error={formErrors.fullName || formErrors.full_name}
              />

              {/* PHONE */}
              <FloatingInput
                id="phone_number" label="Phone Number" required={meta?.phone_required}
                value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                error={formErrors.phone || formErrors.phone_number}
                note="10-digit Nepali number"
              />

              {/* ADDRESS */}
              <FloatingInput
                id="address" label="Address" required={meta?.address_required}
                value={address} onChange={(e) => setAddress(e.target.value)}
                error={formErrors.address}
              />

              {/* PASSWORD (optional, OAuth only) */}
              {meta?.can_set_password && (
                <>
                  <div className="flex items-center gap-3 pt-2">
                    <div className="flex-1 h-px bg-green-200" />
                    <span className="text-xs text-gray-500 font-medium whitespace-nowrap">set a password (optional)</span>
                    <div className="flex-1 h-px bg-green-200" />
                  </div>
                  <p className="text-[11px] text-gray-500 text-center -mt-4">
                    Signed in via <span className="font-semibold text-gray-700">{meta.auth_provider}</span>. Set a password to also login with your username.
                  </p>
                  <FloatingInput
                    id="password" label="Password" type={showPass ? 'text' : 'password'}
                    value={password} onChange={(e) => setPassword(e.target.value)}
                    error={formErrors.password}
                    right={<button type="button" onClick={() => setShowPass(!showPass)} className="text-gray-400 hover:text-gray-600 transition">{showPass ? <FiEyeOff size={16} /> : <FiEye size={16} />}</button>}
                  />
                  <FloatingInput
                    id="confirmPassword" label="Confirm Password" type={showConfirm ? 'text' : 'password'}
                    value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)}
                    error={formErrors.confirmPassword}
                    right={<button type="button" onClick={() => setShowConfirm(!showConfirm)} className="text-gray-400 hover:text-gray-600 transition">{showConfirm ? <FiEyeOff size={16} /> : <FiEye size={16} />}</button>}
                  />
                </>
              )}

              {/* ERROR */}
              {error && (
                <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                  <svg className="mt-0.5 h-4 w-4 flex-shrink-0 stroke-red-500" fill="none" strokeWidth="2" viewBox="0 0 24 24">
                    <circle cx="12" cy="12" r="10" />
                    <path strokeLinecap="round" d="M12 8v4m0 4h.01" />
                  </svg>
                  <span>{error}</span>
                </div>
              )}

              {/* SUBMIT */}
              <button
                type="submit" disabled={submitting}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-green-600 to-green-700 text-white text-lg font-bold shadow-lg hover:shadow-2xl hover:scale-[1.02] transition-all disabled:opacity-60 disabled:cursor-not-allowed disabled:scale-100"
              >
                {submitting ? (
                  <span className="flex items-center justify-center gap-2">
                    <svg className="h-5 w-5 animate-spin" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                    </svg>
                    Saving...
                  </span>
                ) : 'Complete Setup'}
              </button>

              {/* Sign out */}
              <p className="text-center text-sm text-gray-600">
                Want to use a different account?{' '}
                <button type="button" onClick={logout} className="text-green-700 font-semibold hover:underline">
                  Sign out
                </button>
              </p>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Onboarding;
