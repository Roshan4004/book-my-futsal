/**
 * Customer/BookingDetail.jsx
 * Single booking detail page for customers.
 * Shows full info, payment requested banner with countdown + upload, cancel action.
 */
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { FiChevronLeft, FiInbox, FiCalendar, FiClock, FiDollarSign, FiMapPin, FiCheck, FiAlertCircle, FiLoader, FiUpload, FiX, FiDownload } from 'react-icons/fi';
import Layout from '../components/Layout';
import api from '../../services/api';
import { useSSE } from '../../hooks/useSSE';
import { uploadImage, getImageUrl } from '../../services/appwrite';

const fmtDate = (d) => { if (!d) return '—'; const dt = new Date(d + 'T00:00:00'); return dt.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }); };
const fmtTime = (t) => { if (!t) return ''; const [h, m] = t.split(':'); const hr = +h % 12 || 12; return `${hr}:${m} ${+h >= 12 ? 'PM' : 'AM'}`; };
const fmtMoney = (v) => (Number(v) || 0).toLocaleString('en-NP');
const fmtDelay = (m) => (Number(m) > 0 ? `+${Number(m)}m` : '');

const isCancelableNow = (bookingDate, slotStartTime) => {
  if (!bookingDate || !slotStartTime) return false;
  const slotStart = new Date(`${bookingDate}T${slotStartTime}`);
  return Date.now() <= (slotStart.getTime() - 60 * 60 * 1000);
};

const StatusBadge = ({ status }) => {
  const m = {
    pending: 'bg-amber-100 text-amber-700 border-amber-200',
    payment_requested: 'bg-orange-100 text-orange-700 border-orange-200',
    payment_submitted: 'bg-blue-100 text-blue-700 border-blue-200',
    booked: 'bg-emerald-100 text-emerald-700 border-emerald-200',
    completed: 'bg-gray-100 text-gray-600 border-gray-200',
    cancelled: 'bg-red-100 text-red-600 border-red-200',
  };
  return <span className={`inline-block px-2.5 py-1 rounded-lg text-xs font-bold border capitalize ${m[status] || 'bg-gray-100 text-gray-600 border-gray-200'}`}>{(status || '').replace('_', ' ')}</span>;
};

const Skeleton = ({ className = '' }) => <div className={`animate-pulse bg-gradient-to-r from-gray-100 to-gray-200 rounded-xl ${className}`} />;

// Countdown hook for payment deadline
function useCountdown(expiresAt) {
  const [remaining, setRemaining] = useState('');
  const [expired, setExpired] = useState(false);
  useEffect(() => {
    if (!expiresAt) return;
    const tick = () => {
      const diff = new Date(expiresAt) - Date.now();
      if (diff <= 0) { setExpired(true); setRemaining('Expired'); return; }
      const h = Math.floor(diff / 3600000);
      const m = Math.floor((diff % 3600000) / 60000);
      const s = Math.floor((diff % 60000) / 1000);
      setRemaining(`${h}h ${m}m ${s}s`);
    };
    tick();
    const iv = setInterval(tick, 1000);
    return () => clearInterval(iv);
  }, [expiresAt]);
  return { remaining, expired };
}

