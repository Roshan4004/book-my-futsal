/**
 * useSSE.js
 * ---------
 * Generic SSE hook for real-time updates. Works for ALL authenticated users.
 *
 * Endpoint: GET /accounts/sse/stream/?token=<access_token>
 *
 * Events (role-dependent, server decides what to send):
 *   - notifications_changed → fires onNotificationsChange
 *   - slots_changed         → fires onSlotsChange (owners only)
 *   - bookings_changed      → fires onBookingsChange (both roles)
 *   - connected / heartbeat / reconnect → managed internally
 *
 * Auto-reconnects with exponential backoff (2s → 30s).
 *
 * With VITE_LIVE_UPDATES=poll it polls instead of streaming (see livePoller.js).
 *
 * Usage:
 *   useSSE({
 *     enabled: true,
 *     onSlotsChange:         () => loadSlots(date),
 *     onBookingsChange:      () => fetchBookings(),
 *     onNotificationsChange: () => fetchNotifications(),
 *   });
 */
import { useEffect, useRef, useCallback } from 'react';
import { API_BASE_URL } from '../config/api';
import { getAccessToken } from '../store/authStore';
import { subscribeToChanges } from './livePoller';

const SSE_PATH = '/accounts/sse/stream/';
const USE_POLLING = import.meta.env.VITE_LIVE_UPDATES === 'poll';
const RECONNECT_BASE = 2000;
const RECONNECT_MAX = 30000;

export function useSSE({
  enabled = true,
  onSlotsChange,
  onBookingsChange,
  onNotificationsChange,
} = {}) {
  const esRef = useRef(null);
  const retriesRef = useRef(0);
  const mountedRef = useRef(true);

  // Stable refs for callbacks (avoids reconnect on callback change)
  const cbRef = useRef({});
  cbRef.current = { onSlotsChange, onBookingsChange, onNotificationsChange };

  const connect = useCallback(() => {
    if (!mountedRef.current) return;

    const token = getAccessToken();
    if (!token) {
      setTimeout(() => { if (mountedRef.current) connect(); }, 3000);
      return;
    }

    // Close existing
    if (esRef.current) {
      esRef.current.close();
      esRef.current = null;
    }

    const url = `${API_BASE_URL}${SSE_PATH}?token=${encodeURIComponent(token)}`;
    const es = new EventSource(url);
    esRef.current = es;

    es.addEventListener('connected', (e) => {
      retriesRef.current = 0;
      console.log('[SSE] Connected', JSON.parse(e.data));
    });

    es.addEventListener('slots_changed', () => {
      cbRef.current.onSlotsChange?.();
    });

    es.addEventListener('bookings_changed', () => {
      cbRef.current.onBookingsChange?.();
    });

    es.addEventListener('notifications_changed', () => {
      cbRef.current.onNotificationsChange?.();
    });

    es.addEventListener('heartbeat', () => {});

    es.addEventListener('reconnect', () => {
      es.close();
      scheduleReconnect();
    });

    es.onerror = () => {
      if (es.readyState === EventSource.CLOSED) {
        scheduleReconnect();
      }
    };
  }, []);

  const scheduleReconnect = useCallback(() => {
    if (!mountedRef.current) return;
    const delay = Math.min(RECONNECT_BASE * (2 ** retriesRef.current), RECONNECT_MAX);
    retriesRef.current += 1;
    setTimeout(() => { if (mountedRef.current) connect(); }, delay);
  }, [connect]);

  useEffect(() => {
    if (USE_POLLING) {
      if (!enabled) return undefined;
      return subscribeToChanges((key) => {
        if (key === 'slots') cbRef.current.onSlotsChange?.();
        if (key === 'bookings') cbRef.current.onBookingsChange?.();
        if (key === 'notifications') cbRef.current.onNotificationsChange?.();
      });
    }

    mountedRef.current = true;
    if (enabled) connect();
    return () => {
      mountedRef.current = false;
      if (esRef.current) {
        esRef.current.close();
        esRef.current = null;
      }
    };
  }, [enabled, connect]);
}
