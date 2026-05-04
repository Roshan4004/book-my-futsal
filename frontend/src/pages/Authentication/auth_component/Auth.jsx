import React from "react";
import { Link } from "react-router-dom";
import logo from "../../../assets/logo.jpeg";

const Auth = ({ type = "Register" }) => {
  return (
    <div className="min-h-screen flex items-center justify-center ">
      <div className="relative w-full max-w-5xl">
        {/* MAIN CARD */}
        <div className="grid md:grid-cols-2 bg-white rounded-3xl shadow-2xl overflow-hidden">
          
          {/* LEFT DESIGN PANEL */}
          <div className="hidden md:flex flex-col justify-between bg-gradient-to-br from-green-500 via-green-600 to-green-700 p-10 text-white">
            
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
                Play More.<br /> Plan Less.
              </h2>
              <p className="text-green-100 text-lg leading-relaxed">
                Book futsal courts instantly, manage your games, and never miss your play time again.
              </p>
            </div>

            {/* FOOTER DECOR */}
            <div className="text-sm text-green-200">
              ⚽⚽⚽ Built for players. Designed for speed.
            </div>
          </div>

          {/* RIGHT FORM PANEL */}
          <div
            className="relative p-8 sm:p-14 bg-gradient-to-br from-white via-green-50 to-green-100 min-h-[650px]"
          >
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
            <div className="mb-10">
              <h1 className="text-4xl font-extrabold bg-gradient-to-r from-green-600 to-green-800 bg-clip-text text-transparent tracking-tight">
                {type === "LOGIN" ? "Welcome Back" : "Create Account"}
              </h1>
              <p className="mt-3 text-gray-600 text-sm max-w-sm">
                {type === "LOGIN"
                  ? "Log in and get straight back to booking your next game."
                  : "Join the community and start booking futsal courts today."}
              </p>
            </div>

            <form className="space-y-7 max-w-md">
              {type === "REGISTER" && (
                <div className="space-y-8">
                  
                  {/* PROFILE IMAGE UPLOAD */}
                  <div className="flex justify-center">
                    <input
                      type="file"
                      accept="image/*"
                      id="profileImage"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files[0];
                        if (file) {
                          const preview = URL.createObjectURL(file);
                          document.getElementById("profilePreview").src = preview;
                        }
                      }}
                    />
                    <label
                      htmlFor="profileImage"
                      className="h-40 w-40 rounded-full border-2 border-dashed border-green-400 flex flex-col items-center justify-center bg-white/70 text-green-700 text-sm font-medium cursor-pointer hover:bg-green-100 transition-all"
                    >
                      <img
                        id="profilePreview"
                        alt=""
                        className="h-full w-full object-cover rounded-full hidden"
                        onLoad={(e) => e.target.classList.remove("hidden")}
                      />
                      Upload Photo
                    </label>
                  </div>

                  {/* USERNAME */}
                  <div className="relative">
                    <input
                      id="username"
                      type="text"
                      placeholder=" "
                      className="peer w-full rounded-xl bg-white/80 px-4 py-3 border border-green-300 focus:outline-none focus:ring-2 focus:ring-green-500"
                    />
                    <label
                      htmlFor="username"
                      className="absolute left-4 top-3 text-gray-500 text-sm bg-white px-1 transition-all peer-focus:-top-2 peer-focus:text-green-600 peer-[:not(:placeholder-shown)]:-top-2 peer-[:not(:placeholder-shown)]:text-green-600"
                    >
                      Username
                    </label>
                  </div>

                  {/* CONTACT */}
                  <div className="relative">
                    <input
                      id="contact"
                      type="text"
                      placeholder=" "
                      className="peer w-full rounded-xl bg-white/80 px-4 py-3 border border-green-300 focus:outline-none focus:ring-2 focus:ring-green-500"
                    />
                    <label
                      htmlFor="contact"
                      className="absolute left-4 top-3 text-gray-500 text-sm bg-white px-1 transition-all peer-focus:-top-2 peer-focus:text-green-600 peer-[:not(:placeholder-shown)]:-top-2 peer-[:not(:placeholder-shown)]:text-green-600"
                    >
                      Contact
                    </label>
                  </div>
                </div>
              )}

              {/* EMAIL */}
              <div className="relative">
                <input
                  id="email"
                  type="email"
                  placeholder=" "
                  className="peer w-full rounded-xl bg-white/80 px-4 py-3 border border-green-300 focus:outline-none focus:ring-2 focus:ring-green-500"
                />
                <label
                  htmlFor="email"
                  className="absolute left-4 top-3 text-gray-500 text-sm bg-white px-1 transition-all peer-focus:-top-2 peer-focus:text-green-600 peer-[:not(:placeholder-shown)]:-top-2 peer-[:not(:placeholder-shown)]:text-green-600"
                >
                  Email Address
                </label>
              </div>

              {/* PASSWORD */}
              <div className="relative">
                <input
                  id="password"
                  type="password"
                  placeholder=" "
                  className="peer w-full rounded-xl bg-white/80 px-4 py-3 border border-green-300 focus:outline-none focus:ring-2 focus:ring-green-500"
                />
                <label
                  htmlFor="password"
                  className="absolute left-4 top-3 text-gray-500 text-sm bg-white px-1 transition-all peer-focus:-top-2 peer-focus:text-green-600 peer-[:not(:placeholder-shown)]:-top-2 peer-[:not(:placeholder-shown)]:text-green-600"
                >
                  Password
                </label>
              </div>

              {/* SUBMIT */}
              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-gradient-to-r from-green-600 to-green-700 text-white text-lg font-bold shadow-lg hover:shadow-2xl hover:scale-[1.02] transition-all"
              >
                {type === "LOGIN" ? "Login" : "Register"}
              </button>

              {type === "LOGIN" ? (
                <p className="text-center text-sm text-gray-600">
                  Don't have an account?
                  <Link to="/register" className="text-green-700 font-semibold hover:underline">
                    {" "}Register
                  </Link>
                </p>
              ) : (
                <p className="text-center text-sm text-gray-600">
                  Already have an account?
                  <Link to="/login" className="text-green-700 font-semibold hover:underline">
                    {" "}Login
                  </Link>
                </p>
              )}
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Auth;

