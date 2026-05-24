/**
 * oauthService.js
 * ---------------
 * Encapsulates Google and Facebook SDK initialization and login flows.
 * Keeps SDK logic out of React components.
 */

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID;
const FACEBOOK_APP_ID = import.meta.env.VITE_FACEBOOK_APP_ID;

// ─── Google ───────────────────────────────────────────────────────────────────

/**
 * Render Google's real sign-in button into a container element.
 * The button is invisible (opacity 0) and overlaid on our custom button.
 * @param {string} containerId - DOM element ID to render into
 * @param {function} onSuccess - Callback receiving (credential, 'google')
 */
export function renderGoogleButton(containerId, onSuccess) {
  if (!GOOGLE_CLIENT_ID || !window.google?.accounts?.id) return;

  window.google.accounts.id.initialize({
    client_id: GOOGLE_CLIENT_ID,
    callback: (response) => {
      if (response.credential) {
        onSuccess(response.credential, 'google');
      }
    },
  });

  const container = document.getElementById(containerId);
  if (container) {
    window.google.accounts.id.renderButton(container, {
      type: 'standard',
      theme: 'outline',
      size: 'large',
      width: container.parentElement?.offsetWidth || 200,
    });
  }
}

// ─── Facebook ─────────────────────────────────────────────────────────────────

/**
 * Initialize Facebook SDK.
 * Safe to call multiple times — only initializes once.
 */
export function initFacebookSDK() {
  if (!FACEBOOK_APP_ID) return;

  window.fbAsyncInit = function () {
    window.FB.init({
      appId: FACEBOOK_APP_ID,
      xfbml: true,
      version: 'v18.0',
    });
  };

  // If FB SDK already loaded (script was async), init immediately
  if (window.FB) {
    window.FB.init({
      appId: FACEBOOK_APP_ID,
      xfbml: true,
      version: 'v18.0',
    });
  }
}

/**
 * Trigger Facebook login popup.
 * @param {function} onSuccess - Callback receiving (accessToken, 'facebook')
 * @param {function} onError   - Callback receiving error message
 */
export function triggerFacebookLogin(onSuccess, onError) {
  if (!window.FB) {
    onError?.('Facebook SDK not loaded. Please try again.');
    return;
  }

  window.FB.login(
    (response) => {
      if (response.authResponse) {
        onSuccess(response.authResponse.accessToken, 'facebook');
      } else {
        onError?.('Facebook login was cancelled.');
      }
    },
    { scope: 'public_profile,email' }
  );
}
