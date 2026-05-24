import React from "react";
import { EnvelopeIcon, PhoneIcon } from "@heroicons/react/24/outline";
import { FaFacebookF, FaInstagram, FaTwitter } from "react-icons/fa";
import Layout from "./Layout";


const Contact = () => {
  return (
    <Layout>
    <div className="pt-7 bg-[#D9FCE5] min-h-[calc(100vh-4rem)] flex flex-col items-center px-4 pb-10">
      
      {/* MAIN CARD */}
      <div className="w-full max-w-6xl bg-white rounded-3xl shadow-[0_25px_60px_-15px_rgba(0,0,0,0.25)] p-12 md:p-20 space-y-12">

        {/* HEADER */}
        <div className="text-center">
          <h1 className="text-5xl font-extrabold bg-gradient-to-r from-green-600 to-green-800 bg-clip-text text-transparent tracking-tight">
            Contact Us
          </h1>
          <p className="mt-4 text-gray-600 text-base md:text-lg max-w-xl mx-auto">
            Have questions, suggestions, or need help? Reach out to us through any of the following channels.
          </p>
        </div>

        {/* CONTACT GRID */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-16 text-gray-700">

          {/* EMAIL */}
          <div className="space-y-4 text-center flex flex-col items-center">
            <h3 className="text-xl font-semibold text-gray-800">Email</h3>

            <div className="flex items-center justify-center gap-4">
              <EnvelopeIcon className="h-5 w-5 text-green-600" />
              <span className="text-base md:text-lg">
                support@bookmyfutsal.com
              </span>
            </div>

            <div className="flex items-center justify-center gap-4">
              <EnvelopeIcon className="h-5 w-5 text-green-600" />
              <span className="text-base md:text-lg">
                info@bookmyfutsal.com
              </span>
            </div>
          </div>

          {/* PHONE */}
          <div className="space-y-4 text-center flex flex-col items-center">
            <h3 className="text-xl font-semibold text-gray-800">Phone</h3>

            <div className="flex items-center justify-center gap-4">
              <PhoneIcon className="h-5 w-5 text-green-600" />
              <span className="text-base md:text-lg">
                +977 9801234567
              </span>
            </div>

            <div className="flex items-center justify-center gap-4">
              <PhoneIcon className="h-5 w-5 text-green-600" />
              <span className="text-base md:text-lg">
                +977 9807654321
              </span>
            </div>
          </div>

          {/* SOCIAL MEDIA */}
          <div className="space-y-4 text-center flex flex-col items-center">
            <h3 className="text-xl font-semibold text-gray-800">Social Media</h3>

            <div className="flex items-center justify-center gap-4">
              <FaFacebookF className="h-5 w-5 text-green-600" />
              <span className="text-base md:text-lg">
                Facebook: @BookMyFutsal
              </span>
            </div>

            <div className="flex items-center justify-center gap-4">
              <FaInstagram className="h-5 w-5 text-green-600" />
              <span className="text-base md:text-lg">
                Instagram: @BookMyFutsal
              </span>
            </div>

            <div className="flex items-center justify-center gap-4">
              <FaTwitter className="h-5 w-5 text-green-600" />
              <span className="text-base md:text-lg">
                Twitter: @BookMyFutsal
              </span>
            </div>
          </div>

          {/* OFFICE ADDRESS */}
          <div className="space-y-4 text-center flex flex-col items-center">
            <h3 className="text-xl font-semibold text-gray-800">Office Address</h3>

            <div className="text-base md:text-lg leading-relaxed">
              <p>123 Futsal Street, Kathmandu, Nepal</p>
              <p>Near Central Stadium, Office 5B</p>
            </div>
          </div>

        </div>

        {/* FOOTER NOTE */}
        <div className="text-center text-base md:text-lg text-gray-600">
          ⚽ We are here to help. Our team responds within 24 hours.
        </div>

      </div>
      </div>
    </Layout>
  );
};

export default Contact;
