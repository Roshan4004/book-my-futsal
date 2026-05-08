/**
 * ProtectedRoute.jsx
 * ------------------
 * Wraps routes that require authentication.
 * If no access token is found, redirects to /login.
 * Optionally restricts by role: pass allowedRoles={['owner']} to lock a route.
 */

import React from 'react';
import { Navigate } from 'react-router-dom';
import { isAuthenticated, getUser } from '../store/authStore';

const ProtectedRoute = ({ children, allowedRoles = null }) => {
  if (!isAuthenticated()) {
    return <Navigate to="/login" replace />;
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
