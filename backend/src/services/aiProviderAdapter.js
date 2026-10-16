/**
 * EKAGRA - AI Provider Adapter
 * Module 26: DHRUV AI Coach
 *
 * Lightweight, replaceable OpenAI-compatible HTTP client adapter.
 * Uses native Node fetch and AbortController with bounded timeouts,
 * token controls, robust error mapping, and test mocking support.
 */

const { aiCoach } = require('../config/environment');

class AIProviderAdapter {
  constructor() {
    this._mockHandler = null;
  }

  /**
   * Set mock handler for deterministic automated testing
   * @param {Function} handler (params) => Promise<{ content, model, usage }>
   */
  setMockHandler(handler) {
    this._mockHandler = handler;
  }

  /**
   * Reset mock handler
   */
  resetMockHandler() {
    this._mockHandler = null;
  }

  /**
   * Check whether an active AI provider API key is configured
   * @returns {boolean}
   */
  isConfigured() {
    return Boolean(aiCoach.enabled && aiCoach.apiKey && aiCoach.apiKey.trim().length > 0);
  }

  /**
   * Get safe configuration metadata (secrets strictly omitted)
   * @returns {object}
   */
  getConfig() {
    return {
      enabled: Boolean(aiCoach.enabled),
      configured: this.isConfigured(),
      model: aiCoach.model,
      baseUrl: aiCoach.baseUrl,
      timeoutMs: aiCoach.timeoutMs,
      maxTokens: aiCoach.maxTokens,
      maxInputLength: aiCoach.maxInputLength,
      temperature: aiCoach.temperature
    };
  }

