import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useParams, useNavigate } from "react-router-dom";
import Layout from "./Layout";
import ReviewsModal from "./ReviewsModal";
import api from "../../services/api";
import { useSSE } from "../../hooks/useSSE";
import { getUser } from "../../store/authStore";

const DAYS = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
const fmtT = (t) => { if(!t) return ""; const [h,m]=t.split(":").map(Number); return `${h%12||12}:${String(m).padStart(2,"0")} ${h>=12?"PM":"AM"}`; };
const fmtTShort = (t) => { if(!t) return ""; const [h]=t.split(":").map(Number); return `${h%12||12} ${h>=12?"PM":"AM"}`; };
const toYMD = (d) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;

const STATE_COLORS = {
  open:      { bg: "bg-green-100 hover:bg-green-200",  border: "border-green-300",  text: "text-green-800",  label: "Available", cursor: "cursor-pointer" },
  pending:   { bg: "bg-amber-100",                     border: "border-amber-300",  text: "text-amber-800", label: "Pending",   cursor: "" },
  booked:    { bg: "bg-red-100",                       border: "border-red-300",    text: "text-red-700",   label: "Booked",    cursor: "" },
  blocked:   { bg: "bg-gray-200",                      border: "border-gray-300",  text: "text-gray-500", label: "Blocked",   cursor: "" },
  elapsed:   { bg: "bg-gray-100",                      border: "border-gray-200",  text: "text-gray-400", label: "Elapsed",   cursor: "" },
  completed: { bg: "bg-teal-100",                      border: "border-teal-300",  text: "text-teal-600", label: "Done",      cursor: "" },
};

const STATUS_BADGE = {
  pending:   "bg-amber-100 text-amber-700 border-amber-300",
  booked:    "bg-green-100 text-green-700 border-green-300",
  completed: "bg-teal-100 text-teal-700 border-teal-300",
  payment_requested: "bg-orange-100 text-orange-700 border-orange-300",
  payment_submitted: "bg-blue-100 text-blue-700 border-blue-300",
  cancelled: "bg-red-100 text-red-600 border-red-300",
};

const Stars = ({ rating, size = 18 }) => (
  <div className="flex items-center gap-0.5">
    {[...Array(5)].map((_, i) => (
      <svg key={i} viewBox="0 0 20 20" fill="#facc15" style={{ width: size, height: size }} className={`flex-shrink-0 ${i >= Math.floor(rating) ? "opacity-25" : ""}`}>
        <path d="M10 1l2.39 4.84L18 6.73l-4 3.9.94 5.5L10 13.77l-4.94 2.36.94-5.5L2 6.73l5.61-.89z" />
      </svg>
    ))}
  </div>
);

const Skeleton = ({ className = "" }) => <div className={`animate-pulse bg-gradient-to-r from-gray-200 to-gray-300 rounded-xl ${className}`} />;

