import React, { useState, useEffect, useRef } from 'react';
import { Link, useLocation } from "react-router-dom";
import { IoMenuOutline, IoCloseOutline, IoPersonCircleOutline } from 'react-icons/io5';
import logo from '../../assets/logo.jpeg';
import { useAuth } from '../../hooks/useAuth';
import { getUser } from '../../store/authStore';
import NotificationPanel from './NotificationPanel';


const Navbar = () => {
  const { logout } = useAuth();
  const user = getUser();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const sidebarRef = useRef(null);

  const menu_array = ["Home", "Courts", "Bookings", "About", "Contact"];

  // Role-aware path: "Bookings" → /owner/bookings for owners, /bookings for users
  const getPath = (item) => {
    if (item === 'Bookings' && user?.role === 'owner') return '/owner/bookings';
    return `/${item.toLowerCase()}`;
  };

  // Close sidebar on route change
  useEffect(() => {
    setSidebarOpen(false);
  }, [location.pathname]);

  // Close sidebar on click outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (sidebarRef.current && !sidebarRef.current.contains(e.target)) {
        setSidebarOpen(false);
      }
    };
    if (sidebarOpen) document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [sidebarOpen]);

  /** Profile avatar or fallback icon */
  const ProfileButton = () => (
    <Link
      to="/profile"
      className="flex-shrink-0 rounded-full transition hover:ring-2 hover:ring-green-400 hover:ring-offset-2"
      aria-label="Profile"
    >
      {user?.profile_photo_url ? (
        <img
          src={user.profile_photo_url}
          alt="Profile"
          className="h-9 w-9 rounded-full object-cover border-2 border-green-200"
        />
      ) : (
        <IoPersonCircleOutline className="h-9 w-9 text-gray-500 hover:text-green-700 transition" />
      )}
    </Link>
  );

  return (
    <>
      <nav className="fixed top-0 left-0 right-0 z-50 bg-white/80 backdrop-blur-xl border-b border-green-200 shadow-sm">
        {/* CENTERING CONTAINER */}
        <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8">
          <div className="flex h-16 items-center justify-between">

            {/* LEFT: LOGO */}
            <Link to="/home" className="flex items-center gap-2 sm:gap-3">
              <div className="h-10 w-10 bg-white rounded-xl p-1.5 shadow-md flex-shrink-0">
                <img
                  src={logo}
                  alt="BookMyFutsal"
                  className="h-full w-full object-contain"
                />
              </div>
              {/* Full name on sm+, "BMF" on xs */}
              <span className="text-xl font-extrabold bg-gradient-to-r from-green-600 to-green-800 bg-clip-text text-transparent">
                <span className="hidden sm:inline">BookMyFutsal</span>
                <span className="sm:hidden">BMF</span>
              </span>
            </Link>

            {/* CENTER: LINKS (desktop only) */}
            <div className="hidden md:flex items-center gap-8">
              {menu_array.map((item) => {
                const path = getPath(item);
                return (
                <Link
                  key={item}
                  to={path}
                  className={`font-medium transition ${
                    location.pathname === path
                      ? 'text-green-700 font-semibold'
                      : 'text-gray-700 hover:text-green-700'
                  }`}
                >
                  {item}
                </Link>
              );})}
            </div>

            {/* RIGHT: ACTIONS */}
            <div className="flex items-center gap-2 sm:gap-3">
              {user?.role !== 'owner' && (
                <Link
                  to="/register-venue"
                  className="hidden lg:inline-block px-4 py-2 rounded-xl text-green-700 font-semibold hover:bg-green-50 transition"
                >
                  List Your Venue
                </Link>
              )}

              {/* Notification Bell */}
              <NotificationPanel />

              {/* Profile */}
              <ProfileButton />

              {/* Logout (desktop) */}
              <button
                onClick={logout}
                className="hidden md:inline-block px-4 py-2 rounded-xl bg-gradient-to-r from-green-600 to-green-700 text-white font-semibold shadow-md hover:shadow-lg transition-colors duration-200 hover:from-indigo-600 hover:to-indigo-600"
              >
                Logout
              </button>

              {/* Hamburger (mobile) */}
              <button
                onClick={() => setSidebarOpen(true)}
                className="md:hidden p-2 rounded-xl text-gray-600 hover:text-green-700 hover:bg-green-50 transition"
                aria-label="Open menu"
              >
                <IoMenuOutline className="h-6 w-6" />
              </button>
            </div>
          </div>
        </div>
      </nav>

      {/* ── Mobile Sidebar Overlay ─────────────────────────────── */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-[9990] bg-black/30 backdrop-blur-sm md:hidden" />
      )}

      {/* ── Mobile Sidebar ─────────────────────────────────────── */}
      <div
        ref={sidebarRef}
        className={`
          fixed top-0 right-0 z-[9991] h-full w-72 bg-white shadow-2xl
          transform transition-transform duration-300 ease-in-out md:hidden
          ${sidebarOpen ? 'translate-x-0' : 'translate-x-full'}
        `}
      >
        {/* Sidebar Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-green-100">
          <span className="text-lg font-extrabold bg-gradient-to-r from-green-600 to-green-800 bg-clip-text text-transparent">
            Menu
          </span>
          <button
            onClick={() => setSidebarOpen(false)}
            className="p-2 rounded-xl text-gray-500 hover:text-gray-700 hover:bg-gray-100 transition"
            aria-label="Close menu"
          >
            <IoCloseOutline className="h-6 w-6" />
          </button>
        </div>

        {/* Sidebar Links */}
        <div className="flex flex-col py-4">
          {menu_array.map((item) => {
            const path = getPath(item);
            return (
            <Link
              key={item}
              to={path}
              className={`px-6 py-3 text-base font-medium transition ${
                location.pathname === path
                  ? 'text-green-700 bg-green-50 border-r-4 border-green-600 font-semibold'
                  : 'text-gray-700 hover:text-green-700 hover:bg-green-50'
              }`}
            >
              {item}
            </Link>
          );})}

          {user?.role !== 'owner' && (
            <Link
              to="/register-venue"
              className={`px-6 py-3 text-base font-medium transition ${
                location.pathname === '/register-venue'
                  ? 'text-green-700 bg-green-50 border-r-4 border-green-600 font-semibold'
                  : 'text-gray-700 hover:text-green-700 hover:bg-green-50'
              }`}
            >
              List Your Venue
            </Link>
          )}

          <Link
            to="/profile"
            className={`px-6 py-3 text-base font-medium transition ${
              location.pathname === '/profile'
                ? 'text-green-700 bg-green-50 border-r-4 border-green-600 font-semibold'
                : 'text-gray-700 hover:text-green-700 hover:bg-green-50'
            }`}
          >
            Profile
          </Link>
        </div>

        {/* Sidebar Footer */}
        <div className="absolute bottom-0 left-0 right-0 p-5 border-t border-green-100">
          <button
            onClick={() => { setSidebarOpen(false); logout(); }}
            className="w-full py-3 rounded-xl bg-gradient-to-r from-green-600 to-green-700 text-white font-semibold shadow-md hover:shadow-lg transition"
          >
            Logout
          </button>
        </div>
      </div>
    </>
  );
}

export default Navbar;