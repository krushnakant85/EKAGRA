const historyService = require('../services/historyService');
const { sendSuccess, sendError } = require('../utils/response.util');
const { HTTP_STATUS } = require('../config/constants');

class HistoryController {
  /**
   * GET /api/activity-history
   */
  async getHistory(req, res) {
    try {
      const data = await historyService.getHistory(req.user.id, req.query);
      return sendSuccess(res, data, 'Activity history retrieved successfully', HTTP_STATUS.OK);
    } catch (err) {
      return sendError(res, err.message, err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * GET /api/activity-history/:id
   */
  async getActivityDetails(req, res) {
    try {
      const data = await historyService.getActivityDetails(req.params.id, req.user.id);
      return sendSuccess(res, data, 'Activity details retrieved successfully', HTTP_STATUS.OK);
    } catch (err) {
      return sendError(res, err.message, err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * DELETE /api/activity-history/:id
   */
  async deleteActivity(req, res) {
    try {
      const data = await historyService.deleteActivity(req.params.id, req.user.id);
      return sendSuccess(res, data, 'Activity record deleted successfully', HTTP_STATUS.OK);
    } catch (err) {
      return sendError(res, err.message, err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * POST /api/activity-history/bulk-delete
   */
  async bulkDelete(req, res) {
    try {
      const { ids } = req.body || {};
      const data = await historyService.bulkDelete(ids, req.user.id);
      return sendSuccess(res, data, 'Bulk deletion processed successfully', HTTP_STATUS.OK);
    } catch (err) {
      return sendError(res, err.message, err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * GET /api/activity-history/export
   */
  async exportHistory(req, res) {
    try {
      const format = String(req.query.format || 'csv').toLowerCase();
      const content = await historyService.exportHistory(req.user.id, req.query, format);

      if (format === 'json') {
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Content-Disposition', 'attachment; filename="activity-history.json"');
        return res.send(content);
      }

      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename="activity-history.csv"');
      return res.send(content);
    } catch (err) {
      return sendError(res, err.message, err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }
}

module.exports = new HistoryController();
