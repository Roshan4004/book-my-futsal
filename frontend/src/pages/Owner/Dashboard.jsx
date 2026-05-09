/**
 * Owner/Dashboard.jsx
 * -------------------
 * Owner dashboard with onboarding gate.
 * On mount: calls GET /futsal/me/profile/
 *   - If is_onboarding_complete === false → redirect to /futsal/onboarding
 *   - If onboarded → show dashboard content
 */
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import Layout from '../components/Layout';
import { getUser } from '../../store/authStore';
import { useAuth } from '../../hooks/useAuth';
import api from '../../services/api';
import { getImageUrl } from '../../services/appwrite';

const Dashboard = () => {
  const user = getUser();
  const { logout } = useAuth();
  const navigate = useNavigate();

  const [futsal, setFutsal] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const res = await api.get('/futsal/me/profile/');
        if (res.data?.success) {
          const data = res.data.data.futsal;
          if (!data.is_onboarding_complete) {
            navigate('/futsal/onboarding', { replace: true });
            return;
          }
          setFutsal(data);
        }
      } catch (err) {
        const msg = err?.response?.data?.message || 'Failed to load futsal profile';
        setError(msg);
      } finally {
        setLoading(false);
      }
    };
    fetchProfile();
  }, [navigate]);

  if (loading) {
    return (
      <Layout>
        <div className="flex items-center justify-center min-h-[60vh]">
          <div className="text-center space-y-4">
            <div className="h-12 w-12 rounded-full border-4 border-green-200 border-t-green-600 animate-spin mx-auto" />
            <p className="text-gray-500 font-medium">Loading dashboard...</p>
          </div>
        </div>
      </Layout>
    );
  }

  if (error) {
    return (
      <Layout>
        <div className="flex items-center justify-center min-h-[60vh]">
          <div className="text-center space-y-4 max-w-md mx-auto px-6">
            <div className="h-16 w-16 rounded-full bg-red-100 flex items-center justify-center mx-auto">
              <svg className="h-8 w-8 text-red-500" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.34 16.5c-.77.833.192 2.5 1.732 2.5z" />
              </svg>
            </div>
            <p className="text-gray-600">{error}</p>
            <button
              onClick={() => window.location.reload()}
              className="px-6 py-2 rounded-xl bg-green-600 text-white font-semibold hover:bg-green-700 transition"
            >
              Retry
            </button>
          </div>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">

        {/* ── Header ────────────────────────────────────────── */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-extrabold bg-gradient-to-r from-green-600 to-green-800 bg-clip-text text-transparent">
              {futsal?.name || 'Dashboard'}
            </h1>
            <p className="text-gray-500 text-sm mt-1">
              Welcome back, {user?.full_name || user?.username || 'Owner'}!
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold ${
              futsal?.publish_status === 'active'
                ? 'bg-green-100 text-green-700'
                : 'bg-amber-100 text-amber-700'
            }`}>
              <span className={`h-2 w-2 rounded-full ${futsal?.publish_status === 'active' ? 'bg-green-500 animate-pulse' : 'bg-amber-500'}`} />
              {futsal?.publish_status_display || futsal?.publish_status}
            </span>
          </div>
        </div>

        {/* ── Summary Cards ─────────────────────────────────── */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Main Image */}
          {futsal?.main_image_url && (
            <div className="sm:col-span-2 lg:col-span-1 rounded-2xl overflow-hidden border border-green-100 shadow-md">
              <img
                src={futsal.main_image_url}
                alt={futsal.name}
                className="w-full h-40 object-cover"
              />
            </div>
          )}

          {/* Price */}
          <div className="rounded-2xl bg-gradient-to-br from-green-50 to-green-100 border border-green-200 p-5">
            <p className="text-xs uppercase tracking-wider text-green-600 font-semibold mb-2">Price / Hour</p>
            <p className="text-2xl font-extrabold text-gray-800">Rs. {futsal?.price_per_hour || '—'}</p>
          </div>

          {/* Location */}
          <div className="rounded-2xl bg-gradient-to-br from-green-50 to-green-100 border border-green-200 p-5">
            <p className="text-xs uppercase tracking-wider text-green-600 font-semibold mb-2">Location</p>
            <p className="text-sm font-medium text-gray-700">{futsal?.location || '—'}</p>
          </div>

          {/* Gallery count */}
          <div className="rounded-2xl bg-gradient-to-br from-green-50 to-green-100 border border-green-200 p-5">
            <p className="text-xs uppercase tracking-wider text-green-600 font-semibold mb-2">Gallery</p>
            <p className="text-2xl font-extrabold text-gray-800">{futsal?.images?.length || 0} <span className="text-sm font-normal text-gray-500">photos</span></p>
          </div>
        </div>

        {/* ── Quick Info ─────────────────────────────────────── */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="rounded-2xl bg-white border border-gray-100 shadow-sm p-5 space-y-3">
            <h3 className="text-sm font-bold text-gray-700">Contact Info</h3>
            <div className="space-y-1 text-sm text-gray-600">
              <p>📞 {futsal?.contact_phone || '—'}</p>
              <p>✉️ {futsal?.contact_email || '—'}</p>
            </div>
          </div>
          <div className="rounded-2xl bg-white border border-gray-100 shadow-sm p-5 space-y-3">
            <h3 className="text-sm font-bold text-gray-700">Schedule</h3>
            <div className="text-sm text-gray-600">
              {futsal?.weekly_schedules?.length
                ? `${futsal.weekly_schedules.filter(s => s.is_active).length} active days`
                : 'Not configured'}
            </div>
          </div>
        </div>

        {/* Coming soon footer */}
        <div className="text-center py-8 text-sm text-gray-400">
          Full dashboard with analytics, bookings & management — coming soon.
        </div>
      </div>
    </Layout>
  );
};

export default Dashboard;
