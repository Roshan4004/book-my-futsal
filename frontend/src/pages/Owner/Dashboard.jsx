/**
 * Owner/Dashboard.jsx — Full owner dashboard with progressive loading.
 *   API 1: GET /futsal/me/dashboard/summary/   → stats + profile (instant)
 *   API 2: GET /futsal/me/dashboard/activity/   → bookings + reviews (once)
 *   API 3: GET /futsal/me/dashboard/slots/?date= → slot timeline (day nav only)
 */
import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiCalendar, FiBarChart2, FiStar, FiDollarSign, FiMapPin, FiPhone, FiMail, FiCreditCard, FiChevronLeft, FiChevronRight, FiX, FiAlertCircle, FiClock, FiGrid, FiEdit2, FiBookOpen, FiMessageSquare, FiInbox, FiCheck } from 'react-icons/fi';
import { HiOutlineRocketLaunch } from 'react-icons/hi2';
import { IoWarningOutline } from 'react-icons/io5';
import Layout from '../components/Layout';
import { getUser } from '../../store/authStore';
import api from '../../services/api';
import { useSSE } from '../../hooks/useSSE';

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const fmtTime = (t) => {
  if (!t) return '';
  const [h, m] = t.split(':').map(Number);
  const sfx = h >= 12 ? 'PM' : 'AM';
  const hr = h % 12 || 12;
  return m ? `${hr}:${m.toString().padStart(2, '0')} ${sfx}` : `${hr} ${sfx}`;
};
const fmtDate = (d) => {
  if (!d) return '';
  return new Date(d + 'T00:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
};
const fmtMoney = (v) => (parseFloat(v) || 0).toLocaleString('en-NP');
const localISO = (d) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};
const todayISO = () => localISO(new Date());
const isSlotPast = (slot) => !slot || slot.state === 'elapsed' || slot.state === 'completed' || (slot.date && slot.date < todayISO());
const canDelaySlot = (slot) => !isSlotPast(slot) && ['open', 'pending', 'payment_requested', 'booked'].includes(slot?.state) && !slot?.delay_minutes;

const StatusBadge = ({ status }) => {
  const m = { pending: 'bg-amber-100 text-amber-700 border-amber-200', payment_requested: 'bg-blue-100 text-blue-700 border-blue-200', booked: 'bg-emerald-100 text-emerald-700 border-emerald-200', completed: 'bg-gray-100 text-gray-600 border-gray-200', cancelled: 'bg-red-100 text-red-600 border-red-200' };
  return <span className={`inline-block px-2 py-0.5 rounded-md text-[11px] font-semibold border ${m[status] || 'bg-gray-100 text-gray-600 border-gray-200'}`}>{(status || '').replace('_', ' ')}</span>;
};
const Stars = ({ rating }) => <span className="inline-flex gap-0.5">{[1, 2, 3, 4, 5].map(i => <FiStar key={i} size={14} className={i <= rating ? 'text-amber-400 fill-amber-400' : 'text-gray-200'} />)}</span>;
const Skeleton = ({ className = '' }) => <div className={`animate-pulse bg-gradient-to-r from-gray-100 to-gray-200 rounded-xl ${className}`} />;

const slotBoxStyle = (state) => ({
  open: 'bg-emerald-100 border-emerald-300 hover:bg-emerald-200 text-emerald-800',
  booked: 'bg-blue-100 border-blue-300 hover:bg-blue-200 text-blue-800',
  completed: 'bg-teal-50 border-teal-200 text-teal-600',
  pending: 'bg-amber-100 border-amber-300 hover:bg-amber-200 text-amber-800',
  blocked: 'bg-red-100 border-red-200 hover:bg-red-200 text-red-700',
  elapsed: 'bg-gray-100 border-gray-200 text-gray-400',
  payment_requested: 'bg-violet-100 border-violet-300 hover:bg-violet-200 text-violet-800',
}[state] || 'bg-gray-100 border-gray-200 text-gray-500');

