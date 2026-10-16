/**
 * EKAGRA - AI Coach Frontend Service
 * Module 26: DHRUV AI Coach
 *
 * Client API wrapper for communicating with /api/coach endpoints.
 * Supports standard JSON responses and SSE streaming with AbortController.
 */

import { apiClient } from '../core/apiClient.js';
import { API_BASE_URL, TOKEN_STORAGE_KEY } from '../core/config.js';

class CoachService {
  /**
   * Fetch current AI Coach configuration and capabilities status
   * @returns {Promise<object>} Status data payload
   */
  async getStatus() {
    const response = await apiClient.get('/coach/status');
    return response.data;
  }

  /**
   * Send a chat message to the AI Coach (standard JSON)
   * @param {object} params
   * @param {string} params.message - Current user query (1 to 500 chars)
   * @param {Array<{role: string, content: string}>} [params.history=[]] - Bounded conversation history
   * @param {string} [params.domain='all'] - Domain category filter
   * @param {string} [params.focus] - Focus area parameter
   * @returns {Promise<object>} Response data payload with reply, domains, period, suggestions, badge
   */
  async chat({ message, history = [], domain = 'all', focus }) {
    const focusValue = focus || domain || 'all';
    const response = await apiClient.post('/coach/chat', {
      message,
      history,
      domain: focusValue,
      focus: focusValue
    });
    return response.data;
  }

  /**
   * Send a chat message with token-by-token streaming
   * Falls back to standard JSON chat if streaming is not supported.
   * @param {object} params
   * @param {Function} onToken - Callback for each token string: (token) => void
   * @param {AbortSignal} [signal] - AbortSignal to cancel in-flight stream
   * @returns {Promise<object>} Final response object
   */
  async chatStream({ message, history = [], domain = 'all', focus }, onToken, signal) {
    const focusValue = focus || domain || 'all';
    const url = `${API_BASE_URL}/coach/chat?stream=true`;
    const token = localStorage.getItem(TOKEN_STORAGE_KEY);

    const headers = {
      'Content-Type': 'application/json',
      'Accept': 'text/event-stream'
    };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    let response;
    try {
      response = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          message,
          history,
          domain: focusValue,
          focus: focusValue,
          stream: true
        }),
        signal
      });
    } catch (netErr) {
      if (netErr.name === 'AbortError') {
        throw netErr;
      }
      // If streaming fetch fails, fall back to normal chat
      return this.chat({ message, history, domain, focus });
    }

    if (!response.ok) {
      let errData = null;
      try {
        errData = await response.json();
      } catch (_) {}
      const errMsg = errData?.message || errData?.error?.message || `Server error (${response.status})`;
      const err = new Error(errMsg);
      err.status = response.status;
      err.data = errData;
      throw err;
    }

    const contentType = response.headers.get('content-type') || '';
    if (!contentType.includes('text/event-stream') || !response.body) {
      // Non-stream response fallback
      const json = await response.json();
      return json.data || json;
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    let finalPayload = null;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith(':')) continue;
        if (trimmed.startsWith('data: ')) {
          try {
            const data = JSON.parse(trimmed.slice(6));
            if (data.token && typeof onToken === 'function') {
              onToken(data.token);
            }
            if (data.done) {
              finalPayload = data;
            }
            if (data.error) {
              const err = new Error(data.error);
              err.code = data.code;
              throw err;
            }
          } catch (jsonErr) {
            if (jsonErr.message && !jsonErr.message.includes('JSON')) {
              throw jsonErr;
            }
          }
        }
      }
    }

    if (!finalPayload) {
      finalPayload = {
        reply: '',
        badge: 'Based on your data',
        source: 'deterministic'
      };
    }

    return finalPayload;
  }
}

export const coachService = new CoachService();
