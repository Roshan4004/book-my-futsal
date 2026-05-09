import React from "react";
import { useState } from "react";
import { Link } from "react-router-dom";
import logo from "../../../assets/logo.jpeg";



const Auth = ({ type, onClick, error = null, loading = false, onGoogleClick, onFacebookClick }) => {

  const [data, setData] = useState({
    username: "",
    full_name: "",
    phone_number: "",
    address: "",
    email: "",
    password: "",
    password_confirm: "",
    profileImage: null,
  });


  //this function is called whenever there is a change in any of the form fields it updates the corresponding value in the data state object using the setData function. For the profile image field it also creates a preview URL for the selected image and sets it as the source of an img element to provide instant feedback to the user about their selection.
  const handleChange = (e) => {  //e is the event object which is passed to the handleChange function and it has object feilds name and value which are the name and value of the form field which are being updated
    const { name, value } = e.target; //e.target is the form field which triggered the change event and it contains the name and value of that field we deconstract it to get the name and value seperately like e.target.name and e.target.value
    if (name === "profileImage") {
      setData({ ...data, profileImage: e.target.files[0] });
    } else {
      setData({ ...data, [name]: value }); //update the feild values like e.target.name=e.target.value like name can be something like email and value can be something like samit1200408@gmail.com
      // console.log(data);
    }
  }


  //this function is called when the form is submitted it prevents the default form submission behavior and calls the onClick function passed as a prop with the form data which can be used to perform login or registration based on the type prop.
  const handleSubmit = (e) => {
    e.preventDefault();
    onClick(data);
  }





  //below in every feild we have used onChange event handler to call the handleChange function whenever there is a change in any of the form fields . then the handleChnage function will update the value of the corresponding feild in the data state object and for profile image it will also create a preview of the selected image and set it as the source of an img element to provide instant feedback to the user about their selection.
  // and for submission On form submission we have used onSubmit event handler to call the handleSubmit function which will prevent the default form submission behavior and call the onClick function passed as a prop with the form data which can be used to perform login or registration based on the type prop.

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-8 md:py-16">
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
          <div className="relative p-8 sm:p-14 bg-gradient-to-br from-white via-green-50 to-green-100 min-h-[650px]">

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

            <form className="space-y-7 max-w-md" onSubmit={handleSubmit}>
              {type === "REGISTER" && (
                <div className="space-y-8">

                  {/* PROFILE IMAGE UPLOAD */}
                  <div className="flex justify-center">
                    <input
                      name="profileImage"
                      type="file"
                      accept="image/*"
                      id="profileImage"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files[0];
                        if (file) {
                          const preview = URL.createObjectURL(file);
                          setData((prev) => ({ ...prev, profileImage: file, _previewUrl: preview }));
                        }
                      }}
                    />
                    <label
                      htmlFor="profileImage"
                      className={`h-40 w-40 rounded-full flex flex-col items-center justify-center cursor-pointer transition-all overflow-hidden ${
                        data._previewUrl
                          ? 'border-2 border-green-400 shadow-lg'
                          : 'border-2 border-dashed border-green-400 bg-white/70 text-green-700 text-sm font-medium hover:bg-green-100'
                      }`}
                    >
                      {data._previewUrl ? (
                        <img
                          src={data._previewUrl}
                          alt="Profile preview"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <><span>Upload Photo</span><span className="text-red-400"> *</span></>
                      )}
                    </label>
                  </div>

                  {/* FULL NAME */}
                  <div className="relative">
                    <input
                      name="full_name"
                      id="full_name"
                      onChange={handleChange}
                      type="text"
                      placeholder=" "
                      className="peer w-full rounded-xl bg-white/80 px-4 py-3 border border-green-300 focus:outline-none focus:ring-2 focus:ring-green-500"
                      required
                    />
                    <label
                      htmlFor="full_name"
                      className="absolute left-4 top-3 text-gray-500 text-sm bg-white px-1 transition-all peer-focus:-top-2 peer-focus:text-green-600 peer-[:not(:placeholder-shown)]:-top-2 peer-[:not(:placeholder-shown)]:text-green-600"
                    >
                      Full Name <span className="text-red-400">*</span>
                    </label>
                  </div>

                  {/* USERNAME */}
                  <div className="relative">
                    <input
                      name="username"
                      id="username"
                      onChange={handleChange}
                      type="text"
                      placeholder=" "
                      className="peer w-full rounded-xl bg-white/80 px-4 py-3 border border-green-300 focus:outline-none focus:ring-2 focus:ring-green-500"
                      required
                    />
                    <label
                      htmlFor="username"
                      className="absolute left-4 top-3 text-gray-500 text-sm bg-white px-1 transition-all peer-focus:-top-2 peer-focus:text-green-600 peer-[:not(:placeholder-shown)]:-top-2 peer-[:not(:placeholder-shown)]:text-green-600"
                    >
                      Username <span className="text-red-400">*</span>
                    </label>
                  </div>

                  {/* PHONE NUMBER */}
                  <div className="relative">
                    <input
                      name="phone_number"
                      id="phone_number"
                      onChange={handleChange}
                      type="tel"
                      maxLength={10}
                      placeholder=" "
                      className="peer w-full rounded-xl bg-white/80 px-4 py-3 border border-green-300 focus:outline-none focus:ring-2 focus:ring-green-500"
                      required
                    />
                    <label
                      htmlFor="phone_number"
                      className="absolute left-4 top-3 text-gray-500 text-sm bg-white px-1 transition-all peer-focus:-top-2 peer-focus:text-green-600 peer-[:not(:placeholder-shown)]:-top-2 peer-[:not(:placeholder-shown)]:text-green-600"
                    >
                      Phone Number <span className="text-red-400">*</span>
                    </label>
                  </div>

                  {/* ADDRESS */}
                  <div className="relative">
                    <input
                      name="address"
                      id="address"
                      onChange={handleChange}
                      type="text"
                      placeholder=" "
                      className="peer w-full rounded-xl bg-white/80 px-4 py-3 border border-green-300 focus:outline-none focus:ring-2 focus:ring-green-500"
                      required
                    />
                    <label
                      htmlFor="address"
                      className="absolute left-4 top-3 text-gray-500 text-sm bg-white px-1 transition-all peer-focus:-top-2 peer-focus:text-green-600 peer-[:not(:placeholder-shown)]:-top-2 peer-[:not(:placeholder-shown)]:text-green-600"
                    >
                      Address <span className="text-red-400">*</span>
                    </label>
                  </div>
                </div>
              )}

              {/* EMAIL / USERNAME */}
              <div className="relative">
                <input
                  name="email"
                  onChange={handleChange}
                  id="email"
                  type={type === "LOGIN" ? "text" : "email"}
                  placeholder=" "
                  className="peer w-full rounded-xl bg-white/80 px-4 py-3 border border-green-300 focus:outline-none focus:ring-2 focus:ring-green-500"
                  required
                />
                <label
                  htmlFor="email"
                  className="absolute left-4 top-3 text-gray-500 text-sm bg-white px-1 transition-all peer-focus:-top-2 peer-focus:text-green-600 peer-[:not(:placeholder-shown)]:-top-2 peer-[:not(:placeholder-shown)]:text-green-600"
                >
                  {type === "LOGIN" ? "Email or Username" : <><span>Email Address</span><span className="text-red-400"> *</span></>}
                </label>
              </div>

              {/* PASSWORD */}
              <div className="relative">
                <input
                  name="password"
                  onChange={handleChange}
                  id="password"
                  type="password"
                  placeholder=" "
                  className="peer w-full rounded-xl bg-white/80 px-4 py-3 border border-green-300 focus:outline-none focus:ring-2 focus:ring-green-500"
                  required
                />
                <label
                  htmlFor="password"
                  className="absolute left-4 top-3 text-gray-500 text-sm bg-white px-1 transition-all peer-focus:-top-2 peer-focus:text-green-600 peer-[:not(:placeholder-shown)]:-top-2 peer-[:not(:placeholder-shown)]:text-green-600"
                >
                  Password {type === "REGISTER" && <span className="text-red-400">*</span>}
                </label>
              </div>

              {/* CONFIRM PASSWORD — REGISTER ONLY */}
              {type === "REGISTER" && (
                <div className="relative">
                  <input
                    name="password_confirm"
                    onChange={handleChange}
                    id="password_confirm"
                    type="password"
                    placeholder=" "
                    className="peer w-full rounded-xl bg-white/80 px-4 py-3 border border-green-300 focus:outline-none focus:ring-2 focus:ring-green-500"
                    required
                  />
                  <label
                    htmlFor="password_confirm"
                    className="absolute left-4 top-3 text-gray-500 text-sm bg-white px-1 transition-all peer-focus:-top-2 peer-focus:text-green-600 peer-[:not(:placeholder-shown)]:-top-2 peer-[:not(:placeholder-shown)]:text-green-600"
                  >
                    Confirm Password <span className="text-red-400">*</span>
                  </label>
                </div>
              )}

              {/* INLINE ERROR MESSAGE */}
              {error && (
                <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                  <svg className="mt-0.5 h-4 w-4 flex-shrink-0 stroke-red-500" fill="none" strokeWidth="2" viewBox="0 0 24 24">
                    <circle cx="12" cy="12" r="10" />
                    <path strokeLinecap="round" d="M12 8v4m0 4h.01" />
                  </svg>
                  <span>{error}</span>
                </div>
              )}

              {/* SUBMIT */}
              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-green-600 to-green-700 text-white text-lg font-bold shadow-lg hover:shadow-2xl hover:scale-[1.02] transition-all disabled:opacity-60 disabled:cursor-not-allowed disabled:scale-100"
              >
                {loading ? (
                  <span className="flex items-center justify-center gap-2">
                    <svg className="h-5 w-5 animate-spin" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                    </svg>
                    {type === "LOGIN" ? "Logging in…" : "Registering…"}
                  </span>
                ) : (
                  type === "LOGIN" ? "Login" : "Register"
                )}
              </button>

              {/* OAUTH BUTTONS — LOGIN ONLY */}
              {type === "LOGIN" && (
                <div className="space-y-4">
                  <div className="flex items-center gap-3">
                    <div className="flex-1 h-px bg-green-200" />
                    <span className="text-xs text-gray-400 whitespace-nowrap">or continue with</span>
                    <div className="flex-1 h-px bg-green-200" />
                  </div>

                  <div className="flex gap-3">
                    {/* Google — invisible real button overlaid on our styled one */}
                    <div className="relative flex-1">
                      {/* Our pretty button (visible underneath) */}
                      <div className="flex items-center justify-center gap-2 py-2.5 rounded-xl border border-green-300 bg-white/80 hover:bg-green-50 transition-all text-sm font-semibold text-gray-700 pointer-events-none">
                        <svg width="18" height="18" viewBox="0 0 18 18" xmlns="http://www.w3.org/2000/svg">
                          <path d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844a4.14 4.14 0 01-1.796 2.716v2.258h2.908C16.658 14.013 17.64 11.706 17.64 9.2z" fill="#4285F4" />
                          <path d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 009 18z" fill="#34A853" />
                          <path d="M3.964 10.71A5.41 5.41 0 013.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 000 9c0 1.452.348 2.827.957 4.042l3.007-2.332z" fill="#FBBC05" />
                          <path d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 00.957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58z" fill="#EA4335" />
                        </svg>
                        Google
                      </div>
                      {/* Google's real rendered button (invisible, on top, captures clicks) */}
                      <div id="google-signin-container" className="absolute inset-0 overflow-hidden opacity-0 cursor-pointer" />
                    </div>

                    {/* Facebook */}
                    <button
                      type="button"
                      onClick={onFacebookClick}
                      disabled={loading}
                      className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[#1877F2] hover:bg-[#1565d8] transition-all text-sm font-semibold text-white disabled:opacity-50"
                    >
                      <svg width="18" height="18" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                        <path d="M24 12.073C24 5.404 18.627 0 12 0S0 5.404 0 12.073C0 18.1 4.388 23.095 10.125 24v-8.437H7.078v-3.49h3.047V9.41c0-3.025 1.792-4.697 4.533-4.697 1.312 0 2.686.236 2.686.236v2.97h-1.513c-1.491 0-1.956.93-1.956 1.886v2.267h3.328l-.532 3.49h-2.796V24C19.612 23.095 24 18.1 24 12.073z" fill="white" />
                      </svg>
                      Facebook
                    </button>
                  </div>
                </div>
              )}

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