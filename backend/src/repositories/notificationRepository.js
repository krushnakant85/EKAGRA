const pool = require('../config/database');
const { utcToIst } = require('../utils/date.util');

/**
 * Format database notification row for API response
 */
function normalizeNotificationRow(row) {
  if (!row) return null;

  const createdAtIso = row.created_at ? new Date(row.created_at).toISOString() : null;
  const readAtIso = row.read_at ? new Date(row.read_at).toISOString() : null;
  const scheduledAtIso = row.scheduled_at ? new Date(row.scheduled_at).toISOString() : null;

  const istCreated = utcToIst(row.created_at);
  const istScheduled = row.scheduled_at ? utcToIst(row.scheduled_at) : null;

  return {
    id: Number(row.id),
    user_id: Number(row.user_id),
    reminder_id: row.reminder_id ? Number(row.reminder_id) : null,
    title: row.title,
    message: row.message || '',
    notification_type: row.notification_type || 'reminder',
    reference_type: row.reference_type || null,
    reference_id: row.reference_id ? Number(row.reference_id) : null,
    is_read: row.read_at !== null,
    read_at: readAtIso,
    scheduled_at: scheduledAtIso,
    created_at: createdAtIso,
    formatted_date: istCreated ? istCreated.dateStr : null,
    formatted_time: istCreated ? istCreated.timeStr : null,
    scheduled_ist: istScheduled ? istScheduled.formatted : null
  };
}

class NotificationRepository {
  /**
   * Get paginated notifications for a user
   */
  async getNotifications(userId, { unreadOnly = false, limit = 20, offset = 0 } = {}) {
    let sql = 'SELECT * FROM notifications WHERE user_id = ?';
    const params = [userId];

    if (unreadOnly) {
      sql += ' AND read_at IS NULL';
    }

    sql += ' ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?';
    params.push(Number(limit), Number(offset));

    const [rows] = await pool.query(sql, params);
    return rows.map(normalizeNotificationRow);
  }

  /**
   * Get unread count for a user
   */
  async getUnreadCount(userId) {
    const [rows] = await pool.query(
      'SELECT COUNT(*) AS unread_count FROM notifications WHERE user_id = ? AND read_at IS NULL',
      [userId]
    );
    return Number(rows[0]?.unread_count || 0);
  }

  /**
   * Find single notification by ID and User ID
   */
  async findById(id, userId) {
    const [rows] = await pool.query(
      'SELECT * FROM notifications WHERE id = ? AND user_id = ?',
      [id, userId]
    );
    return rows.length > 0 ? normalizeNotificationRow(rows[0]) : null;
  }

  /**
   * Mark single notification as read
   */
  async markAsRead(id, userId) {
    const [result] = await pool.query(
      'UPDATE notifications SET read_at = UTC_TIMESTAMP() WHERE id = ? AND user_id = ? AND read_at IS NULL',
      [id, userId]
    );
    return result.affectedRows > 0;
  }

  /**
   * Mark all notifications as read for a user
   */
  async markAllAsRead(userId) {
    const [result] = await pool.query(
      'UPDATE notifications SET read_at = UTC_TIMESTAMP() WHERE user_id = ? AND read_at IS NULL',
      [userId]
    );
    return result.affectedRows;
  }

  /**
   * Delete a notification
   */
  async deleteNotification(id, userId) {
    const [result] = await pool.query(
      'DELETE FROM notifications WHERE id = ? AND user_id = ?',
      [id, userId]
    );
    return result.affectedRows > 0;
  }

  /**
   * Insert a new notification with duplicate idempotency protection
   */
  async createNotification({
    userId,
    reminderId = null,
    title,
    message = null,
    notificationType = 'reminder',
    referenceType = null,
    referenceId = null,
    scheduledAt = null
  }) {
    let sql;
    let params;

    if (reminderId && scheduledAt) {
      // Use INSERT IGNORE to prevent duplicate notifications for same (reminder_id, scheduled_at)
      sql = `
        INSERT IGNORE INTO notifications 
          (user_id, reminder_id, title, message, notification_type, reference_type, reference_id, scheduled_at, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP())
      `;
      params = [
        userId,
        reminderId,
        title,
        message,
        notificationType,
        referenceType,
        referenceId,
        scheduledAt instanceof Date ? scheduledAt.toISOString().slice(0, 19).replace('T', ' ') : scheduledAt
      ];
    } else {
      sql = `
        INSERT INTO notifications 
          (user_id, reminder_id, title, message, notification_type, reference_type, reference_id, scheduled_at, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP())
      `;
      params = [
        userId,
        reminderId,
        title,
        message,
        notificationType,
        referenceType,
        referenceId,
        scheduledAt ? (scheduledAt instanceof Date ? scheduledAt.toISOString().slice(0, 19).replace('T', ' ') : scheduledAt) : null
      ];
    }

    const [result] = await pool.query(sql, params);
    if (!result.insertId) {
      // Was an ignored duplicate
      return null;
    }
    return this.findById(result.insertId, userId);
  }
}

module.exports = new NotificationRepository();
