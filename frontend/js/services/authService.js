import { apiClient } from '../core/apiClient.js';
import { TOKEN_STORAGE_KEY, USER_STORAGE_KEY } from '../core/config.js';

// Apply theme on load
try {
  const theme = localStorage.getItem('slos_theme') || 'system';
  if (theme === 'light') {
    document.documentElement.setAttribute('data-theme', 'light');
  } else if (theme === 'dark') {
    document.documentElement.setAttribute('data-theme', 'dark');
  } else {
    // system preference
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches) {
      document.documentElement.setAttribute('data-theme', 'light');
    } else {
      document.documentElement.setAttribute('data-theme', 'dark');
    }
  }
} catch (e) {}

/**
 * Safely decode a JWT payload without verifying cryptographic signature.
 * Note: Client-side decoding only checks structural validity and claims (e.g. exp).
 * The server remains the authoritative cryptographic verification boundary.
 *
 * @param {string} token
 * @returns {object|null} Parsed payload object or null if malformed
 */
export function decodeJwtPayload(token) {
  if (!token || typeof token !== 'string') return null;

  const parts = token.split('.');
  if (parts.length !== 3) return null;

  try {
    let base64Url = parts[1];
    if (!base64Url) return null;

    // Convert Base64URL to standard Base64
    let base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    while (base64.length % 4 !== 0) {
      base64 += '=';
    }

    // Decode base64 string safely across browser and Node.js test environments
    let jsonStr;
    if (typeof atob === 'function') {
      try {
        jsonStr = decodeURIComponent(
          atob(base64)
            .split('')
            .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
            .join('')
        );
      } catch {
        jsonStr = atob(base64);
      }
    } else if (typeof Buffer !== 'undefined') {
      jsonStr = Buffer.from(base64, 'base64').toString('utf8');
    } else {
      return null;
    }

    const payload = JSON.parse(jsonStr);
    if (!payload || typeof payload !== 'object') {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

/**
 * Authentication Service
 * Manages user registration, login, logout, and token lifecycle
 */
class AuthService {
  /**
   * Register a new user account
   * @param {object} userData - { email, password, full_name }
   * @returns {Promise<object>}
   */
  async register(userData) {
    const response = await apiClient.post('/auth/register', userData);
    if (response && response.data && response.data.token) {
      this.setToken(response.data.token);
      if (response.data.user) {
        this.setUser(response.data.user);
      }
    }
    return response.data;
  }

  /**
   * Verify email with token (legacy link)
   * @param {string} token
   * @returns {Promise<object>}
   */
  async verifyEmail(token) {
    const response = await apiClient.post('/auth/verify-email', { token });
    return response.data;
  }

  /**
   * Verify email with 6-digit numeric OTP
   * @param {string} email
   * @param {string} otp
   * @returns {Promise<object>}
   */
  async verifyOtp(email, otp) {
    const response = await apiClient.post('/auth/verify-otp', { email, otp });
    return response.data;
  }

  /**
   * Resend verification email
   * @param {string} email
   * @returns {Promise<object>}
   */
  async resendVerification(email) {
    const response = await apiClient.post('/auth/resend-verification', { email });
    return response.data;
  }

  /**
   * Resend 6-digit verification OTP
   * @param {string} email
   * @returns {Promise<object>}
   */
  async resendOtp(email) {
    const response = await apiClient.post('/auth/resend-otp', { email });
    return response.data;
  }

  /**
   * Complete registration by setting password with verified setup token
   * @param {string} setupToken
   * @param {string} password
   * @returns {Promise<object>}
   */
  async completeRegistration(setupToken, password) {
    const response = await apiClient.post('/auth/complete-registration', { setupToken, password });
    return response.data;
  }


  /**
   * Log in an existing user
   * @param {object} credentials - { email, password }
   * @returns {Promise<object>}
   */
  async login(credentials) {
    const response = await apiClient.post('/auth/login', credentials);
    if (response && response.data && response.data.token) {
      this.setToken(response.data.token);
      if (response.data.user) {
        this.setUser(response.data.user);
      }
    }
    return response.data;
  }

  /**
   * Log in using the seeded demo account
   * POST /api/auth/demo
   * @returns {Promise<object>}
   */
  async loginDemo() {
    const response = await apiClient.post('/auth/demo');
    if (response && response.data && response.data.token) {
      this.setToken(response.data.token);
      if (response.data.user) {
        this.setUser(response.data.user);
      }
    }
    return response.data;
  }


  /**
   * Fetch current authenticated user profile
   * Sends Authorization: Bearer <token> automatically
   * @returns {Promise<object>}
   */
  async getCurrentUser() {
    const response = await apiClient.get('/auth/me');
    if (response && response.data) {
      this.setUser(response.data);
      return response.data;
    }
    return null;
  }

  /**
   * Log out user, remove token & local state, and redirect to login
   */
  logout() {
    this.clearSession();
    window.location.href = 'login.html';
  }

  /**
   * Check if user is currently authenticated with a structurally valid, unexpired token.
   * Note: Client-side decoding validates expiration only; the backend remains the
   * authoritative cryptographic security boundary.
   * @returns {boolean}
   */
  isAuthenticated() {
    const token = this.getToken();
    if (!token) {
      return false;
    }

    const payload = decodeJwtPayload(token);
    if (!payload) {
      // Token is malformed or cannot be parsed; clear local state
      this.clearSession();
      return false;
    }

    // Standard JWT exp claim check (exp is in seconds)
    if (typeof payload.exp === 'number') {
      const nowInSeconds = Math.floor(Date.now() / 1000);
      if (nowInSeconds >= payload.exp) {
        // Token has expired; clean up session state
        this.clearSession();
        return false;
      }
    }

    return true;
  }

  /**
   * Get stored JWT token
   * @returns {string|null}
   */
  getToken() {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  }

  /**
   * Store JWT token
   * @param {string} token
   */
  setToken(token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  }

  /**
   * Store safe user profile
   * @param {object} user
   */
  setUser(user) {
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
  }

  /**
   * Get cached user profile
   * @returns {object|null}
   */
  getUser() {
    const userStr = localStorage.getItem(USER_STORAGE_KEY);
    try {
      return userStr ? JSON.parse(userStr) : null;
    } catch {
      return null;
    }
  }

  /**
   * Clear all local storage session items
   */
  clearSession() {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    localStorage.removeItem(USER_STORAGE_KEY);
  }
}

export const authService = new AuthService();
