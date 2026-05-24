import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import logo from '../../assets/logo.jpeg';
import futsal4 from '../../assets/futsal4.png';
import api from '../../services/api';
import { getUser } from '../../store/authStore';
import Layout from '../components/Layout';

const RegisterVenue = () => {
  const navigate = useNavigate();

  // Page-level states
  const [checking, setChecking] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // What to show: 'form' | 'status' | 'success'
  const [view, setView] = useState('form');

  // Existing application data (from GET /application-status/)
  const [application, setApplication] = useState(null);

  // Whether the user is editing their existing application
  const [isEditing, setIsEditing] = useState(false);

  // Form state
  const [form, setForm] = useState({
    futsal_name: '',
    phone_number: '',
    address: '',
    contact_email: '',
    message: '',
  });

  // ── Guard: redirect owners + check existing application ────────────────────
  useEffect(() => {
    const init = async () => {
      const user = getUser();

      if (user?.role === 'owner') {
        navigate('/owner/dashboard', { replace: true });
        return;
      }

      // Check if user already has a pending/approved application
      try {
        const res = await api.get('/futsal/owner/application-status/');
        if (res.data?.success && res.data?.data?.application) {
          setApplication(res.data.data.application);
          setView('status');
        }
      } catch (err) {
        // 404 = no application → show form
        if (err?.response?.status !== 404) {
          // Unexpected error
          setError(err?.response?.data?.message || 'Failed to check application status.');
        }
      }

      setChecking(false);
    };

    init();
  }, [navigate]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  // ── Client-side validation ──────────────────────────────────────────────────
  const validate = () => {
    if (!form.futsal_name.trim()) return 'Futsal name is required.';
    if (!form.phone_number.trim()) return 'Phone number is required.';
    if (!/^\d{10}$/.test(form.phone_number.trim())) return 'Phone number must be exactly 10 digits.';
    if (!form.address.trim()) return 'Venue address is required.';
    if (form.address.trim().length < 5) return 'Address must be at least 5 characters.';
    if (!form.contact_email.trim()) return 'Contact email is required.';
    if (!form.contact_email.includes('@')) return 'Please enter a valid email address.';
    return null;
  };

  // ── Submit new application ──────────────────────────────────────────────────
  const handleSubmit = async (e) => {
    e.preventDefault();
    const validationError = validate();
    if (validationError) { setError(validationError); return; }

    setError(null);
    setLoading(true);

    try {
      const res = await api.post('/futsal/owner/apply/', {
        futsal_name: form.futsal_name.trim(),
        phone_number: form.phone_number.trim(),
        address: form.address.trim(),
        contact_email: form.contact_email.trim(),
        message: form.message.trim(),
      });

      if (res.data?.success) {
        setView('success');
      } else {
        setError(res.data?.message || 'Submission failed.');
      }
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to submit application.');
    } finally {
      setLoading(false);
    }
  };

  // ── Edit existing application ───────────────────────────────────────────────
  const handleEdit = async (e) => {
    e.preventDefault();
    const validationError = validate();
    if (validationError) { setError(validationError); return; }

    setError(null);
    setLoading(true);

    try {
      const res = await api.patch('/futsal/owner/edit-application/', {
        futsal_name: form.futsal_name.trim(),
        phone_number: form.phone_number.trim(),
        address: form.address.trim(),
        contact_email: form.contact_email.trim(),
        message: form.message.trim(),
      });

      if (res.data?.success) {
        setApplication(res.data.data.application);
        setIsEditing(false);
        setView('status');
      } else {
        setError(res.data?.message || 'Update failed.');
      }
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to update application.');
    } finally {
      setLoading(false);
    }
  };

  // ── Delete / withdraw application ───────────────────────────────────────────
  const handleDelete = async () => {
    if (!window.confirm('Are you sure you want to withdraw your application?')) return;

    setError(null);
    setLoading(true);

    try {
      const res = await api.delete('/futsal/owner/delete-application/');
      if (res.data?.success) {
        setApplication(null);
        setIsEditing(false);
        setForm({ futsal_name: '', phone_number: '', address: '', contact_email: '', message: '' });
        setView('form');
      } else {
        setError(res.data?.message || 'Withdrawal failed.');
      }
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to withdraw application.');
    } finally {
      setLoading(false);
    }
  };

  // ── Start editing (pre-fill form with current data) ─────────────────────────
  const startEditing = () => {
    setForm({
      futsal_name: application.futsal_name || '',
      phone_number: application.phone_number || '',
      address: application.address || '',
      contact_email: application.contact_email || '',
      message: application.message || '',
    });
    setIsEditing(true);
    setError(null);
  };

  // ── Checking spinner ────────────────────────────────────────────────────────
  if (checking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-white via-green-50 to-green-100">
        <div className="flex flex-col items-center gap-4">
          <svg className="h-8 w-8 animate-spin text-green-600" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
          </svg>
          <p className="text-sm text-gray-500 font-medium">Loading…</p>
        </div>
      </div>
    );
  }

  // ── Helper: format date ─────────────────────────────────────────────────────
  const formatDate = (dateStr) => {
    if (!dateStr) return '—';
    return new Date(dateStr).toLocaleDateString('en-US', {
      year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit'
    });
  };

  // ── Status badge ────────────────────────────────────────────────────────────
  const statusBadge = (statusVal) => {
    const styles = {
      pending: 'bg-yellow-100 text-yellow-800 border-yellow-300',
      approved: 'bg-green-100 text-green-800 border-green-300',
      rejected: 'bg-red-100 text-red-800 border-red-300',
      locked: 'bg-purple-100 text-purple-800 border-purple-300',
    };
    return (
      <span className={`inline-block px-3 py-1 rounded-full text-xs font-bold border ${styles[statusVal] || 'bg-gray-100 text-gray-800'}`}>
        {statusVal?.charAt(0).toUpperCase() + statusVal?.slice(1)}
      </span>
    );
  };

  return (
    <Layout>
      <div className="flex items-center justify-center py-8 px-4">
        <div className="relative w-full max-w-5xl">

          {/* MAIN CARD */}
          <div className="grid md:grid-cols-2 bg-white rounded-3xl shadow-2xl overflow-hidden">

            {/* LEFT DESIGN PANEL */}
            <div
              className="hidden md:flex flex-col justify-between p-10 relative bg-cover bg-center"
              style={{ backgroundImage: `url(${futsal4})` }}
            >
              <div className="absolute inset-0 bg-black/40" />
              <div className="relative z-10 flex flex-col justify-between h-full">
                <div className="flex items-center gap-4">
                  <div className="h-16 w-16 bg-white rounded-2xl p-2 shadow-xl">
                    <img src={logo} alt="BookMyFutsal" className="h-full w-full object-contain" />
                  </div>
                  <span className="text-xl font-extrabold text-gray-100 drop-shadow-md">BookMyFutsal</span>
                </div>
                <div className="space-y-4">
                  <h2 className="text-4xl font-extrabold leading-tight text-white drop-shadow-lg">
                    List Your Venue.<br />Reach More Players.
                  </h2>
                  <p className="text-gray-200 text-base leading-relaxed">
                    Submit a request to list your futsal court on BookMyFutsal. Once approved by our team, you'll get a dedicated owner dashboard to manage bookings, slots, and more.
                  </p>
                </div>
                <div className="text-sm text-gray-300">&copy; 2025 BookMyFutsal. All rights reserved.</div>
              </div>
            </div>

            {/* RIGHT PANEL */}
            <div className="relative p-8 sm:p-14 bg-gradient-to-br from-white via-green-50 to-green-100 min-h-[650px] overflow-y-auto">

              {/* MOBILE LOGO */}
              <div className="md:hidden flex items-center gap-4 mb-8">
                <div className="h-16 w-16 bg-white rounded-2xl p-2 shadow-xl">
                  <img src={logo} alt="BookMyFutsal" className="h-full w-full object-contain" />
                </div>
                <span className="text-xl font-extrabold text-gray-800">BookMyFutsal</span>
              </div>

              {/* ════════ SUCCESS VIEW ════════ */}
              {view === 'success' && (
                <div className="flex flex-col items-center justify-center h-full text-center space-y-6">
                  <svg className="h-20 w-20 text-green-500" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  <h2 className="text-2xl font-bold text-gray-800">Application Submitted!</h2>
                  <p className="text-gray-600 max-w-sm">
                    Our team will review your application and get back to you. You'll be notified once approved.
                  </p>
                  <Link
                    to="/home"
                    className="px-6 py-3 rounded-xl bg-gradient-to-r from-green-600 to-green-700 text-white font-bold shadow-lg hover:shadow-2xl hover:scale-[1.02] transition-all"
                  >
                    Back to Home
                  </Link>
                </div>
              )}

              {/* ════════ STATUS VIEW (existing application) ════════ */}
              {view === 'status' && !isEditing && application && (
                <div className="space-y-6">
                  <div>
                    <h1 className="text-3xl font-extrabold bg-gradient-to-r from-green-600 to-green-800 bg-clip-text text-transparent tracking-tight">
                      Application Status
                    </h1>
                    <p className="mt-2 text-gray-600 text-sm">
                      Your venue registration request is currently under review.
                    </p>
                  </div>

                  {/* Status badge */}
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-medium text-gray-600">Status:</span>
                    {statusBadge(application.status)}
                  </div>

                  {/* Details */}
                  <div className="space-y-4 bg-white rounded-2xl p-6 border border-green-200 shadow-sm">
                    <DetailRow label="Futsal Name" value={application.futsal_name} />
                    <DetailRow label="Phone Number" value={application.phone_number} />
                    <DetailRow label="Address" value={application.address} />
                    <DetailRow label="Contact Email" value={application.contact_email} />
                    {application.message && <DetailRow label="Additional Info" value={application.message} />}
                    <DetailRow label="Submitted On" value={formatDate(application.created_at)} />
                    {application.admin_notes && (
                      <div className="pt-3 border-t border-green-100">
                        <DetailRow label="Admin Notes" value={application.admin_notes} />
                      </div>
                    )}
                    {application.reviewed_at && (
                      <DetailRow label="Reviewed On" value={formatDate(application.reviewed_at)} />
                    )}
                  </div>

                  {/* Error */}
                  {error && <ErrorBanner message={error} />}

                  {/* Actions — only for pending */}
                  {application.status === 'pending' && (
                    <div className="flex gap-3">
                      <button
                        onClick={startEditing}
                        disabled={loading}
                        className="flex-1 py-3 rounded-xl bg-gradient-to-r from-green-600 to-green-700 text-white font-bold shadow-lg hover:shadow-2xl hover:scale-[1.02] transition-all disabled:opacity-60"
                      >
                        Edit Application
                      </button>
                      <button
                        onClick={handleDelete}
                        disabled={loading}
                        className="px-6 py-3 rounded-xl border-2 border-red-300 text-red-600 font-bold hover:bg-red-50 transition-all disabled:opacity-60"
                      >
                        {loading ? 'Withdrawing…' : 'Withdraw'}
                      </button>
                    </div>
                  )}

                  {/* Locked message */}
                  {application.status === 'locked' && (
                    <div className="flex items-start gap-2 rounded-xl border border-purple-200 bg-purple-50 px-4 py-3 text-sm text-purple-700">
                      <svg className="mt-0.5 h-4 w-4 flex-shrink-0" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                        <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                        <path d="M7 11V7a5 5 0 0110 0v4" />
                      </svg>
                      <span>
                        Your application has been locked by an administrator. If you believe this is a mistake, please contact support.
                      </span>
                    </div>
                  )}

                  <p className="text-center text-sm text-gray-600">
                    <Link to="/home" className="text-green-700 font-semibold hover:underline">
                      ← Back to Home
                    </Link>
                  </p>
                </div>
              )}

              {/* ════════ FORM VIEW (new or editing) ════════ */}
              {(view === 'form' || isEditing) && (
                <>
                  <div className="mb-8">
                    <h1 className="text-3xl font-extrabold bg-gradient-to-r from-green-600 to-green-800 bg-clip-text text-transparent tracking-tight">
                      {isEditing ? 'Edit Application' : 'Register Your Venue'}
                    </h1>
                    <p className="mt-3 text-gray-600 text-sm max-w-sm">
                      {isEditing
                        ? 'Update the details of your pending application.'
                        : 'Tell us about your futsal court. Our team will review your application and get back to you.'}
                    </p>
                  </div>

                  <form onSubmit={isEditing ? handleEdit : handleSubmit} className="space-y-6 max-w-md">

                    {/* FUTSAL NAME */}
                    <div className="relative">
                      <input
                        name="futsal_name"
                        id="futsal_name"
                        type="text"
                        value={form.futsal_name}
                        onChange={handleChange}
                        placeholder=" "
                        required
                        className="peer w-full rounded-xl bg-white/80 px-4 py-3 border border-green-300 focus:outline-none focus:ring-2 focus:ring-green-500"
                      />
                      <label htmlFor="futsal_name" className="absolute left-4 top-3 text-gray-500 text-sm bg-white px-1 transition-all peer-focus:-top-2 peer-focus:text-green-600 peer-[:not(:placeholder-shown)]:-top-2 peer-[:not(:placeholder-shown)]:text-green-600">
                        Futsal Name <span className="text-red-400">*</span>
                      </label>
                    </div>

                    {/* PHONE NUMBER */}
                    <div className="relative">
                      <input
                        name="phone_number"
                        id="phone_number"
                        type="tel"
                        maxLength={10}
                        value={form.phone_number}
                        onChange={(e) => {
                          const val = e.target.value.replace(/\D/g, '').slice(0, 10);
                          setForm((prev) => ({ ...prev, phone_number: val }));
                        }}
                        placeholder=" "
                        required
                        className="peer w-full rounded-xl bg-white/80 px-4 py-3 border border-green-300 focus:outline-none focus:ring-2 focus:ring-green-500"
                      />
                      <label htmlFor="phone_number" className="absolute left-4 top-3 text-gray-500 text-sm bg-white px-1 transition-all peer-focus:-top-2 peer-focus:text-green-600 peer-[:not(:placeholder-shown)]:-top-2 peer-[:not(:placeholder-shown)]:text-green-600">
                        Phone Number <span className="text-red-400">*</span>
                      </label>
                    </div>

                    {/* VENUE ADDRESS */}
                    <div className="relative">
                      <input
                        name="address"
                        id="address"
                        type="text"
                        value={form.address}
                        onChange={handleChange}
                        placeholder=" "
                        required
                        className="peer w-full rounded-xl bg-white/80 px-4 py-3 border border-green-300 focus:outline-none focus:ring-2 focus:ring-green-500"
                      />
                      <label htmlFor="address" className="absolute left-4 top-3 text-gray-500 text-sm bg-white px-1 transition-all peer-focus:-top-2 peer-focus:text-green-600 peer-[:not(:placeholder-shown)]:-top-2 peer-[:not(:placeholder-shown)]:text-green-600">
                        Venue Address <span className="text-red-400">*</span>
                      </label>
                    </div>

                    {/* CONTACT EMAIL */}
                    <div className="relative">
                      <input
                        name="contact_email"
                        id="contact_email"
                        type="email"
                        value={form.contact_email}
                        onChange={handleChange}
                        placeholder=" "
                        required
                        className="peer w-full rounded-xl bg-white/80 px-4 py-3 border border-green-300 focus:outline-none focus:ring-2 focus:ring-green-500"
                      />
                      <label htmlFor="contact_email" className="absolute left-4 top-3 text-gray-500 text-sm bg-white px-1 transition-all peer-focus:-top-2 peer-focus:text-green-600 peer-[:not(:placeholder-shown)]:-top-2 peer-[:not(:placeholder-shown)]:text-green-600">
                        Contact Email <span className="text-red-400">*</span>
                      </label>
                    </div>

                    {/* MESSAGE */}
                    <div className="relative">
                      <textarea
                        name="message"
                        id="message"
                        value={form.message}
                        onChange={handleChange}
                        placeholder=" "
                        rows={4}
                        className="peer w-full rounded-xl bg-white/80 px-4 py-3 border border-green-300 focus:outline-none focus:ring-2 focus:ring-green-500 resize-none"
                      />
                      <label htmlFor="message" className="absolute left-4 top-3 text-gray-500 text-sm bg-white px-1 transition-all peer-focus:-top-2 peer-focus:text-green-600 peer-[:not(:placeholder-shown)]:-top-2 peer-[:not(:placeholder-shown)]:text-green-600">
                        Additional Info <span className="text-gray-400 text-xs">(optional)</span>
                      </label>
                    </div>

                    {/* ERROR */}
                    {error && <ErrorBanner message={error} />}

                    {/* SUBMIT / SAVE */}
                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full py-3 rounded-xl bg-gradient-to-r from-green-600 to-green-700 text-white text-lg font-bold shadow-lg hover:shadow-2xl hover:scale-[1.02] transition-all disabled:opacity-60 disabled:cursor-not-allowed disabled:scale-100"
                    >
                      {loading ? (
                        <span className="flex items-center justify-center gap-2">
                          <svg className="h-5 w-5 animate-spin" fill="none" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                          </svg>
                          {isEditing ? 'Saving…' : 'Submitting…'}
                        </span>
                      ) : (
                        isEditing ? 'Save Changes' : 'Submit Request'
                      )}
                    </button>

                    {/* Cancel editing / info note */}
                    {isEditing ? (
                      <button
                        type="button"
                        onClick={() => { setIsEditing(false); setError(null); }}
                        className="w-full py-2 text-sm text-gray-600 font-semibold hover:text-green-700 transition"
                      >
                        Cancel Editing
                      </button>
                    ) : (
                      <div className="flex items-start gap-2 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
                        <svg className="mt-0.5 h-4 w-4 flex-shrink-0 stroke-green-500" fill="none" strokeWidth="2" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M13 16h-1v-4h-1m1-4h.01M12 2a10 10 0 100 20 10 10 0 000-20z" />
                        </svg>
                        <span>
                          After submitting, our team will review your application. You'll be notified once approved and your role will be upgraded to owner.
                        </span>
                      </div>
                    )}

                    <p className="text-center text-sm text-gray-600">
                      Changed your mind?{' '}
                      <Link to="/home" className="text-green-700 font-semibold hover:underline">Go back</Link>
                    </p>

                  </form>
                </>
              )}

            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
};

// ── Reusable sub-components ─────────────────────────────────────────────────

const DetailRow = ({ label, value }) => (
  <div>
    <dt className="text-xs font-semibold text-gray-500 uppercase tracking-wider">{label}</dt>
    <dd className="mt-1 text-sm text-gray-800">{value || '—'}</dd>
  </div>
);

const ErrorBanner = ({ message }) => (
  <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
    <svg className="mt-0.5 h-4 w-4 flex-shrink-0 stroke-red-500" fill="none" strokeWidth="2" viewBox="0 0 24 24">
      <circle cx="12" cy="12" r="10" />
      <path strokeLinecap="round" d="M12 8v4m0 4h.01" />
    </svg>
    <span>{message}</span>
  </div>
);

export default RegisterVenue;