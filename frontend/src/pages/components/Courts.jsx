import React, { useState, useEffect, useCallback } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import Layout from "./Layout";
import api from "../../services/api";

/* ── Gradient palettes ───────────────────────────────────────── */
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
    <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z" />
    <circle cx="12" cy="9" r="2.5" />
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

const Courts = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQ = searchParams.get("q") || "";
  const [query, setQuery] = useState(initialQ);
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(true);

  const doSearch = useCallback(async (q) => {
    setLoading(true);
    try {
      const url = q ? `/futsal/explore/search/?q=${encodeURIComponent(q)}` : `/futsal/explore/search/`;
      const { data: res } = await api.get(url);
      if (res.success) setResults(res.data.results || []);
    } catch (e) {
      console.error("Search failed:", e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { doSearch(initialQ); }, [initialQ, doSearch]);

  const handleSearch = () => {
    const q = query.trim();
    setSearchParams(q ? { q } : {});
    doSearch(q);
  };

  const handleKey = (e) => { if (e.key === "Enter") handleSearch(); };

  return (
    <Layout fullWidth>
      <div className="w-full min-h-screen bg-gradient-to-b from-[#D9FCE5] via-[#E4F7EC] to-[#ECF5EF]">

        {/* ── Header ─────────────────────────────────────── */}
        <div className="bg-gradient-to-r from-green-600 to-green-700 pt-24 pb-12 px-6">
          <div className="mx-auto max-w-screen-xl">
            <h1 className="text-3xl sm:text-4xl font-extrabold text-white mb-2 tracking-tight">Browse Courts</h1>
            <p className="text-green-100/70 text-sm sm:text-base mb-6">Find and book your perfect futsal court</p>

            {/* Search bar */}
            <div className="flex flex-col sm:flex-row w-full max-w-2xl items-center gap-3 rounded-2xl bg-white px-4 sm:px-6 py-2.5 shadow-xl">
              <div className="flex items-center gap-3 w-full">
                <SearchIcon className="h-5 w-5 flex-shrink-0 stroke-gray-400" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={handleKey}
                  placeholder="Search by court name or location..."
                  className="flex-1 bg-transparent py-3 text-gray-800 outline-none placeholder:text-gray-400"
                />
              </div>
              <button
                onClick={handleSearch}
                className="w-full sm:w-auto flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-green-600 to-green-700 px-6 py-3 text-sm font-bold text-white shadow-md transition-all hover:from-indigo-600 hover:to-indigo-600"
              >
                <SearchIcon className="h-4 w-4 stroke-white" />
                Search
              </button>
            </div>
          </div>
        </div>

        {/* ── Results ────────────────────────────────────── */}
        <div className="mx-auto max-w-screen-xl px-6 py-10">
          {initialQ && (
            <div className="mb-6 flex items-center gap-3">
              <p className="text-gray-500 text-sm">
                Showing results for <span className="font-semibold text-gray-800">"{initialQ}"</span>
              </p>
              <button onClick={() => { setQuery(""); setSearchParams({}); doSearch(""); }} className="text-xs text-red-500 hover:text-red-600 font-medium">Clear</button>
            </div>
          )}

          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
              {[1, 2, 3, 4, 5, 6, 7, 8].map(i => <Skeleton key={i} className="h-[360px]" />)}
            </div>
          ) : results.length === 0 ? (
            <div className="text-center py-24 text-gray-400">
              <svg viewBox="0 0 24 24" fill="none" strokeWidth="1.5" stroke="currentColor" className="w-16 h-16 mx-auto mb-4 opacity-40">
                <circle cx="11" cy="11" r="8" /><path d="M21 21l-4.35-4.35" strokeLinecap="round" />
              </svg>
              <p className="text-lg font-medium mb-1">No courts found</p>
              <p className="text-sm">Try a different search term or browse all courts.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
              {results.map((court, i) => (
                <div
                  key={court.id}
                  onClick={() => navigate(`/court/${court.id}`)}
                  className="group relative overflow-hidden rounded-3xl cursor-pointer transition-all duration-500 hover:-translate-y-3 hover:shadow-2xl hover:shadow-green-900/20"
                  style={{ minHeight: "360px" }}
                >
                  <div className={`absolute inset-0 bg-gradient-to-br ${GRADIENTS[i % GRADIENTS.length]} transform transition-transform duration-500 group-hover:scale-110`}>
                    <CourtLinesV />
                  </div>

                  {court.main_image_url && (
                    <img src={court.main_image_url} alt={court.name} className="absolute inset-0 w-full h-full object-cover transition-opacity duration-500" />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-black/5" />

                  <div className="absolute bottom-0 left-0 right-0 p-6 z-10">
                    <p className="mb-1 text-lg font-bold leading-snug text-white">{court.name}</p>
                    <div className="mb-3 flex items-center gap-1.5 text-xs text-white/55">
                      <PinIcon className="stroke-white/40" />
                      {court.location || "—"}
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
        </div>
      </div>
    </Layout>
  );
};

export default Courts;
