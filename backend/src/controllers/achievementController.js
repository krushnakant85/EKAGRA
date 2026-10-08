/**
 * Student Life OS - Achievement Controller
 *
 * Module 21: Achievements, Streaks & Milestones
 * Handles user-scoped HTTP requests for achievements, streaks, and reconciliations.
 */

const achievementService = require('../services/achievementService');
const { sendSuccess, sendError } = require('../utils/response.util');
const { HTTP_STATUS } = require('../config/constants');

class AchievementController {
  /**
   * GET /api/achievements
   * Get all achievements with user unlock status and real progress
   */
  async getAchievements(req, res, next) {
    try {
      const category = req.query.category || null;
      const achievements = await achievementService.getAchievements(req.user.id, category);
      return sendSuccess(res, achievements, 'Achievements retrieved successfully', HTTP_STATUS.OK);
    } catch (error) {
      if (error.statusCode) {
        return sendError(res, error.message, error.statusCode);
      }
      next(error);
    }
  }

  /**
   * GET /api/achievements/summary
   * Get achievement summary, recent unlocks, and active streaks
   */
  async getSummary(req, res, next) {
    try {
      const summary = await achievementService.getSummary(req.user.id);
      return sendSuccess(res, summary, 'Achievement summary retrieved successfully', HTTP_STATUS.OK);
    } catch (error) {
      if (error.statusCode) {
        return sendError(res, error.message, error.statusCode);
      }
      next(error);
    }
  }

  /**
   * GET /api/achievements/streaks
   * Get current and longest streaks across domains
   */
  async getStreaks(req, res, next) {
    try {
      const streaks = await achievementService.getStreaks(req.user.id);
      return sendSuccess(res, streaks, 'Streaks retrieved successfully', HTTP_STATUS.OK);
    } catch (error) {
      if (error.statusCode) {
        return sendError(res, error.message, error.statusCode);
      }
      next(error);
    }
  }

  /**
   * POST /api/achievements/reconcile
   * Reconcile/recalculate achievements for user based on historical data
   */
  async reconcile(req, res, next) {
    try {
      const result = await achievementService.reconcileUserAchievements(req.user.id);
      return sendSuccess(res, result, 'Achievements reconciled successfully', HTTP_STATUS.OK);
    } catch (error) {
      if (error.statusCode) {
        return sendError(res, error.message, error.statusCode);
      }
      next(error);
    }
  }
}

module.exports = new AchievementController();
