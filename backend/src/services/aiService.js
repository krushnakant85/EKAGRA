const aiRepo = require('../repositories/aiRepository');
const contextService = require('./ai/contextService');
const promptService = require('./ai/promptService');
const FallbackProvider = require('./ai/fallbackProvider');
const GeminiProvider = require('./ai/geminiProvider');
const { ai: aiConfig } = require('../config/environment');
const { HTTP_STATUS } = require('../config/constants');
const { isValidIntegerId } = require('../utils/validation.util');

/**
 * AI Service Facade & Orchestrator
 */
class AIService {
  constructor() {
    this.fallbackProvider = new FallbackProvider();
    this._initProvider();
  }

  /**
   * Initialize configured AI Provider
   */
  _initProvider() {
    const providerName = (aiConfig.provider || 'gemini').toLowerCase().trim();
    if (providerName === 'gemini') {
      this.provider = new GeminiProvider({
        apiKey: aiConfig.geminiApiKey,
        model: aiConfig.model
      });
    } else {
      this.provider = this.fallbackProvider;
    }
  }

  /**
   * Allow dynamic provider override (useful for testing or switching mode)
   */
  setProvider(providerInstance) {
    this.provider = providerInstance;
  }

  /**
   * Helper: throw an HTTP error with specific status code
   */
  _throwError(message, statusCode = HTTP_STATUS.BAD_REQUEST) {
    const error = new Error(message);
    error.statusCode = statusCode;
    throw error;
  }

  /**
   * Process a chat message from user
   * @param {number} userId - Authenticated user ID
   * @param {object} payload
   * @param {string} payload.message
   * @param {number|string} [payload.conversation_id]
   * @returns {Promise<object>}
   */
  async chat(userId, payload = {}) {
    const { message, conversation_id } = payload;

    // 1. Message validations
    if (message === undefined || message === null) {
      this._throwError('Message is required', HTTP_STATUS.BAD_REQUEST);
    }

    if (typeof message !== 'string' || message.trim() === '') {
      this._throwError('Message cannot be empty or whitespace only', HTTP_STATUS.BAD_REQUEST);
    }

    const trimmedMessage = message.trim();
    const maxLen = aiConfig.maxMessageLength || 4000;
    if (trimmedMessage.length > maxLen) {
      this._throwError(`Message exceeds maximum length of ${maxLen} characters`, HTTP_STATUS.BAD_REQUEST);
    }

    // 2. Resolve or create conversation
    let conversation = null;
    let isNewConversation = false;

    if (conversation_id !== undefined && conversation_id !== null && String(conversation_id).trim() !== '') {
      if (!isValidIntegerId(conversation_id)) {
        this._throwError('Invalid conversation_id', HTTP_STATUS.BAD_REQUEST);
      }
      const convId = Number(conversation_id);

      conversation = await aiRepo.findConversationById(convId);
      if (!conversation) {
        this._throwError('Conversation not found', HTTP_STATUS.NOT_FOUND);
      }

      if (Number(conversation.user_id) !== Number(userId)) {
        this._throwError('Access denied: You do not own this conversation', HTTP_STATUS.FORBIDDEN);
      }
    } else {
      // Auto-generate title from first 35 chars
      let title = trimmedMessage.slice(0, 35).trim();
      if (trimmedMessage.length > 35) title += '...';
      title = title.replace(/\n+/g, ' ');
      conversation = await aiRepo.createConversation(userId, title);
      isNewConversation = true;
    }

    // 3. Save incoming user message
    await aiRepo.createMessage(conversation.id, 'user', trimmedMessage);

    // 4. Fetch bounded conversation history
    const maxHistory = aiConfig.maxHistoryMessages || 15;
    const rawHistory = await aiRepo.getConversationMessages(conversation.id, maxHistory);
    // Exclude the message we just saved so it's not duplicated in prompt
    const conversationHistory = rawHistory
      .slice(0, -1)
      .map((m) => ({ role: m.role, content: m.content }));

    // 5. Gather contextual user data
    const context = await contextService.buildContext(userId, trimmedMessage);

    // 6. Build prompts
    const systemPrompt = promptService.getSystemPrompt();
    const formattedPrompt = promptService.formatUserPrompt(trimmedMessage, context);

    // 7. Generate assistant response
    let responseObj;
    try {
      responseObj = await this.provider.generateResponse({
        prompt: formattedPrompt,
        systemPrompt,
        conversationHistory,
        context
      });
    } catch (err) {
      console.warn(`[AIService] Provider failed: ${err.message}. Invoking fallback provider.`);
      responseObj = await this.fallbackProvider.generateResponse({
        prompt: formattedPrompt,
        context
      });
    }

    const assistantContent = responseObj?.content || "I'm having trouble analyzing your request right now. Your tracked data is safe.";

    // 8. Save assistant message
    const savedAssistantMsg = await aiRepo.createMessage(conversation.id, 'assistant', assistantContent);

    // 9. Update conversation timestamp
    await aiRepo.updateConversation(conversation.id);

    return {
      conversation_id: conversation.id,
      is_new: isNewConversation,
      title: conversation.title,
      message: {
        id: savedAssistantMsg.id,
        role: savedAssistantMsg.role,
        content: savedAssistantMsg.content,
        created_at: savedAssistantMsg.created_at
      }
    };
  }

