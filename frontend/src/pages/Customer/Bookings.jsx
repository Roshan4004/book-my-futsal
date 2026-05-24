/**
 * Customer/Bookings.jsx
 * All-bookings list page for customers. Filters, pagination, SSE.
 * Detail view is in BookingDetail.jsx (separate route).
 */
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { FiChevronLeft, FiChevronRight, FiFilter, FiX, FiInbox, FiCalendar, FiMapPin } from 'react-icons/fi';
import Layout from '../components/Layout';
import api from '../../services/api';
import { useSSE } from '../../hooks/useSSE';

const fmtDate = (d) => { if (!d) return '—'; const dt = new Date(d + 'T00:00:00'); return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }); };
const fmtTime = (t) => { if (!t) return ''; const [h, m] = t.split(':'); const hr = +h % 12 || 12; return `${hr}:${m} ${+h >= 12 ? 'PM' : 'AM'}`; };
const fmtMoney = (v) => (Number(v) || 0).toLocaleString('en-NP');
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
    payment_requested: 'bg-orange-100 text-orange-700 border-orange-200',
    payment_submitted: 'bg-blue-100 text-blue-700 border-blue-200',
    booked: 'bg-emerald-100 text-emerald-700 border-emerald-200',
    completed: 'bg-gray-100 text-gray-600 border-gray-200',
    cancelled: 'bg-red-100 text-red-600 border-red-200',
  };
  return <span className={`inline-block px-2 py-0.5 rounded-md text-[11px] font-semibold border capitalize ${m[status] || 'bg-gray-100 text-gray-600 border-gray-200'}`}>{(status || '').replace('_', ' ')}</span>;
};

const Skeleton = ({ className = '' }) => <div className={`animate-pulse bg-gradient-to-r from-gray-100 to-gray-200 rounded-xl ${className}`} />;

