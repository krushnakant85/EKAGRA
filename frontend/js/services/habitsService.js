import { apiClient } from '../core/apiClient.js';

/**
 * Habits Service
 * Client-side integration for Habits API
 */
class HabitsService {
  /**
   * Fetch habits (active or archived)
   * @param {boolean} archived
   * @returns {Promise<Array<object>>}
   */
  async getHabits(archived = false) {
    const qs = archived ? '?archived=true' : '?archived=false';
    const response = await apiClient.get(`/habits${qs}`);
    return response.data || [];
  }

  /**
   * Fetch habit summary metrics
   * @returns {Promise<object>}
   */
  async getSummary() {
    const response = await apiClient.get('/habits/summary');
    return response.data;
  }

  /**
   * Fetch single habit by ID
   * @param {number|string} id
   * @returns {Promise<object>}
   */
  async getHabit(id) {
    const response = await apiClient.get(`/habits/${id}`);
    return response.data;
  }

  /**
   * Create a new habit
   * @param {object} habitData - { title, frequency, target_days_per_week, icon, color }
   * @returns {Promise<object>}
   */
  async createHabit(habitData) {
    const response = await apiClient.post('/habits', habitData);
    return response.data;
  }

  /**
   * Update an existing habit
   * @param {number|string} id
   * @param {object} updates
   * @returns {Promise<object>}
   */
  async updateHabit(id, updates) {
    const response = await apiClient.put(`/habits/${id}`, updates);
    return response.data;
  }

  /**
   * Delete a habit
   * @param {number|string} id
   * @returns {Promise<object>}
   */
  async deleteHabit(id) {
    const response = await apiClient.delete(`/habits/${id}`);
    return response.data;
  }

  /**
   * Archive a habit
   * @param {number|string} id
   * @returns {Promise<object>}
   */
  async archiveHabit(id) {
    const response = await apiClient.post(`/habits/${id}/archive`);
    return response.data;
  }

  /**
   * Unarchive a habit
   * @param {number|string} id
   * @returns {Promise<object>}
   */
  async unarchiveHabit(id) {
    const response = await apiClient.post(`/habits/${id}/unarchive`);
    return response.data;
  }

  /**
   * Log habit completion for today or historical date
   * @param {number|string} id
   * @param {string|null} logDate - YYYY-MM-DD
   * @param {string|null} notes
   * @returns {Promise<object>}
   */
  async logHabit(id, logDate = null, notes = null) {
    const body = {};
    if (logDate) body.log_date = logDate;
    if (notes) body.notes = notes;
    const response = await apiClient.post(`/habits/${id}/log`, body);
    return response.data;
  }

  /**
   * Unlog a habit completion
   * @param {number|string} id
   * @param {string|null} logDate - YYYY-MM-DD
   * @returns {Promise<object>}
   */
  async unlogHabit(id, logDate = null) {
    const body = {};
    if (logDate) body.log_date = logDate;
    const response = await apiClient.post(`/habits/${id}/unlog`, body);
    return response.data;
  }

  /**
   * Fetch streak data
   * @param {number|string} id
   * @returns {Promise<object>}
   */
  async getStreak(id) {
    const response = await apiClient.get(`/habits/${id}/streak`);
    return response.data;
  }

  /**
   * Fetch 7-day weekly progress
   * @param {number|string} id
   * @returns {Promise<Array<object>>}
   */
  async getProgress(id) {
    const response = await apiClient.get(`/habits/${id}/progress`);
    return response.data || [];
  }
}

export const habitsService = new HabitsService();
export default habitsService;
