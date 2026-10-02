const reminderService = require('../services/reminderService');
const { sendSuccess, sendError } = require('../utils/response.util');
const { HTTP_STATUS } = require('../config/constants');

class ReminderController {
  /**
   * GET /api/reminders
   * Get all reminders for user
   */
  async getReminders(req, res) {
    try {
      const userId = req.user.id;
      const data = await reminderService.getReminders(userId, req.query);
      return sendSuccess(res, data, 'Reminders retrieved successfully');
    } catch (error) {
      return sendError(res, error.message, error.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * GET /api/reminders/:id
   * Get single reminder
   */
  async getReminderById(req, res) {
    try {
      const userId = req.user.id;
      const reminderId = req.params.id;
      const data = await reminderService.getReminderById(reminderId, userId);
      return sendSuccess(res, data, 'Reminder retrieved successfully');
    } catch (error) {
      return sendError(res, error.message, error.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * POST /api/reminders
   * Create a reminder
   */
  async createReminder(req, res) {
    try {
      const userId = req.user.id;
      const data = await reminderService.createReminder(userId, req.body);
      return sendSuccess(res, data, 'Reminder created successfully', HTTP_STATUS.CREATED);
    } catch (error) {
      return sendError(res, error.message, error.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * PATCH /api/reminders/:id
   * Update a reminder
   */
  async updateReminder(req, res) {
    try {
      const userId = req.user.id;
      const reminderId = req.params.id;
      const data = await reminderService.updateReminder(reminderId, userId, req.body);
      return sendSuccess(res, data, 'Reminder updated successfully');
    } catch (error) {
      return sendError(res, error.message, error.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * DELETE /api/reminders/:id
   * Delete a reminder
   */
  async deleteReminder(req, res) {
    try {
      const userId = req.user.id;
      const reminderId = req.params.id;
      const data = await reminderService.deleteReminder(reminderId, userId);
      return sendSuccess(res, data, 'Reminder deleted successfully');
    } catch (error) {
      return sendError(res, error.message, error.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * PATCH /api/reminders/:id/toggle
   * Enable/disable a reminder
   */
  async toggleReminder(req, res) {
    try {
      const userId = req.user.id;
      const reminderId = req.params.id;
      const data = await reminderService.toggleReminder(reminderId, userId);
      return sendSuccess(res, data, 'Reminder status toggled successfully');
    } catch (error) {
      return sendError(res, error.message, error.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * POST /api/reminders/process
   * Manually trigger due reminder processing
   */
  async processDueReminders(req, res) {
    try {
      const referenceDate = req.body?.reference_date ? new Date(req.body.reference_date) : new Date();
      const result = await reminderService.processDueReminders(referenceDate);
      return sendSuccess(res, result, 'Due reminders processed successfully');
    } catch (error) {
      return sendError(res, error.message, error.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }
}

module.exports = new ReminderController();
