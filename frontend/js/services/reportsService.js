import { apiClient } from '../core/apiClient.js';
import { API_BASE_URL, TOKEN_STORAGE_KEY } from '../core/config.js';

/**
 * Service for Module 25: Progress Reports & Period Comparisons
 * Communicates with /api/reports endpoints
 */
class ReportsService {
  /**
   * Helper to build query string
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
   * Fetch full progress report and period-over-period comparisons
   * @param {object} params - { period, start_date, end_date }
   * @returns {Promise<object>}
   */
  async getProgressReport(params = {}) {
    const response = await apiClient.get(`/reports/progress${this._buildQueryString(params)}`);
    return response.data;
  }

  /**
   * Download sanitized CSV export of the progress report
   * @param {object} params - { period, start_date, end_date }
   */
  async downloadReportCsv(params = {}) {
    const qs = this._buildQueryString(params);
    const url = `${API_BASE_URL}/reports/export/csv${qs}`;

    const token = localStorage.getItem(TOKEN_STORAGE_KEY);
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      }
    });

    if (!res.ok) {
      const errorJson = await res.json().catch(() => null);
      throw new Error(errorJson?.message || `Export failed with HTTP ${res.status}`);
    }

    const disposition = res.headers.get('content-disposition');
    let filename = 'progress_report.csv';
    if (disposition && disposition.includes('filename=')) {
      const match = disposition.match(/filename="?([^";]+)"?/);
      if (match && match[1]) {
        filename = match[1];
      }
    }

    const blob = await res.blob();
    const downloadUrl = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = downloadUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(downloadUrl);
  }
}

export const reportsService = new ReportsService();
