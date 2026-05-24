/**
 * Firebase Messaging Service
 *
 * Initializes Firebase app and provides:
 * - requestNotificationPermission() — asks user for push permission, gets FCM token, registers with backend
 * - onMessageListener() — listener for foreground push messages
 *
 * Config loaded from firebase_web_config.json (gitignored).
 * VAPID key loaded from VITE_FCM_VAPID_KEY env var.
 */

import { initializeApp } from 'firebase/app';
import { getMessaging, getToken, onMessage } from 'firebase/messaging';
import firebaseConfig from '../../firebase_web_config.json';
import api from './api';

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Initialize Messaging (only in browsers that support it)
let messaging = null;
try {
  messaging = getMessaging(app);
} catch (err) {
  console.warn('[Firebase] Messaging not supported in this browser:', err.message);
}

const VAPID_KEY = import.meta.env.VITE_FCM_VAPID_KEY;

/**
 * Request notification permission and register FCM token with backend.
 *
 * @returns {Promise<string|null>} FCM token if granted, null otherwise
 */
export async function requestNotificationPermission() {
  if (!messaging) {
    console.warn('[Firebase] Messaging not available');
    return null;
  }

  try {
    const permission = await Notification.requestPermission();

    if (permission !== 'granted') {
      console.log('[Firebase] Notification permission denied');
      return null;
    }

    // Get FCM token
    const token = await getToken(messaging, { vapidKey: VAPID_KEY });

    if (token) {
      // Register with backend
      await api.post('/slots/notifications/register-device/', {
        token,
        device_info: navigator.userAgent.substring(0, 255),
      });
      console.log('[Firebase] FCM token registered with backend');
      return token;
    }

    console.warn('[Firebase] No FCM token received');
    return null;
  } catch (err) {
    console.error('[Firebase] Error getting permission/token:', err);
    return null;
  }
}

/**
 * Listen for foreground push messages.
 *
 * @param {Function} callback - Called with the message payload
 * @returns {Function|null} Unsubscribe function, or null if messaging unavailable
 */
export function onMessageListener(callback) {
  if (!messaging) return null;
  return onMessage(messaging, callback);
}

export { messaging };
