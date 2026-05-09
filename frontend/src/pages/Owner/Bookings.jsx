/**
 * Owner/Bookings.jsx
 * Owner bookings management page.
 * Supports ?booking_id=XX query param to deep-link to a specific booking.
 */
import React, { useState, useEffect } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import Layout from '../components/Layout';
import api from '../../services/api';

const Bookings = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const bookingId = searchParams.get('booking_id');

  return (
    <Layout>
      <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 py-8">
        <div className="flex items-center gap-3 mb-6">
          <button onClick={() => navigate('/owner/dashboard')} className="h-8 w-8 rounded-lg border border-gray-200 flex items-center justify-center text-gray-400 hover:bg-gray-50 transition text-sm">‹</button>
          <h1 className="text-2xl font-black text-gray-900">Bookings</h1>
        </div>

        {bookingId ? (
          <div className="rounded-2xl bg-white border border-gray-100 shadow-sm p-8 text-center">
            <span className="text-4xl mb-4 block">📋</span>
            <h2 className="text-lg font-bold text-gray-800 mb-2">Booking Details</h2>
            <p className="text-sm text-gray-500">Booking ID: <span className="font-mono text-gray-700">{bookingId}</span></p>
            <p className="text-sm text-gray-400 mt-4">Full booking management coming soon.</p>
          </div>
        ) : (
          <div className="rounded-2xl bg-white border border-gray-100 shadow-sm p-8 text-center">
            <span className="text-4xl mb-4 block">📋</span>
            <h2 className="text-lg font-bold text-gray-800 mb-2">All Bookings</h2>
            <p className="text-sm text-gray-400">Full booking list and management coming soon.</p>
          </div>
        )}
      </div>
    </Layout>
  );
};

export default Bookings;
