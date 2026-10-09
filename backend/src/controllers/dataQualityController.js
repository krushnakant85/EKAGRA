const dataQualityService = require('../services/dataQualityService');
const { sendSuccess, sendError } = require('../utils/response.util');
const { HTTP_STATUS } = require('../config/constants');

class DataQualityController {
  /**
   * GET /api/data-quality
   */
  async getDataQuality(req, res) {
    try {
      const data = await dataQualityService.getDataQuality(req.user.id);
      return sendSuccess(res, data, 'Data quality evaluation completed successfully', HTTP_STATUS.OK);
    } catch (err) {
      return sendError(res, err.message, err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }
}

module.exports = new DataQualityController();
