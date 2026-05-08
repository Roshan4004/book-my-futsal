import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import NotificationPrompt from "../components/NotificationPrompt";

const Layout = ({ children }) => {
  return (
    <>
      <Navbar className="mb-0" />
      <NotificationPrompt />

      {/* GREEN PAGE BACKGROUND (STARTS AFTER NAVBAR, ENDS BEFORE FOOTER) */}
      <main className="bg-[#D9FCE5] min-h-[calc(100vh-4rem)] flex items-center justify-center pt-16 pb-24">
        {children}
      </main>


      <Footer />
    </>
  );
};

export default Layout;