import { apiClient } from '../core/apiClient.js';

/**
 * Coding Service
 * API client methods for Coding Tracker module
 */
class CodingService {
  /**
   * Fetch all coding logs with optional filters
   * @param {object} filters - { platform, topic, start_date, end_date }
   * @returns {Promise<Array<object>>}
   */
  async getLogs(filters = {}) {
    const params = new URLSearchParams();
    if (filters.platform) params.append('platform', filters.platform);
    if (filters.topic) params.append('topic', filters.topic);
    if (filters.start_date) params.append('start_date', filters.start_date);
    if (filters.end_date) params.append('end_date', filters.end_date);

    const qs = params.toString() ? `?${params.toString()}` : '';
    const response = await apiClient.get(`/coding/logs${qs}`);
    return response.data || [];
  }

  /**
   * Fetch a single coding log by ID
   * @param {number|string} id
   * @returns {Promise<object>}
   */
  async getLog(id) {
    const response = await apiClient.get(`/coding/logs/${id}`);
    return response.data;
  }

  /**
   * Create a new coding log
   * @param {object} logData
   * @returns {Promise<object>}
   */
  async createLog(logData) {
    const response = await apiClient.post('/coding/logs', logData);
    return response.data;
  }

  /**
   * Update an existing coding log
   * @param {number|string} id
   * @param {object} logData
   * @returns {Promise<object>}
   */
  async updateLog(id, logData) {
    const response = await apiClient.put(`/coding/logs/${id}`, logData);
    return response.data;
  }

  /**
   * Delete a coding log
   * @param {number|string} id
   * @returns {Promise<object>}
   */
  async deleteLog(id) {
    const response = await apiClient.delete(`/coding/logs/${id}`);
    return response.data;
  }

  /**
   * Get aggregated stats (today, week, month, all_time)
   * @returns {Promise<object>}
   */
  async getStats() {
    const response = await apiClient.get('/coding/stats');
    return response.data;
  }

  /**
   * Get continuous trend timeline (7d, 30d, 90d)
   * @param {string} period
   * @returns {Promise<Array<object>>}
   */
  async getTrends(period = '7d') {
    const response = await apiClient.get(`/coding/trends?period=${encodeURIComponent(period)}`);
    return response.data || [];
  }

  /**
   * Get topic-wise problem count and minutes
   * @returns {Promise<Array<object>>}
   */
  async getTopics() {
    const response = await apiClient.get('/coding/topics');
    return response.data || [];
  }

  /**
   * Get platform-wise problem count and minutes
   * @returns {Promise<Array<object>>}
   */
  async getPlatforms() {
    const response = await apiClient.get('/coding/platforms');
    return response.data || [];
  }

  /**
   * Get current and longest streak
   * @returns {Promise<object>}
   */
  async getStreak() {
    const response = await apiClient.get('/coding/streak');
    return response.data;
  }
}

export const codingService = new CodingService();
export default codingService;