  /**
   * Get all conversations for a user
   */
  async getConversations(userId, query = {}) {
    const limit = Math.min(100, Math.max(1, parseInt(query.limit || '50', 10)));
    const offset = Math.max(0, parseInt(query.offset || '0', 10));
    return aiRepo.findConversationsByUser(userId, limit, offset);
  }

  /**
   * Get single conversation with message history
   */
  async getConversation(userId, conversationId) {
    if (!isValidIntegerId(conversationId)) {
      this._throwError('Invalid conversation ID', HTTP_STATUS.BAD_REQUEST);
    }
    const convId = Number(conversationId);

    const conv = await aiRepo.findConversationById(convId);
    if (!conv) {
      this._throwError('Conversation not found', HTTP_STATUS.NOT_FOUND);
    }

    if (Number(conv.user_id) !== Number(userId)) {
      this._throwError('Access denied: You do not own this conversation', HTTP_STATUS.FORBIDDEN);
    }

    const messages = await aiRepo.getConversationMessages(convId, 100);
    return {
      ...conv,
      messages
    };
  }

  /**
   * Delete a conversation
   */
  async deleteConversation(userId, conversationId) {
    if (!isValidIntegerId(conversationId)) {
      this._throwError('Invalid conversation ID', HTTP_STATUS.BAD_REQUEST);
    }
    const convId = Number(conversationId);

    const conv = await aiRepo.findConversationById(convId);
    if (!conv) {
      this._throwError('Conversation not found', HTTP_STATUS.NOT_FOUND);
    }

    if (Number(conv.user_id) !== Number(userId)) {
      this._throwError('Access denied: You do not own this conversation', HTTP_STATUS.FORBIDDEN);
    }

    return aiRepo.deleteConversation(convId, userId);
  }

  /**
   * Generate daily summary
   */
  async generateDailySummary(userId) {
    const context = await contextService.buildContext(userId, 'daily summary');
    const systemPrompt = promptService.getSystemPrompt();
    const prompt = promptService.formatUserPrompt('Generate today daily summary with tracked metrics and planning suggestions.', context);

    let res;
    try {
      res = await this.provider.generateResponse({ prompt, systemPrompt, context });
    } catch {
      res = await this.fallbackProvider.generateResponse({ prompt, context });
    }

    return {
      date: context.date,
      summary: res.content,
      data: context.dashboard || {},
      provider: res.provider
    };
  }

  /**
   * Generate weekly summary
   */
  async generateWeeklySummary(userId) {
    const context = await contextService.buildContext(userId, 'weekly review');
    const systemPrompt = promptService.getSystemPrompt();
    const prompt = promptService.formatUserPrompt('Generate weekly performance review with comparison against previous week and next week suggestions.', context);

    let res;
    try {
      res = await this.provider.generateResponse({ prompt, systemPrompt, context });
    } catch {
      res = await this.fallbackProvider.generateResponse({ prompt, context });
    }

    return {
      date: context.date,
      summary: res.content,
      analytics: context.analytics || {},
      comparison: context.weeklyComparison || {},
      provider: res.provider
    };
  }
}

module.exports = new AIService();
