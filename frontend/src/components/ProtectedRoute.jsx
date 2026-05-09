/**
 * ProtectedRoute.jsx
 * ------------------
 * Wraps routes that require authentication.
 * If no access token is found, redirects to /login.
 * Optionally restricts by role: pass allowedRoles={['owner']} to lock a route.
 *
 * Waits for AuthProvider's user sync (from /me) to complete before rendering,
 * ensuring that admin-initiated role changes are reflected immediately on reload.
 */

import React from 'react';
import { Navigate } from 'react-router-dom';
import { isAuthenticated, getUser } from '../store/authStore';
import { useAuthContext } from '../providers/AuthProvider';

const ProtectedRoute = ({ children, allowedRoles = null }) => {
  const { userSynced } = useAuthContext();

  if (!isAuthenticated()) {
    return <Navigate to="/login" replace />;
  }

  // Wait for /me sync to complete before making role decisions
  if (!userSynced) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="h-10 w-10 rounded-full border-4 border-green-200 border-t-green-600 animate-spin" />
      </div>
    );
  }

  if (allowedRoles) {
    const user = getUser();
    if (!user || !allowedRoles.includes(user.role)) {
      // Wrong role — send them to their own dashboard
      const fallback = user?.role === 'owner' ? '/owner/dashboard' : '/home';
      return <Navigate to={fallback} replace />;
    }
  }

  return children;
};

export default ProtectedRoute;
