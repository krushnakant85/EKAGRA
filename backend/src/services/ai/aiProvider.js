/**
 * AI Provider Base Interface
 */
class AIProvider {
  /**
   * Generate an assistant response
   * @param {object} params
   * @param {string} params.prompt - Formatted user prompt
   * @param {string} params.systemPrompt - System instruction prompt
   * @param {Array<object>} params.conversationHistory - Bounded message history [{ role, content }]
   * @param {object} params.context - Structured user context
   * @returns {Promise<{ content: string, provider: string, model: string }>}
   */
  async generateResponse(params) {
    throw new Error('generateResponse must be implemented by concrete subclass');
  }
}

module.exports = AIProvider;
