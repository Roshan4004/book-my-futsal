/**
 * Central API configuration.
 * All API base URL references should come from here — never hardcode localhost anywhere else.
 *
 * The base URL is driven by the VITE_API_BASE_URL environment variable.
 * Set it in your .env file (see .env.example).
 */

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000';

/**
 * Convenience helper: build a full API endpoint path.
 * @param {string} path - e.g. '/accounts/login/'
 * @returns {string} full URL, e.g. 'http://localhost:8000/accounts/login/'
 */
export const apiUrl = (path) => `${API_BASE_URL}${path}`;
