const searchService = require('../services/searchService');
const { sendSuccess, sendError } = require('../utils/response.util');
const { HTTP_STATUS } = require('../config/constants');

/**
 * Controller handling HTTP requests for Global & Advanced Search and Saved Views (Module 24)
 */
class SearchController {
  /**
   * GET /api/search
   * Execute global or category-filtered search with advanced filters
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

  /**
   * GET /api/search/saved-views
   * List all saved views for the authenticated user
   */
  async listSavedViews(req, res, next) {
    try {
      const userId = req.user.id;
      const views = await searchService.getSavedViews(userId);

      return sendSuccess(
        res,
        views,
        'Saved views retrieved successfully',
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
   * GET /api/search/saved-views/:id
   * Get single saved view by ID
   */
  async getSavedView(req, res, next) {
    try {
      const userId = req.user.id;
      const viewId = parseInt(req.params.id, 10);
      if (isNaN(viewId) || viewId <= 0) {
        return sendError(res, 'Invalid saved view ID', HTTP_STATUS.BAD_REQUEST);
      }

      const view = await searchService.getSavedView(userId, viewId);

      return sendSuccess(
        res,
        view,
        'Saved view retrieved successfully',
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
   * POST /api/search/saved-views
   * Create a new saved search/filter view
   */
  async createSavedView(req, res, next) {
    try {
      const userId = req.user.id;
      const created = await searchService.createSavedView(userId, req.body);

      return sendSuccess(
        res,
        created,
        'Saved view created successfully',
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
   * PUT /api/search/saved-views/:id
   * Update or rename an existing saved view
   */
  async updateSavedView(req, res, next) {
    try {
      const userId = req.user.id;
      const viewId = parseInt(req.params.id, 10);
      if (isNaN(viewId) || viewId <= 0) {
        return sendError(res, 'Invalid saved view ID', HTTP_STATUS.BAD_REQUEST);
      }

      const updated = await searchService.updateSavedView(userId, viewId, req.body);

      return sendSuccess(
        res,
        updated,
        'Saved view updated successfully',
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
   * DELETE /api/search/saved-views/:id
   * Delete a saved view
   */
  async deleteSavedView(req, res, next) {
    try {
      const userId = req.user.id;
      const viewId = parseInt(req.params.id, 10);
      if (isNaN(viewId) || viewId <= 0) {
        return sendError(res, 'Invalid saved view ID', HTTP_STATUS.BAD_REQUEST);
      }

      const result = await searchService.deleteSavedView(userId, viewId);

      return sendSuccess(
        res,
        result,
        'Saved view deleted successfully',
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
   * POST /api/search/saved-views/:id/apply
   * Apply saved view configuration and execute search
   */
  async applySavedView(req, res, next) {
    try {
      const userId = req.user.id;
      const viewId = parseInt(req.params.id, 10);
      if (isNaN(viewId) || viewId <= 0) {
        return sendError(res, 'Invalid saved view ID', HTTP_STATUS.BAD_REQUEST);
      }

      const result = await searchService.applySavedView(userId, viewId, req.query);

      return sendSuccess(
        res,
        result,
        'Saved view applied successfully',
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
