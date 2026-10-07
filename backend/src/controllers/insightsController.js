const insightsService = require('../services/insightsService');
const { sendSuccess, sendError } = require('../utils/response.util');
const { HTTP_STATUS } = require('../config/constants');
const { isValidDate } = require('../utils/validation.util');

class InsightsController {
  async getInsights(req, res) {
    try {
      const userId = req.user.id;
      const { range, start, end } = req.query;

      if (start && !isValidDate(start)) {
        return sendError(res, 'Invalid start date format. Expected YYYY-MM-DD.', HTTP_STATUS.BAD_REQUEST);
      }

      if (end && !isValidDate(end)) {
        return sendError(res, 'Invalid end date format. Expected YYYY-MM-DD.', HTTP_STATUS.BAD_REQUEST);
      }

      if (start && end && start > end) {
        return sendError(res, 'Start date cannot be after end date.', HTTP_STATUS.BAD_REQUEST);
      }

      const data = await insightsService.getInsights(userId, range, start, end);
      return sendSuccess(res, data, 'Insights retrieved successfully', HTTP_STATUS.OK);
    } catch (error) {
      if (error.statusCode) {
        return sendError(res, error.message, error.statusCode);
      }
      return sendError(res, error.message, HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }
}

module.exports = new InsightsController();
