import { API_BASE_URL, TOKEN_STORAGE_KEY } from './config.js';
import { startColdStartWatch, stopColdStartWatch, isColdStartEligible } from './coldStart.js';

/**
 * Custom Error class capturing API status and message
 */
export class ApiError extends Error {
  constructor(message, status, data = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

/**
 * Core HTTP Request Wrapper using standard Fetch API
 * @param {string} endpoint - API route relative to API_BASE_URL (e.g. '/auth/login')
 * @param {object} options - Fetch options (method, headers, body)
 * @returns {Promise<any>}
 */
export async function request(endpoint, options = {}) {
  const url = `${API_BASE_URL}${endpoint}`;
  
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {})
  };

  // Attach Bearer token if stored in localStorage
  const token = localStorage.getItem(TOKEN_STORAGE_KEY);
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const config = {
    ...options,
    headers
  };

  if (config.body && typeof config.body === 'object') {
    config.body = JSON.stringify(config.body);
  }

  const shouldWatchColdStart = isColdStartEligible(endpoint);
  if (shouldWatchColdStart) {
    startColdStartWatch();
  }

  let response;
  try {
    response = await fetch(url, config);
  } catch (networkError) {
    throw new ApiError('Network error: Unable to connect to EKAGRA server. Please ensure the backend is running.', 0);
  } finally {
    if (shouldWatchColdStart) {
      stopColdStartWatch();
    }
  }

  let responseData;
  const contentType = response.headers.get('content-type');
  if (contentType && contentType.includes('application/json')) {
    responseData = await response.json();
  } else {
    responseData = { message: await response.text() };
  }

  // Handle Unauthorized (401)
  if (response.status === 401) {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    // Only redirect if not already on the login or register page
    const currentPath = window.location.pathname;
    if (!currentPath.endsWith('login.html') && !currentPath.endsWith('register.html')) {
      window.location.href = 'login.html';
    }
    throw new ApiError(responseData.message || 'Session expired. Please log in again.', 401, responseData);
  }

  // Handle HTTP error responses
  if (!response.ok) {
    const errorMessage = responseData.message || `Request failed with status ${response.status}`;
    throw new ApiError(errorMessage, response.status, responseData);
  }

  return responseData;
}

export const apiClient = {
  get: (endpoint, headers = {}) => request(endpoint, { method: 'GET', headers }),
  post: (endpoint, body, headers = {}) => request(endpoint, { method: 'POST', body, headers }),
  put: (endpoint, body, headers = {}) => request(endpoint, { method: 'PUT', body, headers }),
  patch: (endpoint, body, headers = {}) => request(endpoint, { method: 'PATCH', body, headers }),
  delete: (endpoint, headers = {}) => request(endpoint, { method: 'DELETE', headers })
};
