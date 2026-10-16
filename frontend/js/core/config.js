/**
 * Application Configuration
 */

function resolveApiBaseUrl() {
  // 1. Explicit window runtime override (e.g. injected env.js or window.__EKAGRA_API_URL__)
  if (typeof window !== 'undefined' && window.__EKAGRA_API_URL__ && String(window.__EKAGRA_API_URL__).trim()) {
    return String(window.__EKAGRA_API_URL__).trim().replace(/\/+$/, '');
  }

  // 2. Explicit HTML meta tag override: <meta name="ekagra-api-url" content="https://api.example.com/api">
  if (typeof document !== 'undefined' && typeof document.querySelector === 'function') {
    const meta = document.querySelector('meta[name="ekagra-api-url"]');
    if (meta && meta.content && meta.content.trim()) {
      return meta.content.trim().replace(/\/+$/, '');
    }
  }

  // 3. LocalStorage override (safe for debugging and manual testing)
  if (typeof localStorage !== 'undefined') {
    try {
      const stored = localStorage.getItem('ekagra_api_url');
      if (stored && stored.trim()) {
        return stored.trim().replace(/\/+$/, '');
      }
    } catch (_) {}
  }

  // 4. Default localhost development mode
  const isLocalhost =
    typeof window !== 'undefined' && window.location
      ? window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
      : true;

  if (isLocalhost) {
    return 'http://localhost:5001/api';
  }

  // 5. Production same-origin or reverse proxy default
  const origin =
    typeof window !== 'undefined' && window.location && window.location.origin
      ? window.location.origin
      : '';
  return origin ? `${origin}/api` : '/api';
}

export const API_BASE_URL = resolveApiBaseUrl();

export const TOKEN_STORAGE_KEY = 'studentLifeOSToken';
export const USER_STORAGE_KEY = 'studentLifeOSUser';
