const notificationService = require('../services/notificationService');
const { sendSuccess, sendError } = require('../utils/response.util');
const { HTTP_STATUS } = require('../config/constants');

class NotificationController {
  /**
   * GET /api/notifications
   * Get user's notifications
   */
  async getNotifications(req, res) {
    try {
      const userId = req.user.id;
      const data = await notificationService.getNotifications(userId, req.query);
      return sendSuccess(res, data, 'Notifications retrieved successfully');
    } catch (error) {
      return sendError(res, error.message, error.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * GET /api/notifications/unread-count
   * Get count of unread notifications
   */
  async getUnreadCount(req, res) {
    try {
      const userId = req.user.id;
      const data = await notificationService.getUnreadCount(userId);
      return sendSuccess(res, data, 'Unread count retrieved successfully');
    } catch (error) {
      return sendError(res, error.message, error.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * PATCH /api/notifications/:id/read
   * Mark single notification as read
   */
  async markAsRead(req, res) {
    try {
      const userId = req.user.id;
      const notificationId = req.params.id;
      const data = await notificationService.markAsRead(notificationId, userId);
      return sendSuccess(res, data, 'Notification marked as read');
    } catch (error) {
      return sendError(res, error.message, error.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * PATCH /api/notifications/read-all
   * Mark all notifications as read
   */
  async markAllAsRead(req, res) {
    try {
      const userId = req.user.id;
      const data = await notificationService.markAllAsRead(userId);
      return sendSuccess(res, data, 'All notifications marked as read');
    } catch (error) {
      return sendError(res, error.message, error.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * DELETE /api/notifications/:id
   * Delete / dismiss a notification
   */
  async deleteNotification(req, res) {
    try {
      const userId = req.user.id;
      const notificationId = req.params.id;
      const data = await notificationService.deleteNotification(notificationId, userId);
      return sendSuccess(res, data, 'Notification deleted successfully');
    } catch (error) {
      return sendError(res, error.message, error.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }
}

module.exports = new NotificationController();