const BookingDetail = () => {
  const { bookingId } = useParams();
  const navigate = useNavigate();

  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);

  // Action state
  const [actionLoading, setActionLoading] = useState(null);
  const [actionMsg, setActionMsg] = useState(null);
  const [cancelReason, setCancelReason] = useState('');
  const [showCancelForm, setShowCancelForm] = useState(false);

  // Payment form state
  const [payAmount, setPayAmount] = useState('');
  const [payRef, setPayRef] = useState('');
  const [payNote, setPayNote] = useState('');
  const [payScreenshot, setPayScreenshot] = useState(null);
  const [payScreenshotPreview, setPayScreenshotPreview] = useState('');
  const [payUploading, setPayUploading] = useState(false);

  const fetchDetail = useCallback(async () => {
    try {
      const res = await api.get(`/slots/bookings/${bookingId}/`);
      if (res.data?.success) {
        setDetail(res.data.data);
        // Pre-fill payment amount from min amount
        if (res.data.data.status === 'payment_requested' && !payAmount) {
          setPayAmount(String(Number(res.data.data.payment_min_amount) || ''));
        }
      }
    } catch { setDetail(null); }
    setLoading(false);
  }, [bookingId]);

  useEffect(() => { setLoading(true); fetchDetail(); }, [fetchDetail]);

  // SSE — live refresh
  const bidRef = useRef(bookingId);
  bidRef.current = bookingId;
  const onBookingsChange = useCallback(() => { fetchDetail(); }, [fetchDetail]);
  useSSE({ enabled: true, onBookingsChange });

  // Countdown
  const { remaining, expired } = useCountdown(detail?.expires_at);
  const canCancelBooking = detail ? isCancelableNow(detail.booking_date, detail.slot_start_time) : false;

  // Cancel booking
  const handleCancel = async () => {
    setActionLoading('cancel'); setActionMsg(null);
    try {
      const res = await api.post(`/slots/bookings/${bookingId}/cancel/`, { reason: cancelReason || '' });
      if (res.data?.success) {
        setActionMsg({ type: 'success', text: res.data.message || 'Booking cancelled.' });
        setDetail(res.data.data);
        setShowCancelForm(false); setCancelReason('');
      } else {
        setActionMsg({ type: 'error', text: res.data?.message || 'Cancel failed.' });
      }
    } catch (e) {
      setActionMsg({ type: 'error', text: e.response?.data?.message || 'Something went wrong.' });
    }
    setActionLoading(null);
    setTimeout(() => setActionMsg(null), 6000);
  };

  // Submit payment
  const handleSubmitPayment = async () => {
    const amt = Number(payAmount);
    if (!amt || amt <= 0) { setActionMsg({ type: 'error', text: 'Enter a valid payment amount.' }); return; }
    if (!payRef.trim()) { setActionMsg({ type: 'error', text: 'Transaction reference is required.' }); return; }
    if (!payScreenshot) { setActionMsg({ type: 'error', text: 'Payment screenshot is required.' }); return; }
    setActionLoading('pay'); setActionMsg(null);

    try {
      // Upload screenshot if selected
      let screenshotId = '';
      if (payScreenshot) {
        setPayUploading(true);
        try { screenshotId = await uploadImage(payScreenshot); }
        catch (e) { setActionMsg({ type: 'error', text: 'Screenshot upload failed: ' + e.message }); setActionLoading(null); setPayUploading(false); return; }
        setPayUploading(false);
      }

      const res = await api.post(`/slots/bookings/${bookingId}/submit-payment/`, {
        amount_paid: amt,
        transaction_reference: payRef,
        billing_note: payNote,
        screenshot_file_id: screenshotId,
      });

      if (res.data?.success) {
        setActionMsg({ type: 'success', text: res.data.message || 'Payment submitted!' });
        setDetail(res.data.data);
        setPayScreenshot(null); setPayScreenshotPreview('');
      } else {
        setActionMsg({ type: 'error', text: res.data?.message || 'Submission failed.' });
      }
    } catch (e) {
      setActionMsg({ type: 'error', text: e.response?.data?.message || 'Something went wrong.' });
    }
    setActionLoading(null);
    setTimeout(() => setActionMsg(null), 6000);
  };

  // Screenshot preview handler
  const handleScreenshotChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPayScreenshot(file);
    const reader = new FileReader();
    reader.onload = (ev) => setPayScreenshotPreview(ev.target.result);
    reader.readAsDataURL(file);
  };

  return (
    <Layout>
      <div className="w-full max-w-3xl mx-auto px-4 sm:px-6 py-8">
        <button onClick={() => navigate('/bookings')} className="flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-700 transition mb-6">
          <FiChevronLeft size={16} />Back to My Bookings
        </button>

        {loading ? (
          <div className="space-y-4"><Skeleton className="h-8 w-48" /><Skeleton className="h-64 w-full" /></div>
        ) : !detail ? (
          <div className="rounded-2xl bg-white border border-gray-100 shadow-sm p-12 text-center">
            <FiInbox size={36} className="text-gray-300 mx-auto mb-3" />
            <p className="text-gray-500 font-medium">Booking not found</p>
          </div>
        ) : (
          <div className="space-y-5">

            {/* ═══ PAYMENT REQUESTED BANNER ═══ */}
            {detail.status === 'payment_requested' && !detail.payment_record && (
              <div className="rounded-2xl border-2 border-orange-300 bg-gradient-to-br from-orange-50 to-amber-50 overflow-hidden">
                <div className="px-5 py-4 border-b border-orange-200 flex items-center gap-3">
                  <span className="text-3xl">⚠️</span>
                  <div className="flex-1">
                    <h3 className="text-base font-bold text-orange-800">Action Required — Payment Needed</h3>
                    <p className="text-sm text-orange-600">
                      The owner has requested a minimum payment of <span className="font-bold">Rs. {fmtMoney(detail.payment_min_amount)}</span>.
                    </p>
                  </div>
                  {detail.expires_at && (
                    <div className={`text-right ${expired ? 'text-red-600' : 'text-orange-700'}`}>
                      <p className="text-[10px] uppercase tracking-wider font-semibold">Deadline</p>
                      <p className="text-lg font-black font-mono">{remaining}</p>
                    </div>
                  )}
                </div>

                {/* Payment form */}
                {!expired && (
                  <div className="px-5 py-4 space-y-4">
                    {/* QR Code Display */}
                    {detail.futsal_qr_code_url && (
                      <div className="flex flex-col items-center gap-2 pb-4 border-b border-orange-200">
                        <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Scan to Pay</p>
                        <div className="flex items-center gap-3">
                          <img src={detail.futsal_qr_code_url} alt="Payment QR Code" className="h-40 w-40 rounded-xl border-2 border-orange-300 bg-white p-2 object-contain" />
                          <a
                            href={detail.futsal_qr_code_url}
                            download={`payment-qr-${detail.id}.png`}
                            className="flex flex-col items-center justify-center gap-1 px-3 py-2 rounded-lg border border-orange-300 bg-orange-50 hover:bg-orange-100 transition text-xs font-semibold text-orange-600"
                          >
                            <FiDownload size={16} />
                            Download
                          </a>
                        </div>
                        <p className="text-[10px] text-gray-400 text-center max-w-xs">Use eSewa, Khalti, or bank transfer to pay, then upload proof below</p>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="text-[10px] font-semibold text-gray-500 uppercase tracking-wider mb-1 block">Amount (Rs.) *</label>
                        <input type="number" value={payAmount} onChange={e => setPayAmount(e.target.value)} min="1"
                          placeholder="e.g. 500" className="w-full px-3 py-2.5 rounded-xl border border-orange-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-orange-300" />
                      </div>
                      <div>
                        <label className="text-[10px] font-semibold text-gray-500 uppercase tracking-wider mb-1 block">Transaction Ref *</label>
                        <input value={payRef} onChange={e => setPayRef(e.target.value)}
                          placeholder="eSewa/Khalti ID" className="w-full px-3 py-2.5 rounded-xl border border-orange-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-orange-300" />
                      </div>
                    </div>
                    <div>
                      <label className="text-[10px] font-semibold text-gray-500 uppercase tracking-wider mb-1 block">Note (optional)</label>
                      <input value={payNote} onChange={e => setPayNote(e.target.value)}
                        placeholder="Any note for the owner" className="w-full px-3 py-2.5 rounded-xl border border-orange-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-orange-300" />
                    </div>

                    {/* Screenshot upload */}
                    <div>
                      <label className="text-[10px] font-semibold text-gray-500 uppercase tracking-wider mb-1 block">Payment Screenshot *</label>
                      {payScreenshotPreview ? (
                        <div className="relative inline-block">
                          <img src={payScreenshotPreview} alt="Screenshot" className="h-24 rounded-xl border border-orange-200 object-cover" />
                          <button onClick={() => { setPayScreenshot(null); setPayScreenshotPreview(''); }}
                            className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full w-5 h-5 flex items-center justify-center text-xs">
                            <FiX size={10} />
                          </button>
                        </div>
                      ) : (
                        <label className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-dashed border-orange-300 bg-white cursor-pointer hover:bg-orange-50 transition text-sm text-orange-600">
                          <FiUpload size={14} /> Upload screenshot
                          <input type="file" accept="image/*" onChange={handleScreenshotChange} className="hidden" />
                        </label>
                      )}
                    </div>

                    <button onClick={handleSubmitPayment} disabled={!!actionLoading}
                      className="w-full py-3 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 text-white font-bold text-sm hover:from-orange-600 hover:to-amber-600 transition disabled:opacity-50 flex items-center justify-center gap-2">
                      {actionLoading === 'pay'
                        ? <><FiLoader size={14} className="animate-spin" />{payUploading ? 'Uploading...' : 'Submitting...'}</>
                        : <><FiDollarSign size={14} />Submit Payment</>
                      }
                    </button>
                  </div>
                )}

                {expired && (
                  <div className="px-5 py-4">
                    <p className="text-sm text-red-600 font-semibold">The payment deadline has passed. This booking may be cancelled automatically.</p>
                  </div>
                )}
              </div>
            )}

            {/* Payment already submitted banner */}
            {detail.status === 'payment_requested' && detail.payment_record && (
              <div className="rounded-2xl border border-blue-200 bg-blue-50/50 px-5 py-4">
                <div className="flex items-center gap-2 mb-2">
                  <FiCheck size={16} className="text-blue-600" />
                  <h3 className="text-sm font-bold text-blue-800">Payment Submitted — Awaiting Verification</h3>
                </div>
                <p className="text-sm text-blue-600">You submitted Rs. {fmtMoney(detail.payment_record.amount_paid)}. The owner will verify your payment shortly.</p>
              </div>
            )}

            {/* ═══ BOOKING DETAIL CARD ═══ */}
            <div className="rounded-2xl bg-white border border-gray-100 shadow-sm overflow-hidden">
              {/* Header */}
              <div className="px-6 py-5 border-b border-gray-50 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-gray-900">Booking Detail</h2>
                  <p className="text-xs text-gray-400 font-mono mt-0.5">ID: {detail.id?.slice(0, 8)}...</p>
                </div>
                <StatusBadge status={detail.status} />
              </div>

              <div className="p-6 space-y-5">
                {/* Info grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {[
                    [FiMapPin, 'Futsal', detail.futsal_name, detail.futsal_id],
                    [FiCalendar, 'Date', fmtDate(detail.booking_date)],
                    [FiClock, 'Time', `${fmtTime(detail.slot_start_time)} – ${fmtTime(detail.slot_end_time)}`],
                    [FiDollarSign, 'Price', `Rs. ${fmtMoney(detail.final_price)}`],
                  ].map(([Icon, label, val, linkId], i) => (
                    <div key={i} className="flex items-start gap-3 p-3 rounded-xl bg-gray-50/70">
                      <Icon size={16} className="text-gray-400 mt-0.5 shrink-0" />
                      <div>
                        <p className="text-[10px] text-gray-400 uppercase tracking-wide">{label}</p>
                        {linkId ? (
                          <button onClick={(e) => { e.stopPropagation(); navigate(`/court/${linkId}`); }} className="text-sm font-semibold text-emerald-700 hover:text-emerald-800 hover:underline transition text-left">{val}</button>
                        ) : (
                          <p className="text-sm font-semibold text-gray-800">{val}</p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Extra info */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                  {(detail.delay_minutes || 0) > 0 && <div className="sm:col-span-2 flex justify-between px-3 py-2 rounded-lg bg-indigo-50"><span className="text-indigo-500">Delay</span><span className="text-indigo-700 font-semibold">{fmtDelay(detail.delay_minutes)}</span></div>}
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
                      {detail.payment_record.billing_note && <div className="sm:col-span-2 flex justify-between"><span className="text-gray-400">Note</span><span className="text-gray-600">{detail.payment_record.billing_note}</span></div>}
                      {detail.payment_record.submitted_at && <div className="flex justify-between"><span className="text-gray-400">Submitted</span><span className="text-gray-600">{new Date(detail.payment_record.submitted_at).toLocaleString()}</span></div>}
                      {detail.payment_record.verified_at && <div className="flex justify-between"><span className="text-gray-400">Verified</span><span className="text-emerald-600 font-semibold">{new Date(detail.payment_record.verified_at).toLocaleString()}</span></div>}
                    </div>
                    {detail.payment_record.screenshot_file_id && (
                      <div className="mt-2">
                        <p className="text-[10px] text-gray-400 uppercase tracking-wider mb-1">Screenshot</p>
                        <img src={getImageUrl(detail.payment_record.screenshot_file_id)} alt="Payment screenshot" className="max-h-40 rounded-xl border border-gray-200 object-contain" />
                      </div>
                    )}
                  </div>
                )}

                {/* Review linked to this booking */}
                {detail.review && (
                  <div className="border border-indigo-100 rounded-xl p-4 space-y-2 bg-indigo-50/30">
                    <h4 className="text-xs font-bold text-indigo-500 uppercase tracking-wider">Review</h4>
                    <div className="flex items-center gap-2">
                      <div className="flex items-center gap-0.5">
                        {[1,2,3,4,5].map(n => (
                          <span key={n} className={`text-sm ${n <= detail.review.rating ? 'text-yellow-400' : 'text-gray-300'}`}>★</span>
                        ))}
                      </div>
                      <span className="text-xs text-gray-400">{new Date(detail.review.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</span>
                      {detail.review.updated_at !== detail.review.created_at && <span className="text-[10px] text-gray-400 italic">(edited)</span>}
                    </div>
                    {detail.review.review_text && <p className="text-sm text-gray-600 leading-relaxed">{detail.review.review_text}</p>}
                    {detail.review.reply_text && (
                      <div className="ml-4 pl-3 border-l-2 border-green-200 text-sm mt-1">
                        <span className="font-semibold text-green-700">Owner: </span>
                        <span className="text-gray-600">{detail.review.reply_text}</span>
                      </div>
                    )}
                  </div>
                )}
                {actionMsg && (
                  <div className={`flex items-center gap-2 px-4 py-3 rounded-xl text-sm font-medium ${actionMsg.type === 'success' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-red-50 text-red-700 border border-red-200'}`}>
                    {actionMsg.type === 'success' ? <FiCheck size={16} /> : <FiAlertCircle size={16} />}
                    {actionMsg.text}
                  </div>
                )}

                {/* Cancel action */}
                {['pending', 'payment_requested', 'booked'].includes(detail.status) && (
                  <div className="border border-gray-100 rounded-xl p-4 space-y-3">
                    <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider">Actions</h4>
                    {!canCancelBooking && (
                      <div className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-700 font-medium">
                        Cancellation is only allowed until 1 hour before the slot starts.
                      </div>
                    )}
                    {detail.status === 'booked' && canCancelBooking && detail.payment_record && (
                      <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700 font-medium">
                        If you cancel now, your payment (Rs. {fmtMoney(detail.payment_record.amount_paid)}) will not be refunded.
                      </div>
                    )}
                    {detail.status === 'payment_requested' && detail.payment_record && canCancelBooking && (
                      <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700 font-medium">
                        If you cancel now, your submitted payment (Rs. {fmtMoney(detail.payment_record.amount_paid)}) will not be refunded.
                      </div>
                    )}
                    <button onClick={() => setShowCancelForm(!showCancelForm)} disabled={!!actionLoading}
                      className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-500 text-white text-sm font-semibold hover:bg-red-600 disabled:opacity-50 transition">
                      <FiX size={14} />Cancel Booking
                    </button>
                    {showCancelForm && canCancelBooking && (
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-2 pt-2 border-t border-gray-50">
                        <div className="flex-1">
                          <label className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider mb-1 block">Reason <span className="text-red-500">*</span></label>
                          <input value={cancelReason} onChange={e => setCancelReason(e.target.value)}
                            placeholder="Why are you cancelling?" className="w-full px-3 py-2 rounded-lg border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-red-200" />
                        </div>
                        <button onClick={handleCancel} disabled={!!actionLoading || !cancelReason.trim()}
                          className="px-4 py-2 rounded-lg bg-red-500 text-white text-sm font-semibold hover:bg-red-600 disabled:opacity-50 transition">
                          {actionLoading === 'cancel' ? 'Cancelling...' : 'Confirm Cancel'}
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
          </div>
        )}
      </div>
    </Layout>
  );
};

export default BookingDetail;