const FutsalDetail = () => {
  const { futsalId } = useParams();
  const navigate = useNavigate();

  const [futsal, setFutsal] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const currentUserId = String(getUser()?.id || '');

  // Slots
  const [selectedDate, setSelectedDate] = useState(() => toYMD(new Date()));
  const [slots, setSlots] = useState([]);
  const [slotsLoading, setSlotsLoading] = useState(true);
  const [openCount, setOpenCount] = useState(0);

  // Booking modal
  const [bookingSlot, setBookingSlot] = useState(null);
  const [bookingLoading, setBookingLoading] = useState(false);
  const [bookingError, setBookingError] = useState(null);
  const [bookingSuccess, setBookingSuccess] = useState(null);

  // Gallery
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [galleryIdx, setGalleryIdx] = useState(0);

  // Reviews
  const [reviews, setReviews] = useState([]);
  const [reviewStats, setReviewStats] = useState({ total: 0, avg: 0, eligibility: null });

  // Review editing
  const [editingReview, setEditingReview] = useState(null); // review id being edited
  const [editRating, setEditRating] = useState(5);
  const [editComment, setEditComment] = useState('');
  const [editLoading, setEditLoading] = useState(false);
  const [editError, setEditError] = useState(null);

  // Reviews modal
  const [reviewsModalOpen, setReviewsModalOpen] = useState(false);

  // Date chips
  const dateChips = useMemo(() => {
    const chips = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(); d.setDate(d.getDate() + i);
      chips.push({ date: toYMD(d), label: i === 0 ? "Today" : i === 1 ? "Tomorrow" : `${DAYS[d.getDay()]} ${d.getDate()}` });
    }
    return chips;
  }, []);

  // Load futsal detail (also used to refresh right panel)
  const loadDetail = useCallback(async () => {
    try {
      const { data: res } = await api.get(`/futsal/explore/${futsalId}/detail/`);
      if (res.success) setFutsal(res.data);
    } catch (e) { /* silent on refresh */ }
  }, [futsalId]);

  useEffect(() => {
    (async () => {
      try {
        const { data: res } = await api.get(`/futsal/explore/${futsalId}/detail/`);
        if (res.success) setFutsal(res.data);
        else setError('Failed to load');
      } catch (e) { setError(e.response?.data?.message || "Failed to load"); }
      finally { setLoading(false); }
    })();
  }, [futsalId]);

  // Load reviews
  const loadReviews = useCallback(async () => {
    try {
      const { data: res } = await api.get(`/slots/reviews/futsal/${futsalId}/`);
      if (res.success) {
        setReviews(res.data.reviews || []);
        setReviewStats({
          total: res.data.total,
          avg: res.data.average_rating,
          eligibility: res.data.review_eligibility || null,
        });
      }
    } catch (e) { /* silent */ }
  }, [futsalId]);

  useEffect(() => { loadReviews(); }, [loadReviews]);

  // Load slots
  const loadSlots = useCallback(async (d) => {
    setSlotsLoading(true);
    try {
      const { data: res } = await api.get(`/slots/public/${futsalId}/available/?date=${d}`);
      if (res.success) { setSlots(res.data.slots || []); setOpenCount(res.data.open_slots || 0); }
    } catch (e) { setSlots([]); setOpenCount(0); }
    finally { setSlotsLoading(false); }
  }, [futsalId]);

  useEffect(() => { loadSlots(selectedDate); }, [selectedDate, loadSlots]);

  // SSE: slots_changed → reload slots; bookings_changed → reload slots + right panel
  useSSE({
    enabled: true,
    onSlotsChange: () => loadSlots(selectedDate),
    onBookingsChange: () => { loadSlots(selectedDate); loadDetail(); },
  });

  // Book slot
  const handleBook = async () => {
    if (!bookingSlot) return;
    setBookingLoading(true); setBookingError(null);
    try {
      const { data: res } = await api.post("/slots/bookings/", { slot_id: bookingSlot.id });
      if (res.success) { setBookingSuccess(res.data); setBookingSlot(null); loadSlots(selectedDate); }
    } catch (e) { setBookingError(e.response?.data?.message || "Booking failed"); }
    finally { setBookingLoading(false); }
  };

  // Slot click
  const handleSlotClick = (slot) => {
    if (slot.my_booking_id) { navigate(`/bookings/${slot.my_booking_id}`); return; }
    if (slot.state === "open") { setBookingSlot(slot); setBookingError(null); setBookingSuccess(null); }
  };

  if (loading) return (
    <Layout fullWidth><div className="w-full min-h-screen bg-gradient-to-b from-[#D9FCE5] via-[#E4F7EC] to-[#ECF5EF] pt-20 px-6">
      <div className="mx-auto max-w-screen-xl"><Skeleton className="h-72 mb-6" /><div className="grid grid-cols-1 lg:grid-cols-3 gap-6"><Skeleton className="h-96 lg:col-span-2" /><Skeleton className="h-80" /></div></div>
    </div></Layout>
  );

  if (error || !futsal) return (
    <Layout fullWidth><div className="w-full min-h-screen bg-gradient-to-b from-[#D9FCE5] via-[#E4F7EC] to-[#ECF5EF] flex items-center justify-center">
      <div className="text-center"><p className="text-xl font-semibold text-gray-600 mb-4">{error || "Futsal not found"}</p>
        <button onClick={() => navigate("/courts")} className="px-6 py-2 rounded-xl bg-green-600 text-white font-semibold">Browse Courts</button></div>
    </div></Layout>
  );

  const allGallery = [futsal.main_image_url, ...(futsal.gallery || []).map(g => g.image_url)].filter(Boolean);

  return (
    <Layout fullWidth>
      <div className="w-full min-h-screen bg-gradient-to-b from-[#D9FCE5] via-[#E4F7EC] to-[#ECF5EF]">

        {/* ═══ HERO BANNER ════════════════════════════════ */}
        <div className="relative w-full h-64 sm:h-80 overflow-hidden bg-gradient-to-br from-green-600 to-green-800">
          {futsal.main_image_url && <img src={futsal.main_image_url} alt={futsal.name} className="absolute inset-0 w-full h-full object-cover" />}
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/30 to-black/10" />
          <div className="absolute bottom-0 left-0 right-0 p-6 sm:p-10 z-10">
            <div className="mx-auto max-w-screen-xl">
              <button onClick={() => navigate(-1)} className="mb-3 inline-flex items-center gap-1.5 text-white/70 hover:text-white text-sm transition">
                <svg viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4"><path fillRule="evenodd" d="M12.79 5.23a.75.75 0 01-.02 1.06L9.832 10l2.938 3.71a.75.75 0 11-1.08 1.04l-3.5-4.25a.75.75 0 010-1.04l3.5-4.25a.75.75 0 011.1.02z" /></svg>
                Back
              </button>
              <h1 className="text-3xl sm:text-5xl font-extrabold text-white tracking-tight mb-2">{futsal.name}</h1>
              <div className="flex flex-wrap items-center gap-4 text-white/70 text-sm">
                <span className="flex items-center gap-1.5">
                  <svg viewBox="0 0 24 24" fill="none" strokeWidth="2" stroke="currentColor" className="w-4 h-4"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z" /><circle cx="12" cy="9" r="2.5" /></svg>
                  {futsal.location || "—"}
                </span>
                <span className="flex items-center gap-1"><Stars rating={parseFloat(futsal.avg_rating)||0} size={14} /><span className="font-bold text-white">{parseFloat(futsal.avg_rating).toFixed(1)}</span><span>({futsal.total_reviews})</span></span>
              </div>
              {allGallery.length > 1 && (
                <button onClick={() => { setGalleryIdx(0); setGalleryOpen(true); }} className="mt-3 inline-flex items-center gap-2 rounded-lg bg-white/15 border border-white/25 px-4 py-2 text-xs font-semibold text-white backdrop-blur-sm hover:bg-white/25 transition">
                  📸 View gallery ({allGallery.length})
                </button>
              )}
            </div>
          </div>
        </div>

        {/* ═══ MAIN CONTENT ═══════════════════════════════ */}
        <div className="mx-auto max-w-screen-xl px-4 sm:px-6 py-8">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

            {/* ─── LEFT: Slot Timeline (2 cols) ──────────── */}
            <div className="lg:col-span-2 space-y-6">

              {/* Date chips */}
              <div className="rounded-2xl bg-white shadow-sm border border-gray-100 p-5">
                <h2 className="text-lg font-bold text-gray-800 mb-3">Book a slot</h2>
                <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-none">
                  {dateChips.map(c => (
                    <button key={c.date} onClick={() => setSelectedDate(c.date)}
                      className={`flex-shrink-0 rounded-xl px-4 py-2.5 text-sm font-semibold transition-all ${selectedDate === c.date ? "bg-green-600 text-white shadow-sm" : "bg-gray-100 text-gray-600 hover:bg-gray-200"}`}>
                      {c.label}
                    </button>
                  ))}
                </div>
                <p className="mt-2 text-xs text-gray-400">{openCount} slot{openCount !== 1 ? "s" : ""} available</p>
              </div>

              {/* Slot grid */}
              <div className="rounded-2xl bg-white shadow-sm border border-gray-100 p-5">
                {slotsLoading ? (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">{[...Array(8)].map((_,i) => <Skeleton key={i} className="h-20" />)}</div>
                ) : slots.length === 0 ? (
                  <div className="text-center py-12 text-gray-400"><p className="text-sm">No slots generated for this date.</p></div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                    {slots.map(slot => {
                      const isMine = !!slot.my_booking_id;
                      const isMyCompleted = isMine && slot.my_booking_status === 'completed';
                      const style = STATE_COLORS[slot.state] || STATE_COLORS.elapsed;
                      // Own slots: state bg color stays, but add blue border ring overlay
                      const borderClass = isMine
                        ? "border-2 border-blue-400 ring-1 ring-blue-300"
                        : `border ${style.border}`;
                      const clickable = slot.state === "open" || (isMine && !isMyCompleted && slot.state !== 'elapsed');
                      return (
                        <button key={slot.id} onClick={() => clickable && handleSlotClick(slot)} disabled={!clickable}
                          className={`relative rounded-xl p-3 text-left transition-all ${style.bg} ${style.cursor} ${borderClass} ${!clickable ? "opacity-75 cursor-not-allowed" : ""}`}>
                          <div className={`text-sm font-bold ${style.text}`}>{fmtT(slot.start_time)} – {fmtT(slot.end_time)}</div>
                          <div className="mt-1.5 flex items-center justify-between gap-1">
                            <span className={`text-[10px] font-semibold uppercase tracking-wide ${style.text} truncate`}>{style.label}</span>
                            {isMine
                              ? <span className="flex-shrink-0 text-[9px] font-bold text-blue-500 border border-blue-300 bg-white/70 px-1.5 py-0.5 rounded-full">Yours</span>
                              : <span className="text-xs font-bold text-gray-500">Rs.{slot.price}</span>
                            }
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Legend */}
                <div className="mt-4 pt-3 border-t border-gray-100 flex flex-wrap gap-3 text-[10px]">
                  {[
                    ["Available",   "bg-green-200",  ""],
                    ["Pending",     "bg-amber-200",  ""],
                    ["Booked",      "bg-red-200",    ""],
                    ["Blocked",     "bg-gray-300",   ""],
                    ["Elapsed",     "bg-gray-200",   ""],
                  ].map(([l,c]) => (
                    <span key={l} className="flex items-center gap-1.5"><span className={`w-3 h-3 rounded ${c}`}/>{l}</span>
                  ))}
                  <span className="flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded bg-gray-100 border-2 border-blue-400" />
                    Your booking
                  </span>
                </div>
              </div>
            </div>

            {/* ─── RIGHT: Info Card ──────────────────────── */}
            <div className="space-y-5">
              <div className="rounded-2xl bg-white shadow-sm border border-gray-100 p-6">
                <h3 className="text-lg font-bold text-gray-800 mb-4">Court info</h3>
                <div className="space-y-3 text-sm">
                  <div className="flex justify-between"><span className="text-gray-400">Price</span><span className="font-bold text-green-700">Rs. {futsal.price_per_hour}/hr</span></div>
                  <div className="flex justify-between"><span className="text-gray-400">Min payment</span><span className="font-semibold">{parseFloat(futsal.min_booking_payment) > 0 ? `Rs. ${futsal.min_booking_payment}` : "None required"}</span></div>
                  {futsal.contact_phone && <div className="flex justify-between"><span className="text-gray-400">Phone</span><span className="font-semibold">{futsal.contact_phone}</span></div>}
                  {futsal.contact_email && <div className="flex justify-between"><span className="text-gray-400">Email</span><span className="font-semibold text-xs">{futsal.contact_email}</span></div>}
                </div>
                {futsal.description && <p className="mt-4 text-sm text-gray-500 leading-relaxed border-t border-gray-100 pt-3">{futsal.description}</p>}
              </div>

              {/* Recent bookings */}
              {futsal.my_recent_bookings && futsal.my_recent_bookings.length > 0 && (
                <div className="rounded-2xl bg-white shadow-sm border border-gray-100 p-5">
                  <div className="flex items-center justify-between mb-3">
                    <h4 className="text-sm font-bold text-gray-700">Your bookings here</h4>
                    <button
                      onClick={() => navigate(`/bookings?futsal=${futsalId}`)}
                      className="text-xs text-green-600 hover:text-green-800 font-semibold"
                    >View all →</button>
                  </div>
                  <div className="space-y-2">
                    {futsal.my_recent_bookings.map(b => (
                      <button key={b.id} onClick={() => navigate(`/bookings/${b.id}`)}
                        className="w-full text-left rounded-xl border border-gray-100 bg-gray-50 hover:bg-gray-100 px-3 py-2.5 transition">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-gray-700">{b.booking_date}</span>
                          <span className={`text-[10px] font-bold border px-1.5 py-0.5 rounded-full ${STATUS_BADGE[b.status] || 'bg-gray-100 text-gray-500 border-gray-200'}`}>
                            {b.status_display}
                          </span>
                        </div>
                        <div className="text-[11px] text-gray-400 mt-0.5">{fmtT(b.slot_start_time)} – {fmtT(b.slot_end_time)}</div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* ═══ WEEKLY SCHEDULE ═══════════════════════════ */}
          {futsal.schedule && futsal.schedule.length > 0 && (
            <div className="mt-10 rounded-2xl bg-white shadow-sm border border-gray-100 p-6">
              <h2 className="text-lg font-bold text-gray-800 mb-4">Weekly schedule</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr className="border-b border-gray-100">
                    <th className="text-left py-2 pr-4 text-gray-400 font-medium">Day</th>
                    <th className="text-left py-2 px-4 text-gray-400 font-medium">Hours</th>
                    <th className="text-right py-2 pl-4 text-gray-400 font-medium">Price/hr</th>
                  </tr></thead>
                  <tbody>
                    {futsal.schedule.map(s => (
                      <tr key={s.day_of_week} className={`border-b border-gray-50 ${!s.is_active ? "opacity-40" : ""}`}>
                        <td className="py-2.5 pr-4 font-semibold text-gray-700">{s.day_name}</td>
                        <td className="py-2.5 px-4 text-gray-500">{s.is_active ? `${fmtT(s.opening_time)} – ${fmtT(s.closing_time)}` : "Closed"}</td>
                        <td className="py-2.5 pl-4 text-right font-bold text-green-700">{s.is_active ? `Rs. ${s.price_per_hour}` : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ═══ REVIEWS ══════════════════════════════════ */}
          <div className="mt-10 rounded-2xl bg-white shadow-sm border border-gray-100 p-6 mb-16">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-bold text-gray-800">Reviews</h2>
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-2"><Stars rating={reviewStats.avg||0} size={16}/><span className="font-bold text-gray-700">{(reviewStats.avg||0).toFixed(1)}</span><span className="text-sm text-gray-400">({reviewStats.total})</span></div>
                {reviewStats.total > 0 && (
                  <button onClick={() => setReviewsModalOpen(true)} className="text-xs text-blue-600 hover:text-blue-800 font-semibold">View all →</button>
                )}
              </div>
            </div>

            {/* ── Write / Edit Review (eligibility-driven) ── */}
            {(() => {
              const e = reviewStats.eligibility;
              if (!e) return null; // not logged in or eligibility not loaded

              const myReview = e.existing_review_id ? reviews.find(r => String(r.id) === e.existing_review_id) : null;

              // Case 1: No completed booking at all
              if (!e.can_review && !e.has_reviewed && !e.window_expired) {
                return (
                  <div className="rounded-xl bg-gray-50 border border-gray-200 px-4 py-3 mb-5 text-sm text-gray-500 text-center">
                    Complete a booking at this court to leave a review.
                  </div>
                );
              }

              // Case 2: Already reviewed + window expired → show locked note (inline with review list below)
              if (e.has_reviewed && e.window_expired) {
                return null; // handled in the review list with a subtle note
              }

              // Case 3: Can write a NEW review
              if (e.can_review) {
                return (
                  <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-4 mb-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-bold text-indigo-800">Rate your experience</p>
                      {e.latest_booking_date && <span className="text-[10px] text-indigo-400">Booking on {e.latest_booking_date}</span>}
                    </div>
                    <div className="flex items-center gap-1">
                      {[1,2,3,4,5].map(n => (
                        <button key={n} onClick={() => setEditRating(n)}
                          className={`text-2xl transition hover:scale-110 ${n <= editRating ? 'text-yellow-400' : 'text-gray-300'}`}>★</button>
                      ))}
                    </div>
                    <textarea value={editComment} onChange={ev => setEditComment(ev.target.value)}
                      rows={3} placeholder="Share your experience (optional)..."
                      className="w-full rounded-xl border border-indigo-200 px-3 py-2 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-indigo-300 bg-white" />
                    {editError && <p className="text-red-500 text-xs">{editError}</p>}
                    <button disabled={editLoading} onClick={async () => {
                      setEditLoading(true); setEditError(null);
                      try {
                        await api.post('/slots/reviews/create/', { futsal_id: futsalId, rating: editRating, review_text: editComment });
                        setEditComment(''); setEditRating(5);
                        loadReviews();
                      } catch(err) { setEditError(err.response?.data?.message || 'Failed to submit'); }
                      finally { setEditLoading(false); }
                    }} className="w-full rounded-xl bg-indigo-600 py-2.5 text-sm font-bold text-white hover:bg-indigo-700 transition disabled:opacity-60">
                      {editLoading ? 'Submitting...' : 'Submit Review'}
                    </button>
                  </div>
                );
              }

              // Case 4: Can edit existing review (within 7-day window) — handled inline below
              return null;
            })()}

            {/* ── Review List ───────────────────────────────── */}
            {reviews.length === 0 ? (
              <p className="text-sm text-gray-400 py-6 text-center">No reviews yet for this court.</p>
            ) : (
              <div className="space-y-4 max-h-[500px] overflow-y-auto pr-2">
                {reviews.map(r => {
                  const isOwn = currentUserId && String(r.customer_id) === currentUserId;
                  const isEditing = editingReview === r.id;
                  const e = reviewStats.eligibility;
                  const canEdit = isOwn && e?.can_edit;
                  const windowExpired = isOwn && e?.window_expired;

                  return (
                    <div key={r.id} className={`border rounded-xl p-4 ${isOwn ? 'border-indigo-200 bg-indigo-50/40' : 'border-gray-100'}`}>
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-sm text-gray-700">{r.customer_name}</span>
                          {isOwn && <span className="text-[10px] bg-indigo-100 text-indigo-600 px-2 py-0.5 rounded-full font-bold">You</span>}
                          {r.is_pinned && <span className="text-[10px] bg-yellow-100 text-yellow-700 px-2 py-0.5 rounded-full font-bold">Pinned</span>}
                        </div>
                        <div className="flex items-center gap-2">
                          <Stars rating={r.rating} size={12} />
                          {isOwn && canEdit && !isEditing && (
                            <button onClick={() => { setEditingReview(r.id); setEditRating(r.rating); setEditComment(r.review_text || ''); setEditError(null); }}
                              className="text-xs text-indigo-600 hover:text-indigo-800 font-semibold ml-1">Edit</button>
                          )}
                        </div>
                      </div>

                      {/* Locked note for own review past 7-day window */}
                      {isOwn && windowExpired && !isEditing && (
                        <p className="text-[10px] text-gray-400 mb-1 italic">Editing locked — 7 day window has passed</p>
                      )}

                      {isEditing ? (
                        <div className="mt-2 space-y-3">
                          <div className="flex items-center gap-1">
                            {[1,2,3,4,5].map(n => (
                              <button key={n} onClick={() => setEditRating(n)}
                                className={`text-xl transition ${n <= editRating ? 'text-yellow-400' : 'text-gray-300'}`}>★</button>
                            ))}
                          </div>
                          <textarea value={editComment} onChange={ev => setEditComment(ev.target.value)}
                            rows={3} placeholder="Update your review..."
                            className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm resize-none focus:outline-none focus:border-indigo-400" />
                          {editError && <p className="text-red-500 text-xs">{editError}</p>}
                          <div className="flex gap-2">
                            <button onClick={() => setEditingReview(null)}
                              className="flex-1 rounded-xl border border-gray-200 py-2 text-sm text-gray-600 hover:bg-gray-50">Cancel</button>
                            <button disabled={editLoading} onClick={async () => {
                              setEditLoading(true); setEditError(null);
                              try {
                                await api.post('/slots/reviews/create/', { futsal_id: futsalId, rating: editRating, review_text: editComment });
                                setEditingReview(null);
                                loadReviews();
                              } catch(err) { setEditError(err.response?.data?.message || 'Failed to update'); }
                              finally { setEditLoading(false); }
                            }} className="flex-1 rounded-xl bg-indigo-600 py-2 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-60">
                              {editLoading ? 'Saving...' : 'Save'}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          {r.review_text && <p className="text-sm text-gray-600 leading-relaxed">{r.review_text}</p>}
                          <p className="text-[10px] text-gray-400 mt-1">
                            {new Date(r.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                            {r.updated_at !== r.created_at && ' (edited)'}
                          </p>
                          {r.reply && <div className="mt-2 ml-4 pl-3 border-l-2 border-green-200 text-sm"><span className="font-semibold text-green-700">Owner: </span><span className="text-gray-600">{r.reply.reply_text}</span></div>}
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ═══ BOOKING CONFIRM MODAL ════════════════════════ */}
      {bookingSlot && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4" onClick={() => setBookingSlot(null)}>
          <div className="bg-white rounded-2xl shadow-2xl p-6 w-full max-w-sm" onClick={e => e.stopPropagation()}>
            <h3 className="text-lg font-bold text-gray-800 mb-1">Confirm booking</h3>
            <p className="text-sm text-gray-500 mb-4">You're about to book a slot at <span className="font-semibold">{futsal.name}</span></p>
            <div className="rounded-xl bg-green-50 border border-green-200 p-4 mb-4 space-y-1 text-sm">
              <div className="flex justify-between"><span className="text-gray-500">Date</span><span className="font-semibold">{selectedDate}</span></div>
              <div className="flex justify-between"><span className="text-gray-500">Time</span><span className="font-semibold">{fmtT(bookingSlot.start_time)} – {fmtT(bookingSlot.end_time)}</span></div>
              <div className="flex justify-between"><span className="text-gray-500">Price</span><span className="font-bold text-green-700">Rs. {bookingSlot.price}</span></div>
            </div>
            {bookingError && <p className="text-red-500 text-sm mb-3">{bookingError}</p>}
            <div className="flex gap-3">
              <button onClick={() => setBookingSlot(null)} className="flex-1 rounded-xl border border-gray-200 py-2.5 text-sm font-semibold text-gray-600 hover:bg-gray-50 transition">Cancel</button>
              <button onClick={handleBook} disabled={bookingLoading} className="flex-1 rounded-xl bg-green-600 py-2.5 text-sm font-bold text-white hover:bg-green-700 transition disabled:opacity-60">
                {bookingLoading ? "Booking..." : "Confirm"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ═══ BOOKING SUCCESS TOAST ════════════════════════ */}
      {bookingSuccess && (
        <div className="fixed bottom-6 right-6 z-50 bg-green-600 text-white rounded-xl shadow-2xl px-6 py-4 flex items-center gap-3 animate-slide-up">
          <svg viewBox="0 0 20 20" fill="currentColor" className="w-5 h-5 flex-shrink-0"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.857-9.809a.75.75 0 00-1.214-.882l-3.483 4.79-1.88-1.88a.75.75 0 10-1.06 1.06l2.5 2.5a.75.75 0 001.137-.089l4-5.5z" /></svg>
          <div><p className="font-bold text-sm">Booking confirmed!</p><p className="text-xs text-green-100">Owner has been notified.</p></div>
          <button onClick={() => setBookingSuccess(null)} className="ml-4 text-green-200 hover:text-white">✕</button>
        </div>
      )}

      {/* ═══ GALLERY MODAL ════════════════════════════════ */}
      {galleryOpen && allGallery.length > 0 && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm" onClick={() => setGalleryOpen(false)}>
          <div className="relative w-full max-w-3xl mx-4" onClick={e => e.stopPropagation()}>
            <button onClick={() => setGalleryOpen(false)} className="absolute -top-10 right-0 text-white/70 hover:text-white text-2xl z-10">✕</button>
            <img src={allGallery[galleryIdx]} alt={`Gallery ${galleryIdx+1}`} className="w-full max-h-[80vh] object-contain rounded-xl" />
            <div className="absolute inset-y-0 left-0 flex items-center">
              <button onClick={() => setGalleryIdx((galleryIdx - 1 + allGallery.length) % allGallery.length)} className="ml-2 w-10 h-10 rounded-full bg-black/50 text-white flex items-center justify-center hover:bg-black/70 transition">‹</button>
            </div>
            <div className="absolute inset-y-0 right-0 flex items-center">
              <button onClick={() => setGalleryIdx((galleryIdx + 1) % allGallery.length)} className="mr-2 w-10 h-10 rounded-full bg-black/50 text-white flex items-center justify-center hover:bg-black/70 transition">›</button>
            </div>
            <p className="text-center text-white/60 text-sm mt-3">{galleryIdx + 1} / {allGallery.length}</p>
          </div>
        </div>
      )}

      {/* ═══ REVIEWS MODAL ════════════════════════════════ */}
      <ReviewsModal 
        isOpen={reviewsModalOpen} 
        onClose={() => setReviewsModalOpen(false)} 
        reviews={reviews} 
        currentUserId={currentUserId}
        futsalName={futsal?.name}
      />
    </Layout>
  );
};

export default FutsalDetail;
