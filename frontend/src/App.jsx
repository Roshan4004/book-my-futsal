import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import './App.css';

// Auth provider (proactive token refresh)
import { AuthProvider } from './providers/AuthProvider';

// Auth pages
import Login from './pages/Authentication/Login';
import Register from './pages/Authentication/Register';
import RegisterVenue from './pages/Authentication/RegisterVenue';
import VerifyEmail from './pages/Authentication/VerifyEmail';

// Public layout pages
import Navbar from './pages/components/Navbar';
import Home from './pages/components/Home';
import Courts from './pages/components/Courts';
import FutsalDetail from './pages/components/FutsalDetail';
import AboutUs from './pages/components/AboutUs';
import Footer from './pages/components/Footer';
import Contact from './pages/components/Contact';
import Profile from './pages/Profile/Profile';

// Protected pages
import OwnerDashboard from './pages/Owner/Dashboard';
import OwnerBookings from './pages/Owner/Bookings';
import OwnerReviews from './pages/Owner/Reviews';
import OwnerVenueProfile from './pages/Owner/OwnerVenueProfile';
import OwnerClosures from './pages/Owner/OwnerClosures';
import FutsalOnboarding from './pages/Owner/FutsalOnboarding';
import Onboarding from './pages/Onboarding/Onboarding';
import CustomerBookings from './pages/Customer/Bookings';
import CustomerBookingDetail from './pages/Customer/BookingDetail';

// Route guard
import ProtectedRoute from './components/ProtectedRoute';

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          {/* ── Public routes ─────────────────────────────── */}
          <Route path="/login"               element={<Login />} />
          <Route path="/register"            element={<Register />} />
          <Route path="/register-venue"      element={<RegisterVenue />} />
          <Route path="/verify-email"        element={<VerifyEmail />} />

          {/* ── Customer routes (role: user) ──────────────── */}
          <Route
            path="/home"
            element={
              <ProtectedRoute allowedRoles={['user']}>
                <Home />
              </ProtectedRoute>
            }
          />
          <Route
            path="/courts"
            element={
              <ProtectedRoute allowedRoles={['user']}>
                <Courts />
              </ProtectedRoute>
            }
          />
          <Route
            path="/court/:futsalId"
            element={
              <ProtectedRoute allowedRoles={['user']}>
                <FutsalDetail />
              </ProtectedRoute>
            }
          />
          <Route
            path="/bookings"
            element={
              <ProtectedRoute allowedRoles={['user']}>
                <CustomerBookings />
              </ProtectedRoute>
            }
          />
          <Route
            path="/bookings/:bookingId"
            element={
              <ProtectedRoute allowedRoles={['user']}>
                <CustomerBookingDetail />
              </ProtectedRoute>
            }
          />

          {/* ── Owner routes (role: owner) ────────────────── */}
          <Route
            path="/owner/dashboard"
            element={
              <ProtectedRoute allowedRoles={['owner']}>
                <OwnerDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/owner/bookings"
            element={
              <ProtectedRoute allowedRoles={['owner']}>
                <OwnerBookings />
              </ProtectedRoute>
            }
          />
          <Route
            path="/owner/reviews"
            element={
              <ProtectedRoute allowedRoles={['owner']}>
                <OwnerReviews />
              </ProtectedRoute>
            }
          />
          <Route
            path="/owner/venue"
            element={
              <ProtectedRoute allowedRoles={['owner']}>
                <OwnerVenueProfile />
              </ProtectedRoute>
            }
          />
          <Route
            path="/owner/venue/closures"
            element={
              <ProtectedRoute allowedRoles={['owner']}>
                <OwnerClosures />
              </ProtectedRoute>
            }
          />

          {/* ── Futsal Onboarding (owner-only) ───────────── */}
          <Route
            path="/futsal/onboarding"
            element={
              <ProtectedRoute allowedRoles={['owner']}>
                <FutsalOnboarding />
              </ProtectedRoute>
            }
          />

          {/* ── Onboarding (any authenticated user) ──────── */}
          <Route
            path="/onboarding"
            element={
              <ProtectedRoute>
                <Onboarding />
              </ProtectedRoute>
            }
          />

          {/* ── Profile (any authenticated user) ──────────── */}
          <Route
            path="/profile"
            element={
              <ProtectedRoute allowedRoles={['user', 'owner']}>
                <Profile />
              </ProtectedRoute>
            }
          />

          {/* ── Public info pages ─────────────────────────── */}
          <Route path="/about"   element={<AboutUs />} />
          <Route path="/contact" element={<Contact />} />
          <Route path="/navbar"  element={<Navbar />} />
          <Route path="/footer"  element={<Footer />} />

          {/* ── Default redirect ──────────────────────────── */}
          <Route path="/"  element={<Navigate to="/home" replace />} />
          <Route path="/*" element={<Navigate to="/login" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