  /**
   * Send chat completion request to the configured provider
   * @param {object} options
   * @param {Array<{role: string, content: string}>} options.messages
   * @param {number} [options.maxTokens]
   * @param {number} [options.temperature]
   * @param {string} [options.model]
   * @returns {Promise<{ content: string, model: string, usage: object|null }>}
   */
  async sendChatCompletion(options = {}) {
    const {
      messages,
      maxTokens = aiCoach.maxTokens,
      temperature = aiCoach.temperature,
      model = aiCoach.model
    } = options;

    if (!Array.isArray(messages) || messages.length === 0) {
      const err = new Error('Messages array is required for chat completion');
      err.code = 'INVALID_MESSAGES';
      err.statusCode = 400;
      throw err;
    }

    // Delegate to test mock handler if registered
    if (typeof this._mockHandler === 'function') {
      return this._mockHandler({
        messages,
        maxTokens,
        temperature,
        model
      });
    }

    // Check if feature is enabled
    if (!aiCoach.enabled) {
      const err = new Error('AI Coach feature is currently disabled');
      err.code = 'AI_COACH_DISABLED';
      err.statusCode = 503;
      throw err;
    }

    // Check if provider API key is present
    if (!aiCoach.apiKey || aiCoach.apiKey.trim().length === 0) {
      const err = new Error('AI Coach provider API key is not configured');
      err.code = 'AI_COACH_NOT_CONFIGURED';
      err.statusCode = 503;
      throw err;
    }

    const endpoint = `${aiCoach.baseUrl.replace(/\/+$/, '')}/chat/completions`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), aiCoach.timeoutMs);

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${aiCoach.apiKey.trim()}`
        },
        body: JSON.stringify({
          model,
          messages,
          max_tokens: maxTokens,
          temperature
        }),
        signal: controller.signal
      });

      if (!response.ok) {
        let errMessage = `AI Coach provider error (${response.status})`;
        let errCode = 'AI_COACH_PROVIDER_ERROR';
        let statusCode = 502;

        if (response.status === 401 || response.status === 403) {
          errMessage = 'AI Coach authentication failed. Please verify provider credentials.';
          errCode = 'AI_COACH_AUTH_ERROR';
        } else if (response.status === 429) {
          errMessage = 'AI Coach rate limit reached by provider. Please wait a moment before trying again.';
          errCode = 'AI_COACH_PROVIDER_RATE_LIMIT';
          statusCode = 429;
        } else if (response.status >= 500) {
          errMessage = 'AI Coach provider service error. Please try again later.';
          errCode = 'AI_COACH_PROVIDER_UNAVAILABLE';
        }

        const err = new Error(errMessage);
        err.code = errCode;
        err.statusCode = statusCode;
        throw err;
      }

      let data;
      try {
        data = await response.json();
      } catch (jsonErr) {
        const err = new Error('AI Coach provider returned an unparseable response');
        err.code = 'AI_COACH_MALFORMED_RESPONSE';
        err.statusCode = 502;
        throw err;
      }

      if (!data || !Array.isArray(data.choices) || data.choices.length === 0 || !data.choices[0].message || typeof data.choices[0].message.content !== 'string') {
        const err = new Error('AI Coach provider returned an invalid response structure');
        err.code = 'AI_COACH_MALFORMED_RESPONSE';
        err.statusCode = 502;
        throw err;
      }

      return {
        content: data.choices[0].message.content.trim(),
        model: data.model || model,
        usage: data.usage || null
      };
    } catch (err) {
      if (err.name === 'AbortError') {
        const timeoutErr = new Error('AI Coach request timed out. Please try again.');
        timeoutErr.code = 'AI_COACH_TIMEOUT';
        timeoutErr.statusCode = 504;
        throw timeoutErr;
      }

      if (err.code && err.statusCode) {
        throw err;
      }

      const netErr = new Error('AI Coach network connection failed');
      netErr.code = 'AI_COACH_NETWORK_ERROR';
      netErr.statusCode = 502;
      throw netErr;
    } finally {
      clearTimeout(timeout);
    }
  }

  /**
   * Stream chat completion tokens from configured provider
   * @param {object} options
   * @param {Array<{role: string, content: string}>} options.messages
   * @param {number} [options.maxTokens]
   * @param {number} [options.temperature]
   * @param {string} [options.model]
   * @param {Function} onChunk - (token: string) => void
   * @param {AbortSignal} [externalSignal]
   * @returns {Promise<{ content: string, model: string }>}
   */
  async sendChatCompletionStream(options = {}, onChunk, externalSignal) {
    const {
      messages,
      maxTokens = aiCoach.maxTokens,
      temperature = aiCoach.temperature,
      model = aiCoach.model
    } = options;

    if (!Array.isArray(messages) || messages.length === 0) {
      const err = new Error('Messages array is required for chat completion');
      err.code = 'INVALID_MESSAGES';
      err.statusCode = 400;
      throw err;
    }

    if (typeof this._mockHandler === 'function') {
      const res = await this._mockHandler({ messages, maxTokens, temperature, model });
      const fullText = (res && res.content) || '';
      if (typeof onChunk === 'function' && fullText) {
        const words = fullText.split(' ');
        for (let i = 0; i < words.length; i++) {
          const piece = i === words.length - 1 ? words[i] : words[i] + ' ';
          onChunk(piece);
        }
      }
      return { content: fullText, model: res.model || model };
    }

    if (!aiCoach.enabled) {
      const err = new Error('AI Coach feature is currently disabled');
      err.code = 'AI_COACH_DISABLED';
      err.statusCode = 503;
      throw err;
    }

    if (!aiCoach.apiKey || aiCoach.apiKey.trim().length === 0) {
      const err = new Error('AI Coach provider API key is not configured');
      err.code = 'AI_COACH_NOT_CONFIGURED';
      err.statusCode = 503;
      throw err;
    }

    const endpoint = `${aiCoach.baseUrl.replace(/\/+$/, '')}/chat/completions`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), aiCoach.timeoutMs);

    if (externalSignal) {
      externalSignal.addEventListener('abort', () => controller.abort(), { once: true });
    }

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${aiCoach.apiKey.trim()}`
        },
        body: JSON.stringify({
          model,
          messages,
          max_tokens: maxTokens,
          temperature,
          stream: true
        }),
        signal: controller.signal
      });

      if (!response.ok) {
        let errMessage = `AI Coach provider error (${response.status})`;
        let errCode = 'AI_COACH_PROVIDER_ERROR';
        let statusCode = 502;

        if (response.status === 401 || response.status === 403) {
          errMessage = 'AI Coach authentication failed. Please verify provider credentials.';
          errCode = 'AI_COACH_AUTH_ERROR';
        } else if (response.status === 429) {
          errMessage = 'AI Coach rate limit reached by provider. Please wait a moment before trying again.';
          errCode = 'AI_COACH_PROVIDER_RATE_LIMIT';
          statusCode = 429;
        } else if (response.status >= 500) {
          errMessage = 'AI Coach provider service error. Please try again later.';
          errCode = 'AI_COACH_PROVIDER_UNAVAILABLE';
        }

        const err = new Error(errMessage);
        err.code = errCode;
        err.statusCode = statusCode;
        throw err;
      }

      if (!response.body) {
        throw new Error('Response body stream is not available');
      }

      let fullContent = '';
      const reader = response.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed || trimmed.startsWith(':')) continue;
          if (trimmed === 'data: [DONE]') continue;
          if (trimmed.startsWith('data: ')) {
            try {
              const data = JSON.parse(trimmed.slice(6));
              const delta = data.choices?.[0]?.delta?.content;
              if (delta) {
                fullContent += delta;
                if (typeof onChunk === 'function') {
                  onChunk(delta);
                }
              }
            } catch (_) {}
          }
        }
      }

      return {
        content: fullContent.trim(),
        model
      };
    } catch (err) {
      if (err.name === 'AbortError') {
        if (externalSignal?.aborted) {
          const abortErr = new Error('Request aborted by client');
          abortErr.code = 'REQUEST_ABORTED';
          abortErr.statusCode = 499;
          throw abortErr;
        }
        const timeoutErr = new Error('AI Coach request timed out. Please try again.');
        timeoutErr.code = 'AI_COACH_TIMEOUT';
        timeoutErr.statusCode = 504;
        throw timeoutErr;
      }

      if (err.code && err.statusCode) {
        throw err;
      }

      const netErr = new Error('AI Coach network connection failed');
      netErr.code = 'AI_COACH_NETWORK_ERROR';
      netErr.statusCode = 502;
      throw netErr;
    } finally {
      clearTimeout(timeout);
    }
  }
}

module.exports = new AIProviderAdapter();
