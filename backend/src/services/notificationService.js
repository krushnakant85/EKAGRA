const notificationRepository = require('../repositories/notificationRepository');
const { HTTP_STATUS } = require('../config/constants');
const { validateId, parsePagination } = require('../utils/validation.util');

class NotificationService {
  /**
   * Get list of notifications for authenticated user
   */
  async getNotifications(userId, query = {}) {
    const unreadOnly = query.unread_only === 'true' || query.unread_only === '1' || query.unread_only === true;
    const { page, limit, offset } = parsePagination(query.page, query.limit, 20, 100);

    const [items, unreadCount] = await Promise.all([
      notificationRepository.getNotifications(userId, { unreadOnly, limit, offset }),
      notificationRepository.getUnreadCount(userId)
    ]);

    return {
      notifications: items,
      total_unread: unreadCount,
      page,
      limit
    };
  }

  /**
   * Get unread notifications count
   */
  async getUnreadCount(userId) {
    const count = await notificationRepository.getUnreadCount(userId);
    return {
      unread_count: count
    };
  }

  /**
   * Mark a single notification as read
   */
  async markAsRead(id, userId) {
    const notificationId = validateId(id, 'Notification ID');

    const existing = await notificationRepository.findById(notificationId, userId);
    if (!existing) {
      const error = new Error('Notification not found');
      error.statusCode = HTTP_STATUS.NOT_FOUND;
      throw error;
    }

    if (!existing.is_read) {
      await notificationRepository.markAsRead(notificationId, userId);
    }

    const updated = await notificationRepository.findById(notificationId, userId);
    return updated;
  }

  /**
   * Mark all notifications as read for authenticated user
   */
  async markAllAsRead(userId) {
    const markedCount = await notificationRepository.markAllAsRead(userId);
    return {
      marked_count: markedCount,
      message: 'All notifications marked as read'
    };
  }

  /**
   * Delete / dismiss a notification
   */
  async deleteNotification(id, userId) {
    const notificationId = validateId(id, 'Notification ID');

    const existing = await notificationRepository.findById(notificationId, userId);
    if (!existing) {
      const error = new Error('Notification not found');
      error.statusCode = HTTP_STATUS.NOT_FOUND;
      throw error;
    }

    await notificationRepository.deleteNotification(notificationId, userId);
    return {
      deleted_id: notificationId,
      message: 'Notification deleted successfully'
    };
  }

  /**
   * Create a notification (system / trigger / reminder)
   */
  async createNotification(userId, data = {}) {
    if (!data.title || typeof data.title !== 'string' || data.title.trim().length === 0) {
      const error = new Error('Notification title is required');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    try {
      const db = require('../config/database');
      const [rows] = await db.query('SELECT notifications_enabled FROM user_settings WHERE user_id = ?', [userId]);
      if (rows.length > 0 && rows[0].notifications_enabled === 0) {
        // Return a mock notification that was 'created' but skipped
        return { id: null, skipped_due_to_settings: true };
      }
    } catch (e) {
      console.warn('Settings check failed for notification', e);
    }

    return await notificationRepository.createNotification({
      userId,
      reminderId: data.reminder_id || null,
      title: data.title.trim(),
      message: data.message ? String(data.message).trim() : null,
      notificationType: data.notification_type || 'reminder',
      referenceType: data.reference_type || null,
      referenceId: data.reference_id || null,
      scheduledAt: data.scheduled_at || null
    });
  }
}

module.exports = new NotificationService();
