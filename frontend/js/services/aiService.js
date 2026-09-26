import { apiClient } from '../core/apiClient.js';

/**
 * Service for Module 12: AI Personal Assistant
 * Handles communication with /api/ai endpoints
 */
class AIService {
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
   * Send chat message
   * @param {object} payload - { message, conversation_id? }
   */
  async chat(payload) {
    const response = await apiClient.post('/ai/chat', payload);
    return response.data;
  }

  /**
   * List conversations
   * @param {object} params - { limit, offset }
   */
  async getConversations(params = {}) {
    const response = await apiClient.get(`/ai/conversations${this._buildQueryString(params)}`);
    return response.data;
  }

  /**
   * Get single conversation with message history
   * @param {number|string} id
   */
  async getConversation(id) {
    const response = await apiClient.get(`/ai/conversations/${id}`);
    return response.data;
  }

  /**
   * Delete conversation
   * @param {number|string} id
   */
  async deleteConversation(id) {
    const response = await apiClient.delete(`/ai/conversations/${id}`);
    return response.data;
  }

  /**
   * Generate daily summary
   */
  async getDailySummary() {
    const response = await apiClient.post('/ai/summary/daily');
    return response.data;
  }

  /**
   * Generate weekly summary
   */
  async getWeeklySummary() {
    const response = await apiClient.post('/ai/summary/weekly');
    return response.data;
  }
}

export const aiService = new AIService();
