const analyticsService = require('../services/analyticsService');
const { sendSuccess, sendError } = require('../utils/response.util');
const { HTTP_STATUS } = require('../config/constants');

class AnalyticsController {
  /**
   * GET /api/analytics/summary
   */
  async getSummary(req, res) {
    try {
      const data = await analyticsService.getSummary(req.user.id, req.query);
      return sendSuccess(res, data, 'Analytics summary retrieved successfully', HTTP_STATUS.OK);
    } catch (err) {
      return sendError(res, err.message, err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * GET /api/analytics/trends
   */
  async getTrends(req, res) {
    try {
      const data = await analyticsService.getTrends(req.user.id, req.query);
      return sendSuccess(res, data, 'Daily trends retrieved successfully', HTTP_STATUS.OK);
    } catch (err) {
      return sendError(res, err.message, err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * GET /api/analytics/time-distribution
   */
  async getTimeDistribution(req, res) {
    try {
      const data = await analyticsService.getTimeDistribution(req.user.id, req.query);
      return sendSuccess(res, data, 'Time distribution retrieved successfully', HTTP_STATUS.OK);
    } catch (err) {
      return sendError(res, err.message, err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * GET /api/analytics/learning
   */
  async getLearningAnalytics(req, res) {
    try {
      const data = await analyticsService.getLearningAnalytics(req.user.id, req.query);
      return sendSuccess(res, data, 'Learning analytics retrieved successfully', HTTP_STATUS.OK);
    } catch (err) {
      return sendError(res, err.message, err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * GET /api/analytics/coding
   */
  async getCodingAnalytics(req, res) {
    try {
      const data = await analyticsService.getCodingAnalytics(req.user.id, req.query);
      return sendSuccess(res, data, 'Coding analytics retrieved successfully', HTTP_STATUS.OK);
    } catch (err) {
      return sendError(res, err.message, err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * GET /api/analytics/productivity
   */
  async getProductivityAnalytics(req, res) {
    try {
      const data = await analyticsService.getProductivityAnalytics(req.user.id, req.query);
      return sendSuccess(res, data, 'Productivity analytics retrieved successfully', HTTP_STATUS.OK);
    } catch (err) {
      return sendError(res, err.message, err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * GET /api/analytics/fitness
   */
  async getFitnessAnalytics(req, res) {
    try {
      const data = await analyticsService.getFitnessAnalytics(req.user.id, req.query);
      return sendSuccess(res, data, 'Fitness analytics retrieved successfully', HTTP_STATUS.OK);
    } catch (err) {
      return sendError(res, err.message, err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * GET /api/analytics/nutrition
   */
  async getNutritionAnalytics(req, res) {
    try {
      const data = await analyticsService.getNutritionAnalytics(req.user.id, req.query);
      return sendSuccess(res, data, 'Nutrition analytics retrieved successfully', HTTP_STATUS.OK);
    } catch (err) {
      return sendError(res, err.message, err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * GET /api/analytics/weight
   */
  async getWeightAnalytics(req, res) {
    try {
      const data = await analyticsService.getWeightAnalytics(req.user.id, req.query);
      return sendSuccess(res, data, 'Weight analytics retrieved successfully', HTTP_STATUS.OK);
    } catch (err) {
      return sendError(res, err.message, err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * GET /api/analytics/goals
   */
  async getGoalAnalytics(req, res) {
    try {
      const data = await analyticsService.getGoalAnalytics(req.user.id);
      return sendSuccess(res, data, 'Goal analytics retrieved successfully', HTTP_STATUS.OK);
    } catch (err) {
      return sendError(res, err.message, err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * GET /api/analytics/comparison/weekly
   */
  async getWeeklyComparison(req, res) {
    try {
      const data = await analyticsService.getWeeklyComparison(req.user.id);
      return sendSuccess(res, data, 'Weekly comparison retrieved successfully', HTTP_STATUS.OK);
    } catch (err) {
      return sendError(res, err.message, err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * GET /api/analytics/reports/weekly
   */
  async getWeeklyReport(req, res) {
    try {
      const data = await analyticsService.getWeeklyReport(req.user.id, req.query);
      return sendSuccess(res, data, 'Weekly report retrieved successfully', HTTP_STATUS.OK);
    } catch (err) {
      return sendError(res, err.message, err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * GET /api/analytics/reports/monthly
   */
  async getMonthlyReport(req, res) {
    try {
      const data = await analyticsService.getMonthlyReport(req.user.id, req.query);
      return sendSuccess(res, data, 'Monthly report retrieved successfully', HTTP_STATUS.OK);
    } catch (err) {
      return sendError(res, err.message, err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * GET /api/analytics/insights
   */
  async getInsights(req, res) {
    try {
      const data = await analyticsService.getInsights(req.user.id, req.query);
      return sendSuccess(res, data, 'Factual insights retrieved successfully', HTTP_STATUS.OK);
    } catch (err) {
      return sendError(res, err.message, err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * GET /api/analytics/snapshots/:date
   */
  async getDailySnapshot(req, res) {
    try {
      const data = await analyticsService.getDailySnapshot(req.user.id, req.params.date);
      return sendSuccess(res, data, 'Daily snapshot retrieved successfully', HTTP_STATUS.OK);
    } catch (err) {
      return sendError(res, err.message, err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * POST /api/analytics/snapshots/:date/refresh
   */
  async refreshDailySnapshot(req, res) {
    try {
      const data = await analyticsService.refreshDailySnapshot(req.user.id, req.params.date);
      return sendSuccess(res, data, 'Daily snapshot refreshed successfully', HTTP_STATUS.OK);
    } catch (err) {
      return sendError(res, err.message, err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * GET /api/analytics/export/csv
   */
  async exportCsv(req, res) {
    try {
      const { filename, csv } = await analyticsService.exportCsv(req.user.id, req.query);
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      return res.status(HTTP_STATUS.OK).send(csv);
    } catch (err) {
      return sendError(res, err.message, err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }
}

module.exports = new AnalyticsController();
