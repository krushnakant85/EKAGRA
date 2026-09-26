const timelineService = require('../services/timelineService');
const { sendSuccess, sendError } = require('../utils/response.util');
const { HTTP_STATUS } = require('../config/constants');

class TimelineController {
  /**
   * GET /api/timeline
   * List paginated timeline events with optional filters (activity_type, start_date, end_date, search)
   */
  async getTimeline(req, res) {
    try {
      const data = await timelineService.getTimeline(req.user.id, req.query);
      return sendSuccess(res, data, 'Timeline retrieved successfully', HTTP_STATUS.OK);
    } catch (err) {
      return sendError(res, err.message, err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * GET /api/timeline/:id
   * Get single timeline event by ID
   */
  async getTimelineEvent(req, res) {
    try {
      const data = await timelineService.getTimelineEvent(req.params.id, req.user.id);
      return sendSuccess(res, data, 'Timeline event retrieved successfully', HTTP_STATUS.OK);
    } catch (err) {
      return sendError(res, err.message, err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * DELETE /api/timeline/:id
   * Delete single timeline event (strictly deletes timeline representation only)
   */
  async deleteTimelineEvent(req, res) {
    try {
      const data = await timelineService.deleteTimelineEvent(req.params.id, req.user.id);
      return sendSuccess(res, data, 'Timeline event deleted successfully', HTTP_STATUS.OK);
    } catch (err) {
      return sendError(res, err.message, err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * POST /api/timeline
   * Create generic manual timeline event (strictly system-level only)
   */
  async createManualEvent(req, res) {
    try {
      const data = await timelineService.createManualEvent(req.user.id, req.body);
      return sendSuccess(res, data, 'Timeline event created successfully', HTTP_STATUS.CREATED);
    } catch (err) {
      return sendError(res, err.message, err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * GET /api/timeline/day/:date
   * Get all activities for a single calendar day in chronological order
   */
  async getDailyTimeline(req, res) {
    try {
      const data = await timelineService.getDailyTimeline(req.user.id, req.params.date);
      return sendSuccess(res, data, 'Daily timeline retrieved successfully', HTTP_STATUS.OK);
    } catch (err) {
      return sendError(res, err.message, err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * GET /api/timeline/summary
   * Get timeline summary: counts, active days, first/last activity, type breakdown
   */
  async getTimelineSummary(req, res) {
    try {
      const data = await timelineService.getTimelineSummary(req.user.id, req.query);
      return sendSuccess(res, data, 'Timeline summary retrieved successfully', HTTP_STATUS.OK);
    } catch (err) {
      return sendError(res, err.message, err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * GET /api/timeline/daily
   * Get daily activity groupings across calendar dates (zero-filled for empty days)
   */
  async getDailyActivityGrouping(req, res) {
    try {
      const data = await timelineService.getDailyActivityGrouping(req.user.id, req.query);
      return sendSuccess(res, data, 'Daily activity groupings retrieved successfully', HTTP_STATUS.OK);
    } catch (err) {
      return sendError(res, err.message, err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * POST /api/timeline/rebuild
   * Idempotent timeline rebuild from user's existing historical activities
   */
  async rebuildTimeline(req, res) {
    try {
      const data = await timelineService.rebuildTimeline(req.user.id);
      return sendSuccess(res, data, 'Timeline rebuilt successfully', HTTP_STATUS.OK);
    } catch (err) {
      return sendError(res, err.message, err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }
}

module.exports = new TimelineController();
