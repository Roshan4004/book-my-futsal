/**
 * validators.js
 * -------------
 * Client-side validation helpers for auth forms.
 * Returns an error string or null if valid.
 */

/** Email must contain @ and a dot after it */
export function validateEmail(email) {
  if (!email || !email.trim()) return 'Email is required.';
  const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!re.test(email.trim())) return 'Please enter a valid email address.';
  return null;
}

/** Username is required */
export function validateUsername(username) {
  if (!username || !username.trim()) return 'Username is required.';
  if (username.trim().length < 3) return 'Username must be at least 3 characters.';
  return null;
}

/** Full name is required */
export function validateFullName(name) {
  if (!name || !name.trim()) return 'Full name is required.';
  return null;
}

/** Phone number must be exactly 10 digits */
export function validatePhone(phone) {
  if (!phone || !phone.trim()) return 'Phone number is required.';
  const digits = phone.replace(/\D/g, '');
  if (digits.length !== 10) return 'Invalid phone number.';
  return null;
}

/** Address is required */
export function validateAddress(address) {
  if (!address || !address.trim()) return 'Address is required.';
  return null;
}

/** Password: min 8 chars + at least one number */
export function validatePassword(password) {
  if (!password) return 'Password is required.';
  if (password.length < 8) return 'Password must be at least 8 characters.';
  if (!/\d/.test(password)) return 'Password must contain at least one number.';
  return null;
}

/** Confirm password must match */
export function validatePasswordConfirm(password, confirm) {
  if (!confirm) return 'Please confirm your password.';
  if (password !== confirm) return 'Passwords do not match.';
  return null;
}

/**
 * Validate the full registration form.
 * Returns the first error found, or null if all valid.
 */
export function validateRegisterForm(data) {
  if (!data.profileImage) return 'Profile photo is required.';
  return (
    validateFullName(data.full_name) ||
    validateUsername(data.username) ||
    validateEmail(data.email) ||
    validatePhone(data.phone_number) ||
    validateAddress(data.address) ||
    validatePassword(data.password) ||
    validatePasswordConfirm(data.password, data.password_confirm) ||
    null
  );
}
