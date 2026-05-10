import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  IoNotificationsOutline,
  IoCheckmarkDoneOutline,
  IoInformationCircle,
  IoCheckmarkCircle,
  IoWarning,
  IoCloseCircle,
  IoChevronForward,
} from 'react-icons/io5';
import api from '../../services/api';
import { useSSE } from '../../hooks/useSSE';
import { getUser } from '../../store/authStore';

/**
 * Category → visual treatment mapping.
 * Each category has distinct: left border color, background tint, icon, and icon color.
 */
const CATEGORY_STYLES = {
  info: {
    border: 'border-l-blue-500',
    bg: 'bg-blue-50/60',
    iconBg: 'bg-blue-100',
    iconColor: 'text-blue-600',
    Icon: IoInformationCircle,
  },
  success: {
    border: 'border-l-green-500',
    bg: 'bg-green-50/60',
    iconBg: 'bg-green-100',
    iconColor: 'text-green-600',
    Icon: IoCheckmarkCircle,
  },
  warning: {
    border: 'border-l-amber-500',
    bg: 'bg-amber-50/60',
    iconBg: 'bg-amber-100',
    iconColor: 'text-amber-600',
    Icon: IoWarning,
  },
  danger: {
    border: 'border-l-red-500',
    bg: 'bg-red-50/60',
    iconBg: 'bg-red-100',
    iconColor: 'text-red-600',
    Icon: IoCloseCircle,
  },
};

const DEFAULT_STYLE = CATEGORY_STYLES.info;

/**
 * Format a timestamp to relative time (e.g., "2m ago", "3h ago", "5d ago").
 */
const timeAgo = (dateStr) => {
  if (!dateStr) return '';
  const diff = (Date.now() - new Date(dateStr).getTime()) / 1000;
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  if (diff < 604800) return `${Math.floor(diff / 86400)}d ago`;
  return new Date(dateStr).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
};

