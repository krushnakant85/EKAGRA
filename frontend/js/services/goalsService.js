import { apiClient } from '../core/apiClient.js';

/**
 * Goals Service
 * Client-side integration for Goal Management API
 */
class GoalsService {
  /**
   * Fetch goals with optional filters
   * @param {object} filters - { status, category, tracking_type, metric_source }
   * @returns {Promise<Array<object>>}
   */
  async getGoals(filters = {}) {
    const params = new URLSearchParams();
    if (filters.status) params.append('status', filters.status);
    if (filters.category) params.append('category', filters.category);
    if (filters.tracking_type) params.append('tracking_type', filters.tracking_type);
    if (filters.metric_source) params.append('metric_source', filters.metric_source);

    const qs = params.toString() ? `?${params.toString()}` : '';
    const response = await apiClient.get(`/goals${qs}`);
    return response.data || [];
  }

  /**
   * Fetch goals summary KPI metrics
   * @returns {Promise<object>}
   */
  async getSummary() {
    const response = await apiClient.get('/goals/summary');
    return response.data;
  }

  /**
   * Fetch factual goals analytics breakdown
   * @param {string} period - '7d', '30d', '90d', 'all'
   * @returns {Promise<object>}
   */
  async getAnalytics(period = '30d') {
    const response = await apiClient.get(`/goals/analytics?period=${period}`);
    return response.data;
  }

  /**
   * Fetch single goal by ID with live calculated progress
   * @param {number|string} id
   * @returns {Promise<object>}
   */
  async getGoal(id) {
    const response = await apiClient.get(`/goals/${id}`);
    return response.data;
  }

  /**
   * Fetch live progress for a single goal
   * @param {number|string} id
   * @returns {Promise<object>}
   */
  async getGoalProgress(id) {
    const response = await apiClient.get(`/goals/${id}/progress`);
    return response.data;
  }

  /**
   * Create a new goal
   * @param {object} goalData
   * @returns {Promise<object>}
   */
  async createGoal(goalData) {
    const response = await apiClient.post('/goals', goalData);
    return response.data;
  }

  /**
   * Update an existing goal
   * @param {number|string} id
   * @param {object} updates
   * @returns {Promise<object>}
   */
  async updateGoal(id, updates) {
    const response = await apiClient.put(`/goals/${id}`, updates);
    return response.data;
  }

  /**
   * Delete a goal
   * @param {number|string} id
   * @returns {Promise<object>}
   */
  async deleteGoal(id) {
    const response = await apiClient.delete(`/goals/${id}`);
    return response.data;
  }

  /**
   * Mark goal as completed
   * @param {number|string} id
   * @returns {Promise<object>}
   */
  async completeGoal(id) {
    const response = await apiClient.post(`/goals/${id}/complete`);
    return response.data;
  }

  /**
   * Cancel an active goal
   * @param {number|string} id
   * @returns {Promise<object>}
   */
  async cancelGoal(id) {
    const response = await apiClient.post(`/goals/${id}/cancel`);
    return response.data;
  }

  /**
   * Reopen a completed or cancelled goal back to active
   * @param {number|string} id
   * @returns {Promise<object>}
   */
  async reopenGoal(id) {
    const response = await apiClient.post(`/goals/${id}/reopen`);
    return response.data;
  }

  /**
   * Update manual checkpoint progress value
   * @param {number|string} id
   * @param {number} currentValue
   * @returns {Promise<object>}
   */
  async updateManualProgress(id, currentValue) {
    const response = await apiClient.put(`/goals/${id}/progress`, {
      current_value: Number(currentValue)
    });
    return response.data;
  }

  /**
   * Fetch user subjects for subject-targeted goal dropdown
   * @returns {Promise<Array<object>>}
   */
  async getSubjects() {
    try {
      const response = await apiClient.get('/learning/subjects');
      return response.data || [];
    } catch {
      return [];
    }
  }

  /**
   * Fetch user habits for habit-targeted goal dropdown
   * @returns {Promise<Array<object>>}
   */
  async getHabits() {
    try {
      const response = await apiClient.get('/habits');
      return response.data || [];
    } catch {
      return [];
    }
  }
}

export const goalsService = new GoalsService();
export default goalsService;
