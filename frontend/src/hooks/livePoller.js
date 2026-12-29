/**
 * livePoller.js
 * -------------
 * One shared poller for the whole tab, however many components use useSSE.
 * Asks GET /accounts/sse/changes/ every 30 seconds and tells subscribers which
 * parts changed. Pauses while the tab is hidden or nobody is logged in.
 */
import api from '../services/api';
import { getAccessToken } from '../store/authStore';

const POLL_INTERVAL = 30000;

const subscribers = new Set();
let timer = null;
let previous = null;
let busy = false;

async function poll() {
  const token = getAccessToken();
  if (!token) {
    previous = null;
    return;
  }
  if (busy || document.hidden) return;

  busy = true;
  try {
    const res = await api.get('/accounts/sse/changes/');
    const current = res.data?.data;
    if (!current) return;

    const before = previous;
    previous = current;
    if (!before) return;

    Object.keys(current).forEach((key) => {
      if (current[key] !== before[key]) {
        subscribers.forEach((notify) => notify(key));
      }
    });
  } catch (err) {
    console.warn('[Live] Poll failed:', err.message);
  } finally {
    busy = false;
  }
}

function onVisibilityChange() {
  if (!document.hidden) poll();
}

export function subscribeToChanges(notify) {
  subscribers.add(notify);
  if (!timer) {
    previous = null;
    poll();
    timer = setInterval(poll, POLL_INTERVAL);
    document.addEventListener('visibilitychange', onVisibilityChange);
  }

  return () => {
    subscribers.delete(notify);
    if (subscribers.size === 0) {
      clearInterval(timer);
      timer = null;
      document.removeEventListener('visibilitychange', onVisibilityChange);
    }
  };
}
