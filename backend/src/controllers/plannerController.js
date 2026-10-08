/**
 * Planner Controller
 * Handles HTTP requests for the Smart Daily Planner
 */

const plannerService = require('../services/plannerService');
const { sendSuccess, sendError } = require('../utils/response.util');
const { HTTP_STATUS } = require('../config/constants');

class PlannerController {
  /**
   * GET /api/planner/today
   * Get plan for today in application timezone (IST)
   */
  async getTodayPlan(req, res, next) {
    try {
      const plan = await plannerService.getDailyPlan(req.user.id, null);
      return sendSuccess(res, plan, "Today's plan retrieved successfully", HTTP_STATUS.OK);
    } catch (error) {
      if (error.statusCode) {
        return sendError(res, error.message, error.statusCode);
      }
      next(error);
    }
  }

  /**
   * GET /api/planner?date=YYYY-MM-DD
   * Get plan for a specific calendar date (or today if omitted)
   */
  async getPlan(req, res, next) {
    try {
      const date = req.query.date || null;
      const plan = await plannerService.getDailyPlan(req.user.id, date);
      return sendSuccess(res, plan, 'Daily plan retrieved successfully', HTTP_STATUS.OK);
    } catch (error) {
      if (error.statusCode) {
        return sendError(res, error.message, error.statusCode);
      }
      next(error);
    }
  }

  /**
   * POST /api/planner/items/:id/complete
   * Mark a planner item as complete
   */
  async completeItem(req, res, next) {
    try {
      const updatedPlan = await plannerService.completeItem(req.user.id, req.params.id);
      return sendSuccess(res, updatedPlan, 'Item completed successfully', HTTP_STATUS.OK);
    } catch (error) {
      if (error.statusCode) {
        return sendError(res, error.message, error.statusCode);
      }
      next(error);
    }
  }

  /**
   * POST /api/planner/items/:id/reopen
   * Reopen a completed planner item
   */
  async reopenItem(req, res, next) {
    try {
      const updatedPlan = await plannerService.reopenItem(req.user.id, req.params.id);
      return sendSuccess(res, updatedPlan, 'Item reopened successfully', HTTP_STATUS.OK);
    } catch (error) {
      if (error.statusCode) {
        return sendError(res, error.message, error.statusCode);
      }
      next(error);
    }
  }
}

module.exports = new PlannerController();