const Dashboard = () => {
  const user = getUser();
  const navigate = useNavigate();

  const [futsal, setFutsal] = useState(null);
  const [stats, setStats] = useState(null);
  const [schedules, setSchedules] = useState([]);
  const [loadingSummary, setLoadingSummary] = useState(true);
  const [error, setError] = useState(null);

  const [slots, setSlots] = useState([]);
  const [slotsDate, setSlotsDate] = useState(todayISO());
  const [slotsTotal, setSlotsTotal] = useState(0);
  const [slotsOpen, setSlotsOpen] = useState(0);
  const [loadingSlots, setLoadingSlots] = useState(true);

  const [recentBookings, setRecentBookings] = useState([]);
  const [recentReviews, setRecentReviews] = useState([]);
  const [loadingActivity, setLoadingActivity] = useState(true);

  // Slot popup state
  const [selectedSlot, setSelectedSlot] = useState(null);
  const [slotActioning, setSlotActioning] = useState(false);

  const [isBulkBlockMode, setIsBulkBlockMode] = useState(false);
  const [selectedSlotIds, setSelectedSlotIds] = useState([]);
  const [bulkBlocking, setBulkBlocking] = useState(false);
  const [bulkBlockError, setBulkBlockError] = useState(null);

  const [showDelayModal, setShowDelayModal] = useState(false);
  const [delayMinutes, setDelayMinutes] = useState(20);
  const [delaySaving, setDelaySaving] = useState(false);
  const [delayError, setDelayError] = useState(null);

  const [goingLive, setGoingLive] = useState(false);

  // Slot action handler (block/unblock)
  const handleSlotAction = async (slotId, action) => {
    setSlotActioning(true);
    try {
      const res = await api.post('/futsal/me/dashboard/slot-action/', { slot_id: slotId, action });
      if (res.data?.success) {
        setSlots(prev => prev.map(s => s.id === slotId ? { ...s, state: res.data.data.state, blocked_reason: res.data.data.blocked_reason } : s));
        setSlotsOpen(prev => action === 'block' ? prev - 1 : prev + 1);
        setSelectedSlot(null);
      }
    } catch (_) { }
    setSlotActioning(false);
  };

  // Manual booking handler
  const handleManualBook = async (slotId) => {
    setSlotActioning(true);
    try {
      const res = await api.post('/slots/bookings/owner/manual/', { slot_id: slotId });
      if (res.data?.success) {
        setSlots(prev => prev.map(s => s.id === slotId ? { ...s, state: 'booked', booking_customer: 'Walk-in' } : s));
        setSlotsOpen(prev => prev - 1);
        setSelectedSlot(null);
      }
    } catch (_) { }
    setSlotActioning(false);
  };

  // ── API 1: Summary ──────────────────────────────
  const loadSummary = useCallback(async () => {
    try {
      const res = await api.get('/futsal/me/dashboard/summary/');
      if (res.data?.success) {
        const d = res.data.data;
        if (!d.futsal.is_onboarding_complete) { navigate('/futsal/onboarding', { replace: true }); return; }
        setFutsal(d.futsal); setStats(d.stats); setSchedules(d.schedules || []);
      }
    } catch (e) { setError(e?.response?.data?.message || 'Failed to load dashboard'); }
    setLoadingSummary(false);
  }, [navigate]);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  // ── API 2: Activity (bookings+reviews) ──────────
  const slotsDateRef = React.useRef(slotsDate);
  slotsDateRef.current = slotsDate;

  const loadActivity = useCallback(async (dateStr = slotsDateRef.current, preserveSelectedDate = false) => {
    try {
      const res = await api.get(`/futsal/me/dashboard/activity/?date=${dateStr}`);
      if (res.data?.success) {
        const d = res.data.data;
        setRecentBookings(d.recent_bookings || []);
        setRecentReviews(d.recent_reviews || []);
        setSlots(d.slots || []); setSlotsTotal(d.slots_total); setSlotsOpen(d.slots_open);
        if (!preserveSelectedDate) setSlotsDate(d.date);

        setSelectedSlot((prev) => {
          if (!prev) return prev;
          const refreshed = (d.slots || []).find((slot) => slot.id === prev.id);
          return refreshed || prev;
        });
        setLoadingSlots(false);
      }
    } catch (_) { }
    setLoadingActivity(false);
  }, []);

  useEffect(() => { loadActivity(todayISO()); }, [loadActivity]);

  // ── API 3: Slots only (for day nav) ─────────────
  const loadSlots = useCallback(async (dateStr) => {
    setLoadingSlots(true);
    try {
      const res = await api.get(`/futsal/me/dashboard/slots/?date=${dateStr}`);
      if (res.data?.success) {
        const d = res.data.data;
        setSlots(d.slots || []); setSlotsDate(d.date); setSlotsTotal(d.slots_total); setSlotsOpen(d.slots_open);
        setSelectedSlot((prev) => {
          if (!prev) return prev;
          const refreshed = (d.slots || []).find((slot) => slot.id === prev.id);
          return refreshed || prev;
        });
      }
    } catch (_) { }
    setLoadingSlots(false);
  }, []);

  const navigateDay = (offset) => {
    const d = new Date(slotsDate + 'T12:00:00');
    d.setDate(d.getDate() + offset);
    const iso = localISO(d);
    setIsBulkBlockMode(false);
    setSelectedSlotIds([]);
    setBulkBlockError(null);
    setSlotsDate(iso);
    loadSlots(iso);
  };

  const handleGoLive = async () => {
    setGoingLive(true);
    try {
      const res = await api.post('/futsal/me/go-live/');
      if (res.data?.success) setFutsal(p => ({ ...p, publish_status: 'active', publish_status_display: 'Active' }));
    } catch (_) { }
    setGoingLive(false);
  };

  // ── SSE — Real-time updates ───────────────────
  slotsDateRef.current = slotsDate;

  const onSlotsChange = useCallback(() => {
    loadSlots(slotsDateRef.current);
  }, [loadSlots]);

  const onBookingsChange = useCallback(() => {
    loadActivity(slotsDateRef.current, true);
  }, [loadActivity]);

  useSSE({
    enabled: !loadingSummary && !error,
    onSlotsChange,
    onBookingsChange,
  });

  if (loadingSummary) return (
    <Layout><div className="flex items-center justify-center min-h-[60vh]"><div className="text-center space-y-4"><div className="h-12 w-12 rounded-full border-4 border-green-200 border-t-green-600 animate-spin mx-auto" /><p className="text-gray-500 font-medium">Loading dashboard...</p></div></div></Layout>
  );
  if (error) return (
    <Layout><div className="flex items-center justify-center min-h-[60vh]"><div className="text-center space-y-4 max-w-md mx-auto px-6"><FiAlertCircle size={40} className="text-red-400 mx-auto" /><p className="text-gray-600">{error}</p><button onClick={() => window.location.reload()} className="px-6 py-2 rounded-xl bg-green-600 text-white font-semibold hover:bg-green-700 transition">Retry</button></div></div></Layout>
  );

  const isLive = futsal?.publish_status === 'active';
  const isToday = slotsDate === todayISO();

  const toggleBulkBlockMode = () => {
    setSelectedSlot(null);
    setBulkBlockError(null);
    setSelectedSlotIds([]);
    setIsBulkBlockMode(true);
  };

  const cancelBulkBlockMode = () => {
    setIsBulkBlockMode(false);
    setSelectedSlotIds([]);
    setBulkBlockError(null);
  };

  const toggleSlotSelection = (slot) => {
    if (isSlotPast(slot) || slot.state !== 'open') return;
    setSelectedSlotIds((prev) => (
      prev.includes(slot.id)
        ? prev.filter((id) => id !== slot.id)
        : [...prev, slot.id]
    ));
  };

  const submitBulkBlock = async () => {
    if (!selectedSlotIds.length) return;
    setBulkBlocking(true);
    setBulkBlockError(null);
    try {
      const res = await api.post('/futsal/me/dashboard/slot-bulk-block/', { slot_ids: selectedSlotIds });
      if (res.data?.success) {
        cancelBulkBlockMode();
        await Promise.all([
          loadSlots(slotsDateRef.current),
          loadActivity(slotsDateRef.current, true),
          loadSummary(),
        ]);
      } else {
        setBulkBlockError(res.data?.message || 'Failed to block selected slots');
      }
    } catch (err) {
      setBulkBlockError(err?.response?.data?.message || 'Failed to block selected slots');
    } finally {
      setBulkBlocking(false);
    }
  };

  const openDelayModal = () => {
    setDelayMinutes(20);
    setDelayError(null);
    setShowDelayModal(true);
  };

  const submitDelay = async () => {
    if (!selectedSlot || !delayMinutes) return;
    setDelaySaving(true);
    setDelayError(null);
    try {
      const res = await api.post('/futsal/me/dashboard/slot-delay/', {
        slot_id: selectedSlot.id,
        delay_minutes: delayMinutes,
      });
      if (res.data?.success) {
        setShowDelayModal(false);
        setSelectedSlot(null);
        await Promise.all([
          loadSlots(slotsDateRef.current),
          loadActivity(slotsDateRef.current, true),
          loadSummary(),
        ]);
      } else {
        setDelayError(res.data?.message || 'Failed to delay the selected slots');
      }
    } catch (err) {
      setDelayError(err?.response?.data?.message || 'Failed to delay the selected slots');
    } finally {
      setDelaySaving(false);
    }
  };

  return (
    <Layout>
      <div className="w-full max-w-[1200px] mx-auto px-4 sm:px-6 py-6 sm:py-8">

        {/* ═══ HEADER ═══════════════════════════════════ */}
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2 mb-6">
          <div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-gray-900">{futsal?.name || 'Dashboard'}</h1>
            <p className="text-sm text-gray-400 mt-0.5">Welcome back, {user?.full_name || 'Owner'}</p>
          </div>
          <div className="flex items-center gap-3 self-start sm:self-auto">
            <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold tracking-wide uppercase ${isLive ? 'bg-emerald-500/10 text-emerald-600 ring-1 ring-emerald-500/20' : 'bg-amber-500/10 text-amber-600 ring-1 ring-amber-500/20'}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${isLive ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'}`} />
              {futsal?.publish_status_display}
            </span>
          </div>
        </div>

        {/* ═══ GO-LIVE BANNER ═══════════════════════════ */}
        {!isLive && futsal?.is_onboarding_complete && (
          <div className="mb-6 rounded-2xl overflow-hidden" style={{ background: 'linear-gradient(135deg, #059669 0%, #047857 50%, #065f46 100%)' }}>
            <div className="px-6 py-6 sm:py-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="text-white">
                <h2 className="text-lg font-bold flex items-center gap-2"><HiOutlineRocketLaunch size={20} /> Ready to Go Live!</h2>
                <p className="text-emerald-200 text-sm mt-1 max-w-md">Your futsal setup is complete. Go live to start accepting bookings.</p>
              </div>
              <button onClick={handleGoLive} disabled={goingLive} className="px-8 py-3 rounded-xl bg-white text-emerald-700 font-bold text-sm shadow-lg hover:shadow-xl active:scale-[0.97] transition-all disabled:opacity-50 whitespace-nowrap">
                {goingLive ? 'Going Live...' : 'Go Live Now →'}
              </button>
            </div>
          </div>
        )}

        {/* ═══ STATS ROW ═══════════════════════════════ */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
          {[
            { Icon: FiCalendar, label: "Today's Bookings", value: stats?.todays_bookings ?? '—', sub: `${stats?.todays_open_slots ?? 0}/${stats?.todays_total_slots ?? 0} slots open`, gradient: 'from-emerald-500 to-teal-600' },
            { Icon: FiBarChart2, label: 'Total Bookings', value: stats?.total_bookings ?? '—', sub: stats?.pending_bookings ? `${stats.pending_bookings} pending action` : 'All caught up', gradient: 'from-blue-500 to-indigo-600', alert: stats?.pending_bookings },
            { Icon: FiStar, label: 'Rating', value: stats?.avg_rating ? `${stats.avg_rating}/5` : 'N/A', sub: `${stats?.total_reviews ?? 0} reviews`, gradient: 'from-amber-500 to-orange-600' },
            { Icon: FiDollarSign, label: 'Revenue', value: `Rs. ${fmtMoney(stats?.revenue_this_month)}`, sub: `Total: Rs. ${fmtMoney(stats?.revenue_total)}`, extra: stats?.revenue_expected > 0 ? `Expected: Rs. ${fmtMoney(stats?.revenue_expected)}` : null, gradient: 'from-violet-500 to-purple-600' },
          ].map((c, i) => (
            <div key={i} className="relative group rounded-2xl bg-white border border-gray-100 shadow-sm hover:shadow-md transition-shadow overflow-hidden">
              {c.alert > 0 && <span className="absolute top-2 right-2 z-10 h-5 min-w-[20px] px-1 rounded-full bg-orange-500 text-white text-[10px] font-bold flex items-center justify-center shadow-sm animate-bounce">{c.alert}</span>}
              <div className={`h-1 bg-gradient-to-r ${c.gradient}`} />
              <div className="px-4 py-4">
                <div className="flex items-center gap-2 mb-2">
                  <c.Icon size={16} className="text-gray-500" />
                  <span className="text-[11px] uppercase tracking-wider font-semibold text-gray-400">{c.label}</span>
                </div>
                <p className="text-xl sm:text-2xl font-extrabold text-gray-900">{c.value}</p>
                <p className="text-[11px] text-gray-400 mt-1">{c.sub}</p>
                {c.extra && <p className="text-[10px] text-violet-500 font-semibold mt-0.5">{c.extra}</p>}
              </div>
            </div>
          ))}
        </div>

        {/* ═══ MAIN GRID ═══════════════════════════════ */}
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-4 sm:gap-5 mb-6">

          {/* ── SLOT GRID (3/5 width) ─────────────────── */}
          <div className="lg:col-span-3 rounded-2xl bg-white border border-gray-100 shadow-sm flex flex-col">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-gray-50">
              <div>
                <h3 className="text-sm font-bold text-gray-800">Slots</h3>
                {!loadingSlots && slots.length > 0 && <p className="text-[10px] text-gray-400 mt-0.5">{slotsTotal} total · {slotsOpen} open</p>}
              </div>
              <div className="flex items-center gap-1.5">
                <button onClick={() => navigateDay(-1)} className="h-7 w-7 rounded-lg border border-gray-200 flex items-center justify-center text-gray-400 hover:bg-gray-50 hover:text-gray-600 active:bg-gray-100 transition"><FiChevronLeft size={14} /></button>
                <span className={`text-xs font-semibold px-2 py-1 rounded-md min-w-[100px] text-center ${isToday ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-50 text-gray-600'}`}>
                  {isToday ? 'Today' : fmtDate(slotsDate)}
                </span>
                <button onClick={() => navigateDay(1)} className="h-7 w-7 rounded-lg border border-gray-200 flex items-center justify-center text-gray-400 hover:bg-gray-50 hover:text-gray-600 active:bg-gray-100 transition"><FiChevronRight size={14} /></button>
                {!isBulkBlockMode ? (
                  <button onClick={toggleBulkBlockMode} className="ml-1 px-3 py-1.5 rounded-lg border border-red-200 bg-red-50 text-red-600 text-[11px] font-semibold hover:bg-red-100 transition">
                    Block Multiple
                  </button>
                ) : (
                  <>
                    <button onClick={cancelBulkBlockMode} className="ml-1 px-3 py-1.5 rounded-lg border border-gray-200 bg-gray-50 text-gray-600 text-[11px] font-semibold hover:bg-gray-100 transition">
                      Cancel
                    </button>
                    <button onClick={submitBulkBlock} disabled={!selectedSlotIds.length || bulkBlocking} className="px-3 py-1.5 rounded-lg border border-red-600 bg-red-600 text-white text-[11px] font-semibold hover:bg-red-700 transition disabled:opacity-50">
                      {bulkBlocking ? 'Blocking...' : `Block ${selectedSlotIds.length}`}
                    </button>
                  </>
                )}
              </div>
            </div>
            {bulkBlockError && <div className="mx-4 mt-4 p-3 rounded-xl bg-red-50 border border-red-100 text-red-700 text-sm font-medium">{bulkBlockError}</div>}
            <div className="flex-1 p-4">
              {loadingSlots ? (
                <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-2">{[...Array(12)].map((_, i) => <Skeleton key={i} className="h-14" />)}</div>
              ) : slots.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-gray-300">
                  <FiInbox size={32} className="mb-2" />
                  <p className="text-sm font-medium">No slots for this day</p>
                </div>
              ) : (
                <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-2">
                  {slots.map(s => (
                    <button
                      key={s.id}
                      onClick={() => (isBulkBlockMode ? toggleSlotSelection(s) : setSelectedSlot(s))}
                      title={s.state === 'payment_requested' ? 'Payment Req.' : s.state.charAt(0).toUpperCase() + s.state.slice(1)}
                      className={`group relative rounded-xl border-2 p-2.5 text-center cursor-pointer transition-all active:scale-95 ${slotBoxStyle(s.state)} ${isBulkBlockMode && selectedSlotIds.includes(s.id) ? 'ring-2 ring-red-500 ring-offset-1 scale-[0.98]' : ''}`}
                    >
                      {isBulkBlockMode && selectedSlotIds.includes(s.id) && (
                        <span className="absolute top-1.5 left-1.5 h-4 w-4 rounded-full bg-red-600 text-white flex items-center justify-center">
                          <FiCheck size={10} />
                        </span>
                      )}
                      <p className="text-xs font-bold leading-tight">{fmtTime(s.start_time)}</p>
                      <p className="text-[10px] opacity-60">to {fmtTime(s.end_time)}</p>
                      {s.booking_customer && <p className="text-[9px] mt-0.5 truncate opacity-70">{s.booking_customer}</p>}
                      {s.delay_minutes > 0 && <p className="mt-1 text-[9px] font-semibold text-indigo-600">Delayed +{s.delay_minutes}m</p>}
                      <span className="absolute -top-1 -right-1 opacity-0 group-hover:opacity-100 transition bg-gray-800 text-white text-[9px] px-1.5 py-0.5 rounded-md whitespace-nowrap pointer-events-none z-10">
                        {s.state === 'payment_requested' ? 'Payment Req.' : s.state}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            {isBulkBlockMode && (
              <div className="px-4 pb-4 pt-1 flex items-center justify-between gap-3 border-t border-gray-50">
                <p className="text-xs text-gray-500">Select open upcoming slots, then block them together.</p>
                <div className="flex items-center gap-2">
                  <button onClick={cancelBulkBlockMode} className="px-3 py-1.5 rounded-lg bg-gray-100 text-gray-600 text-xs font-semibold hover:bg-gray-200 transition">Clear</button>
                  <button onClick={submitBulkBlock} disabled={!selectedSlotIds.length || bulkBlocking} className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700 transition disabled:opacity-50">
                    {bulkBlocking ? 'Blocking...' : `Block ${selectedSlotIds.length}`}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* ── RECENT BOOKINGS (2/5 width) ────────────── */}
          <div className="lg:col-span-2 rounded-2xl bg-white border border-gray-100 shadow-sm flex flex-col">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-gray-50">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-gray-800">Recent Bookings</h3>
                {stats?.pending_bookings > 0 && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-orange-50 text-orange-500 text-[10px] font-bold ring-1 ring-orange-200">
                    <span className="h-1 w-1 rounded-full bg-orange-400 animate-pulse" />
                    {stats.pending_bookings}
                  </span>
                )}
              </div>
              <button onClick={() => navigate('/owner/bookings')} className="flex items-center gap-0.5 text-[11px] font-semibold text-emerald-600 hover:text-emerald-700 transition">View All <FiChevronRight size={12} /></button>
            </div>
            <div className="flex-1 p-3 overflow-y-auto" style={{ maxHeight: '380px' }}>
              {loadingActivity ? (
                <div className="space-y-2">{[1, 2, 3].map(i => <Skeleton key={i} className="h-16 w-full" />)}</div>
              ) : recentBookings.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-gray-300">
                  <FiBookOpen size={32} className="mb-2" />
                  <p className="text-sm font-medium">No bookings yet</p>
                </div>
              ) : (
                <div className="space-y-1.5">
                  {recentBookings.map(b => (
                    <div key={b.id} onClick={() => navigate(`/owner/bookings?booking_id=${b.id}`)} className="flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-gray-50 transition cursor-pointer">
                      <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-emerald-100 to-teal-100 flex items-center justify-center text-emerald-600 text-xs font-bold shrink-0">
                        {(b.customer_name || 'W')[0].toUpperCase()}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-gray-800 truncate">{b.customer_name}</p>
                        <p className="text-[11px] text-gray-400">{fmtDate(b.booking_date)} · {fmtTime(b.slot_start_time)}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <StatusBadge status={b.status} />
                        <p className="text-[10px] text-gray-400 mt-0.5">Rs.{fmtMoney(b.final_price)}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* ═══ BOTTOM GRID: REVIEWS + DETAILS ══════════ */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5 mb-6">

          {/* ── REVIEWS ────────────────────────────────── */}
          <div className="rounded-2xl bg-white border border-gray-100 shadow-sm flex flex-col">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-gray-50">
              <h3 className="text-sm font-bold text-gray-800">Latest Reviews</h3>
              <button onClick={() => navigate('/owner/reviews')} className="flex items-center gap-0.5 text-[11px] font-semibold text-emerald-600 hover:text-emerald-700 transition">View All <FiChevronRight size={12} /></button>
            </div>
            <div className="flex-1 p-4 overflow-y-auto" style={{ maxHeight: '320px' }}>
              {loadingActivity ? (
                <div className="space-y-3">{[1, 2, 3].map(i => <Skeleton key={i} className="h-16 w-full" />)}</div>
              ) : recentReviews.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-gray-300">
                  <FiMessageSquare size={32} className="mb-2" />
                  <p className="text-sm font-medium">No reviews yet</p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {recentReviews.map(r => (
                    <div key={r.id} className="px-4 py-3 rounded-xl bg-gray-50/70">
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-sm font-bold text-gray-700">{r.customer_name}</span>
                        <Stars rating={r.rating} />
                      </div>
                      {r.review_text && <p className="text-xs text-gray-500 line-clamp-2 leading-relaxed">{r.review_text}</p>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* ── FUTSAL DETAILS ─────────────────────────── */}
          <div className="rounded-2xl bg-white border border-gray-100 shadow-sm flex flex-col">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-gray-50">
              <h3 className="text-sm font-bold text-gray-800">Venue Details</h3>
              <button onClick={() => navigate('/owner/venue')} className="flex items-center gap-1 text-[11px] font-semibold text-emerald-600 hover:text-emerald-700 transition"><FiEdit2 size={11} /> Edit</button>
            </div>
            <div className="p-5 flex-1">
              {futsal?.main_image_url && (
                <img src={futsal.main_image_url} alt={futsal.name} className="w-full h-36 object-cover rounded-xl mb-4" />
              )}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 text-sm">
                {[
                  [FiMapPin, 'Location', futsal?.location],
                  [FiDollarSign, 'Price', `Rs. ${futsal?.price_per_hour || '—'}/hr`],
                  [FiPhone, 'Phone', futsal?.contact_phone],
                  [FiMail, 'Email', futsal?.contact_email],
                  [FiCreditCard, 'Min Payment', `Rs. ${futsal?.min_booking_payment || '0'}`],
                ].map(([Icon, label, val], i) => val && (
                  <div key={i} className="flex items-start gap-2.5">
                    <Icon size={15} className="text-gray-400 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <p className="text-[10px] text-gray-400 uppercase tracking-wide">{label}</p>
                      <p className="text-gray-700 font-medium truncate">{val}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* ═══ WEEKLY SCHEDULE (full width bottom) ═════ */}
        <div className="rounded-2xl bg-white border border-gray-100 shadow-sm mb-6">
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-gray-50">
            <h3 className="text-sm font-bold text-gray-800">Weekly Schedule</h3>
            <button onClick={() => navigate('/owner/venue', { state: { openSchedule: true } })} className="flex items-center gap-1 text-[11px] font-semibold text-emerald-600 hover:text-emerald-700 transition"><FiEdit2 size={11} /> Edit Schedule</button>
          </div>
          <div className="p-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
              {schedules.map(s => (
                <div key={s.day_of_week} className={`rounded-xl p-3 text-center border transition ${s.is_active ? 'bg-emerald-50 border-emerald-200' : 'bg-gray-50 border-gray-200 opacity-50'}`}>
                  <p className="text-xs font-bold text-gray-700 mb-1">{DAY_NAMES[s.day_of_week]}</p>
                  {s.is_active ? (
                    <>
                      <p className="text-xs text-emerald-700 font-semibold">{fmtTime(s.opening_time)}</p>
                      <p className="text-[10px] text-gray-300 my-0.5">to</p>
                      <p className="text-xs text-emerald-700 font-semibold">{fmtTime(s.closing_time)}</p>
                      {s.price_per_hour && <p className="text-[10px] text-gray-500 mt-1 font-semibold">Rs.{s.price_per_hour}</p>}
                    </>
                  ) : <p className="text-xs text-gray-400 py-2">Closed</p>}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* ═══ SLOT DETAIL POPUP ══════════════════════════ */}
        {selectedSlot && (() => {
          const isPast = isSlotPast(selectedSlot);
          const canDelay = canDelaySlot(selectedSlot);
          const canAct = !isPast && !slotActioning;
          return (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4" onClick={() => setSelectedSlot(null)}>
              <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6 space-y-4" onClick={e => e.stopPropagation()}>
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-bold text-gray-900">Slot Details</h3>
                  <button onClick={() => setSelectedSlot(null)} className="h-8 w-8 rounded-lg hover:bg-gray-100 flex items-center justify-center text-gray-400"><FiX size={18} /></button>
                </div>
                <div className="space-y-2.5 text-sm">
                  <div className="flex justify-between"><span className="text-gray-400">Time</span><span className="font-semibold text-gray-800">{fmtTime(selectedSlot.start_time)} – {fmtTime(selectedSlot.end_time)}</span></div>
                  <div className="flex justify-between"><span className="text-gray-400">Date</span><span className="font-medium text-gray-700">{fmtDate(selectedSlot.date)}</span></div>
                  <div className="flex justify-between"><span className="text-gray-400">Status</span><span className={`capitalize font-semibold ${{ open: 'text-emerald-600', booked: 'text-blue-600', completed: 'text-teal-600', pending: 'text-amber-600', blocked: 'text-red-600', elapsed: 'text-gray-400', payment_requested: 'text-violet-600' }[selectedSlot.state] || 'text-gray-500'}`}>{selectedSlot.state === 'payment_requested' ? 'Payment Requested' : selectedSlot.state}</span></div>
                  <div className="flex justify-between"><span className="text-gray-400">Price</span><span className="font-medium text-gray-700">Rs. {selectedSlot.price}</span></div>
                  {selectedSlot.delay_minutes > 0 && <div className="flex justify-between"><span className="text-gray-400">Delay</span><span className="font-medium text-indigo-600">+{selectedSlot.delay_minutes} minutes</span></div>}
                  {selectedSlot.booking_customer && <div className="flex justify-between"><span className="text-gray-400">Customer</span><span className="font-medium text-gray-700">{selectedSlot.booking_customer}</span></div>}
                  {selectedSlot.blocked_reason && <div className="flex justify-between"><span className="text-gray-400">Reason</span><span className="font-medium text-gray-600">{selectedSlot.blocked_reason}</span></div>}
                </div>

                {/* Actions — only for today/future, not elapsed/completed */}
                {isPast ? (
                  <p className="text-xs text-center text-gray-400 pt-2">Past slots cannot be modified.</p>
                ) : (
                  <div className="flex gap-2 pt-2">
                    {selectedSlot.booking_id && ['booked', 'pending', 'payment_requested'].includes(selectedSlot.state) && (
                      <button onClick={() => navigate(`/owner/bookings?booking_id=${selectedSlot.booking_id}`)} className="flex-1 py-2.5 rounded-xl bg-emerald-50 text-emerald-700 font-semibold text-sm border border-emerald-200 hover:bg-emerald-100 transition">
                        Go to Booking
                      </button>
                    )}
                    {selectedSlot.state === 'open' && (
                      <>
                        <button onClick={() => handleManualBook(selectedSlot.id)} disabled={!canAct} className="flex-1 py-2.5 rounded-xl bg-blue-50 text-blue-600 font-semibold text-sm border border-blue-200 hover:bg-blue-100 transition disabled:opacity-50">
                          {slotActioning ? 'Booking...' : 'Manual Book'}
                        </button>
                        <button onClick={() => handleSlotAction(selectedSlot.id, 'block')} disabled={!canAct} className="flex-1 py-2.5 rounded-xl bg-red-50 text-red-600 font-semibold text-sm border border-red-200 hover:bg-red-100 transition disabled:opacity-50">
                          {slotActioning ? '...' : 'Block'}
                        </button>
                        <button onClick={openDelayModal} disabled={!canDelay} className="flex-1 py-2.5 rounded-xl bg-indigo-50 text-indigo-600 font-semibold text-sm border border-indigo-200 hover:bg-indigo-100 transition disabled:opacity-50">
                          {selectedSlot.delay_minutes > 0 ? 'Already Delayed' : 'Delay Start'}
                        </button>
                      </>
                    )}
                    {selectedSlot.state !== 'open' && canDelay && (
                      <button onClick={openDelayModal} disabled={!canDelay} className="flex-1 py-2.5 rounded-xl bg-indigo-50 text-indigo-600 font-semibold text-sm border border-indigo-200 hover:bg-indigo-100 transition disabled:opacity-50">
                        {selectedSlot.delay_minutes > 0 ? 'Already Delayed' : 'Delay Start'}
                      </button>
                    )}
                    {selectedSlot.state === 'blocked' && (
                      <button onClick={() => handleSlotAction(selectedSlot.id, 'unblock')} disabled={!canAct} className="flex-1 py-2.5 rounded-xl bg-emerald-50 text-emerald-600 font-semibold text-sm border border-emerald-200 hover:bg-emerald-100 transition disabled:opacity-50">
                        {slotActioning ? 'Unblocking...' : 'Unblock Slot'}
                      </button>
                    )}
                    <button onClick={() => setSelectedSlot(null)} className="flex-1 py-2.5 rounded-xl bg-gray-100 text-gray-600 font-semibold text-sm hover:bg-gray-200 transition">Close</button>
                  </div>
                )}
              </div>
            </div>
          );
        })()}

        {showDelayModal && selectedSlot && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 px-4" onClick={() => setShowDelayModal(false)}>
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6 space-y-4" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-lg font-bold text-gray-900">Delay Start</h3>
                  <p className="text-sm text-gray-500 mt-1">This will shift this slot and every later slot on the same day.</p>
                </div>
                <button onClick={() => setShowDelayModal(false)} className="h-8 w-8 rounded-lg hover:bg-gray-100 flex items-center justify-center text-gray-400"><FiX size={18} /></button>
              </div>

              {delayError && <div className="p-3 rounded-xl bg-red-50 border border-red-100 text-red-700 text-sm font-medium">{delayError}</div>}

              <div className="space-y-2">
                <label className="block text-xs font-bold uppercase tracking-wide text-gray-500">Delay minutes</label>
                <input
                  type="number"
                  min="1"
                  max="30"
                  step="1"
                  value={delayMinutes}
                  onChange={(e) => setDelayMinutes(Math.min(30, Math.max(1, Number(e.target.value) || 1)))}
                  className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 outline-none font-semibold text-gray-900"
                />
                <p className="text-xs text-gray-400">Maximum delay is 30 minutes. Each affected slot can only be delayed once.</p>
              </div>

              <div className="flex gap-2 pt-1">
                <button onClick={() => setShowDelayModal(false)} className="flex-1 py-2.5 rounded-xl bg-gray-100 text-gray-600 font-semibold text-sm hover:bg-gray-200 transition">Cancel</button>
                <button onClick={submitDelay} disabled={delaySaving} className="flex-1 py-2.5 rounded-xl bg-indigo-600 text-white font-semibold text-sm hover:bg-indigo-700 transition disabled:opacity-50">
                  {delaySaving ? 'Saving...' : 'Save Delay'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
};

export default Dashboard;
