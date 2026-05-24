import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../services/api';
import { saveAuth } from '../../store/authStore';
import { useAuthContext } from '../../providers/AuthProvider';
import { validateRegisterForm } from '../../utils/validators';
import Auth from './auth_component/Auth';

const Register = () => {
  const navigate = useNavigate();
  const { startTimer } = useAuthContext();

  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  /**
   * Upload avatar in the background (fire-and-forget).
   * Uses the authenticated /upload_avatar/ endpoint since we auto-login after register.
   */
  const uploadAvatarBackground = (imageFile) => {
    const formData = new FormData();
    formData.append('avatar', imageFile);

    // Fire-and-forget — don't block the user
    api.post('/accounts/auth/upload_avatar/', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }).catch(() => {
      // Silent fail — avatar is optional, can be uploaded later
    });
  };

  /**
   * Called by <Auth> on form submit.
   * Backend fields: email, username, password, password_confirm, full_name, phone_number, address
   */
  const handleRegister = async (formData) => {
    setError(null);

    // Client-side validation first
    const validationError = validateRegisterForm(formData);
    if (validationError) {
      setError(validationError);
      return;
    }

    setLoading(true);

    try {
      const payload = {
        email: formData.email,
        username: formData.username,
        password: formData.password,
        password_confirm: formData.password_confirm,
        full_name: formData.full_name,
        phone_number: formData.phone_number || '',
        address: formData.address || '',
      };

      const response = await api.post('/accounts/auth/register/', payload);

      if (response.data?.success) {
        const { user, tokens, session_id } = response.data.data;

        // Persist tokens + user (auto-login)
        saveAuth({ user, tokens, session_id });

        // Start the proactive refresh timer
        startTimer();

        // Upload avatar in background if selected
        if (formData.profileImage) {
          uploadAvatarBackground(formData.profileImage);
        }

        // Navigate to email verification page
        navigate('/verify-email', {
          state: { email: user.email },
        });
      } else {
        setError(response.data?.message || 'Registration failed. Please try again.');
      }
    } catch (err) {
      const errorData = err?.response?.data;

      // Handle structured validation errors from backend
      if (errorData?.data?.errors) {
        const errors = errorData.data.errors;
        // Flatten errors object to a readable string
        const messages = Object.entries(errors)
          .map(([field, msgs]) => {
            const msg = Array.isArray(msgs) ? msgs[0] : msgs;
            return `${field}: ${msg}`;
          })
          .join('\n');
        setError(messages);
      } else if (errorData?.message) {
        setError(errorData.message);
      } else {
        setError('Unable to connect. Please check your internet connection.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <Auth
      type="REGISTER"
      onClick={handleRegister}
      error={error}
      loading={loading}
    />
  );
};

export default Register;