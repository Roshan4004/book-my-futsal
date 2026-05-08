/**
 * Owner/Dashboard.jsx
 * -------------------
 * Placeholder owner dashboard. Full implementation will come in the next phase.
 */
import React from 'react';
import Layout from '../components/Layout';
import { getUser } from '../../store/authStore';
import { useAuth } from '../../hooks/useAuth';

const Dashboard = () => {
  const user = getUser();
  const { logout } = useAuth();

  return (
    <Layout>
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-green-50 via-indigo-50 to-green-100 pt-20">
        <div className="text-center space-y-6 max-w-lg mx-auto px-8">
          {/* Icon */}
          <div className="mx-auto h-24 w-24 rounded-3xl bg-gradient-to-br from-green-600 to-green-700 flex items-center justify-center shadow-xl">
            <svg className="h-12 w-12 text-white" fill="none" strokeWidth="1.8" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0h6" />
            </svg>
          </div>

          <div>
            <h1 className="text-4xl font-extrabold bg-gradient-to-r from-green-600 to-green-800 bg-clip-text text-transparent">
              Owner Dashboard
            </h1>
            <p className="mt-3 text-gray-500 text-base">
              Welcome back, <span className="font-semibold text-green-700">{user?.full_name || user?.username || 'Owner'}</span>!<br />
              Your futsal management dashboard is coming soon.
            </p>
          </div>

          <div className="inline-flex items-center gap-2 rounded-full border border-green-200 bg-green-50 px-5 py-2 text-sm text-green-700">
            <span className="h-2 w-2 rounded-full bg-green-500 animate-pulse" />
            Owner account active
          </div>

          <button
            onClick={logout}
            className="block w-full py-3 rounded-xl bg-gradient-to-r from-green-600 to-green-700 text-white font-bold shadow-md hover:shadow-xl hover:scale-[1.02] transition-all"
          >
            Logout
          </button>
        </div>
      </div>
    </Layout>
  );
};

export default Dashboard;
