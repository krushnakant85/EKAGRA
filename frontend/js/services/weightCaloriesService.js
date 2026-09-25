import { apiClient } from '../core/apiClient.js';

/**
 * Service for Module 9: Weight & Calorie Management
 * Communicates with /api/weight and /api/weight-calories backend endpoints.
 */
class WeightCaloriesService {
  // ============================================================
  // WEIGHT RECORD APIS (/api/weight)
  // ============================================================

  /**
   * Log or create a daily weight record
   * @param {number} weight_kg - Scale weight in kg
   * @param {string} date - Date in YYYY-MM-DD format
   */
  async logWeight(weight_kg, date) {
    const response = await apiClient.post('/weight', { weight_kg, date });
    return response.data;
  }

  /**
   * Fetch chronological weight history
   * @param {string} [startDate] - YYYY-MM-DD
   * @param {string} [endDate] - YYYY-MM-DD
   */
  async getWeightHistory(startDate = '', endDate = '') {
    const params = new URLSearchParams();
    if (startDate) params.append('start_date', startDate);
    if (endDate) params.append('end_date', endDate);
    const qs = params.toString();
    const endpoint = qs ? `/weight?${qs}` : '/weight';
    const response = await apiClient.get(endpoint);
    return response.data;
  }

  /**
   * Fetch weight record for a specific date
   * @param {string} date - YYYY-MM-DD
   */
  async getWeightByDate(date) {
    const response = await apiClient.get(`/weight/${date}`);
    return response.data;
  }

  /**
   * Update weight for an existing date
   * @param {string} date - YYYY-MM-DD
   * @param {number} weight_kg - Updated weight
   */
  async updateWeight(date, weight_kg) {
    const response = await apiClient.put(`/weight/${date}`, { weight_kg });
    return response.data;
  }

  /**
   * Delete weight record for a specific date
   * @param {string} date - YYYY-MM-DD
   */
  async deleteWeight(date) {
    const response = await apiClient.delete(`/weight/${date}`);
    return response.data;
  }

  /**
   * Fetch factual weight summary (current, starting, target, total_change, etc.)
   */
  async getWeightSummary() {
    const response = await apiClient.get('/weight/summary');
    return response.data;
  }

  /**
   * Fetch weight trend timeline with moving average
   * @param {string} [period='30d'] - '7d' | '30d' | '90d' | '180d' | '1y' | 'custom'
   * @param {string} [startDate]
   * @param {string} [endDate]
   */
  async getWeightTrend(period = '30d', startDate = '', endDate = '') {
    const params = new URLSearchParams({ period });
    if (startDate) params.append('start_date', startDate);
    if (endDate) params.append('end_date', endDate);
    const response = await apiClient.get(`/weight/trend?${params.toString()}`);
    return response.data;
  }

  // ============================================================
  // CALORIE ENGINE & TARGET APIS (/api/weight-calories)
  // ============================================================

  /**
   * Fetch calorie estimate calculated by the Java Calorie Engine
   */
  async getCalorieEstimate() {
    const response = await apiClient.get('/weight-calories/estimate');
    return response.data;
  }

  /**
   * Fetch available calorie targets (maintenance, deficit, surplus, selected)
   */
  async getCalorieTargets() {
    const response = await apiClient.get('/weight-calories/targets');
    return response.data;
  }

  /**
   * Update selected calorie target mode or custom value
   * @param {string} target_mode - 'maintenance' | 'deficit' | 'surplus' | 'custom'
   * @param {number} [custom_calories] - Required if mode is 'custom'
   */
  async setCalorieTarget(target_mode, custom_calories = null) {
    const body = { target_mode };
    if (custom_calories !== null && custom_calories !== undefined) {
      body.custom_target = custom_calories;
      body.custom_calories = custom_calories;
    }
    const response = await apiClient.put('/weight-calories/target', body);
    return response.data;
  }

  /**
   * Fetch daily calorie summary comparing target with actual Nutrition Tracker intake
   * @param {string} [date] - YYYY-MM-DD (defaults to today)
   */
  async getDailyCalorieSummary(date = '') {
    const endpoint = date ? `/weight-calories/daily-summary?date=${date}` : '/weight-calories/daily-summary';
    const response = await apiClient.get(endpoint);
    return response.data;
  }

  /**
   * Fetch daily calorie history (target vs intake over time)
   * @param {string} [period='7d'] - '7d' | '30d' | '90d' | 'custom'
   * @param {string} [startDate]
   * @param {string} [endDate]
   */
  async getCalorieHistory(period = '7d', startDate = '', endDate = '') {
    const params = new URLSearchParams({ period });
    if (startDate) params.append('start_date', startDate);
    if (endDate) params.append('end_date', endDate);
    const response = await apiClient.get(`/weight-calories/history?${params.toString()}`);
    return response.data;
  }

  /**
   * Fetch factual correlation analytics between weight changes and logged nutrition
   * @param {string} [period='30d'] - '7d' | '30d' | '90d'
   */
  async getAnalytics(period = '30d') {
    const response = await apiClient.get(`/weight-calories/analytics?period=${period}`);
    return response.data;
  }
}

export const weightCaloriesService = new WeightCaloriesService();
