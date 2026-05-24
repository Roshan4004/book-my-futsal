import React from "react";
import { Link } from "react-router-dom";
import logo from "../../assets/logo.jpeg";

const Footer = () => {
    const year = new Date().getFullYear();
    const links = ["Home", "About", "Contact"];

    return (
       <footer className="bg-white/80 backdrop-blur-xl border-t border-green-200 shadow-sm">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">

                {/* MAIN GRID */}
                <div className="grid gap-12 sm:grid-cols-2 lg:grid-cols-4 items-start text-left">

                    {/* BRAND */}
                    <div className="space-y-4">
                        <Link to="/" className="flex items-center gap-3">
                            <div className="h-10 w-10 bg-white rounded-xl p-1.5 shadow-md">
                                <img
                                    src={logo}
                                    alt="BookMyFutsal"
                                    className="h-full w-full object-contain"
                                />
                            </div>
                            <span className="text-xl font-extrabold bg-gradient-to-r from-green-600 to-green-800 bg-clip-text text-transparent">
                                BookMyFutsal
                            </span>
                        </Link>

                        <p className="text-sm text-gray-600 leading-relaxed max-w-sm">
                            Play more. Plan less.
                            Book futsal courts and manage games effortlessly.
                        </p>
                    </div>

                    {/* EXPLORE */}
                    <div className="space-y-4">
                        <h4 className="text-sm font-semibold uppercase tracking-wide text-gray-800">
                            Explore
                        </h4>

                        <div className="flex flex-wrap gap-3">
                            {links.map((item) => (
                                <Link
                                    key={item}
                                    to={`/${item.toLowerCase()}`}
                                    className="px-4 py-2 rounded-full text-sm font-medium
                             bg-green-50 text-green-700 border border-green-200
                             hover:bg-green-100 hover:-translate-y-0.5
                             transition-all"
                                >
                                    {item}
                                </Link>
                            ))}
                        </div>
                    </div>

                    {/* PLATFORM (hidden on small screens) */}
                    <div className="hidden sm:block space-y-4">
                        <h4 className="text-sm font-semibold uppercase tracking-wide text-gray-800">
                            Platform
                        </h4>

                        <ul className="space-y-3 text-sm text-gray-600">
                            {[
                                "Easy court booking",
                                "Verified futsal courts",
                                "Team & match management",
                                "Secure online payments",
                            ].map((item) => (
                                <li key={item} className="flex items-start gap-3">
                                    <span className="mt-2 h-2 w-2 rounded-full bg-green-500 shrink-0" />
                                    <span>{item}</span>
                                </li>
                            ))}
                        </ul>
                    </div>

                    {/* NEWSLETTER */}
                    <div className="space-y-4">
                        <h4 className="text-sm font-semibold uppercase tracking-wide text-gray-800">
                            Stay Updated
                        </h4>

                        <p className="text-sm text-gray-600 max-w-sm">
                            Get updates on courts, tournaments, and offers.
                        </p>

                        <div className="flex gap-2 max-w-sm">
                            <input
                                type="email"
                                placeholder="Email address"
                                className="w-full rounded-xl border border-green-200 px-3 py-2 text-sm
                           focus:outline-none focus:ring-2 focus:ring-green-500"
                            />
                            <button className="rounded-xl bg-gradient-to-r from-green-600 to-green-700
                                 px-4 py-2 text-sm font-semibold text-white shadow-md
                                 hover:from-indigo-600 hover:to-indigo-600">
                                Go
                            </button>
                        </div>
                    </div>
                </div>

                {/* DIVIDER */}
                <div className="my-8 border-t border-green-200" />

                {/* BOTTOM BAR */}
                <div className="flex flex-col sm:flex-row items-start sm:items-center
                        justify-between gap-4 text-sm text-gray-600">
                    <p>© {year} BookMyFutsal. All rights reserved.</p>

                    <div className="flex gap-6">
                        <Link to="#" className="hover:text-green-700 transition">
                            Privacy
                        </Link>
                        <Link to="#" className="hover:text-green-700 transition">
                            Terms
                        </Link>
                    </div>
                </div>

            </div>
        </footer>
    );
};

export default Footer;

