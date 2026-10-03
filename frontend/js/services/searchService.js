import { apiClient } from '../core/apiClient.js';

/**
 * Frontend Search Service
 * Communicates with /api/search for unified global queries
 */
export const searchService = {
  /**
   * Execute global or type-filtered search
   * @param {string} q - Search query
   * @param {string} [type='all'] - Entity type filter
   * @param {number} [page=1] - Page number
   * @param {number} [limit=20] - Results per page
   * @returns {Promise<{ query: string, type: string, results: Array, pagination: object }>}
   */
  async search(q, type = 'all', page = 1, limit = 20) {
    const params = new URLSearchParams();
    if (q !== undefined && q !== null) params.append('q', q);
    if (type) params.append('type', type);
    if (page) params.append('page', String(page));
    if (limit) params.append('limit', String(limit));

    const res = await apiClient.get(`/search?${params.toString()}`);
    return res.data;
  }
};
