const subjectService = require('../services/subjectService');
const { sendSuccess, sendError } = require('../utils/response.util');
const { HTTP_STATUS } = require('../config/constants');

/**
 * Controller handling HTTP requests for Subjects
 */
class SubjectController {
  /**
   * POST /api/learning/subjects
   * Create a new subject
   */
  async createSubject(req, res, next) {
    try {
      const userId = req.user.id;
      const subject = await subjectService.createSubject(userId, req.body);
      return sendSuccess(
        res,
        subject,
        'Subject created successfully',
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
   * GET /api/learning/subjects
   * List all subjects for authenticated user
   */
  async getSubjects(req, res, next) {
    try {
      const userId = req.user.id;
      const subjects = await subjectService.getSubjects(userId);
      return sendSuccess(
        res,
        subjects,
        'Subjects retrieved successfully',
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
   * GET /api/learning/subjects/:id
   * Get subject by ID
   */
  async getSubjectById(req, res, next) {
    try {
      const userId = req.user.id;
      const { id } = req.params;
      const subject = await subjectService.getSubjectById(id, userId);
      return sendSuccess(
        res,
        subject,
        'Subject retrieved successfully',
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
   * PUT /api/learning/subjects/:id
   * Update a subject
   */
  async updateSubject(req, res, next) {
    try {
      const userId = req.user.id;
      const { id } = req.params;
      const updatedSubject = await subjectService.updateSubject(id, userId, req.body);
      return sendSuccess(
        res,
        updatedSubject,
        'Subject updated successfully',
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
   * DELETE /api/learning/subjects/:id
   * Delete a subject
   */
  async deleteSubject(req, res, next) {
    try {
      const userId = req.user.id;
      const { id } = req.params;
      await subjectService.deleteSubject(id, userId);
      return sendSuccess(
        res,
        { id: Number(id) },
        'Subject deleted successfully',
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

module.exports = new SubjectController();
