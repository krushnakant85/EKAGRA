import { apiClient } from '../core/apiClient.js';

/**
 * Frontend Search Service
 * Communicates with /api/search for unified global queries,
 * advanced domain filters, and user-scoped Saved Views (Module 24).
 */
export const searchService = {
  /**
   * Execute global or type-filtered search with advanced filters
   * @param {object|string} queryOrParams - Search query string or full params object
   * @param {string} [type='all'] - Entity type filter (if first param is string)
   * @param {number} [page=1] - Page number (if first param is string)
   * @param {number} [limit=20] - Results per page (if first param is string)
   * @returns {Promise<{ query: string, type: string, results: Array, pagination: object, filters: object }>}
   */
  async search(queryOrParams, type = 'all', page = 1, limit = 20) {
    const params = new URLSearchParams();

    if (typeof queryOrParams === 'object' && queryOrParams !== null) {
      for (const [key, val] of Object.entries(queryOrParams)) {
        if (val !== undefined && val !== null && val !== '') {
          params.append(key, String(val));
        }
      }
    } else {
      if (queryOrParams !== undefined && queryOrParams !== null) params.append('q', queryOrParams);
      if (type) params.append('type', type);
      if (page) params.append('page', String(page));
      if (limit) params.append('limit', String(limit));
    }

    const res = await apiClient.get(`/search?${params.toString()}`);
    return res.data;
  },

  /**
   * Fetch all saved views for the current user
   * @returns {Promise<Array<object>>}
   */
  async getSavedViews() {
    const res = await apiClient.get('/search/saved-views');
    return res.data;
  },

  /**
   * Fetch single saved view by ID
   * @param {number|string} id
   * @returns {Promise<object>}
   */
  async getSavedView(id) {
    const res = await apiClient.get(`/search/saved-views/${id}`);
    return res.data;
  },

  /**
   * Create a new saved search/filter view
   * @param {object} payload - { name, description, searchQuery, entityType, filters, sortBy, sortOrder, pageSize }
   * @returns {Promise<object>}
   */
  async createSavedView(payload) {
    const res = await apiClient.post('/search/saved-views', payload);
    return res.data;
  },

  /**
   * Update or rename an existing saved view
   * @param {number|string} id
   * @param {object} payload
   * @returns {Promise<object>}
   */
  async updateSavedView(id, payload) {
    const res = await apiClient.put(`/search/saved-views/${id}`, payload);
    return res.data;
  },

  /**
   * Delete a saved view
   * @param {number|string} id
   * @returns {Promise<{ success: boolean, message: string }>}
   */
  async deleteSavedView(id) {
    const res = await apiClient.delete(`/search/saved-views/${id}`);
    return res.data;
  },

  /**
   * Apply a saved view and retrieve search results directly
   * @param {number|string} id
   * @param {object} [overrideParams={}]
   * @returns {Promise<object>}
   */
  async applySavedView(id, overrideParams = {}) {
    const params = new URLSearchParams();
    for (const [key, val] of Object.entries(overrideParams)) {
      if (val !== undefined && val !== null && val !== '') {
        params.append(key, String(val));
      }
    }
    const queryStr = params.toString() ? `?${params.toString()}` : '';
    const res = await apiClient.post(`/search/saved-views/${id}/apply${queryStr}`);
    return res.data;
  }
};
