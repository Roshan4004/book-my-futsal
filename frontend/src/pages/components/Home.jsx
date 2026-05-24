import React, { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import Layout from "./Layout";
import api from "../../services/api";
import { getUserLocation, requestGPS } from "../../services/location";

/* ── Gradient palettes for cards ─────────────────────────────── */
const GRADIENTS = [
  "from-[#14532d] via-[#16a34a] to-[#22c55e]",
  "from-[#1e1b4b] via-[#3730a3] to-[#6366f1]",
  "from-[#14532d] via-[#15803d] to-[#4f46e5]",
  "from-[#166534] via-[#16a34a] to-[#818cf8]",
];

const Skeleton = ({ className = "" }) => (
  <div className={`animate-pulse bg-gradient-to-r from-gray-200 to-gray-300 rounded-2xl ${className}`} />
);

const Stars = ({ rating, size = 16 }) => (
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

const CourtLinesBig = () => (
  <svg viewBox="0 0 400 600" xmlns="http://www.w3.org/2000/svg" className="absolute inset-0 w-full h-full opacity-[0.13]">
    <rect x="38" y="55" width="324" height="490" fill="none" stroke="white" strokeWidth="3" />
    <line x1="38" y1="300" x2="362" y2="300" stroke="white" strokeWidth="2" />
    <circle cx="200" cy="300" r="58" fill="none" stroke="white" strokeWidth="2" />
    <rect x="118" y="55" width="164" height="68" fill="none" stroke="white" strokeWidth="2" />
    <rect x="118" y="477" width="164" height="68" fill="none" stroke="white" strokeWidth="2" />
  </svg>
);

const CourtLinesH = () => (
  <svg viewBox="0 0 400 280" xmlns="http://www.w3.org/2000/svg" className="absolute inset-0 w-full h-full opacity-[0.13]">
    <rect x="28" y="18" width="344" height="244" fill="none" stroke="white" strokeWidth="3" />
    <line x1="200" y1="18" x2="200" y2="262" stroke="white" strokeWidth="2" />
    <circle cx="200" cy="140" r="48" fill="none" stroke="white" strokeWidth="2" />
    <rect x="28" y="80" width="72" height="120" fill="none" stroke="white" strokeWidth="2" />
    <rect x="300" y="80" width="72" height="120" fill="none" stroke="white" strokeWidth="2" />
  </svg>
);


const Home = () => {
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState("");
  const [activeChip, setActiveChip] = useState("All");
  const [hottest, setHottest] = useState([]);
  const [featured, setFeatured] = useState([]);
  const [nearYou, setNearYou] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [nearLoading, setNearLoading] = useState(true);
  const [locationSource, setLocationSource] = useState(null);

  const locationChips = ["All", "Lamachaur", "Bagar", "New road", "Ranipauwa"];

  /* ── Fetch near_you data with given coords ──────────────── */
  const fetchNearYou = async (lat, lng) => {
    try {
      const { data: res } = await api.get(`/futsal/explore/homepage/?lat=${lat}&lng=${lng}`);
      if (res.success && res.data.near_you) {
        setNearYou(res.data.near_you);
      }
    } catch (e) { console.error("Near you fetch failed:", e); }
    finally { setNearLoading(false); }
  };

  /* ── Load homepage data immediately (no location wait) ─── */
  useEffect(() => {
    (async () => {
      try {
        const { data: res } = await api.get("/futsal/explore/homepage/");
        if (res.success) {
          setHottest(res.data.hottest || []);
          setFeatured(res.data.featured || []);
          setStats(res.data.stats || null);
        }
      } catch (e) { console.error("Homepage load failed:", e); }
      finally { setLoading(false); }
    })();
  }, []);

  /* ── Then fetch location + near_you in background ──────── */
  useEffect(() => {
    (async () => {
      const loc = await getUserLocation();
      if (loc) {
        setLocationSource(loc.source);
        fetchNearYou(loc.lat, loc.lng);
      } else {
        setNearLoading(false);
      }
    })();
  }, []);

  /* ── Handle "Allow precise location" button click ──────── */
  const handleAllowGPS = async () => {
    const gps = await requestGPS();
    if (gps) {
      setLocationSource('gps');
      setNearLoading(true);
      fetchNearYou(gps.lat, gps.lng);
    }
  };

  /* ── Search → navigate to /courts?q=... ────────────────── */
  const doSearch = useCallback((q) => {
    const term = (q || "").trim();
    if (term) navigate(`/courts?q=${encodeURIComponent(term)}`);
    else navigate("/courts");
  }, [navigate]);

  const handleSearchClick = () => doSearch(searchQuery);
  const handleSearchKey = (e) => { if (e.key === "Enter") doSearch(searchQuery); };

  const handleChipClick = (chip) => {
    setActiveChip(chip);
    if (chip === "All") { /* do nothing */ }
    else doSearch(chip);
  };

  const fmtPrice = (p) => p ? `Rs. ${parseFloat(p).toLocaleString()} / hr` : "";

  /* ── Stat format helpers ───────────────────────────────── */
  const fmtStat = (n) => {
    if (!n) return "0";
    if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, "")}K+`;
    return `${n}`;
  };

  const HotCard = ({ court, rank, bg }) => (
    <div
      onClick={() => navigate(`/court/${court.id}`)}
      className="group relative overflow-hidden rounded-3xl cursor-pointer transition-all duration-500 hover:-translate-y-4 hover:shadow-2xl hover:shadow-green-900/25"
      style={{ minHeight: "380px" }}
    >
      <div className={`absolute inset-0 bg-gradient-to-br ${bg} transform transition-transform duration-500 group-hover:scale-110`}>
        <CourtLinesV />
      </div>
      {court.main_image_url && (
        <img src={court.main_image_url} alt={court.name} className="absolute inset-0 w-full h-full object-cover transition-opacity duration-500" />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-black/5" />
      <div className="absolute left-4 top-4 rounded-full bg-red-600 px-3 py-1.5 text-xs font-bold uppercase tracking-wide text-white shadow-lg z-10">
        #{rank} Hot
      </div>
      <div className="absolute bottom-0 left-0 right-0 p-6 z-10 transform transition-transform duration-500 group-hover:-translate-y-1">
        <p className="mb-1 text-lg font-bold leading-snug text-white">{court.name}</p>
        <div className="mb-4 flex items-center gap-1.5 text-xs text-white/55">
          <PinIcon className="stroke-white/40" />{court.location || "—"}
        </div>
        <div className="mb-3 flex items-center gap-1">
          <Stars rating={parseFloat(court.avg_rating) || 0} size={16} />
          <span className="text-sm font-bold text-white ml-1">{parseFloat(court.avg_rating).toFixed(1)}</span>
          <span className="text-xs text-white/45 ml-0.5">({court.total_reviews})</span>
        </div>
        {court.price_per_hour && (
          <span className="inline-block rounded-full border border-green-400/35 bg-green-500/20 px-4 py-1.5 text-sm font-bold text-green-300">
            {fmtPrice(court.price_per_hour)}
          </span>
        )}
      </div>
    </div>
  );

  return (
    <Layout fullWidth>
      <div className="w-full">

        {/* ═══ HERO ═══════════════════════════════════════════ */}
        <section className="relative w-full overflow-hidden bg-gradient-to-br from-green-500 via-green-600 to-green-700 pt-24 pb-52 sm:pb-36">
          <div className="pointer-events-none absolute -top-20 -right-24 h-[500px] w-[500px] rounded-full bg-white/10 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 -left-20 h-[420px] w-[420px] rounded-full bg-indigo-600/20 blur-3xl" />

          <div className="relative z-10 mx-auto w-full max-w-4xl px-8 text-center">
            <div className="mb-7 inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/15 px-5 py-2 text-xs tracking-wide text-white/90">
              <span className="h-1.5 w-1.5 rounded-full bg-white" />Nepal's #1 futsal booking platform
            </div>
            <h1 className="mb-5 text-5xl font-extrabold leading-tight tracking-tight text-white drop-shadow-lg md:text-7xl">
              Find your court.<br />
              <span className="bg-gradient-to-r from-green-100 to-white bg-clip-text text-transparent">Play today.</span>
            </h1>
            <p className="mx-auto mb-10 max-w-xl text-lg leading-relaxed text-white/70 md:text-xl">
              Instant bookings at verified futsal courts across Pokhara.
            </p>

            {/* Search */}
            <div className="mx-auto mb-6 flex flex-col sm:flex-row w-full max-w-2xl items-center gap-3 rounded-2xl bg-white/97 px-4 sm:px-6 py-2.5 shadow-2xl shadow-black/20">
              <div className="flex items-center gap-3 w-full">
                <SearchIcon className="h-5 w-5 flex-shrink-0 stroke-gray-400" />
                <input type="text" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} onKeyDown={handleSearchKey}
                  placeholder="Search by court name or location..." className="flex-1 bg-transparent py-3 text-gray-800 outline-none placeholder:text-gray-500" />
              </div>
              <button onClick={handleSearchClick}
                className="w-full sm:w-auto flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-green-600 to-green-700 border border-white/30 px-6 py-3 text-sm font-bold text-white shadow-md transition-all hover:from-indigo-600 hover:to-indigo-600">
                <SearchIcon className="h-4 w-4 stroke-white" />Search courts
              </button>
            </div>

            {/* Location chips */}
            <div className="flex flex-wrap justify-center gap-2.5">
              {locationChips.map((chip) => (
                <button key={chip} onClick={() => handleChipClick(chip)}
                  className={`rounded-full border px-5 py-2 text-sm font-medium transition-all ${activeChip === chip
                    ? "border-white bg-white text-green-700"
                    : "border-white/25 bg-white/15 text-white/85 hover:border-white hover:bg-white hover:text-green-700"}`}>
                  {chip}
                </button>
              ))}
            </div>
          </div>

          {/* Dynamic stats strip */}
          <div className="absolute bottom-0 left-0 right-0 z-10 grid grid-cols-2 sm:flex sm:justify-center border-t border-white/10 bg-black/10">
            {[
              { n: stats ? fmtStat(stats.total_courts) : "—", l: "Courts" },
              { n: stats ? fmtStat(stats.total_customers) : "—", l: "Players" },
              { n: stats ? fmtStat(stats.total_bookings) : "—", l: "Bookings" },
              { n: stats ? `${stats.avg_rating}★` : "—", l: "Avg rating" },
            ].map((s, i, arr) => (
              <div key={s.l} className={`px-6 sm:px-16 py-4 sm:py-5 text-center ${i < arr.length - 1 ? "sm:border-r sm:border-white/10" : ""} ${i % 2 === 0 ? "border-r border-white/10 sm:border-r" : ""} ${i < 2 ? "border-b border-white/10 sm:border-b-0" : ""}`}>
                <div className="text-lg sm:text-2xl font-extrabold tracking-tight text-white">{s.n}</div>
                <div className="mt-0.5 text-[10px] sm:text-[11px] uppercase tracking-widest text-white/50">{s.l}</div>
              </div>
            ))}
          </div>
        </section>

        {/* ═══ WAVE from Hero ══════════════════════════════════ */}
        <div className="w-full overflow-hidden bg-gradient-to-br from-green-500 via-green-600 to-green-700 -mb-px">
          <svg viewBox="0 0 1440 80" className="w-full block" preserveAspectRatio="none"><path d="M0,0 C360,80 1080,80 1440,0 L1440,80 L0,80 Z" fill="#D9FCE5" /></svg>
        </div>

        {/* ═══ NEAR YOU (first section — loads async) ═══════════ */}
        {(nearYou.length > 0 || nearLoading) && (
          <section className="w-full bg-gradient-to-b from-[#D9FCE5] via-[#E4F7EC] to-[#E9F5EE] px-8 pt-16 pb-4">
            <div className="mx-auto w-full max-w-screen-xl">
              <div className="mb-8 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <PinIcon className="w-5 h-5 stroke-green-600" />
                  <h2 className="text-3xl font-extrabold tracking-tight bg-gradient-to-r from-green-600 to-green-800 bg-clip-text text-transparent">Near you</h2>
                </div>
                {locationSource !== 'gps' && !nearLoading && window.isSecureContext && (
                  <button onClick={handleAllowGPS}
                    className="flex items-center gap-1.5 rounded-full bg-white border border-green-200 px-4 py-2 text-xs font-semibold text-green-700 shadow-sm hover:shadow-md hover:border-green-400 transition-all">
                    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" className="w-4 h-4"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z" /><circle cx="12" cy="9" r="2.5" /></svg>
                    Allow precise location
                  </button>
                )}
              </div>
              {locationSource === 'ip' && nearYou.length > 0 && window.isSecureContext && (
                <p className="text-xs text-gray-500 mb-6 flex items-center gap-1.5">
                  <svg viewBox="0 0 20 20" fill="currentColor" className="w-3.5 h-3.5 text-amber-500 flex-shrink-0"><path fillRule="evenodd" d="M8.485 2.495c.673-1.167 2.357-1.167 3.03 0l6.28 10.875c.673 1.167-.17 2.625-1.516 2.625H3.72c-1.347 0-2.189-1.458-1.515-2.625L8.485 2.495zM10 5a.75.75 0 01.75.75v3.5a.75.75 0 01-1.5 0v-3.5A.75.75 0 0110 5zm0 9a1 1 0 100-2 1 1 0 000 2z" clipRule="evenodd" /></svg>
                  Based on approximate location. Click "Allow precise location" for better accuracy.
                </p>
              )}
              {nearLoading ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                  {[1,2,3,4].map(i => <Skeleton key={i} className="h-[320px]" />)}
                </div>
              ) : nearYou.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                  {nearYou.map((court, i) => (
                    <div
                      key={court.id}
                      onClick={() => navigate(`/court/${court.id}`)}
                      className="group relative overflow-hidden rounded-3xl cursor-pointer transition-all duration-500 hover:-translate-y-3 hover:shadow-2xl hover:shadow-green-900/20"
                      style={{ minHeight: "320px" }}
                    >
                      <div className={`absolute inset-0 bg-gradient-to-br ${GRADIENTS[i % GRADIENTS.length]} transform transition-transform duration-500 group-hover:scale-110`}>
                        <CourtLinesV />
                      </div>
                      {court.main_image_url && (
                        <img src={court.main_image_url} alt={court.name} className="absolute inset-0 w-full h-full object-cover transition-opacity duration-500" />
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-black/5" />

                      {/* Distance badge */}
                      <div className="absolute left-3 top-3 rounded-full bg-white/95 backdrop-blur-sm px-3 py-1.5 text-xs font-bold text-green-700 shadow-lg z-10 flex items-center gap-1">
                        <PinIcon className="w-3 h-3 stroke-green-600" />
                        {court.distance_km < 1 ? `${(court.distance_km * 1000).toFixed(0)}m` : `${court.distance_km} km`}
                      </div>

                      <div className="absolute bottom-0 left-0 right-0 p-5 z-10">
                        <p className="mb-1 text-lg font-bold leading-snug text-white">{court.name}</p>
                        <div className="mb-3 flex items-center gap-1.5 text-xs text-white/55">
                          <PinIcon className="stroke-white/40" />{court.location || "—"}
                        </div>
                        <div className="flex items-center gap-1">
                          <Stars rating={parseFloat(court.avg_rating) || 0} size={14} />
                          <span className="text-sm font-bold text-white ml-1">{parseFloat(court.avg_rating).toFixed(1)}</span>
                        </div>
                        {court.price_per_hour && (
                          <div className="mt-2">
                            <span className="inline-block rounded-full border border-green-400/35 bg-green-500/20 px-3.5 py-1 text-xs font-bold text-green-300">
                              {fmtPrice(court.price_per_hour)}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          </section>
        )}

        {/* ═══ HOTTEST COURTS ═══════════════════════════════════ */}
        <section className="w-full bg-gradient-to-b from-[#D9FCE5] via-[#E4F7EC] to-[#E9F5EE] px-8 pt-16 pb-0">
          <div className="mx-auto w-full max-w-screen-xl">
            <div className="mb-8"><h2 className="text-4xl font-extrabold tracking-tight bg-gradient-to-r from-green-600 to-green-800 bg-clip-text text-transparent">Hottest courts</h2></div>
            {loading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">{[1,2,3,4].map(i => <Skeleton key={i} className="h-[380px]" />)}</div>
            ) : hottest.length === 0 ? (
              <div className="text-center py-16 text-gray-400"><p className="text-lg">No courts available yet.</p></div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                {hottest.map((court, i) => <HotCard key={court.id} court={court} rank={i + 1} bg={GRADIENTS[i % GRADIENTS.length]} />)}
              </div>
            )}
          </div>
        </section>

        {/* ═══ WAVE → FEATURED ════════════════════════════════ */}
        <div className="w-full bg-gradient-to-b from-[#D9FCE5] via-[#E4F7EC] to-[#E9F5EE] -mb-px pt-16">
          <svg viewBox="0 0 1440 60" className="w-full block" preserveAspectRatio="none"><path d="M0,60 C480,0 960,0 1440,60 L1440,60 L0,60 Z" fill="#D9FCE5" /></svg>
        </div>
        <section className="w-full bg-gradient-to-b from-[#D9FCE5] via-[#E4F7EC] to-[#ECF5EF] px-8 pb-28 pt-8">
          <div className="mx-auto w-full max-w-screen-xl">
            <div className="mb-8 flex items-end justify-between">
              <h2 className="text-4xl font-extrabold tracking-tight bg-gradient-to-r from-green-600 to-green-800 bg-clip-text text-transparent">Featured courts</h2>
              <button onClick={() => navigate("/courts")} className="border-b border-green-300 pb-0.5 text-sm font-semibold text-green-600 transition hover:text-green-800">View all →</button>
            </div>

            {loading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6"><Skeleton className="h-[560px] md:row-span-2" /><Skeleton className="h-[260px]" /><Skeleton className="h-[260px]" /></div>
            ) : featured.length === 0 ? (
              <div className="text-center py-16 text-gray-400"><p className="text-lg">No featured courts yet.</p></div>
            ) : (
              <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                {/* BIG CARD */}
                {featured[0] && (
                  <div onClick={() => navigate(`/court/${featured[0].id}`)} className="group relative overflow-hidden rounded-3xl shadow-xl cursor-pointer md:row-span-2 min-h-[560px] transition-all duration-500 hover:scale-[1.02] hover:shadow-2xl hover:shadow-green-900/20">
                    <div className={`absolute inset-0 bg-gradient-to-br ${GRADIENTS[0]} transform transition-transform duration-500 group-hover:scale-105`}><CourtLinesBig /></div>
                    {featured[0].main_image_url && <img src={featured[0].main_image_url} alt={featured[0].name} className="absolute inset-0 w-full h-full object-cover transition-opacity" />}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-black/5" />
                    <div className="absolute bottom-0 left-0 right-0 p-8 z-10">
                      <h3 className="mb-2 text-4xl font-extrabold leading-tight tracking-tight text-white">{featured[0].name}</h3>
                      <div className="mb-5 flex items-center gap-1.5 text-sm text-white/55"><PinIcon className="stroke-white/40" />{featured[0].location || "—"}</div>
                      <div className="flex flex-wrap items-center justify-between gap-4">
                        <div className="flex items-center gap-1">
                          <Stars rating={parseFloat(featured[0].avg_rating) || 0} size={20} />
                          <span className="text-lg font-extrabold text-white ml-1.5">{parseFloat(featured[0].avg_rating).toFixed(1)}</span>
                          <span className="text-sm text-white/40 ml-1">({featured[0].total_reviews} reviews)</span>
                        </div>
                        <button className="rounded-xl bg-white px-6 py-3 text-sm font-bold text-green-700 shadow-md transition-all hover:bg-gradient-to-r hover:from-indigo-600 hover:to-indigo-600 hover:text-white">Book now</button>
                      </div>
                      {featured[0].price_per_hour && <div className="mt-4"><span className="rounded-full border border-green-400/35 bg-green-500/20 px-3.5 py-1.5 text-xs font-bold text-green-300">{fmtPrice(featured[0].price_per_hour)}</span></div>}
                    </div>
                  </div>
                )}

                {/* SMALL CARDS */}
                {featured.slice(1, 3).map((court, idx) => (
                  <div key={court.id} onClick={() => navigate(`/court/${court.id}`)} className="group relative overflow-hidden rounded-3xl shadow-xl cursor-pointer min-h-[260px] transition-all duration-500 hover:scale-[1.03] hover:shadow-2xl">
                    <div className={`absolute inset-0 bg-gradient-to-br ${GRADIENTS[(idx + 1) % GRADIENTS.length]} transform transition-transform duration-500 group-hover:scale-110`}><CourtLinesH /></div>
                    {court.main_image_url && <img src={court.main_image_url} alt={court.name} className="absolute inset-0 w-full h-full object-cover transition-opacity" />}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-black/5" />
                    <div className="absolute bottom-0 left-0 right-0 p-6 z-10">
                      <p className="mb-1 text-xl font-bold text-white">{court.name}</p>
                      <div className="mb-4 flex items-center gap-1.5 text-xs text-white/50"><PinIcon className="stroke-white/40" />{court.location || "—"}</div>
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-1">
                          <Stars rating={parseFloat(court.avg_rating) || 0} size={13} />
                          <span className="text-sm font-bold text-white ml-1">{parseFloat(court.avg_rating).toFixed(1)}</span>
                          <span className="text-xs text-white/40 ml-0.5">({court.total_reviews})</span>
                        </div>
                        <button className="rounded-lg bg-white/90 px-4 py-2 text-xs font-bold text-green-700 shadow transition hover:bg-white">Book now</button>
                      </div>
                      {court.price_per_hour && <div className="mt-3"><span className="rounded-full border border-green-400/30 bg-green-500/20 px-4 py-1.5 text-sm font-bold text-green-300">{fmtPrice(court.price_per_hour)}</span></div>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

      </div>
    </Layout>
  );
}

export default Home;