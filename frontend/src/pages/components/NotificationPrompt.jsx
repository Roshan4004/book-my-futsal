import React, { useState, useEffect } from 'react';
import { IoNotifications } from 'react-icons/io5';
import { requestNotificationPermission } from '../../services/firebase';

const DISMISSED_KEY = 'bmf_notif_prompt_dismissed';

/**
 * Custom notification permission popup.
 * Shows once after login if browser notification permission is 'default'.
 * Dismissal is stored in localStorage so it doesn't nag every session.
 */
const NotificationPrompt = () => {
  const [visible, setVisible] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    // Don't show if: not supported, already decided, or already dismissed
    if (!('Notification' in window)) return;
    if (Notification.permission !== 'default') return;
    if (localStorage.getItem(DISMISSED_KEY)) return;

    // Slight delay so it doesn't flash immediately on page load
    const timer = setTimeout(() => setVisible(true), 2000);
    return () => clearTimeout(timer);
  }, []);

  const handleEnable = async () => {
    setLoading(true);
    try {
      const permission = await Notification.requestPermission();
      // Close popup immediately regardless of result
      setVisible(false);
      // If granted, register FCM token in background (don't await)
      if (permission === 'granted') {
        requestNotificationPermission().catch(() => {});
      }
    } catch {
      setVisible(false);
    }
  };

  const handleDismiss = () => {
    localStorage.setItem(DISMISSED_KEY, 'true');
    setVisible(false);
  };

  if (!visible) return null;

  return (
    <>
      {/* Backdrop — clicking just closes temporarily, does NOT permanently dismiss */}
      <div
        className="fixed inset-0 bg-black/30 backdrop-blur-sm z-[9998] transition-opacity"
        onClick={() => setVisible(false)}
      />

      {/* Popup */}
      <div className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-[9999] w-[90%] max-w-sm">
        <div className="bg-white rounded-2xl shadow-2xl p-6 space-y-4 border border-green-200">

          {/* Icon */}
          <div className="flex justify-center">
            <div className="h-16 w-16 rounded-full bg-gradient-to-br from-green-100 to-green-200 flex items-center justify-center">
              <IoNotifications className="h-8 w-8 text-green-600" />
            </div>
          </div>

          {/* Text */}
          <div className="text-center space-y-2">
            <h3 className="text-lg font-bold text-gray-800">Stay in the Loop!</h3>
            <p className="text-sm text-gray-600 leading-relaxed">
              Enable push notifications to get instant updates on bookings, application status, and more.
            </p>
          </div>

          {/* Buttons */}
          <div className="flex gap-3">
            <button
              onClick={handleDismiss}
              className="flex-1 py-2.5 rounded-xl border border-gray-300 text-gray-600 font-semibold text-sm hover:bg-gray-50 transition"
            >
              Not Now
            </button>
            <button
              onClick={handleEnable}
              disabled={loading}
              className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-green-600 to-green-700 text-white font-semibold text-sm shadow-md hover:shadow-lg hover:scale-[1.02] transition-all disabled:opacity-60"
            >
              {loading ? 'Enabling…' : 'Enable'}
            </button>
          </div>
        </div>
      </div>
    </>
  );
};

export default NotificationPrompt;
