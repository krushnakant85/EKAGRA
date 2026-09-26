const AIProvider = require('./aiProvider');
const FallbackProvider = require('./fallbackProvider');

/**
 * Gemini AI Provider
 * Integrates with Google Generative AI (Gemini) REST API.
 * Automatically delegates to FallbackProvider if API key is not configured or on network/API failure.
 */
class GeminiProvider extends AIProvider {
  /**
   * @param {object} config
   * @param {string} config.apiKey
   * @param {string} config.model
   */
  constructor(config = {}) {
    super();
    this.apiKey = config.apiKey || '';
    this.model = config.model || 'gemini-1.5-flash';
    this.fallbackProvider = new FallbackProvider();
  }

  /**
   * Generate response using Gemini REST API with automatic fallback
   * @param {object} params
   * @param {string} params.prompt
   * @param {string} params.systemPrompt
   * @param {Array<object>} params.conversationHistory
   * @param {object} params.context
   * @returns {Promise<{ content: string, provider: string, model: string }>}
   */
  async generateResponse(params) {
    const { prompt, systemPrompt, conversationHistory = [], context = {} } = params;

    // If API key is missing, delegate to fallback provider directly
    if (!this.apiKey || this.apiKey.trim() === '') {
      return this.fallbackProvider.generateResponse({ prompt, context });
    }

    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(this.model)}:generateContent?key=${encodeURIComponent(this.apiKey)}`;

      // Prepare contents array
      const contents = [];

      // Include bounded conversation history
      for (const msg of conversationHistory) {
        if (!msg.content) continue;
        const role = msg.role === 'assistant' ? 'model' : 'user';
        contents.push({
          role,
          parts: [{ text: msg.content }]
        });
      }

      // Add current user prompt
      contents.push({
        role: 'user',
        parts: [{ text: prompt }]
      });

      const body = {
        contents,
        generationConfig: {
          temperature: 0.3,
          maxOutputTokens: 1500
        }
      };

      if (systemPrompt) {
        body.systemInstruction = {
          parts: [{ text: systemPrompt }]
        };
      }

      // Timeout with AbortController
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 15000);

      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(body),
        signal: controller.signal
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        const errorText = await response.text().catch(() => '');
        console.warn(`[GeminiProvider] API error (${response.status}): ${errorText}. Falling back to deterministic provider.`);
        return this.fallbackProvider.generateResponse({ prompt, context });
      }

      const data = await response.json();
      const candidateText = data?.candidates?.[0]?.content?.parts?.[0]?.text;

      if (!candidateText || typeof candidateText !== 'string' || candidateText.trim() === '') {
        console.warn('[GeminiProvider] Empty candidate response. Falling back.');
        return this.fallbackProvider.generateResponse({ prompt, context });
      }

      return {
        provider: 'gemini',
        model: this.model,
        content: candidateText.trim()
      };
    } catch (err) {
      console.warn(`[GeminiProvider] Request failed (${err.message}). Falling back to deterministic provider.`);
      return this.fallbackProvider.generateResponse({ prompt, context });
    }
  }
}

module.exports = GeminiProvider;
