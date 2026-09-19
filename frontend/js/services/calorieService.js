import { apiClient } from '../core/apiClient.js';

/**
 * Calorie Service
 * Communicates with the Student Life OS Calorie Estimation API
 */
export const calorieService = {
  /**
   * Fetch estimated BMR, TDEE, and calorie targets calculated by Java calculation engine
   * GET /api/calories/estimate
   * @param {object} [profileData] - Profile inputs: { age, gender, height_cm, current_weight_kg, activity_level }
   * @returns {Promise<object>}
   */
  async getEstimate(profileData = null) {
    let endpoint = '/calories/estimate';

    if (profileData && typeof profileData === 'object') {
      const params = new URLSearchParams();

      if (profileData.age !== undefined && profileData.age !== null && String(profileData.age).trim() !== '') {
        params.append('age', profileData.age);
      }
      if (profileData.gender && String(profileData.gender).trim() !== '') {
        params.append('gender', profileData.gender);
      }
      if (profileData.height_cm !== undefined && profileData.height_cm !== null && String(profileData.height_cm).trim() !== '') {
        params.append('height_cm', profileData.height_cm);
      }

      // Requirement: Use `current_weight_kg` from GET /api/profile as the weight input for calorie estimation.
      const weight =
        profileData.current_weight_kg !== undefined && profileData.current_weight_kg !== null && String(profileData.current_weight_kg).trim() !== ''
          ? profileData.current_weight_kg
          : profileData.weight_kg;

      if (weight !== undefined && weight !== null && String(weight).trim() !== '') {
        params.append('weight_kg', weight);
        params.append('current_weight_kg', weight);
      }

      if (profileData.activity_level && String(profileData.activity_level).trim() !== '') {
        params.append('activity_level', profileData.activity_level);
      }

      const queryString = params.toString();
      if (queryString) {
        endpoint += `?${queryString}`;
      }
    }

    const response = await apiClient.get(endpoint);
    return response.data;
  }
};

