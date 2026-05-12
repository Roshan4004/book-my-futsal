import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import Layout from "./Layout";
import api from "../../services/api";
import { getUserLocation } from "../../services/location";

/* ── Gradients ───────────────────────────────────────────────── */
const GRADIENTS = [
  "from-[#14532d] via-[#16a34a] to-[#22c55e]",
  "from-[#1e1b4b] via-[#3730a3] to-[#6366f1]",
  "from-[#14532d] via-[#15803d] to-[#4f46e5]",
  "from-[#166534] via-[#16a34a] to-[#818cf8]",
];

const Skeleton = ({ className = "" }) => (
  <div className={`animate-pulse bg-gradient-to-r from-gray-200 to-gray-300 rounded-2xl ${className}`} />
);
const Stars = ({ rating, size = 14 }) => (
  <div className="flex items-center gap-0.5">
    {[...Array(5)].map((_, i) => (
      <svg key={i} viewBox="0 0 20 20" fill="#facc15" style={{ width: size, height: size }} className={`flex-shrink-0 ${i >= Math.floor(rating) ? "opacity-25" : ""}`}>
        <path d="M10 1l2.39 4.84L18 6.73l-4 3.9.94 5.5L10 13.77l-4.94 2.36.94-5.5L2 6.73l5.61-.89z" />
      </svg>
    ))}
  </div>
);
const PinIcon = ({ className = "" }) => (
  <svg viewBox="0 0 24 24" fill="none" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={`w-3 h-3 flex-shrink-0 ${className}`}>
    <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z" /><circle cx="12" cy="9" r="2.5" />
  </svg>
);
const SearchIcon = ({ className = "" }) => (
  <svg viewBox="0 0 20 20" fill="none" strokeWidth="2.5" strokeLinecap="round" className={className}>
    <circle cx="9" cy="9" r="6" /><path d="M15 15l3 3" />
  </svg>
);
const CourtLinesV = () => (
  <svg viewBox="0 0 200 280" xmlns="http://www.w3.org/2000/svg" className="absolute inset-0 w-full h-full opacity-[0.15]">
    <rect x="18" y="28" width="164" height="224" fill="none" stroke="white" strokeWidth="2.5" />
    <line x1="18" y1="140" x2="182" y2="140" stroke="white" strokeWidth="1.5" />
    <circle cx="100" cy="140" r="30" fill="none" stroke="white" strokeWidth="1.5" />
    <rect x="58" y="28" width="84" height="32" fill="none" stroke="white" strokeWidth="1.5" />
    <rect x="58" y="220" width="84" height="32" fill="none" stroke="white" strokeWidth="1.5" />
  </svg>
);
const fmtPrice = (p) => p ? `Rs. ${parseFloat(p).toLocaleString()} / hr` : "";

/* ── Sort options ────────────────────────────────────────────── */
const SORT_OPTIONS = [
  { value: "rating", label: "Top Rated" },
  { value: "nearest", label: "Nearest" },
  { value: "price_asc", label: "Price: Low → High" },
  { value: "price_desc", label: "Price: High → Low" },
  { value: "reviews", label: "Most Reviewed" },
  { value: "popular", label: "Most Popular" },
  { value: "newest", label: "Newest" },
];