const NotificationPanel = () => {
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [expandedId, setExpandedId] = useState(null);
  const panelRef = useRef(null);
  const navigate = useNavigate();
  const user = getUser();

  // ── Fetch notifications ────────────────────────────────────────────────────
  const fetchNotifications = useCallback(async () => {
    try {
      const res = await api.get('/slots/notifications/');
      if (res.data?.success) {
        setNotifications(res.data.data.notifications || []);
        setUnreadCount(res.data.data.unread_count || 0);
      }
    } catch (err) {
      console.error('[Notifications] Fetch failed:', err);
    }
  }, []);

  // Fetch on mount
  useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications]);

  // SSE: real-time notification updates
  useSSE({
    onNotificationsChange: fetchNotifications,
  });

  // Re-fetch when panel opens
  useEffect(() => {
    if (open) fetchNotifications();
  }, [open, fetchNotifications]);

  // ── Close on click outside ─────────────────────────────────────────────────
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (panelRef.current && !panelRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    if (open) document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [open]);

  // ── Mark single as read ────────────────────────────────────────────────────
  const markRead = async (id) => {
    try {
      await api.patch(`/slots/notifications/${id}/read/`);
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, is_read: true } : n))
      );
      setUnreadCount((c) => Math.max(0, c - 1));
    } catch (err) {
      console.error('[Notifications] Mark read failed:', err);
    }
  };

  // ── Mark all as read ───────────────────────────────────────────────────────
  const markAllRead = async () => {
    setLoading(true);
    try {
      await api.patch('/slots/notifications/read-all/');
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
      setUnreadCount(0);
    } catch (err) {
      console.error('[Notifications] Mark all read failed:', err);
    } finally {
      setLoading(false);
    }
  };

  // ── Handle notification click ──────────────────────────────────────────────
  const handleNotifClick = (notif) => {
    const isUnread = !notif.is_read;

    if (notif.related_booking) {
      // Has a linked booking → navigate to booking detail page
      if (isUnread) markRead(notif.id);
      setOpen(false);

      // Route based on user role
      if (user?.role === 'owner') {
        navigate(`/owner/bookings?booking_id=${notif.related_booking}`);
      } else {
        navigate(`/bookings/${notif.related_booking}`);
      }
    } else {
      // No linked booking → toggle expand to show full message, mark as read
      if (isUnread) markRead(notif.id);
      setExpandedId((prev) => (prev === notif.id ? null : notif.id));
    }
  };

  return (
    <div className="relative" ref={panelRef}>
      {/* ── Bell Button ─────────────────────────────────────────────────── */}
      <button
        onClick={() => setOpen((o) => !o)}
        className="relative p-2 rounded-xl text-gray-600 hover:text-green-700 hover:bg-green-50 transition"
        aria-label="Notifications"
      >
        <IoNotificationsOutline className="h-6 w-6" />

        {/* Unread badge */}
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white shadow-sm">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {/* ── Dropdown Panel ──────────────────────────────────────────────── */}
      {open && (
        <>
          {/* Mobile backdrop */}
          <div className="fixed inset-0 z-40 bg-black/20 sm:hidden" onClick={() => setOpen(false)} />

          {/* Panel: fixed center on mobile, absolute right on sm+ */}
          <div className="
            fixed inset-x-4 top-20 z-50 max-h-[75vh]
            sm:absolute sm:inset-auto sm:right-0 sm:top-full sm:mt-2 sm:w-96
            bg-white rounded-2xl shadow-2xl border border-gray-200 overflow-hidden flex flex-col
          ">
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100 bg-gradient-to-r from-green-50 to-white">
            <h3 className="text-sm font-bold text-gray-800">Notifications</h3>
            {unreadCount > 0 && (
              <button
                onClick={markAllRead}
                disabled={loading}
                className="flex items-center gap-1 text-xs font-semibold text-green-700 hover:text-green-900 transition disabled:opacity-50"
              >
                <IoCheckmarkDoneOutline className="h-4 w-4" />
                Mark all read
              </button>
            )}
          </div>

          {/* List */}
          <div className="flex-1 overflow-y-auto">
            {notifications.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-gray-400">
                <IoNotificationsOutline className="h-10 w-10 mb-2 opacity-50" />
                <p className="text-sm font-medium">No notifications yet</p>
              </div>
            ) : (
              notifications.map((notif) => {
                const style = CATEGORY_STYLES[notif.category] || DEFAULT_STYLE;
                const CategoryIcon = style.Icon;
                const isUnread = !notif.is_read;
                const hasBooking = !!notif.related_booking;
                const isExpanded = expandedId === notif.id;

                return (
                  <button
                    key={notif.id}
                    onClick={() => handleNotifClick(notif)}
                    className={`
                      w-full text-left px-4 py-3 border-b border-gray-100 transition flex gap-3
                      border-l-4 ${style.border} ${style.bg}
                      ${isUnread ? 'hover:brightness-95' : 'opacity-80 hover:opacity-100'}
                      ${hasBooking ? 'cursor-pointer' : 'cursor-pointer'}
                    `}
                  >
                    {/* Category icon */}
                    <div className="flex-shrink-0 pt-0.5">
                      <div className={`h-8 w-8 rounded-full flex items-center justify-center ${isUnread ? style.iconBg : 'bg-gray-200'}`}>
                        <CategoryIcon className={`h-4.5 w-4.5 ${isUnread ? style.iconColor : 'text-gray-400'}`} />
                      </div>
                    </div>

                    {/* Content */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-semibold truncate text-gray-800">
                          {notif.title}
                        </p>
                        <div className="flex items-center gap-1 flex-shrink-0 mt-0.5">
                          <span className="text-[10px] text-gray-400 whitespace-nowrap">
                            {timeAgo(notif.created_at)}
                          </span>
                          {hasBooking && (
                            <IoChevronForward className="h-3 w-3 text-gray-400" />
                          )}
                        </div>
                      </div>
                      <p className={`text-xs mt-0.5 leading-relaxed ${isUnread ? 'text-gray-600' : 'text-gray-500'} ${isExpanded || hasBooking ? '' : 'line-clamp-2'}`}>
                        {notif.message}
                      </p>
                      {/* Expand hint for non-booking notifs */}
                      {!hasBooking && !isExpanded && notif.message?.length > 80 && (
                        <p className="text-[10px] text-gray-400 mt-0.5 italic">tap to expand</p>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
        </>
      )}
    </div>
  );
};

export default NotificationPanel;
