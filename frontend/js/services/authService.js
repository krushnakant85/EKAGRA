import { apiClient } from '../core/apiClient.js';
import { TOKEN_STORAGE_KEY, USER_STORAGE_KEY } from '../core/config.js';

/**
 * Authentication Service
 * Manages user registration, login, logout, and token lifecycle
 */
class AuthService {
  /**
   * Register a new student account
   * @param {object} userData - { email, password, full_name, university, major, current_semester }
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
   * Check if user is currently authenticated
   * @returns {boolean}
   */
  isAuthenticated() {
    return !!this.getToken();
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