/* ── Date helpers ────────────────────────────────────────────── */
const fmtDateLabel = (d) => {
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${days[d.getDay()]}, ${months[d.getMonth()]} ${d.getDate()}`;
};
const toYMD = (d) => d.toISOString().split("T")[0];

const Courts = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  /* ── State from URL params ─────────────────────────────── */
  const initialQ = searchParams.get("q") || "";
  const initialSort = searchParams.get("sort") || "rating";
  const initialAvailable = searchParams.get("available") || "";
  const initialNoAdvance = searchParams.get("no_advance") === "true";
  const initialHasReviews = searchParams.get("has_reviews") === "true";
  const initialPriceMin = searchParams.get("price_min") || "";
  const initialPriceMax = searchParams.get("price_max") || "";
  const initialPage = parseInt(searchParams.get("page") || "1", 10);

  const [query, setQuery] = useState(initialQ);
  const [sort, setSort] = useState(initialSort);
  const [available, setAvailable] = useState(initialAvailable);
  const [noAdvance, setNoAdvance] = useState(initialNoAdvance);
  const [hasReviews, setHasReviews] = useState(initialHasReviews);
  const [priceMin, setPriceMin] = useState(initialPriceMin);
  const [priceMax, setPriceMax] = useState(initialPriceMax);
  const [page, setPage] = useState(initialPage);

  const [results, setResults] = useState([]);
  const [total, setTotal] = useState(0);
  const [hasNext, setHasNext] = useState(false);
  const [loading, setLoading] = useState(true);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [userLocation, setUserLocation] = useState(null);

  /* ── Build query params ────────────────────────────────── */
  const buildParams = useCallback((overrides = {}) => {
    const p = {
      q: query, sort, available, no_advance: noAdvance, has_reviews: hasReviews,
      price_min: priceMin, price_max: priceMax, page, ...overrides,
    };
    const sp = new URLSearchParams();
    if (p.q) sp.set("q", p.q);
    if (p.sort && p.sort !== "rating") sp.set("sort", p.sort);
    if (p.available) sp.set("available", p.available);
    if (p.no_advance) sp.set("no_advance", "true");
    if (p.has_reviews) sp.set("has_reviews", "true");
    if (p.price_min) sp.set("price_min", p.price_min);
    if (p.price_max) sp.set("price_max", p.price_max);
    if (p.page > 1) sp.set("page", String(p.page));
    return sp;
  }, [query, sort, available, noAdvance, hasReviews, priceMin, priceMax, page]);

  /* ── Fetch ─────────────────────────────────────────────── */
  const doSearch = useCallback(async (overrides = {}) => {
    setLoading(true);
    const p = { q: query, sort, available, no_advance: noAdvance, has_reviews: hasReviews, price_min: priceMin, price_max: priceMax, page, ...overrides };
    try {
      const apiParams = new URLSearchParams();
      if (p.q) apiParams.set("q", p.q);
      apiParams.set("sort", p.sort);
      if (p.available) apiParams.set("available", p.available);
      if (p.no_advance) apiParams.set("no_advance", "true");
      if (p.has_reviews) apiParams.set("has_reviews", "true");
      if (p.price_min) apiParams.set("price_min", p.price_min);
      if (p.price_max) apiParams.set("price_max", p.price_max);
      apiParams.set("page", String(p.page));

      // Pass location for distance calc
      const loc = p._loc || userLocation;
      if (loc) {
        apiParams.set("lat", String(loc.lat));
        apiParams.set("lng", String(loc.lng));
      }

      const { data: res } = await api.get(`/futsal/explore/search/?${apiParams.toString()}`);
      if (res.success) {
        setResults(res.data.results || []);
        setTotal(res.data.total || 0);
        setHasNext(res.data.has_next || false);
      }
    } catch (e) { console.error("Search failed:", e); }
    finally { setLoading(false); }
  }, [query, sort, available, noAdvance, hasReviews, priceMin, priceMax, page, userLocation]);

  /* ── Apply filters (resets to page 1) ──────────────────── */
  const applyFilters = useCallback((overrides = {}) => {
    const newPage = overrides.page || 1;
    const merged = { ...overrides, page: newPage };
    if (merged.sort !== undefined) setSort(merged.sort);
    if (merged.available !== undefined) setAvailable(merged.available);
    if (merged.page !== undefined) setPage(merged.page);
    setSearchParams(buildParams(merged));
    doSearch(merged);
  }, [buildParams, doSearch, setSearchParams]);

  /* ── Initial load — get location then search ────────────── */
  useEffect(() => {
    (async () => {
      const loc = await getUserLocation();
      if (loc) setUserLocation(loc);
      doSearch({ _loc: loc });
    })();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSearch = () => { setPage(1); applyFilters({ q: query, page: 1 }); };
  const handleKey = (e) => { if (e.key === "Enter") handleSearch(); };

  /* ── Date chips: Today, Tomorrow ───────────────────────── */
  const today = useMemo(() => new Date(), []);
  const tomorrow = useMemo(() => { const d = new Date(); d.setDate(d.getDate() + 1); return d; }, []);

  /* ── Availability date picker min/max ──────────────────── */
  const datePickerMin = useMemo(() => toYMD(today), [today]);
  const datePickerMax = useMemo(() => { const d = new Date(); d.setDate(d.getDate() + 7); return toYMD(d); }, []);

  /* ── Active filter count (for mobile badge) ────────────── */
  const activeFilterCount = [available, noAdvance, hasReviews, priceMin, priceMax].filter(Boolean).length + (sort !== "rating" ? 1 : 0);

  return (
    <Layout fullWidth>
      <div className="w-full min-h-screen bg-gradient-to-b from-[#D9FCE5] via-[#E4F7EC] to-[#ECF5EF]">

        {/* ── Header ─────────────────────────────────────── */}
        <div className="bg-gradient-to-r from-green-600 to-green-700 pt-24 pb-10 px-6">
          <div className="mx-auto max-w-screen-xl">
            <h1 className="text-3xl sm:text-4xl font-extrabold text-white mb-2 tracking-tight">Browse Courts</h1>
            <p className="text-green-100/70 text-sm sm:text-base mb-6">Find and book your perfect futsal court</p>

            <div className="flex flex-col sm:flex-row w-full max-w-2xl items-center gap-3 rounded-2xl bg-white px-4 sm:px-6 py-2.5 shadow-xl">
              <div className="flex items-center gap-3 w-full">
                <SearchIcon className="h-5 w-5 flex-shrink-0 stroke-gray-400" />
                <input type="text" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={handleKey}
                  placeholder="Search by court name or location..." className="flex-1 bg-transparent py-3 text-gray-800 outline-none placeholder:text-gray-400" />
              </div>
              <button onClick={handleSearch}
                className="w-full sm:w-auto flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-green-600 to-green-700 px-6 py-3 text-sm font-bold text-white shadow-md transition-all hover:from-indigo-600 hover:to-indigo-600">
                <SearchIcon className="h-4 w-4 stroke-white" />Search
              </button>
            </div>
          </div>
        </div>

        {/* ── Filter bar ─────────────────────────────────── */}
        <div className="mx-auto max-w-screen-xl px-6 pt-6">

          {/* Mobile toggle */}
          <button onClick={() => setFiltersOpen(!filtersOpen)}
            className="sm:hidden w-full flex items-center justify-between rounded-xl bg-white px-4 py-3 shadow-sm border border-gray-100 mb-4">
            <span className="text-sm font-semibold text-gray-700">Filters & Sort</span>
            <span className="flex items-center gap-2">
              {activeFilterCount > 0 && <span className="bg-green-600 text-white text-[10px] font-bold rounded-full w-5 h-5 flex items-center justify-center">{activeFilterCount}</span>}
              <svg viewBox="0 0 20 20" fill="currentColor" className={`w-5 h-5 text-gray-400 transition-transform ${filtersOpen ? "rotate-180" : ""}`}>
                <path fillRule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z" />
              </svg>
            </span>
          </button>

          {/* Filter panel — always visible on desktop, toggleable on mobile */}
          <div className={`${filtersOpen ? "block" : "hidden"} sm:block`}>
            <div className="rounded-2xl bg-white shadow-sm border border-gray-100 p-5 mb-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">

                {/* Sort */}
                <div>
                  <label className="block text-[11px] font-semibold text-gray-400 uppercase tracking-wider mb-1.5">Sort by</label>
                  <select value={sort} onChange={(e) => applyFilters({ sort: e.target.value })}
                    className="w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-2.5 text-sm text-gray-700 outline-none focus:border-green-400 focus:ring-1 focus:ring-green-200 transition">
                    {SORT_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                </div>

                {/* Availability */}
                <div>
                  <label className="block text-[11px] font-semibold text-gray-400 uppercase tracking-wider mb-1.5">Available on</label>
                  <div className="flex flex-wrap gap-2">
                    {[
                      { label: "Any", value: "" },
                      { label: "Today", value: "today" },
                      { label: "Tomorrow", value: "tomorrow" },
                    ].map(opt => (
                      <button key={opt.value} onClick={() => applyFilters({ available: opt.value })}
                        className={`rounded-lg px-3 py-2 text-xs font-semibold transition-all ${available === opt.value
                          ? "bg-green-600 text-white shadow-sm" : "bg-gray-100 text-gray-600 hover:bg-gray-200"}`}>
                        {opt.label}
                      </button>
                    ))}
                    <input type="date" min={datePickerMin} max={datePickerMax}
                      value={!["", "today", "tomorrow"].includes(available) ? available : ""}
                      onChange={(e) => applyFilters({ available: e.target.value })}
                      className="rounded-lg border border-gray-200 bg-gray-50 px-2 py-1.5 text-xs text-gray-600 outline-none focus:border-green-400" />
                  </div>
                </div>

                {/* Price range */}
                <div>
                  <label className="block text-[11px] font-semibold text-gray-400 uppercase tracking-wider mb-1.5">Price range (Rs.)</label>
                  <div className="flex items-center gap-2">
                    <input type="number" placeholder="Min" value={priceMin} onChange={(e) => setPriceMin(e.target.value)}
                      onBlur={() => applyFilters({ price_min: priceMin })}
                      className="w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm outline-none focus:border-green-400" />
                    <span className="text-gray-300">—</span>
                    <input type="number" placeholder="Max" value={priceMax} onChange={(e) => setPriceMax(e.target.value)}
                      onBlur={() => applyFilters({ price_max: priceMax })}
                      className="w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm outline-none focus:border-green-400" />
                  </div>
                </div>

                {/* Toggles */}
                <div className="flex flex-col gap-2.5 justify-center">
                  <label className="flex items-center gap-2.5 cursor-pointer group">
                    <input type="checkbox" checked={noAdvance}
                      onChange={(e) => { setNoAdvance(e.target.checked); applyFilters({ no_advance: e.target.checked }); }}
                      className="w-4 h-4 rounded border-gray-300 text-green-600 focus:ring-green-500" />
                    <span className="text-sm text-gray-600 group-hover:text-gray-800 transition">No advance payment</span>
                  </label>
                  <label className="flex items-center gap-2.5 cursor-pointer group">
                    <input type="checkbox" checked={hasReviews}
                      onChange={(e) => { setHasReviews(e.target.checked); applyFilters({ has_reviews: e.target.checked }); }}
                      className="w-4 h-4 rounded border-gray-300 text-green-600 focus:ring-green-500" />
                    <span className="text-sm text-gray-600 group-hover:text-gray-800 transition">Has reviews</span>
                  </label>
                </div>
              </div>

              {/* Active filter summary */}
              {activeFilterCount > 0 && (
                <div className="mt-4 pt-3 border-t border-gray-100 flex items-center justify-between">
                  <p className="text-xs text-gray-400">{activeFilterCount} filter(s) active</p>
                  <button onClick={() => { setSort("rating"); setAvailable(""); setNoAdvance(false); setHasReviews(false); setPriceMin(""); setPriceMax(""); setPage(1); setSearchParams(query ? { q: query } : {}); doSearch({ sort: "rating", available: "", no_advance: false, has_reviews: false, price_min: "", price_max: "", page: 1 }); }}
                    className="text-xs text-red-500 hover:text-red-600 font-semibold transition">Clear all filters</button>
                </div>
              )}
            </div>
          </div>

          {/* ── Results count + search query ──────────────── */}
          <div className="mb-5 flex items-center justify-between">
            <p className="text-sm text-gray-500">
              {loading ? "Searching..." : `${total} court(s) found`}
              {initialQ && !loading && <> for <span className="font-semibold text-gray-700">"{initialQ}"</span></>}
            </p>
            {initialQ && (
              <button onClick={() => { setQuery(""); setSearchParams(buildParams({ q: "" })); doSearch({ q: "", page: 1 }); }}
                className="text-xs text-red-500 hover:text-red-600 font-medium">Clear search</button>
            )}
          </div>

          {/* ── Cards grid ───────────────────────────────── */}
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {[1, 2, 3, 4, 5, 6].map(i => <Skeleton key={i} className="h-[380px]" />)}
            </div>
          ) : results.length === 0 ? (
            <div className="text-center py-24 text-gray-400">
              <svg viewBox="0 0 24 24" fill="none" strokeWidth="1.5" stroke="currentColor" className="w-16 h-16 mx-auto mb-4 opacity-40">
                <circle cx="11" cy="11" r="8" /><path d="M21 21l-4.35-4.35" strokeLinecap="round" />
              </svg>
              <p className="text-lg font-medium mb-1">No courts found</p>
              <p className="text-sm">Try adjusting your filters or search term.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {results.map((court, i) => (
                <div key={court.id} onClick={() => navigate(`/court/${court.id}`)}
                  className="group relative overflow-hidden rounded-3xl cursor-pointer transition-all duration-500 hover:-translate-y-3 hover:shadow-2xl hover:shadow-green-900/20"
                  style={{ minHeight: "380px" }}>
                  <div className={`absolute inset-0 bg-gradient-to-br ${GRADIENTS[i % GRADIENTS.length]} transform transition-transform duration-500 group-hover:scale-110`}>
                    <CourtLinesV />
                  </div>
                  {court.main_image_url && (
                    <img src={court.main_image_url} alt={court.name} className="absolute inset-0 w-full h-full object-cover transition-opacity duration-500" />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-black/5" />

                  {/* Distance badge */}
                  {court.distance_km != null && (
                    <div className="absolute left-3 top-3 rounded-full bg-white/95 backdrop-blur-sm px-3 py-1.5 text-xs font-bold text-green-700 shadow-lg z-10 flex items-center gap-1">
                      <PinIcon className="w-3 h-3 stroke-green-600" />
                      {court.distance_km < 1 ? `${(court.distance_km * 1000).toFixed(0)}m` : `${court.distance_km} km`}
                    </div>
                  )}

                  <div className="absolute bottom-0 left-0 right-0 p-6 z-10">
                    <p className="mb-1 text-lg font-bold leading-snug text-white">{court.name}</p>
                    <div className="mb-3 flex items-center gap-1.5 text-xs text-white/55">
                      <PinIcon className="stroke-white/40" />{court.location || "—"}
                    </div>
                    <div className="mb-3 flex items-center gap-1">
                      <Stars rating={parseFloat(court.avg_rating) || 0} />
                      <span className="text-sm font-bold text-white ml-1">{parseFloat(court.avg_rating).toFixed(1)}</span>
                      <span className="text-xs text-white/45 ml-0.5">({court.total_reviews})</span>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      {court.price_per_hour && (
                        <span className="rounded-full border border-green-400/35 bg-green-500/20 px-3 py-1 text-sm font-bold text-green-300">
                          {fmtPrice(court.price_per_hour)}
                        </span>
                      )}
                      <button className="rounded-lg bg-white/90 px-4 py-2 text-xs font-bold text-green-700 shadow transition hover:bg-white">
                        Book now
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* ── Pagination ───────────────────────────────── */}
          {!loading && total > 0 && (
            <div className="flex items-center justify-center gap-4 py-10">
              <button disabled={page <= 1} onClick={() => { const p = page - 1; setPage(p); applyFilters({ page: p }); }}
                className={`rounded-xl px-5 py-2.5 text-sm font-semibold transition-all ${page <= 1 ? "bg-gray-100 text-gray-300 cursor-not-allowed" : "bg-white text-gray-700 shadow-sm hover:shadow-md border border-gray-200"}`}>
                ← Previous
              </button>
              <span className="text-sm text-gray-500">
                Page <span className="font-bold text-gray-700">{page}</span> of <span className="font-bold text-gray-700">{Math.ceil(total / 10)}</span>
              </span>
              <button disabled={!hasNext} onClick={() => { const p = page + 1; setPage(p); applyFilters({ page: p }); }}
                className={`rounded-xl px-5 py-2.5 text-sm font-semibold transition-all ${!hasNext ? "bg-gray-100 text-gray-300 cursor-not-allowed" : "bg-white text-gray-700 shadow-sm hover:shadow-md border border-gray-200"}`}>
                Next →
              </button>
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
};

export default Courts;
