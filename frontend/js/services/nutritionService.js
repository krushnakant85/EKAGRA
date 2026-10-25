import { apiClient } from '../core/apiClient.js';

class NutritionService {
  /**
   * Fetch foods catalog with search and filters
   * @param {object} params - { search, unit, category, custom, page, limit }
   */
  async getFoods(params = {}) {
    const query = new URLSearchParams();
    if (params.search) query.append('search', params.search);
    if (params.unit) query.append('unit', params.unit);
    if (params.category) query.append('category', params.category);
    if (params.custom) query.append('custom', params.custom);
    if (params.page) query.append('page', params.page);
    if (params.limit) query.append('limit', params.limit);

    const qs = query.toString();
    const endpoint = qs ? `/nutrition/foods?${qs}` : '/nutrition/foods';
    const response = await apiClient.get(endpoint);
    return response.data;
  }

  /**
   * Fetch all distinct food categories
   */
  async getFoodCategories() {
    const response = await apiClient.get('/nutrition/foods/categories');
    return response.data;
  }

  /**
   * Fetch single food details by ID
   * @param {number} id
   */
  async getFoodById(id) {
    const response = await apiClient.get(`/nutrition/foods/${id}`);
    return response.data;
  }

  /**
   * Create custom food
   * @param {object} data
   */
  async createCustomFood(data) {
    const response = await apiClient.post('/nutrition/foods', data);
    return response.data;
  }

  /**
   * Fetch daily nutrition with meals and aggregated totals
   * @param {string} date - YYYY-MM-DD
   */
  async getDailyNutrition(date = '') {
    const endpoint = date ? `/nutrition/daily?date=${date}` : '/nutrition/daily';
    const response = await apiClient.get(endpoint);
    return response.data;
  }

  /**
   * Fetch list of meals with optional filters
   * @param {object} params
   */
  async getMeals(params = {}) {
    const query = new URLSearchParams();
    if (params.meal_type) query.append('meal_type', params.meal_type);
    if (params.date) query.append('date', params.date);
    if (params.start_date) query.append('start_date', params.start_date);
    if (params.end_date) query.append('end_date', params.end_date);
    if (params.limit) query.append('limit', params.limit);
    if (params.offset) query.append('offset', params.offset);

    const qs = query.toString();
    const endpoint = qs ? `/nutrition/meals?${qs}` : '/nutrition/meals';
    const response = await apiClient.get(endpoint);
    return response.data;
  }

  /**
   * Fetch single meal with all nested items
   * @param {number} id
   */
  async getMealById(id) {
    const response = await apiClient.get(`/nutrition/meals/${id}`);
    return response.data;
  }

  /**
   * Create meal with optional nested items
   * @param {object} data
   */
  async createMeal(data) {
    const response = await apiClient.post('/nutrition/meals', data);
    return response.data;
  }

  /**
   * Update meal metadata
   * @param {number} id
   * @param {object} data
   */
  async updateMeal(id, data) {
    const response = await apiClient.put(`/nutrition/meals/${id}`, data);
    return response.data;
  }

  /**
   * Delete meal
   * @param {number} id
   */
  async deleteMeal(id) {
    const response = await apiClient.delete(`/nutrition/meals/${id}`);
    return response.data;
  }

  /**
   * Add item to an existing meal
   * @param {number} mealId
   * @param {object} data - { food_id, quantity }
   */
  async addMealItem(mealId, data) {
    const response = await apiClient.post(`/nutrition/meals/${mealId}/items`, data);
    return response.data;
  }

  /**
   * Update meal item quantity
   * @param {number} mealId
   * @param {number} itemId
   * @param {object} data - { quantity, food_id? }
   */
  async updateMealItem(mealId, itemId, data) {
    const response = await apiClient.put(`/nutrition/meals/${mealId}/items/${itemId}`, data);
    return response.data;
  }

  /**
   * Delete meal item
   * @param {number} mealId
   * @param {number} itemId
   */
  async deleteMealItem(mealId, itemId) {
    const response = await apiClient.delete(`/nutrition/meals/${mealId}/items/${itemId}`);
    return response.data;
  }

  /**
   * Fetch nutrition history timeline
   * @param {object} params - { days, start_date, end_date }
   */
  async getNutritionHistory(params = {}) {
    const query = new URLSearchParams();
    if (params.days) query.append('days', params.days);
    if (params.start_date) query.append('start_date', params.start_date);
    if (params.end_date) query.append('end_date', params.end_date);

    const qs = query.toString();
    const endpoint = qs ? `/nutrition/history?${qs}` : '/nutrition/history';
    const response = await apiClient.get(endpoint);
    return response.data;
  }

  /**
   * Fetch factual nutrition summary
   * @param {object} params - { period: 'today' | '7d' | '30d' }
   */
  async getNutritionSummary(params = {}) {
    const query = new URLSearchParams();
    if (params.period) query.append('period', params.period);

    const qs = query.toString();
    const endpoint = qs ? `/nutrition/summary?${qs}` : '/nutrition/summary';
    const response = await apiClient.get(endpoint);
    return response.data;
  }
}

export const nutritionService = new NutritionService();
export default nutritionService;