const Bookings = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  // Pre-fill futsal filter from URL (from FutsalDetail "View all" link)
  const initialFutsal = searchParams.get('futsal') || '';

  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [pagination, setPagination] = useState({ total: 0, page: 1, page_size: 20, total_pages: 1 });

  // Filters
  const [statusFilter, setStatusFilter] = useState('');
  const [futsalFilter, setFutsalFilter] = useState(initialFutsal);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [ordering, setOrdering] = useState('-created_at');
  const [upcoming, setUpcoming] = useState(false);
  const [showFilters, setShowFilters] = useState(!!initialFutsal);

  // Distinct futsals (built from loaded data)
  const [futsalOptions, setFutsalOptions] = useState([]);

  // Fetch bookings
  const fetchBookings = useCallback(async (page = 1) => {
    setLoading(true); setError(null);
    try {
      const params = new URLSearchParams();
      params.set('page', page);
      params.set('page_size', '20');
      params.set('ordering', ordering);
      if (statusFilter) params.set('status', statusFilter);
      if (futsalFilter) params.set('futsal_id', futsalFilter);
      if (dateFrom) params.set('date_from', dateFrom);
      if (dateTo) params.set('date_to', dateTo);
      if (upcoming) params.set('upcoming', 'true');

      const res = await api.get(`/slots/bookings/my-bookings/?${params.toString()}`);
      if (res.data?.success) {
        const d = res.data.data;
        setBookings(d.bookings || []);
        setPagination({ total: d.total, page: d.page, page_size: d.page_size, total_pages: d.total_pages });

        // Build distinct futsal options from loaded data (first page only)
        if (page === 1 && d.bookings?.length) {
          const map = new Map();
          d.bookings.forEach(b => { if (b.futsal_id && b.futsal_name) map.set(b.futsal_id, b.futsal_name); });
          setFutsalOptions(prev => {
            const merged = new Map(prev.map(o => [o.value, o.label]));
            map.forEach((name, id) => merged.set(id, name));
            return Array.from(merged, ([value, label]) => ({ value, label }));
          });
        }
      }
    } catch {
      setError('Failed to load bookings.');
    }
    setLoading(false);
  }, [statusFilter, futsalFilter, dateFrom, dateTo, ordering, upcoming]);

  useEffect(() => { fetchBookings(1); }, [fetchBookings]);

  // SSE
  const pagRef = useRef(pagination);
  pagRef.current = pagination;
  const onBookingsChange = useCallback(() => {
    fetchBookings(pagRef.current.page);
  }, [fetchBookings]);

  useSSE({ enabled: true, onBookingsChange });

  const goToPage = (p) => { if (p >= 1 && p <= pagination.total_pages) fetchBookings(p); };

  const clearFilters = () => {
    setStatusFilter(''); setFutsalFilter(''); setDateFrom(''); setDateTo('');
    setOrdering('-created_at'); setUpcoming(false);
  };
  const hasFilters = statusFilter || futsalFilter || dateFrom || dateTo || ordering !== '-created_at' || upcoming;

  // Count payment_requested bookings for alert banner
  const paymentNeededCount = bookings.filter(b => b.status === 'payment_requested').length;

  return (
    <Layout>
      <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 py-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6">
          <div className="flex items-center gap-3">
            <button onClick={() => navigate('/home')} className="h-8 w-8 rounded-lg border border-gray-200 flex items-center justify-center text-gray-400 hover:bg-gray-50 transition">
              <FiChevronLeft size={16} />
            </button>
            <div>
              <h1 className="text-2xl font-black text-gray-900">My Bookings</h1>
              {!loading && <p className="text-xs text-gray-400">{pagination.total} total</p>}
            </div>
          </div>
          <div className="flex items-center gap-2">
            {/* Upcoming toggle */}
            <button onClick={() => setUpcoming(!upcoming)}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border text-sm font-semibold transition ${upcoming ? 'bg-blue-50 border-blue-200 text-blue-700' : 'bg-white border-gray-200 text-gray-500 hover:bg-gray-50'}`}>
              <FiCalendar size={14} />{upcoming ? 'Upcoming' : 'All dates'}
            </button>
            <button onClick={() => setShowFilters(!showFilters)}
              className={`flex items-center gap-1.5 px-4 py-2 rounded-xl border text-sm font-semibold transition ${showFilters || hasFilters ? 'bg-emerald-50 border-emerald-200 text-emerald-700' : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50'}`}>
              <FiFilter size={14} />Filters{hasFilters && ' •'}
            </button>
          </div>
        </div>

        {/* Payment needed alert */}
        {paymentNeededCount > 0 && (
          <div className="rounded-xl bg-gradient-to-r from-orange-50 to-amber-50 border border-orange-200 px-4 py-3 mb-5 flex items-center gap-3">
            <span className="text-2xl">⚠️</span>
            <div className="flex-1">
              <p className="text-sm font-bold text-orange-800">{paymentNeededCount} booking{paymentNeededCount > 1 ? 's' : ''} need payment</p>
              <p className="text-xs text-orange-600">Click on the booking to submit payment before deadline.</p>
            </div>
          </div>
        )}

        {/* Filters */}
        {showFilters && (
          <div className="rounded-2xl bg-white border border-gray-100 shadow-sm p-4 sm:p-5 mb-5 space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div>
                <label className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider mb-1 block">Status</label>
                <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-200">
                  {STATUS_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </div>
              <div>
                <label className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider mb-1 block">Futsal</label>
                <select value={futsalFilter} onChange={e => setFutsalFilter(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-200">
                  <option value="">All Futsals</option>
                  {futsalOptions.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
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
        {error && <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 mb-5 text-sm text-red-600">{error}</div>}

        {/* List */}
        <div className="rounded-2xl bg-white border border-gray-100 shadow-sm overflow-hidden">
          {loading ? (
            <div className="p-4 space-y-3">{[1,2,3,4,5].map(i => <Skeleton key={i} className="h-16 w-full" />)}</div>
          ) : bookings.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-gray-300">
              <FiInbox size={40} className="mb-3" />
              <p className="text-base font-semibold text-gray-400">No bookings found</p>
              <p className="text-sm text-gray-400 mt-1">{hasFilters ? 'Try adjusting your filters' : 'Your bookings will appear here'}</p>
            </div>
          ) : (
            <>
              {/* Desktop table header */}
              <div className="hidden lg:grid lg:grid-cols-12 gap-2 px-5 py-2.5 bg-gray-50/70 border-b border-gray-100 text-[10px] uppercase tracking-wider font-semibold text-gray-400">
                <div className="col-span-3">Futsal</div>
                <div className="col-span-2">Date</div>
                <div className="col-span-2">Time</div>
                <div className="col-span-2">Price</div>
                <div className="col-span-2">Status</div>
                <div className="col-span-1"></div>
              </div>

              {bookings.map(b => {
                const isPaymentNeeded = b.status === 'payment_requested';
                return (
                  <div key={b.id} onClick={() => navigate(`/bookings/${b.id}`)}
                    className={`lg:grid lg:grid-cols-12 lg:gap-2 lg:items-center px-5 py-3.5 border-b border-gray-200 cursor-pointer transition group ${isPaymentNeeded ? 'bg-orange-50/40 hover:bg-orange-50/70' : 'hover:bg-emerald-50/30'}`}>
                    {/* Mobile layout */}
                    <div className="lg:hidden space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-emerald-100 to-teal-100 flex items-center justify-center text-emerald-600 shrink-0">
                            <FiMapPin size={14} />
                          </div>
                          <div className="min-w-0">
                            <p onClick={(e) => { e.stopPropagation(); navigate(`/court/${b.futsal_id}`); }} className="text-sm font-semibold text-emerald-700 hover:text-emerald-800 hover:underline truncate cursor-pointer transition">{b.futsal_name}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {(b.delay_minutes || 0) > 0 && <span className="hidden sm:inline-flex text-[10px] font-bold px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-100">{fmtDelay(b.delay_minutes)}</span>}
                          <p className="text-sm font-semibold text-gray-800">Rs.{fmtMoney(b.final_price)}</p>
                          <StatusBadge status={b.status} />
                        </div>
                      </div>
                      <div className="flex items-center gap-3 pl-[42px] text-xs text-gray-500">
                        <span>{fmtDate(b.booking_date)}</span>
                        <span className="text-gray-300">·</span>
                        <span>{fmtTime(b.slot_start_time)} – {fmtTime(b.slot_end_time)}</span>
                        {isPaymentNeeded && <span className="text-orange-600 font-bold text-[10px]">⚠ Pay now</span>}
                      </div>
                    </div>
                    {/* Desktop layout */}
                    <div className="hidden lg:contents">
                      <div className="col-span-3 flex items-center gap-2.5 min-w-0">
                        <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-emerald-100 to-teal-100 flex items-center justify-center text-emerald-600 shrink-0">
                          <FiMapPin size={14} />
                        </div>
                        <p onClick={(e) => { e.stopPropagation(); navigate(`/court/${b.futsal_id}`); }} className="text-sm font-semibold text-emerald-700 hover:text-emerald-800 hover:underline truncate cursor-pointer transition">{b.futsal_name}</p>
                      </div>
                      <div className="col-span-2"><p className="text-sm text-gray-700">{fmtDate(b.booking_date)}</p></div>
                      <div className="col-span-2"><p className="text-sm text-gray-600">{fmtTime(b.slot_start_time)} – {fmtTime(b.slot_end_time)}</p></div>
                      <div className="col-span-2"><p className="text-sm font-semibold text-gray-800">Rs.{fmtMoney(b.final_price)}</p></div>
                      <div className="col-span-2">
                        <StatusBadge status={b.status} />
                        {(b.delay_minutes || 0) > 0 && <p className="mt-1 text-[10px] font-semibold text-indigo-600">Delayed {fmtDelay(b.delay_minutes)}</p>}
                      </div>
                      <div className="col-span-1 flex justify-end">
                        {isPaymentNeeded && <span className="text-orange-500 text-xs font-bold mr-1">⚠</span>}
                        <FiChevronRight size={14} className="text-gray-300 group-hover:text-emerald-500 transition shrink-0" />
                      </div>
                    </div>
                  </div>
                );
              })}

              {/* Pagination */}
              {pagination.total_pages > 1 && (
                <div className="flex items-center justify-between px-5 py-3 border-t border-gray-100 bg-gray-50/50">
                  <p className="text-xs text-gray-400">Page {pagination.page} of {pagination.total_pages} ({pagination.total} bookings)</p>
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
