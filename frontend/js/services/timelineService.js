import { apiClient } from '../core/apiClient.js';

/**
 * Service for Module 11: Personal Activity Timeline
 * Handles communication with /api/timeline endpoints
 */
class TimelineService {
  /**
   * Helper to build query string from parameters object
   */
  _buildQueryString(params = {}) {
    const qs = new URLSearchParams();
    for (const [key, val] of Object.entries(params)) {
      if (val !== undefined && val !== null && val !== '') {
        qs.append(key, val);
      }
    }
    const str = qs.toString();
    return str ? `?${str}` : '';
  }

  /**
   * Get paginated timeline events with optional filters
   * @param {object} params - { activity_type, start_date, end_date, search, page, limit }
   */
  async getTimeline(params = {}) {
    const response = await apiClient.get(`/timeline${this._buildQueryString(params)}`);
    return response.data;
  }

  /**
   * Get single timeline event by ID
   * @param {number|string} id
   */
  async getTimelineEvent(id) {
    const response = await apiClient.get(`/timeline/${id}`);
    return response.data;
  }

  /**
   * Delete single timeline event
   * (Does not delete original activity)
   * @param {number|string} id
   */
  async deleteTimelineEvent(id) {
    const response = await apiClient.delete(`/timeline/${id}`);
    return response.data;
  }

  /**
   * Create generic manual system timeline event
   * @param {object} payload - { title, summary, occurred_at }
   */
  async createManualEvent(payload) {
    const response = await apiClient.post('/timeline', payload);
    return response.data;
  }

  /**
   * Get all activities for a single calendar day in chronological order
   * @param {string} date - YYYY-MM-DD
   */
  async getDailyTimeline(date) {
    const response = await apiClient.get(`/timeline/day/${date}`);
    return response.data;
  }

  /**
   * Get timeline summary statistics (counts, active days, type breakdown)
   * @param {object} params - { period: 'today'|'7'|'30', start_date, end_date }
   */
  async getTimelineSummary(params = {}) {
    const response = await apiClient.get(`/timeline/summary${this._buildQueryString(params)}`);
    return response.data;
  }

  /**
   * Get daily activity groupings across calendar dates
   * @param {object} params - { start_date, end_date }
   */
  async getDailyActivityGrouping(params = {}) {
    const response = await apiClient.get(`/timeline/daily${this._buildQueryString(params)}`);
    return response.data;
  }

  /**
   * Rebuild user timeline idempotently from source domain records
   */
  async rebuildTimeline() {
    const response = await apiClient.post('/timeline/rebuild');
    return response.data;
  }
}

export const timelineService = new TimelineService();
