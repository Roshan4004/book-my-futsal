import React from 'react'
import Layout from './Layout';
import logo from '../../assets/logo.jpeg'
import samit from '../../assets/samit.png'
import samyog from '../../assets/samyog.png'
import roshan from '../../assets/roshan.png'
import binay from '../../assets/binay.png'
import futsal1 from '../../assets/futsal1.png'
import futsal2 from '../../assets/futsal2.png'
import futsal3 from '../../assets/futsal3.png'

const AboutUs = () => {



  return (
    <Layout>
      <div className="bg-gradient-to-br from-green-50 via-indigo-50 to-green-100 pt-24">

        {/* HERO SECTION */}
        {/* HERO SECTION */}
        <section className="max-w-7xl mx-auto px-6 mb-24">
          <div className="grid md:grid-cols-2 gap-12 items-center">

            {/* TEXT */}
            <div className="text-center md:text-left order-2 md:order-1">
              <h1 className="text-4xl md:text-6xl font-extrabold leading-tight bg-gradient-to-r from-green-600 via-indigo-600 to-green-800 bg-clip-text text-transparent">
                About BookMyFutsal
              </h1>
              <p className="mt-6 text-gray-700 text-lg md:text-xl leading-relaxed max-w-2xl mx-auto md:mx-0">
                BookMyFutsal is a next-generation futsal booking platform designed
                to remove friction between players and courts.
                We blend sports, technology, and simplicity.
              </p>
            </div>

            {/* IMAGE */}
            <div className="w-full h-[28rem] md:h-[32rem] order-1 md:order-2">
              <img
                src={futsal3}
                alt="Futsal Match"
                className="rounded-3xl shadow-2xl shadow-green-900/20 object-cover w-full h-full transform transition duration-500 hover:scale-[1.02]"
              />
            </div>

          </div>
        </section>


        {/* MISSION / VISION WITH IMAGES */}
        <section className="max-w-7xl mx-auto px-6 grid md:grid-cols-2 gap-10 mb-32">

          {/* MISSION */}
          <div className="group relative rounded-3xl overflow-hidden shadow-xl h-96 cursor-pointer">
            <img
              src={futsal1}
              alt="Futsal Playing"
              className="w-full h-full object-cover transform transition duration-500 group-hover:scale-110"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/50 to-transparent flex flex-col justify-end p-10 text-left">
              <h3 className="text-3xl font-bold text-white mb-4 transform transition duration-500 group-hover:-translate-y-2">Our Mission</h3>
              <p className="text-gray-200 text-lg leading-relaxed transform transition duration-500 group-hover:-translate-y-2 opacity-90 group-hover:opacity-100">
                To simplify futsal bookings using intuitive design and reliable
                technology so players can focus on the game.
              </p>
            </div>
          </div>

          {/* VISION */}
          <div className="group relative rounded-3xl overflow-hidden shadow-xl h-96 cursor-pointer">
            <img
              src={futsal2}
              alt="Futsal Court"
              className="w-full h-full object-cover transform transition duration-500 group-hover:scale-110"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/50 to-transparent flex flex-col justify-end p-10 text-left">
              <h3 className="text-3xl font-bold text-white mb-4 transform transition duration-500 group-hover:-translate-y-2">Our Vision</h3>
              <p className="text-gray-200 text-lg leading-relaxed transform transition duration-500 group-hover:-translate-y-2 opacity-90 group-hover:opacity-100">
                To digitally connect futsal communities and modernize
                sports infrastructure across regions.
              </p>
            </div>
          </div>

        </section>








        {/* FOUNDER MESSAGE ROWS */}
        <section className="relative bg-gradient-to-br from-white via-green-50 to-indigo-50 py-32">
          <div className="max-w-7xl mx-auto px-6 flex flex-col items-center gap-24">

            {/* SECTION HEADER */}
            <div className=" text-center">
              <h2 className="text-4xl font-extrabold bg-gradient-to-r from-indigo-700 to-green-300 bg-clip-text text-transparent">
                A Message from the Founders
              </h2>
              <p className="mt-4 text-gray-600 text-lg max-w-2xl mx-auto">
                Why we built BookMyFutsal and what it means to us.
              </p>
            </div>

            {/* FOUNDER MESSAGE GRID */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-10 w-full max-w-6xl mx-auto">
              {[
                {
                  img: binay,
                  name: "Binay Niroula",
                  title: "Co-Founder",
                  message:
                    "BookMyFutsal started with a simple, shared frustration: finding a pitch to play on shouldn’t be harder than the game itself. As lifelong players, we’ve all dealt with endless phone calls, double bookings, and group chats that go nowhere."
                },
                {
                  img: samyog,
                  name: "Samyog Adhikari",
                  title: "Co-Founder",
                  message:
                    "We built this platform to give the game back to the players. Every feature—from real-time booking to seamless team management—is designed to respect your time and remove friction that keeps you off the court."
                },
                {
                  img: samit,
                  name: "Samit Poudel",
                  title: "Co-Founder",
                  message:
                    "This platform is more than just a booking tool; it is our commitment to modernizing how futsal is played, organized, and enjoyed—whether you're a weekend warrior or a competitive pro."
                },
                {
                  img: roshan,
                  name: "Roshan Gautam",
                  title: "Co-Founder",
                  message:
                    "At the end of the day, we are fans first. We know the thrill of a last-minute winner and the bond that only a post-match huddle creates. That passion is poured into every line of code."
                }
              ].map((founder, idx) => (
                <div
                  key={idx}
                  className="bg-white rounded-3xl shadow-xl overflow-hidden flex flex-col hover:shadow-2xl transition duration-300 transform hover:-translate-y-1"
                >
                  {/* IMAGE */}
                  <div className="relative h-96 w-full overflow-hidden">
                    <img
                      src={founder.img}
                      alt={founder.name}
                      className="w-full h-full object-cover object-top"
                    />
                    <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/80 to-transparent p-6">
                      <p className="font-bold text-white text-xl">{founder.name}</p>
                      <p className="text-sm text-green-200">{founder.title}</p>
                    </div>
                  </div>

                  {/* PARAGRAPH */}
                  <div className="p-8 flex-grow flex items-center bg-gray-50">
                    <p className="text-gray-700 leading-relaxed italic">
                      “{founder.message}”
                    </p>
                  </div>
                </div>
              ))}
            </div>

            {/* SIGNATURE */}
            <div className="pt-10 border-t border-green-200 w-1/2 text-center">
              <p className="font-semibold text-gray-900">Team of Founders</p>
              <p className="text-sm text-gray-500">BookMyFutsal</p>
            </div>
          </div>
        </section>


      </div>



    </Layout>

  );
}

export default AboutUs