const codingService = require('../services/codingService');
const { sendSuccess, sendError } = require('../utils/response.util');
const { HTTP_STATUS } = require('../config/constants');

/**
 * Controller handling HTTP requests for Coding Tracker
 */
class CodingController {
  /**
   * POST /api/coding/logs
   * Create a new coding log
   */
  async createLog(req, res, next) {
    try {
      const userId = req.user.id;
      const log = await codingService.createLog(userId, req.body);
      return sendSuccess(
        res,
        log,
        'Coding log created successfully',
        HTTP_STATUS.CREATED
      );
    } catch (error) {
      if (error.statusCode) {
        return sendError(res, error.message, error.statusCode);
      }
      next(error);
    }
  }

  /**
   * GET /api/coding/logs
   * List coding logs with optional filters (platform, topic, start_date, end_date)
   */
  async getLogs(req, res, next) {
    try {
      const userId = req.user.id;
      const filters = {
        platform: req.query.platform,
        topic: req.query.topic || req.query.topic_tag,
        start_date: req.query.start_date || req.query.from || req.query.from_date,
        end_date: req.query.end_date || req.query.to || req.query.to_date
      };
      const logs = await codingService.getLogs(userId, filters);
      return sendSuccess(
        res,
        logs,
        'Coding logs retrieved successfully',
        HTTP_STATUS.OK
      );
    } catch (error) {
      if (error.statusCode) {
        return sendError(res, error.message, error.statusCode);
      }
      next(error);
    }
  }

  /**
   * GET /api/coding/logs/:id
   * Get single coding log by ID
   */
  async getLogById(req, res, next) {
    try {
      const userId = req.user.id;
      const { id } = req.params;
      const log = await codingService.getLogById(id, userId);
      return sendSuccess(
        res,
        log,
        'Coding log retrieved successfully',
        HTTP_STATUS.OK
      );
    } catch (error) {
      if (error.statusCode) {
        return sendError(res, error.message, error.statusCode);
      }
      next(error);
    }
  }

  /**
   * PUT /api/coding/logs/:id
   * Update a coding log by ID
   */
  async updateLog(req, res, next) {
    try {
      const userId = req.user.id;
      const { id } = req.params;
      const updatedLog = await codingService.updateLog(id, userId, req.body);
      return sendSuccess(
        res,
        updatedLog,
        'Coding log updated successfully',
        HTTP_STATUS.OK
      );
    } catch (error) {
      if (error.statusCode) {
        return sendError(res, error.message, error.statusCode);
      }
      next(error);
    }
  }

  /**
   * DELETE /api/coding/logs/:id
   * Delete a coding log by ID
   */
  async deleteLog(req, res, next) {
    try {
      const userId = req.user.id;
      const { id } = req.params;
      await codingService.deleteLog(id, userId);
      return sendSuccess(
        res,
        { id: Number(id) },
        'Coding log deleted successfully',
        HTTP_STATUS.OK
      );
    } catch (error) {
      if (error.statusCode) {
        return sendError(res, error.message, error.statusCode);
      }
      next(error);
    }
  }

  /**
   * GET /api/coding/stats
   * Fetch aggregated statistics (today, week, month, all_time)
   */
  async getStats(req, res, next) {
    try {
      const userId = req.user.id;
      const stats = await codingService.getStats(userId);
      return sendSuccess(
        res,
        stats,
        'Coding statistics retrieved successfully',
        HTTP_STATUS.OK
      );
    } catch (error) {
      if (error.statusCode) {
        return sendError(res, error.message, error.statusCode);
      }
      next(error);
    }
  }

  /**
   * GET /api/coding/trends
   * Fetch daily aggregated activity trend (7d, 30d, 90d)
   */
  async getTrends(req, res, next) {
    try {
      const userId = req.user.id;
      const period = req.query.period || '7d';
      const trends = await codingService.getTrends(userId, period);
      return sendSuccess(
        res,
        trends,
        'Coding trends retrieved successfully',
        HTTP_STATUS.OK
      );
    } catch (error) {
      if (error.statusCode) {
        return sendError(res, error.message, error.statusCode);
      }
      next(error);
    }
  }

  /**
   * GET /api/coding/topics
   * Fetch topic-wise problem count and minutes breakdown
   */
  async getTopics(req, res, next) {
    try {
      const userId = req.user.id;
      const topics = await codingService.getTopics(userId);
      return sendSuccess(
        res,
        topics,
        'Topic breakdown retrieved successfully',
        HTTP_STATUS.OK
      );
    } catch (error) {
      if (error.statusCode) {
        return sendError(res, error.message, error.statusCode);
      }
      next(error);
    }
  }

  /**
   * GET /api/coding/platforms
   * Fetch platform-wise problem count and minutes breakdown
   */
  async getPlatforms(req, res, next) {
    try {
      const userId = req.user.id;
      const platforms = await codingService.getPlatforms(userId);
      return sendSuccess(
        res,
        platforms,
        'Platform breakdown retrieved successfully',
        HTTP_STATUS.OK
      );
    } catch (error) {
      if (error.statusCode) {
        return sendError(res, error.message, error.statusCode);
      }
      next(error);
    }
  }

  /**
   * GET /api/coding/streak
   * Fetch current and longest consecutive coding streaks
   */
  async getStreak(req, res, next) {
    try {
      const userId = req.user.id;
      const streak = await codingService.getStreak(userId);
      return sendSuccess(
        res,
        streak,
        'Coding streak retrieved successfully',
        HTTP_STATUS.OK
      );
    } catch (error) {
      if (error.statusCode) {
        return sendError(res, error.message, error.statusCode);
      }
      next(error);
    }
  }
}

module.exports = new CodingController();
