/**
 * Firebase Messaging Service Worker
 *
 * Handles background push notifications (when the tab is not focused).
 * Must be in /public/ so it's served from the root path.
 *
 * Note: We hardcode the Firebase config here because service workers
 * can't use import.meta.env or ES module imports.
 */

/* eslint-disable no-undef */
importScripts('https://www.gstatic.com/firebasejs/10.12.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.12.0/firebase-messaging-compat.js');

// This config must match src/config/firebaseConfig.js
// Service workers can't import app modules, so we duplicate it here.
firebase.initializeApp({
  apiKey: "AIzaSyDYGb7FoXMZWYr6_mDScPgrV1BfvSH1Kyw",
  authDomain: "bookmyfutsal-98c38.firebaseapp.com",
  projectId: "bookmyfutsal-98c38",
  storageBucket: "bookmyfutsal-98c38.firebasestorage.app",
  messagingSenderId: "800411031024",
  appId: "1:800411031024:web:49f1301c2538df06023935",
});

const messaging = firebase.messaging();

// Handle background messages
messaging.onBackgroundMessage((payload) => {
  console.log('[SW] Background message received:', payload);

  const { title, body } = payload.notification || {};
  const notificationOptions = {
    body: body || 'You have a new notification',
    icon: '/logo.jpeg',
    badge: '/logo.jpeg',
    data: payload.data,
  };

  self.registration.showNotification(
    title || 'BookMyFutsal',
    notificationOptions
  );
});

// Handle notification click — focus or open the app
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      // If app is already open, focus it
      for (const client of clientList) {
        if (client.url.includes(self.location.origin) && 'focus' in client) {
          return client.focus();
        }
      }
      // Otherwise open a new window
      return clients.openWindow('/home');
    })
  );
});
