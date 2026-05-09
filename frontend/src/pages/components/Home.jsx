import React, { useState } from "react";
import Layout from "./Layout";

const Home = () => {
  const [activeChip, setActiveChip] = useState("All");

  const locationChips = ["All", "Lamachaur", "Bagar", "New road", "Ranipauwa"];

  const trendingCourts = [
    { name: "Central Futsal Arena", location: "Thamel, Kathmandu", rating: 4.9, reviews: 312, price: "Rs. 1,200 / hr", rank: 1, bg: "from-[#14532d] via-[#16a34a] to-[#22c55e]" },
    { name: "Patan Sports Hub", location: "Patan, Lalitpur", rating: 4.7, reviews: 198, price: "Rs. 1,000 / hr", rank: 2, bg: "from-[#1e1b4b] via-[#3730a3] to-[#6366f1]" },
    { name: "Baneshwor Futsal", location: "Baneshwor, KTM", rating: 4.6, reviews: 145, price: "Rs. 1,100 / hr", rank: 3, bg: "from-[#14532d] via-[#15803d] to-[#4f46e5]" },
    { name: "Bhaktapur Grounds", location: "Bhaktapur", rating: 4.5, reviews: 89, price: "Rs. 900 / hr", rank: 4, bg: "from-[#166534] via-[#16a34a] to-[#818cf8]" },
  ];

  const featuredMain = {
    name: "Kathmandu Central Arena",
    location: "New Baneshwor, Kathmandu",
    rating: 4.9,
    reviews: 312,
    tags: ["Grass turf", "Floodlit", "Changing rooms"],
    price: "Rs. 1,200 / hr",
  };

  const featuredSide = [
    { name: "Patan Indoor Arena", location: "Mangal Bazar, Lalitpur", rating: 4.7, reviews: 178, price: "Rs. 1,400 / hr", bg: "from-[#1e1b4b] via-[#4338ca] to-[#6366f1]" },
    { name: "Koteshwor Sports Center", location: "Koteshwor, Kathmandu", rating: 4.5, reviews: 204, price: "Rs. 1,050 / hr", bg: "from-[#14532d] via-[#15803d] to-[#4f46e5]" },
  ];

  return (
    <Layout>
      <div className="w-full">

        {/* ═══════════════════════════════════════════
            HERO SECTION
            full-bleed, no max-width constraint
        ═══════════════════════════════════════════ */}
        <section className="relative w-full overflow-hidden bg-gradient-to-br from-green-500 via-green-600 to-green-700 pt-24 pb-52 sm:pb-36">

          {/* Decorative glow blobs */}
          <div className="pointer-events-none absolute -top-20 -right-24 h-[500px] w-[500px] rounded-full bg-white/10 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 -left-20 h-[420px] w-[420px] rounded-full bg-indigo-600/20 blur-3xl" />

          {/* Hero text content — centered */}
          <div className="relative z-10 mx-auto w-full max-w-4xl px-8 text-center">

            <div className="mb-7 inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/15 px-5 py-2 text-xs tracking-wide text-white/90">
              <span className="h-1.5 w-1.5 rounded-full bg-white" />
              Nepal's #1 futsal booking platform
            </div>

            <h1 className="mb-5 text-5xl font-extrabold leading-tight tracking-tight text-white drop-shadow-lg md:text-7xl">
              Find your court.
              <br />
              <span className="bg-gradient-to-r from-green-100 to-white bg-clip-text text-transparent">
                Play today.
              </span>
            </h1>

            <p className="mx-auto mb-10 max-w-xl text-lg leading-relaxed text-white/70 md:text-xl">
              Instant bookings at 200+ verified futsal courts across Kathmandu, Lalitpur &amp; Bhaktapur.
            </p>

            {/* Search bar */}
            <div className="mx-auto mb-6 flex flex-col sm:flex-row w-full max-w-2xl items-center gap-3 rounded-2xl bg-white/97 px-4 sm:px-6 py-2.5 shadow-2xl shadow-black/20">
              <div className="flex items-center gap-3 w-full">
                <svg viewBox="0 0 20 20" fill="none" strokeWidth="2.5" strokeLinecap="round" className="h-5 w-5 flex-shrink-0 stroke-gray-400">
                  <circle cx="9" cy="9" r="6" /><path d="M15 15l3 3" />
                </svg>
                <input
                  type="text"
                  placeholder="Search by court name or location..."
                  className="flex-1 bg-transparent py-3 text-white text-gray-900 outline-none placeholder:text-gray-500"
                />
              </div>
              <button className="w-full sm:w-auto flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-green-600 to-green-700 border border-white/30 px-6 py-3 text-sm font-bold text-white shadow-md transition-all hover:from-indigo-600 hover:to-indigo-600">
                <svg viewBox="0 0 20 20" fill="none" strokeWidth="2.5" strokeLinecap="round" className="h-4 w-4 stroke-white">
                  <circle cx="9" cy="9" r="6" /><path d="M15 15l3 3" />
                </svg>
                Search courts
              </button>
            </div>

            {/* Location chips */}
            <div className="flex flex-wrap justify-center gap-2.5">
              {locationChips.map((chip) => (
                <button
                  key={chip}
                  onClick={() => setActiveChip(chip)}
                  className={`rounded-full border px-5 py-2 text-sm font-medium transition-all ${activeChip === chip
                    ? "border-white bg-white text-green-700"
                    : "border-white/25 bg-white/15 text-white/85 hover:border-white hover:bg-white hover:text-green-700"
                    }`}
                >
                  {chip}
                </button>
              ))}
            </div>
          </div>

          {/* Stats strip — pinned to bottom of hero */}
          <div className="absolute bottom-0 left-0 right-0 z-10 grid grid-cols-2 sm:flex sm:justify-center border-t border-white/10 bg-black/10">
            {[
              { n: "200+", l: "Courts" },
              { n: "5K+", l: "Players" },
              { n: "12K+", l: "Bookings" },
              { n: "4.9★", l: "Avg rating" },
            ].map((s, i, arr) => (
              <div key={s.l} className={`px-6 sm:px-16 py-4 sm:py-5 text-center ${i < arr.length - 1 ? "sm:border-r sm:border-white/10" : ""} ${i % 2 === 0 ? "border-r border-white/10 sm:border-r" : ""} ${i < 2 ? "border-b border-white/10 sm:border-b-0" : ""}`}>
                <div className="text-lg sm:text-2xl font-extrabold tracking-tight text-white">{s.n}</div>
                <div className="mt-0.5 text-[10px] sm:text-[11px] uppercase tracking-widest text-white/50">{s.l}</div>
              </div>
            ))}
          </div>
        </section>

        {/* SMOOTH WAVE TRANSITION: hero → trending */}
        <div className="w-full overflow-hidden bg-gradient-to-br from-green-500 via-green-600 to-green-700 -mb-px">
          <svg viewBox="0 0 1440 80" className="w-full block" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M0,0 C360,80 1080,80 1440,0 L1440,80 L0,80 Z" fill="#f0fdf4" />
          </svg>
        </div>

        {/* ═══════════════════════════════════════════
            TRENDING COURTS
        ═══════════════════════════════════════════ */}
        <section className="w-full bg-gradient-to-br from-green-50 via-indigo-50 to-green-100 px-8 pt-16 pb-0">

          <div className="mx-auto w-full max-w-screen-xl">
            <div className="mb-8 flex items-end justify-between">
              <div>

                <h2 className="text-4xl font-extrabold tracking-tight bg-gradient-to-r from-green-600 to-green-800 bg-clip-text text-transparent">
                  Hottest courts
                </h2>
              </div>

            </div>

            {/* Trending cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 lg:grid-cols-4">
              {trendingCourts.map((court) => (
                <div
                  key={court.name}
                  className="group relative overflow-hidden rounded-3xl cursor-pointer transition-all duration-500 hover:-translate-y-4 hover:shadow-2xl hover:shadow-green-900/25"
                  style={{ minHeight: "380px" }}
                >
                  {/* Gradient background + court lines */}
                  <div className={`absolute inset-0 bg-gradient-to-br ${court.bg} transform transition-transform duration-500 group-hover:scale-110`}>
                    <svg viewBox="0 0 200 280" xmlns="http://www.w3.org/2000/svg" className="absolute inset-0 w-full h-full opacity-[0.15]">
                      <rect x="18" y="28" width="164" height="224" fill="none" stroke="white" strokeWidth="2.5" />
                      <line x1="18" y1="140" x2="182" y2="140" stroke="white" strokeWidth="1.5" />
                      <circle cx="100" cy="140" r="30" fill="none" stroke="white" strokeWidth="1.5" />
                      <rect x="58" y="28" width="84" height="32" fill="none" stroke="white" strokeWidth="1.5" />
                      <rect x="58" y="220" width="84" height="32" fill="none" stroke="white" strokeWidth="1.5" />
                    </svg>
                  </div>

                  {/* Dark overlay */}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent" />

                  {/* Hot badge */}
                  <div className="absolute left-4 top-4 rounded-full bg-red-600 px-3 py-1.5 text-xs font-bold uppercase tracking-wide text-white shadow-lg">
                    #{court.rank} Hot
                  </div>

                  {/* Card body — spacious */}
                  <div className="absolute bottom-0 left-0 right-0 p-6 transform transition-transform duration-500 group-hover:-translate-y-1">
                    <p className="mb-1 text-lg font-bold leading-snug text-white">{court.name}</p>
                    <div className="mb-4 flex items-center gap-1.5 text-xs text-white/55">
                      <svg viewBox="0 0 24 24" fill="none" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="w-3 h-3 flex-shrink-0 stroke-white/40">
                        <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z" />
                        <circle cx="12" cy="9" r="2.5" />
                      </svg>
                      {court.location}
                    </div>

                    {/* Stars row */}
                    <div className="mb-3 flex items-center gap-1">
                      {[...Array(5)].map((_, i) => (
                        <svg key={i} viewBox="0 0 20 20" fill="#facc15" className={`w-4 h-4 flex-shrink-0 ${i >= Math.floor(court.rating) ? "opacity-25" : ""}`}>
                          <path d="M10 1l2.39 4.84L18 6.73l-4 3.9.94 5.5L10 13.77l-4.94 2.36.94-5.5L2 6.73l5.61-.89z" />
                        </svg>
                      ))}
                      <span className="text-sm font-bold text-white ml-1">{court.rating}</span>
                      <span className="text-xs text-white/45 ml-0.5">({court.reviews})</span>
                    </div>

                    {/* Price pill */}
                    <span className="inline-block rounded-full border border-green-400/35 bg-green-500/20 px-4 py-1.5 text-sm font-bold text-green-300">
                      {court.price}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* SMOOTH WAVE TRANSITION: trending → featured */}
        <div className="w-full bg-gradient-to-br from-green-50 via-indigo-50 to-green-100 -mb-px pt-16">
          <svg viewBox="0 0 1440 60" className="w-full block" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M0,60 C480,0 960,0 1440,60 L1440,60 L0,60 Z" fill="#ecfdf5" />
          </svg>
        </div>

        {/* ═══════════════════════════════════════════
            FEATURED COURTS
        ═══════════════════════════════════════════ */}
        <section className="w-full bg-[#ecfdf5] px-8 pb-28 pt-8">

          <div className="mx-auto w-full max-w-screen-xl">
            <div className="mb-8 flex items-end justify-between">
              <div>
                <h2 className="text-4xl font-extrabold tracking-tight bg-gradient-to-r from-green-600 to-green-800 bg-clip-text text-transparent">
                  Featured courts
                </h2>
              </div>
              <a href="#" className="border-b border-green-300 pb-0.5 text-sm font-semibold text-green-600 transition hover:text-green-800">
                View all →
              </a>
            </div>

            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">

              {/* BIG CARD */}
              <div className="group relative overflow-hidden rounded-3xl shadow-xl cursor-pointer md:row-span-2 min-h-[560px] transition-all duration-500 hover:scale-[1.02] hover:shadow-2xl hover:shadow-green-900/20">
                <div className="absolute inset-0 bg-gradient-to-br from-[#14532d] via-[#16a34a] to-[#22c55e] transform transition-transform duration-500 group-hover:scale-105">
                  <svg viewBox="0 0 400 600" xmlns="http://www.w3.org/2000/svg" className="absolute inset-0 w-full h-full opacity-[0.13]">
                    <rect x="38" y="55" width="324" height="490" fill="none" stroke="white" strokeWidth="3" />
                    <line x1="38" y1="300" x2="362" y2="300" stroke="white" strokeWidth="2" />
                    <circle cx="200" cy="300" r="58" fill="none" stroke="white" strokeWidth="2" />
                    <rect x="118" y="55" width="164" height="68" fill="none" stroke="white" strokeWidth="2" />
                    <rect x="118" y="477" width="164" height="68" fill="none" stroke="white" strokeWidth="2" />
                  </svg>
                </div>
                <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/10 to-transparent" />

                <div className="absolute left-5 top-5 rounded-full border border-white/25 bg-white/15 px-4 py-1.5 text-xs font-semibold text-white backdrop-blur-sm">
                  Editor's pick
                </div>

                <div className="absolute bottom-0 left-0 right-0 p-8">
                  <h3 className="mb-2 text-4xl font-extrabold leading-tight tracking-tight text-white">
                    {featuredMain.name}
                  </h3>
                  <div className="mb-5 flex items-center gap-1.5 text-sm text-white/55">
                    <svg viewBox="0 0 24 24" fill="none" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="w-3 h-3 flex-shrink-0 stroke-white/40">
                      <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z" />
                      <circle cx="12" cy="9" r="2.5" />
                    </svg>
                    {featuredMain.location}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-1">
                      {[...Array(5)].map((_, i) => (
                        <svg key={i} viewBox="0 0 20 20" fill="#facc15" className={`w-5 h-5 flex-shrink-0 ${i >= Math.floor(featuredMain.rating) ? "opacity-25" : ""}`}>
                          <path d="M10 1l2.39 4.84L18 6.73l-4 3.9.94 5.5L10 13.77l-4.94 2.36.94-5.5L2 6.73l5.61-.89z" />
                        </svg>
                      ))}
                      <span className="text-lg font-extrabold text-white ml-1.5">{featuredMain.rating}</span>
                      <span className="text-sm text-white/40 ml-1">({featuredMain.reviews} reviews)</span>
                    </div>
                    <button className="rounded-xl bg-white px-6 py-3 text-sm font-bold text-green-700 shadow-md transition-all hover:bg-gradient-to-r hover:from-indigo-600 hover:to-indigo-600 hover:text-white">
                      Book now
                    </button>
                  </div>

                  <div className="mt-4 flex flex-wrap gap-2">
                    {featuredMain.tags.map((t) => (
                      <span key={t} className="rounded-full border border-white/15 bg-white/10 px-3.5 py-1.5 text-xs text-white/75">
                        {t}
                      </span>
                    ))}
                    <span className="rounded-full border border-green-400/35 bg-green-500/20 px-3.5 py-1.5 text-xs font-bold text-green-300">
                      {featuredMain.price}
                    </span>
                  </div>
                </div>
              </div>

              {/* SMALL CARDS */}
              {featuredSide.map((court) => (
                <div
                  key={court.name}
                  className="group relative overflow-hidden rounded-3xl shadow-xl cursor-pointer min-h-[260px] transition-all duration-500 hover:scale-[1.03] hover:shadow-2xl"
                >
                  <div className={`absolute inset-0 bg-gradient-to-br ${court.bg} transform transition-transform duration-500 group-hover:scale-110`}>
                    <svg viewBox="0 0 400 280" xmlns="http://www.w3.org/2000/svg" className="absolute inset-0 w-full h-full opacity-[0.13]">
                      <rect x="28" y="18" width="344" height="244" fill="none" stroke="white" strokeWidth="3" />
                      <line x1="200" y1="18" x2="200" y2="262" stroke="white" strokeWidth="2" />
                      <circle cx="200" cy="140" r="48" fill="none" stroke="white" strokeWidth="2" />
                      <rect x="28" y="80" width="72" height="120" fill="none" stroke="white" strokeWidth="2" />
                      <rect x="300" y="80" width="72" height="120" fill="none" stroke="white" strokeWidth="2" />
                    </svg>
                  </div>
                  <div className="absolute inset-0 bg-gradient-to-t from-black/88 via-black/10 to-transparent" />

                  <div className="absolute bottom-0 left-0 right-0 p-6">
                    <p className="mb-1 text-xl font-bold text-white">{court.name}</p>
                    <div className="mb-4 flex items-center gap-1.5 text-xs text-white/50">
                      <svg viewBox="0 0 24 24" fill="none" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="w-3 h-3 flex-shrink-0 stroke-white/40">
                        <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z" />
                        <circle cx="12" cy="9" r="2.5" />
                      </svg>
                      {court.location}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-1">
                        {[...Array(5)].map((_, i) => (
                          <svg key={i} viewBox="0 0 20 20" fill="#facc15" className={`w-[13px] h-[13px] flex-shrink-0 ${i >= Math.floor(court.rating) ? "opacity-25" : ""}`}>
                            <path d="M10 1l2.39 4.84L18 6.73l-4 3.9.94 5.5L10 13.77l-4.94 2.36.94-5.5L2 6.73l5.61-.89z" />
                          </svg>
                        ))}
                        <span className="text-sm font-bold text-white ml-1">{court.rating}</span>
                        <span className="text-xs text-white/40 ml-0.5">({court.reviews})</span>
                      </div>
                      <span className="rounded-full border border-green-400/30 bg-green-500/20 px-4 py-1.5 text-sm font-bold text-green-300">
                        {court.price}
                      </span>
                    </div>
                  </div>
                </div>
              ))}

            </div>
          </div>
        </section>

      </div>
    </Layout>
  );
}

export default Home;