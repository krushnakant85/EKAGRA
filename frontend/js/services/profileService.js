import { apiClient } from '../core/apiClient.js';

/**
 * Profile Service
 * Communicates with the Student Life OS Personal Profile API
 */
export const profileService = {
  /**
   * Fetch authenticated user's personal profile
   * GET /api/profile
   * @returns {Promise<object>}
   */
  async getProfile() {
    const response = await apiClient.get('/profile');
    return response.data;
  },

  /**
   * Update allowed personal profile fields
   * PUT /api/profile
   * @param {object} profileData - Allowed editable profile fields
   * @returns {Promise<object>}
   */
  async updateProfile(profileData) {
    const response = await apiClient.put('/profile', profileData);
    return response.data;
  }
};
