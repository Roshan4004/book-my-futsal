import React from 'react';
import { Link } from "react-router-dom";
import logo from '../../assets/logo.jpeg';
import { useAuth } from '../../hooks/useAuth';
import { getUser } from '../../store/authStore';
import NotificationPanel from './NotificationPanel';


const Navbar = () => {
  const { logout } = useAuth();
  const user = getUser();
  const menu_array = ["Home", "Courts", "About", "Contact"];

  return (

   <nav className="fixed top-0 left-0 right-0 z-50 bg-white/80 backdrop-blur-xl border-b border-green-200 shadow-sm">
      {/* CENTERING CONTAINER */}
      <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between">

          {/* LEFT: LOGO */}
          <Link to="/home" className="flex items-center gap-3">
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

          {/* CENTER: LINKS */}
          <div className="hidden md:flex items-center gap-8">
            {menu_array.map((item) => (
              <Link
                key={item}
                to={`/${item.toLowerCase()}`}
                className="text-gray-700 font-medium hover:text-green-700 transition"
              >
                {item}
              </Link>
            ))}
          </div>

          {/* RIGHT: ACTIONS */}
          <div className="flex items-center gap-2 sm:gap-4">
            {user?.role !== 'owner' && (
              <Link
                to="/register-venue"
                className="hidden sm:inline-block px-4 py-2 rounded-xl text-green-700 font-semibold hover:bg-green-50 transition"
              >
                List Your Venue
              </Link>
            )}

            {/* Notification Bell */}
            <NotificationPanel />

            <button
              onClick={logout}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-green-600 to-green-700 text-white font-semibold shadow-md hover:shadow-lg transition-colors duration-200 hover:from-indigo-600 hover:to-indigo-600"
            >
              Logout
            </button>

            {/* MOBILE MENU ICON */}
            {/* <button className="md:hidden p-2 rounded-xl border border-green-300 text-green-700 hover:bg-green-50 transition">
              <svg
                className="h-6 w-6"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                viewBox="0 0 24 24"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button> */}
          </div>
        </div>
      </div>
    </nav>
  );
}

export default Navbar;