const searchService = require('../services/searchService');
const { sendSuccess, sendError } = require('../utils/response.util');
const { HTTP_STATUS } = require('../config/constants');

/**
 * Controller handling HTTP requests for Global Search
 */
class SearchController {
  /**
   * GET /api/search
   * Execute global or category-filtered search
   */
  async search(req, res, next) {
    try {
      const userId = req.user.id;
      const result = await searchService.search(userId, req.query);

      return sendSuccess(
        res,
        result,
        'Search completed successfully',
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

module.exports = new SearchController();
