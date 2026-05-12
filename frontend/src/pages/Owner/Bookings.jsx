/**
 * Owner/Bookings.jsx
 * Full booking management: list, filters, search, pagination, detail view.
 */
import React, { useState, useEffect, useCallback } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { FiChevronLeft, FiChevronRight, FiSearch, FiFilter, FiCalendar, FiX, FiInbox, FiUser, FiClock, FiDollarSign, FiCheck, FiCreditCard, FiShield, FiXCircle, FiAlertCircle, FiLoader } from 'react-icons/fi';
import Layout from '../components/Layout';
import api from '../../services/api';
import { useSSE } from '../../hooks/useSSE';
import { getImageUrl } from '../../services/appwrite';

/* ── Helpers ──────────────────────────────────────── */
const fmtDate = (d) => { if (!d) return '—'; const dt = new Date(d + 'T00:00:00'); return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }); };
const fmtTime = (t) => { if (!t) return ''; const [h, m] = t.split(':'); const hr = +h % 12 || 12; return `${hr}:${m} ${+h >= 12 ? 'PM' : 'AM'}`; };
const fmtMoney = (v) => { const n = Number(v) || 0; return n.toLocaleString('en-NP'); };
const fmtDelay = (m) => (Number(m) > 0 ? `+${Number(m)}m` : '');

