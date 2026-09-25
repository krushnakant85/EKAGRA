import { apiClient } from '../core/apiClient.js';
import { API_BASE_URL, TOKEN_STORAGE_KEY } from '../core/config.js';

/**
 * Service for Module 10: Analytics & Reports
 * Handles communication with /api/analytics endpoints
 */
class AnalyticsService {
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
   * Main aggregated analytics summary
   * @param {object} params - { period, start_date, end_date }
   */
  async getSummary(params = {}) {
    const response = await apiClient.get(`/analytics/summary${this._buildQueryString(params)}`);
    return response.data;
  }

  /**
   * Daily trends for continuous calendar timelines
   * @param {object} params - { period: 7|30|90, start_date, end_date }
   */
  async getTrends(params = {}) {
    const response = await apiClient.get(`/analytics/trends${this._buildQueryString(params)}`);
    return response.data;
  }

  /**
   * Time distribution across tracked domains
   * @param {object} params - { period, start_date, end_date }
   */
  async getTimeDistribution(params = {}) {
    const response = await apiClient.get(`/analytics/time-distribution${this._buildQueryString(params)}`);
    return response.data;
  }

  /**
   * Learning analytics breakdown
   * @param {object} params - { period, start_date, end_date }
   */
  async getLearningAnalytics(params = {}) {
    const response = await apiClient.get(`/analytics/learning${this._buildQueryString(params)}`);
    return response.data;
  }

  /**
   * Coding analytics breakdown
   * @param {object} params - { period, start_date, end_date }
   */
  async getCodingAnalytics(params = {}) {
    const response = await apiClient.get(`/analytics/coding${this._buildQueryString(params)}`);
    return response.data;
  }

  /**
   * Tasks and habits productivity analytics
   * @param {object} params - { period, start_date, end_date }
   */
  async getProductivityAnalytics(params = {}) {
    const response = await apiClient.get(`/analytics/productivity${this._buildQueryString(params)}`);
    return response.data;
  }

  /**
   * Fitness analytics breakdown
   * @param {object} params - { period, start_date, end_date }
   */
  async getFitnessAnalytics(params = {}) {
    const response = await apiClient.get(`/analytics/fitness${this._buildQueryString(params)}`);
    return response.data;
  }

  /**
   * Nutrition analytics breakdown
   * @param {object} params - { period, start_date, end_date }
   */
  async getNutritionAnalytics(params = {}) {
    const response = await apiClient.get(`/analytics/nutrition${this._buildQueryString(params)}`);
    return response.data;
  }

  /**
   * Weight analytics breakdown
   * @param {object} params - { period, start_date, end_date }
   */
  async getWeightAnalytics(params = {}) {
    const response = await apiClient.get(`/analytics/weight${this._buildQueryString(params)}`);
    return response.data;
  }

  /**
   * Goal analytics breakdown
   */
  async getGoalAnalytics() {
    const response = await apiClient.get('/analytics/goals');
    return response.data;
  }

  /**
   * Weekly comparison (Current Week vs Previous Week)
   */
  async getWeeklyComparison() {
    const response = await apiClient.get('/analytics/comparison/weekly');
    return response.data;
  }

  /**
   * Structured weekly report
   * @param {object} params - { week_offset }
   */
  async getWeeklyReport(params = {}) {
    const response = await apiClient.get(`/analytics/reports/weekly${this._buildQueryString(params)}`);
    return response.data;
  }

  /**
   * Structured monthly report
   * @param {number} year - YYYY
   * @param {number} month - 1..12
   */
  async getMonthlyReport(year, month) {
    const response = await apiClient.get(`/analytics/reports/monthly?year=${year}&month=${month}`);
    return response.data;
  }

  /**
   * Factual rule-based observations
   * @param {object} params - { period, start_date, end_date }
   */
  async getInsights(params = {}) {
    const response = await apiClient.get(`/analytics/insights${this._buildQueryString(params)}`);
    return response.data;
  }

  /**
   * Get cached daily snapshot
   * @param {string} date - YYYY-MM-DD
   */
  async getSnapshot(date) {
    const response = await apiClient.get(`/analytics/snapshots/${date}`);
    return response.data;
  }

  /**
   * Refresh and precompute daily snapshot from live data
   * @param {string} date - YYYY-MM-DD
   */
  async refreshSnapshot(date) {
    const response = await apiClient.post(`/analytics/snapshots/${date}/refresh`);
    return response.data;
  }

  /**
   * Trigger CSV download for analytics data
   * @param {string} startDate - YYYY-MM-DD
   * @param {string} endDate - YYYY-MM-DD
   */
  async exportCsv(startDate = '', endDate = '') {
    const params = new URLSearchParams();
    if (startDate) params.append('start_date', startDate);
    if (endDate) params.append('end_date', endDate);
    const qs = params.toString();
    const url = `${API_BASE_URL}/analytics/export/csv${qs ? `?${qs}` : ''}`;

    const token = localStorage.getItem(TOKEN_STORAGE_KEY);
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      }
    });

    if (!res.ok) {
      throw new Error(`Export failed with HTTP status ${res.status}`);
    }

    const blob = await res.blob();
    const downloadUrl = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = downloadUrl;
    a.download = `analytics_export_${startDate || 'all'}_${endDate || 'all'}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(downloadUrl);
  }
}

export const analyticsService = new AnalyticsService();
