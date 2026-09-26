/**
 * Application Configuration
 */

// Environment-aware API URL resolution
const isLocalhost =
  typeof window !== 'undefined' && window.location
    ? window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
    : true;

const origin =
  typeof window !== 'undefined' && window.location
    ? window.location.origin
    : 'http://localhost:3000';

export const API_BASE_URL = isLocalhost
  ? 'http://localhost:5001/api'
  : `${origin}/api`;

export const TOKEN_STORAGE_KEY = 'studentLifeOSToken';
export const USER_STORAGE_KEY = 'studentLifeOSUser';