const STATUS_OPTIONS = [
  { value: '', label: 'All Status' },
  { value: 'pending', label: 'Pending' },
  { value: 'booked', label: 'Booked' },
  { value: 'payment_requested', label: 'Payment Req.' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
];

const ORDER_OPTIONS = [
  { value: '-created_at', label: 'Newest First' },
  { value: 'created_at', label: 'Oldest First' },
  { value: '-booking_date', label: 'Date (Latest)' },
  { value: 'booking_date', label: 'Date (Earliest)' },
  { value: '-final_price', label: 'Price (High→Low)' },
  { value: 'final_price', label: 'Price (Low→High)' },
];

const StatusBadge = ({ status }) => {
  const m = {
    pending: 'bg-amber-100 text-amber-700 border-amber-200',
    payment_requested: 'bg-blue-100 text-blue-700 border-blue-200',
    booked: 'bg-emerald-100 text-emerald-700 border-emerald-200',
    completed: 'bg-gray-100 text-gray-600 border-gray-200',
    cancelled: 'bg-red-100 text-red-600 border-red-200',
  };
  return <span className={`inline-block px-2 py-0.5 rounded-md text-[11px] font-semibold border capitalize ${m[status] || 'bg-gray-100 text-gray-600 border-gray-200'}`}>{(status || '').replace('_', ' ')}</span>;
};

const Skeleton = ({ className = '' }) => <div className={`animate-pulse bg-gradient-to-r from-gray-100 to-gray-200 rounded-xl ${className}`} />;

const Bookings = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const bookingId = searchParams.get('booking_id');

  // ── List state ─────────────────────────────────────
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [pagination, setPagination] = useState({ total: 0, page: 1, page_size: 20, total_pages: 1 });

  // ── Filters ────────────────────────────────────────
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [searchDebounced, setSearchDebounced] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [ordering, setOrdering] = useState('-created_at');
  const [showFilters, setShowFilters] = useState(false);

  // ── Detail state ───────────────────────────────────
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // ── Action state ──────────────────────────────────
  const [actionLoading, setActionLoading] = useState(null); // 'accept' | 'request_payment' | 'verify' | 'reject'
  const [actionMsg, setActionMsg] = useState(null);  // { type: 'success'|'error', text: '' }
  const [paymentAmount, setPaymentAmount] = useState('');
  const [rejectReason, setRejectReason] = useState('');
  const [showRejectForm, setShowRejectForm] = useState(false);
  const [showPaymentForm, setShowPaymentForm] = useState(false);
  const [showCancelForm, setShowCancelForm] = useState(false);
  const [cancelReason, setCancelReason] = useState('');

  // Debounce search
  useEffect(() => {
    const t = setTimeout(() => setSearchDebounced(search), 400);
    return () => clearTimeout(t);
  }, [search]);

  // ── Fetch list ─────────────────────────────────────
  const fetchBookings = useCallback(async (page = 1) => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      params.set('page', page);
      params.set('page_size', '20');
      params.set('ordering', ordering);
      if (statusFilter) params.set('status', statusFilter);
      if (searchDebounced) params.set('search', searchDebounced);
      if (dateFrom) params.set('date_from', dateFrom);
      if (dateTo) params.set('date_to', dateTo);

      const res = await api.get(`/slots/bookings/owner/list/?${params.toString()}`);
      if (res.data?.success) {
        const d = res.data.data;
        setBookings(d.bookings || []);
        setPagination({ total: d.total, page: d.page, page_size: d.page_size, total_pages: d.total_pages });
      }
    } catch (e) {
      setError('Failed to load bookings.');
    }
    setLoading(false);
  }, [statusFilter, searchDebounced, dateFrom, dateTo, ordering]);

  useEffect(() => { fetchBookings(1); }, [fetchBookings]);

  // ── Fetch detail ───────────────────────────────────
  const fetchDetail = useCallback(async (id) => {
    if (!id) { setDetail(null); return; }
    setDetailLoading(true);
    try {
      const res = await api.get(`/slots/bookings/owner/${id}/`);
      if (res.data?.success) {
        setDetail(res.data.data);
        // Auto-fill payment amount if pending and futsal has min payment
        if (res.data.data.status === 'pending' && res.data.data.futsal_min_booking_payment > 0) {
          setPaymentAmount(String(res.data.data.futsal_min_booking_payment));
        }
      }
    } catch { setDetail(null); }
    setDetailLoading(false);
  }, []);



  useEffect(() => { fetchDetail(bookingId); }, [bookingId, fetchDetail]);

  // ── SSE — refetch on booking changes (list + detail) ─
  const paginationRef = React.useRef(pagination);
  paginationRef.current = pagination;
  const bookingIdRef = React.useRef(bookingId);
  bookingIdRef.current = bookingId;

  const onBookingsChange = useCallback(() => {
    fetchBookings(paginationRef.current.page);
    if (bookingIdRef.current) fetchDetail(bookingIdRef.current);
  }, [fetchBookings, fetchDetail]);

  useSSE({
    enabled: true,
    onBookingsChange,
  });

  const goToPage = (p) => { if (p >= 1 && p <= pagination.total_pages) fetchBookings(p); };

  const clearFilters = () => {
    setStatusFilter(''); setSearch(''); setDateFrom(''); setDateTo(''); setOrdering('-created_at');
  };
  const hasFilters = statusFilter || search || dateFrom || dateTo || ordering !== '-created_at';

  // ── Action handlers ─────────────────────────────────
  const doAction = async (endpoint, method = 'patch', body = null, actionKey) => {
    setActionLoading(actionKey);
    setActionMsg(null);
    try {
      const config = method === 'patch'
        ? await api.patch(endpoint, body)
        : await api.post(endpoint, body);
      if (config.data?.success) {
        setActionMsg({ type: 'success', text: config.data.message || 'Action completed.' });
        setDetail(config.data.data);
        setShowRejectForm(false);
        setShowPaymentForm(false);
        setShowCancelForm(false);
        setRejectReason('');
        setPaymentAmount('');
        setCancelReason('');
      } else {
        setActionMsg({ type: 'error', text: config.data?.message || 'Action failed.' });
      }
    } catch (e) {
      setActionMsg({ type: 'error', text: e.response?.data?.message || 'Something went wrong.' });
    }
    setActionLoading(null);
    setTimeout(() => setActionMsg(null), 5000);
  };

  const handleAccept = () => doAction(`/slots/bookings/owner/${bookingId}/accept/`, 'patch', null, 'accept');

  const handleRequestPayment = () => {
    const amt = Number(paymentAmount);
    if (!amt || amt <= 0) { setActionMsg({ type: 'error', text: 'Enter a valid amount.' }); return; }
    doAction(`/slots/bookings/owner/${bookingId}/request-payment/`, 'patch', { amount: amt }, 'request_payment');
  };

  const handleVerifyPayment = () => doAction(`/slots/bookings/owner/${bookingId}/verify-payment/`, 'patch', null, 'verify');

  const handleReject = () => {
    doAction(`/slots/bookings/owner/${bookingId}/reject/`, 'patch', { reason: rejectReason || 'Rejected by owner.' }, 'reject');
  };

  const handleOwnerCancel = () => {
    if (!cancelReason.trim()) {
      setActionMsg({ type: 'error', text: 'Cancellation reason is required.' });
      return;
    }
    doAction(`/slots/bookings/owner/${bookingId}/cancel/`, 'post', { reason: cancelReason.trim() }, 'cancel');
  };

  // ── Detail view ────────────────────────────────────
  if (bookingId) {
    return (
      <Layout>
        <div className="w-full max-w-3xl mx-auto px-4 sm:px-6 py-8">
          <button onClick={() => setSearchParams({})} className="flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-700 transition mb-6">
            <FiChevronLeft size={16} />Back to Bookings
          </button>
          {detailLoading ? (
            <div className="space-y-4"><Skeleton className="h-8 w-48" /><Skeleton className="h-64 w-full" /></div>
          ) : !detail ? (
            <div className="rounded-2xl bg-white border border-gray-100 shadow-sm p-12 text-center">
              <FiInbox size={36} className="text-gray-300 mx-auto mb-3" />
              <p className="text-gray-500 font-medium">Booking not found</p>
            </div>
          ) : (
            <div className="rounded-2xl bg-white border border-gray-100 shadow-sm overflow-hidden">
              {/* Header */}
              <div className="px-6 py-5 border-b border-gray-50 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-gray-900">Booking Detail</h2>
                  <p className="text-xs text-gray-400 font-mono mt-0.5">ID: {detail.id?.slice(0, 8)}...</p>
                </div>
                <StatusBadge status={detail.status} />
              </div>
              {/* Body */}
              <div className="p-6 space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {[
                    [FiUser, 'Customer', detail.customer_name || 'Walk-in'],
                    [FiCalendar, 'Date', fmtDate(detail.booking_date)],
                    [FiClock, 'Time', `${fmtTime(detail.slot_start_time)} – ${fmtTime(detail.slot_end_time)}`],
                    [FiDollarSign, 'Price', `Rs. ${fmtMoney(detail.final_price)}`],
                  ].map(([Icon, label, val], i) => (
                    <div key={i} className="flex items-start gap-3 p-3 rounded-xl bg-gray-50/70">
                      <Icon size={16} className="text-gray-400 mt-0.5 shrink-0" />
                      <div>
                        <p className="text-[10px] text-gray-400 uppercase tracking-wide">{label}</p>
                        <p className="text-sm font-semibold text-gray-800">{val}</p>
                      </div>
                    </div>
                  ))}
                </div>
                {/* Extra info */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                  {(detail.delay_minutes || 0) > 0 && <div className="sm:col-span-2 flex justify-between px-3 py-2 rounded-lg bg-indigo-50"><span className="text-indigo-500">Delay</span><span className="text-indigo-700 font-semibold">{fmtDelay(detail.delay_minutes)}</span></div>}
                  {detail.customer_email && <div className="flex justify-between px-3 py-2 rounded-lg bg-gray-50/50"><span className="text-gray-400">Email</span><span className="text-gray-700 font-medium">{detail.customer_email}</span></div>}
                  {detail.customer_phone && <div className="flex justify-between px-3 py-2 rounded-lg bg-gray-50/50"><span className="text-gray-400">Phone</span><span className="text-gray-700 font-medium">{detail.customer_phone}</span></div>}
                  <div className="flex justify-between px-3 py-2 rounded-lg bg-gray-50/50"><span className="text-gray-400">Type</span><span className="text-gray-700 font-medium">{detail.is_manual ? 'Walk-in' : 'Online'}</span></div>
                  <div className="flex justify-between px-3 py-2 rounded-lg bg-gray-50/50"><span className="text-gray-400">Min Payment</span><span className="text-gray-700 font-medium">Rs. {fmtMoney(detail.payment_min_amount)}</span></div>
                  {detail.cancellation_reason && <div className="sm:col-span-2 flex justify-between px-3 py-2 rounded-lg bg-red-50"><span className="text-red-400">Cancel Reason</span><span className="text-red-600 font-medium">{detail.cancellation_reason}</span></div>}
                  {detail.cancelled_by && <div className="flex justify-between px-3 py-2 rounded-lg bg-red-50"><span className="text-red-400">Cancelled By</span><span className="text-red-600 font-medium capitalize">{detail.cancelled_by}</span></div>}
                </div>
                {/* Payment record */}
                {detail.payment_record && (
                  <div className="border border-gray-100 rounded-xl p-4 space-y-2">
                    <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider">Payment Record</h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm">
                      <div className="flex justify-between"><span className="text-gray-400">Amount Paid</span><span className="font-semibold text-gray-800">Rs. {fmtMoney(detail.payment_record.amount_paid)}</span></div>
                      {detail.payment_record.transaction_reference && <div className="flex justify-between"><span className="text-gray-400">Ref</span><span className="font-medium text-gray-700">{detail.payment_record.transaction_reference}</span></div>}
                      {detail.payment_record.submitted_at && <div className="flex justify-between"><span className="text-gray-400">Submitted</span><span className="text-gray-600">{new Date(detail.payment_record.submitted_at).toLocaleString()}</span></div>}
                      {detail.payment_record.verified_at && <div className="flex justify-between"><span className="text-gray-400">Verified</span><span className="text-gray-600">{new Date(detail.payment_record.verified_at).toLocaleString()}</span></div>}
                      {detail.payment_record.billing_note && <div className="sm:col-span-2 flex justify-between"><span className="text-gray-400">Note</span><span className="text-gray-600">{detail.payment_record.billing_note}</span></div>}
                    </div>
                    {detail.payment_record.screenshot_file_id && (
                      <div className="mt-2">
                        <p className="text-[10px] text-gray-400 uppercase tracking-wider mb-1">Payment Screenshot</p>
                        <img src={getImageUrl(detail.payment_record.screenshot_file_id)} alt="Payment screenshot" className="max-h-48 rounded-xl border border-gray-200 object-contain" />
                      </div>
                    )}
                  </div>
                )}

                {/* Review linked to this booking */}
                {detail.review && (
                  <div className="border border-indigo-100 rounded-xl p-4 space-y-2 bg-indigo-50/30">
                    <h4 className="text-xs font-bold text-indigo-500 uppercase tracking-wider">Customer Review</h4>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-gray-700">{detail.review.customer_name}</span>
                      <div className="flex items-center gap-0.5">
                        {[1,2,3,4,5].map(n => (
                          <span key={n} className={`text-sm ${n <= detail.review.rating ? 'text-yellow-400' : 'text-gray-300'}`}>★</span>
                        ))}
                      </div>
                      <span className="text-[10px] text-gray-400">{new Date(detail.review.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</span>
                    </div>
                    {detail.review.review_text && <p className="text-sm text-gray-600 leading-relaxed">{detail.review.review_text}</p>}
                    {detail.review.reply_text && (
                      <div className="ml-4 pl-3 border-l-2 border-green-200 text-sm mt-1">
                        <span className="font-semibold text-green-700">Your reply: </span>
                        <span className="text-gray-600">{detail.review.reply_text}</span>
                      </div>
                    )}
                  </div>
                )}

                {/* ── Action Message ── */}
                {actionMsg && (
                  <div className={`flex items-center gap-2 px-4 py-3 rounded-xl text-sm font-medium ${
                    actionMsg.type === 'success' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-red-50 text-red-700 border border-red-200'
                  }`}>
                    {actionMsg.type === 'success' ? <FiCheck size={16} /> : <FiAlertCircle size={16} />}
                    {actionMsg.text}
                  </div>
                )}

                {/* ── Owner Actions: Pending Only ── */}
                {detail.status === 'pending' && (
                  <div className="border border-gray-100 rounded-xl p-4 space-y-3">
                    <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider">Actions</h4>
                    <div className="flex flex-wrap gap-2">
                      <button
                        onClick={handleAccept}
                        disabled={!!actionLoading}
                        className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-50 transition"
                      >
                        {actionLoading === 'accept' ? <FiLoader size={14} className="animate-spin" /> : <FiCheck size={14} />}
                        Accept Booking
                      </button>
                      {detail.futsal_min_booking_payment > 0 && (
                        <button
                          onClick={() => setShowPaymentForm(!showPaymentForm)}
                          disabled={!!actionLoading}
                          className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 disabled:opacity-50 transition"
                        >
                          <FiCreditCard size={14} />
                          Request Payment
                        </button>
                      )}
                      <button
                        onClick={() => setShowRejectForm(!showRejectForm)}
                        disabled={!!actionLoading}
                        className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-500 text-white text-sm font-semibold hover:bg-red-600 disabled:opacity-50 transition"
                      >
                        <FiXCircle size={14} />
                        Reject
                      </button>
                    </div>

                    {/* Payment amount form */}
                    {showPaymentForm && (
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-2 pt-2 border-t border-gray-50">
                        <div className="flex-1">
                          <label className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider mb-1 block">Min Payment Amount (Rs.) *</label>
                          <div className="text-[9px] text-gray-400 mb-1">Max allowed: Rs. {fmtMoney(detail.futsal_min_booking_payment)}</div>
                          <input
                            type="number"
                            value={paymentAmount}
                            onChange={e => {
                              const val = e.target.value;
                              const num = Number(val) || 0;
                              const max = Number(detail.futsal_min_booking_payment) || 0;
                              if (num <= max) setPaymentAmount(val);
                            }}
                            placeholder="e.g. 500"
                            min="1"
                            max={detail.futsal_min_booking_payment}
                            className="w-full px-3 py-2 rounded-lg border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200"
                          />
                        </div>
                        <button
                          onClick={handleRequestPayment}
                          disabled={!!actionLoading}
                          className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 disabled:opacity-50 transition"
                        >
                          {actionLoading === 'request_payment' ? 'Sending...' : 'Send Request'}
                        </button>
                      </div>
                    )}

                    {/* Reject reason form */}
                    {showRejectForm && (
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-2 pt-2 border-t border-gray-50">
                        <div className="flex-1">
                          <label className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider mb-1 block">Reason (optional)</label>
                          <input
                            value={rejectReason}
                            onChange={e => setRejectReason(e.target.value)}
                            placeholder="Why are you rejecting?"
                            className="w-full px-3 py-2 rounded-lg border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-red-200"
                          />
                        </div>
                        <button
                          onClick={handleReject}
                          disabled={!!actionLoading}
                          className="px-4 py-2 rounded-lg bg-red-500 text-white text-sm font-semibold hover:bg-red-600 disabled:opacity-50 transition"
                        >
                          {actionLoading === 'reject' ? 'Rejecting...' : 'Confirm Reject'}
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* ── Owner Actions: Booked Cancellation Only ── */}
                {detail.status === 'booked' && (
                  <div className="border border-gray-100 rounded-xl p-4 space-y-3">
                    <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider">Actions</h4>
                    <div className="flex flex-wrap gap-2">
                      <button
                        onClick={() => setShowCancelForm(!showCancelForm)}
                        disabled={!!actionLoading}
                        className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 text-white text-sm font-semibold hover:bg-rose-700 disabled:opacity-50 transition"
                      >
                        <FiXCircle size={14} />
                        Cancel Booking
                      </button>
                    </div>

                    <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700 font-medium">
                      Please contact the user ASAP at <span className="font-bold">{detail.customer_phone || 'N/A'}</span> to inform about the cancellation.
                    </div>

                    {detail.payment_record && (
                      <div className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-700 font-medium">
                        If you cancel this booking, the payment (Rs. {fmtMoney(detail.payment_record.amount_paid)}) should be refunded. Keep refund reference if applicable.
                      </div>
                    )}

                    {showCancelForm && (
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-2 pt-2 border-t border-gray-50">
                        <div className="flex-1">
                          <label className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider mb-1 block">Cancellation reason *</label>
                          <input
                            value={cancelReason}
                            onChange={e => setCancelReason(e.target.value)}
                            placeholder="Why are you cancelling this booking?"
                            className="w-full px-3 py-2 rounded-lg border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-rose-200"
                          />
                        </div>
                        <button
                          onClick={handleOwnerCancel}
                          disabled={!!actionLoading}
                          className="px-4 py-2 rounded-lg bg-rose-600 text-white text-sm font-semibold hover:bg-rose-700 disabled:opacity-50 transition"
                        >
                          {actionLoading === 'cancel' ? 'Cancelling...' : 'Confirm Cancel'}
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Payment requested — verify or reject */}
                {detail.status === 'payment_requested' && (
                  <div className="border border-blue-100 rounded-xl p-4 space-y-3 bg-blue-50/30">
                    <h4 className="text-xs font-bold text-blue-600 uppercase tracking-wider">Awaiting Payment</h4>
                    <p className="text-sm text-gray-600">Minimum amount requested: <span className="font-bold text-gray-800">Rs. {fmtMoney(detail.payment_min_amount)}</span></p>
                    {detail.payment_record ? (
                      <div className="space-y-2">
                        <p className="text-sm text-emerald-600 font-semibold">Payment submitted — Rs. {fmtMoney(detail.payment_record.amount_paid)}</p>
                        <div className="flex flex-wrap gap-2">
                          <button
                            onClick={handleVerifyPayment}
                            disabled={!!actionLoading}
                            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-50 transition"
                          >
                            {actionLoading === 'verify' ? <FiLoader size={14} className="animate-spin" /> : <FiShield size={14} />}
                            Verify & Accept
                          </button>
                          <button
                            onClick={() => setShowRejectForm(!showRejectForm)}
                            disabled={!!actionLoading}
                            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-500 text-white text-sm font-semibold hover:bg-red-600 disabled:opacity-50 transition"
                          >
                            <FiXCircle size={14} />
                            Reject
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <p className="text-sm text-amber-600">Customer has not submitted payment yet.</p>
                        <button
                          onClick={() => setShowRejectForm(!showRejectForm)}
                          disabled={!!actionLoading}
                          className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-500 text-white text-sm font-semibold hover:bg-red-600 disabled:opacity-50 transition"
                        >
                          <FiXCircle size={14} />
                          Reject Booking
                        </button>
                      </div>
                    )}

                    {showRejectForm && (
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-2 pt-2 border-t border-blue-100">
                        <div className="flex-1">
                          <label className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider mb-1 block">Reason (optional)</label>
                          <input
                            value={rejectReason}
                            onChange={e => setRejectReason(e.target.value)}
                            placeholder="Why are you rejecting?"
                            className="w-full px-3 py-2 rounded-lg border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-red-200"
                          />
                        </div>
                        <button
                          onClick={handleReject}
                          disabled={!!actionLoading}
                          className="px-4 py-2 rounded-lg bg-red-500 text-white text-sm font-semibold hover:bg-red-600 disabled:opacity-50 transition"
                        >
                          {actionLoading === 'reject' ? 'Rejecting...' : 'Confirm Reject'}
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Timestamps */}
                <div className="flex flex-wrap gap-4 text-[11px] text-gray-400 pt-2 border-t border-gray-50">
                  <span>Created: {new Date(detail.created_at).toLocaleString()}</span>
                  <span>Updated: {new Date(detail.updated_at).toLocaleString()}</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </Layout>
    );
  }

  // ── List view ──────────────────────────────────────
  return (
    <Layout>
      <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 py-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6">
          <div className="flex items-center gap-3">
            <button onClick={() => navigate('/owner/dashboard')} className="h-8 w-8 rounded-lg border border-gray-200 flex items-center justify-center text-gray-400 hover:bg-gray-50 transition">
              <FiChevronLeft size={16} />
            </button>
            <div>
              <h1 className="text-2xl font-black text-gray-900">Bookings</h1>
              {!loading && <p className="text-xs text-gray-400">{pagination.total} total</p>}
            </div>
          </div>
          <button onClick={() => setShowFilters(!showFilters)} className={`flex items-center gap-1.5 px-4 py-2 rounded-xl border text-sm font-semibold transition ${showFilters || hasFilters ? 'bg-emerald-50 border-emerald-200 text-emerald-700' : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50'}`}>
            <FiFilter size={14} />Filters{hasFilters && ' •'}
          </button>
        </div>

        {/* Filters */}
        {showFilters && (
          <div className="rounded-2xl bg-white border border-gray-100 shadow-sm p-4 sm:p-5 mb-5 space-y-4">
            {/* Search */}
            <div className="relative">
              <FiSearch size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
              <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search by customer name, email, or phone..." className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-200 focus:border-emerald-400" />
            </div>
            {/* Row */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider mb-1 block">Status</label>
                <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-200">
                  {STATUS_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </div>
              <div>
                <label className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider mb-1 block">From</label>
                <input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-200" />
              </div>
              <div>
                <label className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider mb-1 block">To</label>
                <input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-200" />
              </div>
              <div>
                <label className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider mb-1 block">Sort By</label>
                <select value={ordering} onChange={e => setOrdering(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-200">
                  {ORDER_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </div>
            </div>
            {hasFilters && (
              <button onClick={clearFilters} className="flex items-center gap-1 text-xs text-red-500 hover:text-red-600 font-semibold transition">
                <FiX size={12} />Clear all filters
              </button>
            )}
          </div>
        )}

        {/* Error */}
        {error && (
          <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 mb-5 text-sm text-red-600">{error}</div>
        )}

        {/* List */}
        <div className="rounded-2xl bg-white border border-gray-100 shadow-sm overflow-hidden">
          {loading ? (
            <div className="p-4 space-y-3">{[1, 2, 3, 4, 5].map(i => <Skeleton key={i} className="h-16 w-full" />)}</div>
          ) : bookings.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-gray-300">
              <FiInbox size={40} className="mb-3" />
              <p className="text-base font-semibold text-gray-400">No bookings found</p>
              <p className="text-sm text-gray-400 mt-1">{hasFilters ? 'Try adjusting your filters' : 'Bookings will appear here'}</p>
            </div>
          ) : (
            <>
              {/* Desktop table header */}
              <div className="hidden lg:grid lg:grid-cols-12 gap-2 px-5 py-2.5 bg-gray-50/70 border-b border-gray-100 text-[10px] uppercase tracking-wider font-semibold text-gray-400">
                <div className="col-span-3">Customer</div>
                <div className="col-span-2">Date</div>
                <div className="col-span-2">Time</div>
                <div className="col-span-1">Price</div>
                <div className="col-span-2">Status</div>
                <div className="col-span-2 text-right">Type</div>
              </div>

              {/* Rows */}
              {bookings.map(b => (
                <div
                  key={b.id}
                  onClick={() => setSearchParams({ booking_id: b.id })}
                  className="lg:grid lg:grid-cols-12 lg:gap-2 lg:items-center px-5 py-3.5 border-b border-gray-200 hover:bg-emerald-50/30 cursor-pointer transition group"
                >
                  {/* Mobile layout */}
                  <div className="lg:hidden space-y-1.5">
                    {/* Row 1: Customer left, Price + Status right */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-emerald-100 to-teal-100 flex items-center justify-center text-emerald-600 text-xs font-bold shrink-0">
                          {(b.customer_name || 'W')[0].toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-gray-800 truncate">{b.customer_name || 'Walk-in'}</p>
                          {b.is_manual && <p className="text-[10px] text-gray-400">Walk-in</p>}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {(b.delay_minutes || 0) > 0 && <span className="hidden sm:inline-flex text-[10px] font-bold px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-100">{fmtDelay(b.delay_minutes)}</span>}
                        <p className="text-sm font-semibold text-gray-800">Rs.{fmtMoney(b.final_price)}</p>
                        <StatusBadge status={b.status} />
                      </div>
                    </div>
                    {/* Row 2: Date + Time */}
                    <div className="flex items-center gap-3 pl-[42px] text-xs text-gray-500">
                      <span>{fmtDate(b.booking_date)}</span>
                      <span className="text-gray-300">·</span>
                      <span>{fmtTime(b.slot_start_time)} – {fmtTime(b.slot_end_time)}</span>
                    </div>
                  </div>

                  {/* Desktop layout */}
                  <div className="hidden lg:contents">
                    <div className="col-span-3 flex items-center gap-2.5 min-w-0">
                      <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-emerald-100 to-teal-100 flex items-center justify-center text-emerald-600 text-xs font-bold shrink-0">
                        {(b.customer_name || 'W')[0].toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-gray-800 truncate">{b.customer_name || 'Walk-in'}</p>
                        {b.is_manual && <p className="text-[10px] text-gray-400">Walk-in</p>}
                      </div>
                    </div>
                    <div className="col-span-2"><p className="text-sm text-gray-700">{fmtDate(b.booking_date)}</p></div>
                    <div className="col-span-2"><p className="text-sm text-gray-600">{fmtTime(b.slot_start_time)} – {fmtTime(b.slot_end_time)}</p></div>
                    <div className="col-span-1"><p className="text-sm font-semibold text-gray-800">Rs.{fmtMoney(b.final_price)}</p></div>
                    <div className="col-span-2">
                      <StatusBadge status={b.status} />
                      {(b.delay_minutes || 0) > 0 && <p className="mt-1 text-[10px] font-semibold text-indigo-600">Delayed {fmtDelay(b.delay_minutes)}</p>}
                    </div>
                    <div className="col-span-2 flex items-center justify-end gap-2">
                      {b.is_manual && <span className="text-[10px] text-gray-400 bg-gray-100 px-2 py-0.5 rounded-md">Manual</span>}
                      <FiChevronRight size={14} className="text-gray-300 group-hover:text-emerald-500 transition shrink-0" />
                    </div>
                  </div>
                </div>
              ))}

              {/* Pagination */}
              {pagination.total_pages > 1 && (
                <div className="flex items-center justify-between px-5 py-3 border-t border-gray-100 bg-gray-50/50">
                  <p className="text-xs text-gray-400">
                    Page {pagination.page} of {pagination.total_pages} ({pagination.total} bookings)
                  </p>
                  <div className="flex items-center gap-1.5">
                    <button onClick={() => goToPage(pagination.page - 1)} disabled={pagination.page <= 1} className="h-8 w-8 rounded-lg border border-gray-200 flex items-center justify-center text-gray-400 hover:bg-gray-100 transition disabled:opacity-30">
                      <FiChevronLeft size={14} />
                    </button>
                    <button onClick={() => goToPage(pagination.page + 1)} disabled={pagination.page >= pagination.total_pages} className="h-8 w-8 rounded-lg border border-gray-200 flex items-center justify-center text-gray-400 hover:bg-gray-100 transition disabled:opacity-30">
                      <FiChevronRight size={14} />
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </Layout>
  );
};

export default Bookings;
