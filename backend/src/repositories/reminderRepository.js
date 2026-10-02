const pool = require('../config/database');
const { utcToIst } = require('../utils/date.util');

/**
 * Format database reminder row for API response
 */
function normalizeReminderRow(row) {
  if (!row) return null;

  const scheduledAtIso = row.scheduled_at ? new Date(row.scheduled_at).toISOString() : null;
  const createdAtIso = row.created_at ? new Date(row.created_at).toISOString() : null;
  const updatedAtIso = row.updated_at ? new Date(row.updated_at).toISOString() : null;

  const istScheduled = row.scheduled_at ? utcToIst(row.scheduled_at) : null;

  return {
    id: Number(row.id),
    user_id: Number(row.user_id),
    title: row.title,
    message: row.message || '',
    reminder_type: row.reminder_type || 'custom',
    reference_type: row.reference_type || null,
    reference_id: row.reference_id ? Number(row.reference_id) : null,
    scheduled_at: scheduledAtIso,
    scheduled_ist_date: istScheduled ? istScheduled.dateStr : null,
    scheduled_ist_time: istScheduled ? istScheduled.timeStr : null,
    scheduled_ist_formatted: istScheduled ? istScheduled.formatted : null,
    repeat_type: row.repeat_type || 'none',
    is_active: Boolean(row.is_active),
    created_at: createdAtIso,
    updated_at: updatedAtIso
  };
}

class ReminderRepository {
  /**
   * Create a new reminder
   */
  async createReminder({
    userId,
    title,
    message = null,
    reminderType = 'custom',
    referenceType = null,
    referenceId = null,
    scheduledAt,
    repeatType = 'none',
    isActive = true
  }) {
    const formattedScheduledAt =
      scheduledAt instanceof Date
        ? scheduledAt.toISOString().slice(0, 19).replace('T', ' ')
        : scheduledAt;

    const [result] = await pool.query(
      `INSERT INTO reminders 
        (user_id, title, message, reminder_type, reference_type, reference_id, scheduled_at, repeat_type, is_active, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP(), UTC_TIMESTAMP())`,
      [
        userId,
        title,
        message,
        reminderType,
        referenceType,
        referenceId,
        formattedScheduledAt,
        repeatType,
        isActive ? 1 : 0
      ]
    );

    return this.findById(result.insertId, userId);
  }

  /**
   * Get all reminders for a user
   */
  async getReminders(userId, { isActive = null } = {}) {
    let sql = 'SELECT * FROM reminders WHERE user_id = ?';
    const params = [userId];

    if (isActive !== null && isActive !== undefined) {
      sql += ' AND is_active = ?';
      params.push(isActive ? 1 : 0);
    }

    sql += ' ORDER BY scheduled_at ASC, id ASC';

    const [rows] = await pool.query(sql, params);
    return rows.map(normalizeReminderRow);
  }

  /**
   * Find single reminder by ID and User ID
   */
  async findById(id, userId) {
    const [rows] = await pool.query(
      'SELECT * FROM reminders WHERE id = ? AND user_id = ?',
      [id, userId]
    );
    return rows.length > 0 ? normalizeReminderRow(rows[0]) : null;
  }

  /**
   * Update reminder fields
   */
  async updateReminder(id, userId, updates = {}) {
    const fields = [];
    const params = [];

    if (updates.title !== undefined) {
      fields.push('title = ?');
      params.push(updates.title);
    }
    if (updates.message !== undefined) {
      fields.push('message = ?');
      params.push(updates.message);
    }
    if (updates.reminderType !== undefined) {
      fields.push('reminder_type = ?');
      params.push(updates.reminderType);
    }
    if (updates.referenceType !== undefined) {
      fields.push('reference_type = ?');
      params.push(updates.referenceType);
    }
    if (updates.referenceId !== undefined) {
      fields.push('reference_id = ?');
      params.push(updates.referenceId);
    }
    if (updates.scheduledAt !== undefined) {
      fields.push('scheduled_at = ?');
      const formatted =
        updates.scheduledAt instanceof Date
          ? updates.scheduledAt.toISOString().slice(0, 19).replace('T', ' ')
          : updates.scheduledAt;
      params.push(formatted);
    }
    if (updates.repeatType !== undefined) {
      fields.push('repeat_type = ?');
      params.push(updates.repeatType);
    }
    if (updates.isActive !== undefined) {
      fields.push('is_active = ?');
      params.push(updates.isActive ? 1 : 0);
    }

    if (fields.length === 0) {
      return this.findById(id, userId);
    }

    fields.push('updated_at = UTC_TIMESTAMP()');
    params.push(id, userId);

    const sql = `UPDATE reminders SET ${fields.join(', ')} WHERE id = ? AND user_id = ?`;
    const [result] = await pool.query(sql, params);

    if (result.affectedRows === 0) {
      return null;
    }

    return this.findById(id, userId);
  }

  /**
   * Delete reminder
   */
  async deleteReminder(id, userId) {
    const [result] = await pool.query(
      'DELETE FROM reminders WHERE id = ? AND user_id = ?',
      [id, userId]
    );
    return result.affectedRows > 0;
  }

  /**
   * Toggle is_active state
   */
  async toggleReminder(id, userId) {
    const [result] = await pool.query(
      'UPDATE reminders SET is_active = NOT is_active, updated_at = UTC_TIMESTAMP() WHERE id = ? AND user_id = ?',
      [id, userId]
    );
    if (result.affectedRows === 0) {
      return null;
    }
    return this.findById(id, userId);
  }

  /**
   * Find active reminders due for processing (scheduled_at <= cutoffUtcDate)
   */
  async getDueReminders(cutoffUtcDate = new Date()) {
    const formatted =
      cutoffUtcDate instanceof Date
        ? cutoffUtcDate.toISOString().slice(0, 19).replace('T', ' ')
        : cutoffUtcDate;

    const [rows] = await pool.query(
      'SELECT * FROM reminders WHERE is_active = 1 AND scheduled_at <= ? ORDER BY scheduled_at ASC',
      [formatted]
    );
    return rows.map(normalizeReminderRow);
  }

  /**
   * Advance scheduled_at or deactivate after processing
   */
  async advanceReminder(id, nextScheduledAtUtc, deactivate = false) {
    if (deactivate) {
      const [result] = await pool.query(
        'UPDATE reminders SET is_active = 0, updated_at = UTC_TIMESTAMP() WHERE id = ?',
        [id]
      );
      return result.affectedRows > 0;
    }

    const formatted =
      nextScheduledAtUtc instanceof Date
        ? nextScheduledAtUtc.toISOString().slice(0, 19).replace('T', ' ')
        : nextScheduledAtUtc;

    const [result] = await pool.query(
      'UPDATE reminders SET scheduled_at = ?, updated_at = UTC_TIMESTAMP() WHERE id = ?',
      [formatted, id]
    );
    return result.affectedRows > 0;
  }
}

module.exports = new ReminderRepository();
