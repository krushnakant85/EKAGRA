const dashboardService = require('../services/dashboardService');
const { sendSuccess, sendError } = require('../utils/response.util');
const { HTTP_STATUS } = require('../config/constants');

/**
 * Handle fetching dashboard summary for the currently authenticated user
 * GET /api/dashboard/summary
 */
const getSummary = async (req, res, next) => {
  try {
    const userId = req.user.id;
    const summaryData = await dashboardService.getDashboardSummary(userId);

    return sendSuccess(
      res,
      summaryData,
      'Dashboard summary fetched successfully',
      HTTP_STATUS.OK
    );
  } catch (error) {
    if (error.statusCode) {
      return sendError(res, error.message, error.statusCode);
    }
    next(error);
  }
};

module.exports = {
  getSummary
};
