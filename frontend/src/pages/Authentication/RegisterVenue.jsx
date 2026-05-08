import React from 'react'
import { Link } from 'react-router-dom'
import logo from "../../assets/logo.jpeg";
import futsal4 from "../../assets/futsal4.png";
import Layout from '../components/Layout';

const RegisterVenue = () => {
  return (
    <Layout>
      <div className="min-h-screen flex items-center justify-center">
        <div className="relative w-full max-w-5xl">

        {/* MAIN CARD */}
        <div className="grid md:grid-cols-2 bg-white rounded-3xl shadow-2xl overflow-hidden">

          {/* LEFT DESIGN PANEL */}
          <div
            className="hidden md:flex flex-col justify-between p-10 text-white relative bg-cover bg-center"
            style={{ backgroundImage: `url(${futsal4})` }}
          >
            
            {/* CONTENT */}
            <div className="relative z-10 flex flex-col justify-between h-full">

              {/* LOGO */}
              <div className="flex items-center gap-4">
                <div className="h-20 w-20 bg-white rounded-2xl p-3 shadow-xl">
                  <img
                    src={logo}
                    alt="Book My Futsal Logo"
                    className="h-full w-full object-contain"
                  />
                </div>
                <span className="text-2xl font-extrabold tracking-wide">
                  BookMyFutsal
                </span>
              </div>

              {/* HERO TEXT */}
              <div className="space-y-4">
                <h2 className="text-4xl font-extrabold leading-tight">
                  Be In the Spotlight.<br /> Register Your Venue Today.
                </h2>
                <p className="text-green-100 text-lg leading-relaxed">
                  Join our community of futsal enthusiasts and get your venue on the map. With BookMyFutsal, players can easily discover and book your courts, while you enjoy increased visibility and hassle-free management.
                </p>
              </div>

              {/* FOOTER */}
              <div className="text-sm text-green-200">
                &copy; 2024 BookMyFutsal. All rights reserved.
              </div>

            </div>
          </div>

          {/* RIGHT FORM PANEL */}
          <div className="relative p-8 sm:p-14 bg-gradient-to-br from-white via-green-50 to-green-100 min-h-[650px] overflow-y-auto">

            {/* MOBILE LOGO */}
            <div className="md:hidden flex items-center gap-4 mb-8">
              <div className="h-20 w-20 bg-white rounded-2xl p-3 shadow-xl">
                <img
                  src={logo}
                  alt="Book My Futsal Logo"
                  className="h-full w-full object-contain"
                />
              </div>
              <span className="text-2xl font-extrabold text-gray-800">
                BookMyFutsal
              </span>
            </div>

            {/* FORM HEADER */}
            <div className="mb-8">
              <h1 className="text-4xl font-extrabold bg-gradient-to-r from-green-600 to-green-800 bg-clip-text text-transparent tracking-tight">
                Register Your Venue
              </h1>
              <p className="mt-3 text-gray-600 text-sm max-w-sm">
                Fill in your details and get your futsal court listed for players to discover and book.
              </p>
            </div>

            <form className="space-y-7 max-w-md">

              {/* FULL NAME */}
              <div className="relative">
                <input
                  id="fullName"
                  type="text"
                  placeholder=" "
                  required
                  className="peer w-full rounded-xl bg-white/80 px-4 py-3 border border-green-300 focus:outline-none focus:ring-2 focus:ring-green-500"
                />
                <label
                  htmlFor="fullName"
                  className="absolute left-4 top-3 text-gray-500 text-sm bg-white px-1 transition-all peer-focus:-top-2 peer-focus:text-green-600 peer-[:not(:placeholder-shown)]:-top-2 peer-[:not(:placeholder-shown)]:text-green-600"
                >
                  Full Name <span className="text-red-400">*</span>
                </label>
              </div>

              {/* PHONE NUMBER */}
              <div className="relative">
                <input
                  id="phone"
                  type="tel"
                  placeholder=" "
                  required
                  className="peer w-full rounded-xl bg-white/80 px-4 py-3 border border-green-300 focus:outline-none focus:ring-2 focus:ring-green-500"
                />
                <label
                  htmlFor="phone"
                  className="absolute left-4 top-3 text-gray-500 text-sm bg-white px-1 transition-all peer-focus:-top-2 peer-focus:text-green-600 peer-[:not(:placeholder-shown)]:-top-2 peer-[:not(:placeholder-shown)]:text-green-600"
                >
                  Phone Number <span className="text-red-400">*</span>
                </label>
              </div>

              {/* ADDRESS */}
              <div className="relative">
                <input
                  id="address"
                  type="text"
                  placeholder=" "
                  required
                  className="peer w-full rounded-xl bg-white/80 px-4 py-3 border border-green-300 focus:outline-none focus:ring-2 focus:ring-green-500"
                />
                <label
                  htmlFor="address"
                  className="absolute left-4 top-3 text-gray-500 text-sm bg-white px-1 transition-all peer-focus:-top-2 peer-focus:text-green-600 peer-[:not(:placeholder-shown)]:-top-2 peer-[:not(:placeholder-shown)]:text-green-600"
                >
                  Venue Address <span className="text-red-400">*</span>
                </label>
              </div>

              {/* EMAIL */}
              <div className="relative">
                <input
                  id="contactEmail"
                  type="email"
                  placeholder=" "
                  required
                  className="peer w-full rounded-xl bg-white/80 px-4 py-3 border border-green-300 focus:outline-none focus:ring-2 focus:ring-green-500"
                />
                <label
                  htmlFor="contactEmail"
                  className="absolute left-4 top-3 text-gray-500 text-sm bg-white px-1 transition-all peer-focus:-top-2 peer-focus:text-green-600 peer-[:not(:placeholder-shown)]:-top-2 peer-[:not(:placeholder-shown)]:text-green-600"
                >
                  Contact Email <span className="text-red-400">*</span>
                </label>
              </div>

              {/* MESSAGE */}
              <div className="relative">
                <textarea
                  id="message"
                  placeholder=" "
                  rows={4}
                  className="peer w-full rounded-xl bg-white/80 px-4 py-3 border border-green-300 focus:outline-none focus:ring-2 focus:ring-green-500 resize-none"
                />
                <label
                  htmlFor="message"
                  className="absolute left-4 top-3 text-gray-500 text-sm bg-white px-1 transition-all peer-focus:-top-2 peer-focus:text-green-600 peer-[:not(:placeholder-shown)]:-top-2 peer-[:not(:placeholder-shown)]:text-green-600"
                >
                  Message <span className="text-gray-400 text-xs">(optional)</span>
                </label>
              </div>

              {/* SUBMIT */}
              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-gradient-to-r from-green-600 to-green-700 text-white text-lg font-bold shadow-lg hover:shadow-2xl hover:scale-[1.02] transition-all"
              >
                Register Venue
              </button>

            </form>
          </div>

        </div>
      </div>
    </div>
    </Layout>
  )
}

export default RegisterVenue