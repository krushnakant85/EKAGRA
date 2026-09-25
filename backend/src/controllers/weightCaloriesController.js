const weightCaloriesService = require('../services/weightCaloriesService');
const { sendSuccess, sendError } = require('../utils/response.util');
const { HTTP_STATUS } = require('../config/constants');

class WeightCaloriesController {
  // ==========================================================================
  // WEIGHT RECORD CONTROLLERS
  // ==========================================================================

  /**
   * POST /api/weight
   * Log weight record for a specific date
   */
  async logWeight(req, res) {
    try {
      const data = await weightCaloriesService.logWeight(req.user.id, req.body);
      return sendSuccess(res, data, 'Weight recorded successfully', HTTP_STATUS.CREATED);
    } catch (err) {
      return sendError(res, err.message, err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * GET /api/weight
   * Get chronological weight history
   */
  async getWeightHistory(req, res) {
    try {
      const data = await weightCaloriesService.getWeightHistory(req.user.id, req.query);
      return sendSuccess(res, data, 'Weight history retrieved successfully', HTTP_STATUS.OK);
    } catch (err) {
      return sendError(res, err.message, err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * GET /api/weight/summary
   * Get factual weight summary metrics
   */
  async getWeightSummary(req, res) {
    try {
      const data = await weightCaloriesService.getWeightSummary(req.user.id);
      return sendSuccess(res, data, 'Weight summary retrieved successfully', HTTP_STATUS.OK);
    } catch (err) {
      return sendError(res, err.message, err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * GET /api/weight/trend
   * Get weight trend with 7-day moving average
   */
  async getWeightTrend(req, res) {
    try {
      const data = await weightCaloriesService.getWeightTrend(req.user.id, req.query);
      return sendSuccess(res, data, 'Weight trend retrieved successfully', HTTP_STATUS.OK);
    } catch (err) {
      return sendError(res, err.message, err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * GET /api/weight/:date
   * Get weight record for specific date
   */
  async getWeightByDate(req, res) {
    try {
      const data = await weightCaloriesService.getWeightByDate(req.user.id, req.params.date);
      return sendSuccess(res, data, 'Weight record retrieved successfully', HTTP_STATUS.OK);
    } catch (err) {
      return sendError(res, err.message, err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * PUT /api/weight/:date
   * Update weight record for specific date
   */
  async updateWeight(req, res) {
    try {
      const data = await weightCaloriesService.updateWeight(req.user.id, req.params.date, req.body);
      return sendSuccess(res, data, 'Weight record updated successfully', HTTP_STATUS.OK);
    } catch (err) {
      return sendError(res, err.message, err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * DELETE /api/weight/:date
   * Delete weight record for specific date
   */
  async deleteWeight(req, res) {
    try {
      const data = await weightCaloriesService.deleteWeight(req.user.id, req.params.date);
      return sendSuccess(res, data, data.message, HTTP_STATUS.OK);
    } catch (err) {
      return sendError(res, err.message, err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }

  // ==========================================================================
  // CALORIE ESTIMATION & TARGET CONTROLLERS
  // ==========================================================================

  /**
   * GET /api/weight-calories/estimate
   * Get calorie estimation using Java engine and latest weight
   */
  async getCalorieEstimate(req, res) {
    try {
      const data = await weightCaloriesService.getCalorieEstimate(req.user.id, req.query);
      return sendSuccess(res, data, 'Calorie estimate calculated successfully', HTTP_STATUS.OK);
    } catch (err) {
      return sendError(res, err.message, err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * GET /api/weight-calories/targets
   * Get targets breakdown (maintenance, deficit, surplus, custom)
   */
  async getCalorieTargets(req, res) {
    try {
      const data = await weightCaloriesService.getCalorieTargets(req.user.id);
      return sendSuccess(res, data, 'Calorie targets retrieved successfully', HTTP_STATUS.OK);
    } catch (err) {
      return sendError(res, err.message, err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * PUT /api/weight-calories/target
   * Update user-configured calorie target
   */
  async updateCalorieTarget(req, res) {
    try {
      const data = await weightCaloriesService.updateCalorieTarget(req.user.id, req.body);
      return sendSuccess(res, data, 'Calorie target updated successfully', HTTP_STATUS.OK);
    } catch (err) {
      return sendError(res, err.message, err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }

  // ==========================================================================
  // NUTRITION INTEGRATION & ANALYTICS CONTROLLERS
  // ==========================================================================

  /**
   * GET /api/weight-calories/daily-summary?date=YYYY-MM-DD
   * Daily calorie comparison: estimated target vs actual intake
   */
  async getDailyCalorieSummary(req, res) {
    try {
      const now = new Date();
      const pad = n => String(n).padStart(2, '0');
      const defaultDate = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
      const date = req.query.date || defaultDate;

      const data = await weightCaloriesService.getDailyCalorieSummary(req.user.id, date);
      return sendSuccess(res, data, 'Daily calorie summary retrieved successfully', HTTP_STATUS.OK);
    } catch (err) {
      return sendError(res, err.message, err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * GET /api/weight-calories/history
   * Calorie history with target vs consumed comparison
   */
  async getCalorieHistory(req, res) {
    try {
      const data = await weightCaloriesService.getCalorieHistory(req.user.id, req.query);
      return sendSuccess(res, data, 'Calorie history retrieved successfully', HTTP_STATUS.OK);
    } catch (err) {
      return sendError(res, err.message, err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * GET /api/weight-calories/analytics
   * Weight and calorie correlation & adherence analytics
   */
  async getAnalytics(req, res) {
    try {
      const data = await weightCaloriesService.getAnalytics(req.user.id, req.query);
      return sendSuccess(res, data, 'Weight and calorie analytics retrieved successfully', HTTP_STATUS.OK);
    } catch (err) {
      return sendError(res, err.message, err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }
}

module.exports = new WeightCaloriesController();
