const studySessionService = require('../services/studySessionService');
const { sendSuccess, sendError } = require('../utils/response.util');
const { HTTP_STATUS } = require('../config/constants');

/**
 * Controller handling HTTP requests for Study Sessions
 */
class StudySessionController {
  /**
   * POST /api/learning/study-sessions
   * Create a new study session
   */
  async createSession(req, res, next) {
    try {
      const userId = req.user.id;
      const session = await studySessionService.createSession(userId, req.body);
      return sendSuccess(
        res,
        session,
        'Study session created successfully',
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
   * GET /api/learning/study-sessions
   * List study sessions for authenticated user with optional filtering
   */
  async getSessions(req, res, next) {
    try {
      const userId = req.user.id;
      const filters = {
        subject_id: req.query.subject_id,
        date: req.query.date,
        start_date: req.query.start_date || req.query.from || req.query.from_date,
        end_date: req.query.end_date || req.query.to || req.query.to_date
      };
      const sessions = await studySessionService.getSessions(userId, filters);
      return sendSuccess(
        res,
        sessions,
        'Study sessions retrieved successfully',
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
   * GET /api/learning/study-sessions/:id
   * Get study session by ID
   */
  async getSessionById(req, res, next) {
    try {
      const userId = req.user.id;
      const { id } = req.params;
      const session = await studySessionService.getSessionById(id, userId);
      return sendSuccess(
        res,
        session,
        'Study session retrieved successfully',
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
   * PUT /api/learning/study-sessions/:id
   * Update a study session by ID
   */
  async updateSession(req, res, next) {
    try {
      const userId = req.user.id;
      const { id } = req.params;
      const updatedSession = await studySessionService.updateSession(id, userId, req.body);
      return sendSuccess(
        res,
        updatedSession,
        'Study session updated successfully',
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
   * DELETE /api/learning/study-sessions/:id
   * Delete a study session by ID
   */
  async deleteSession(req, res, next) {
    try {
      const userId = req.user.id;
      const { id } = req.params;
      await studySessionService.deleteSession(id, userId);
      return sendSuccess(
        res,
        { id: Number(id) },
        'Study session deleted successfully',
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
   * POST /api/learning/study-sessions/:id/heartbeat
   * Record a heartbeat from an active study session
   */
  async recordHeartbeat(req, res, next) {
    try {
      const userId = req.user.id;
      const { id } = req.params;
      const result = await studySessionService.recordHeartbeat(id, userId);
      return sendSuccess(
        res,
        result,
        'Heartbeat recorded successfully',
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
   * POST /api/learning/study-sessions/:id/pause
   * Pause an active study session
   */
  async pauseSession(req, res, next) {
    try {
      const userId = req.user.id;
      const { id } = req.params;
      const pauseType = req.body?.pause_type || 'manual';
      const session = await studySessionService.pauseSession(id, userId, pauseType);
      return sendSuccess(
        res,
        session,
        'Study session paused successfully',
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
   * POST /api/learning/study-sessions/:id/resume
   * Resume a paused study session
   */
  async resumeSession(req, res, next) {
    try {
      const userId = req.user.id;
      const { id } = req.params;
      const session = await studySessionService.resumeSession(id, userId);
      return sendSuccess(
        res,
        session,
        'Study session resumed successfully',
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
   * POST /api/learning/study-sessions/:id/finish
   * Finish an active or paused study session
   */
  async finishSession(req, res, next) {
    try {
      const userId = req.user.id;
      const { id } = req.params;
      const session = await studySessionService.finishSession(id, userId, req.body);
      return sendSuccess(
        res,
        session,
        'Study session finished successfully',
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
   * POST /api/learning/study-sessions/:id/cancel
   * Cancel an active or paused study session
   */
  async cancelSession(req, res, next) {
    try {
      const userId = req.user.id;
      const { id } = req.params;
      const session = await studySessionService.cancelSession(id, userId);
      return sendSuccess(
        res,
        session,
        'Study session cancelled successfully',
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

module.exports = new StudySessionController();
