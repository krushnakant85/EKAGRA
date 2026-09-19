import { apiClient } from '../core/apiClient.js';

/**
 * Dashboard Service
 * Communicates with the protected Student Life OS Dashboard API
 */
export const dashboardService = {
  /**
   * Fetch today's summary metrics for the currently authenticated user
   * Automatically passes Authorization: Bearer <token>
   * @returns {Promise<object>} - { date, user: { id, full_name, email }, summary: { ... } }
   */
  async getSummary() {
    const response = await apiClient.get('/dashboard/summary');
    return response.data;
  }
};
