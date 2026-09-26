const aiService = require('../services/aiService');
const { sendSuccess, sendError } = require('../utils/response.util');
const { HTTP_STATUS } = require('../config/constants');

class AIController {
  /**
   * POST /api/ai/chat
   * Chat with the personal assistant
   */
  async chat(req, res) {
    try {
      const data = await aiService.chat(req.user.id, req.body);
      return sendSuccess(res, data, 'Response generated successfully', HTTP_STATUS.OK);
    } catch (err) {
      return sendError(res, err.message, err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * GET /api/ai/conversations
   * List conversations for user
   */
  async getConversations(req, res) {
    try {
      const data = await aiService.getConversations(req.user.id, req.query);
      return sendSuccess(res, data, 'Conversations retrieved successfully', HTTP_STATUS.OK);
    } catch (err) {
      return sendError(res, err.message, err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * GET /api/ai/conversations/:id
   * Get single conversation with message history
   */
  async getConversation(req, res) {
    try {
      const data = await aiService.getConversation(req.user.id, req.params.id);
      return sendSuccess(res, data, 'Conversation retrieved successfully', HTTP_STATUS.OK);
    } catch (err) {
      return sendError(res, err.message, err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * DELETE /api/ai/conversations/:id
   * Delete conversation
   */
  async deleteConversation(req, res) {
    try {
      await aiService.deleteConversation(req.user.id, req.params.id);
      return sendSuccess(res, { deleted: true }, 'Conversation deleted successfully', HTTP_STATUS.OK);
    } catch (err) {
      return sendError(res, err.message, err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * POST /api/ai/summary/daily
   * Generate factual daily summary
   */
  async getDailySummary(req, res) {
    try {
      const data = await aiService.generateDailySummary(req.user.id);
      return sendSuccess(res, data, 'Daily summary generated successfully', HTTP_STATUS.OK);
    } catch (err) {
      return sendError(res, err.message, err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * POST /api/ai/summary/weekly
   * Generate factual weekly review
   */
  async getWeeklySummary(req, res) {
    try {
      const data = await aiService.generateWeeklySummary(req.user.id);
      return sendSuccess(res, data, 'Weekly summary generated successfully', HTTP_STATUS.OK);
    } catch (err) {
      return sendError(res, err.message, err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }
}

module.exports = new AIController();
