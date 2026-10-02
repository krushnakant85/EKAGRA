const reminderRepository = require('../repositories/reminderRepository');
const notificationRepository = require('../repositories/notificationRepository');
const { HTTP_STATUS } = require('../config/constants');
const { validateId } = require('../utils/validation.util');
const { istToUtc, isValidDateString } = require('../utils/date.util');

const VALID_REPEAT_TYPES = ['none', 'daily', 'weekly'];
const VALID_REFERENCE_TYPES = ['task', 'habit', 'goal', 'learning', 'fitness', 'custom'];

class ReminderService {
  /**
   * Parse input date/time into a valid UTC Date object
   */
  _resolveScheduledAt(input) {
    if (input.scheduled_at) {
      const d = new Date(input.scheduled_at);
      if (isNaN(d.getTime())) {
        const error = new Error('Invalid scheduled_at timestamp');
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
      return d;
    }

    if (input.date) {
      const dateStr = String(input.date).trim();
      if (!isValidDateString(dateStr)) {
        const error = new Error('Invalid date format. Expected YYYY-MM-DD');
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }

      const timeStr = input.time ? String(input.time).trim() : '09:00:00';
      try {
        return istToUtc(dateStr, timeStr);
      } catch (err) {
        const error = new Error(err.message || 'Invalid date or time');
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
    }

    const error = new Error('scheduled_at or date is required to schedule a reminder');
    error.statusCode = HTTP_STATUS.BAD_REQUEST;
    throw error;
  }

  /**
   * Create a new reminder
   */
  async createReminder(userId, input = {}) {
    if (!input || typeof input !== 'object') {
      const error = new Error('Invalid request payload');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    if (!input.title || typeof input.title !== 'string' || input.title.trim().length === 0) {
      const error = new Error('Reminder title is required');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    if (input.title.trim().length > 150) {
      const error = new Error('Reminder title cannot exceed 150 characters');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    const repeatType = (input.repeat_type || 'none').toLowerCase().trim();
    if (!VALID_REPEAT_TYPES.includes(repeatType)) {
      const error = new Error(`Invalid repeat_type '${repeatType}'. Allowed values: ${VALID_REPEAT_TYPES.join(', ')}`);
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    const scheduledAtUtc = this._resolveScheduledAt(input);

    let referenceType = input.reference_type ? String(input.reference_type).toLowerCase().trim() : null;
    let referenceId = input.reference_id !== undefined && input.reference_id !== null ? Number(input.reference_id) : null;

    if (referenceId !== null && (isNaN(referenceId) || referenceId <= 0)) {
      const error = new Error('reference_id must be a positive integer');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    const reminder = await reminderRepository.createReminder({
      userId,
      title: input.title.trim(),
      message: input.message ? String(input.message).trim() : null,
      reminderType: input.reminder_type ? String(input.reminder_type).toLowerCase().trim() : 'custom',
      referenceType,
      referenceId,
      scheduledAt: scheduledAtUtc,
      repeatType,
      isActive: input.is_active !== undefined ? Boolean(input.is_active) : true
    });

    return reminder;
  }

  /**
   * Get all reminders for authenticated user
   */
  async getReminders(userId, query = {}) {
    let isActive = null;
    if (query.is_active !== undefined) {
      isActive = query.is_active === 'true' || query.is_active === '1' || query.is_active === true;
    }

    const reminders = await reminderRepository.getReminders(userId, { isActive });
    return {
      reminders
    };
  }

  /**
   * Get single reminder by ID
   */
  async getReminderById(id, userId) {
    const reminderId = validateId(id, 'Reminder ID');
    const reminder = await reminderRepository.findById(reminderId, userId);
    if (!reminder) {
      const error = new Error('Reminder not found');
      error.statusCode = HTTP_STATUS.NOT_FOUND;
      throw error;
    }
    return reminder;
  }

  /**
   * Update an existing reminder
   */
  async updateReminder(id, userId, input = {}) {
    const reminderId = validateId(id, 'Reminder ID');

    const existing = await reminderRepository.findById(reminderId, userId);
    if (!existing) {
      const error = new Error('Reminder not found');
      error.statusCode = HTTP_STATUS.NOT_FOUND;
      throw error;
    }

    const updates = {};

    if (input.title !== undefined) {
      if (typeof input.title !== 'string' || input.title.trim().length === 0) {
        const error = new Error('Reminder title cannot be empty');
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
      if (input.title.trim().length > 150) {
        const error = new Error('Reminder title cannot exceed 150 characters');
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
      updates.title = input.title.trim();
    }

    if (input.message !== undefined) {
      updates.message = input.message ? String(input.message).trim() : '';
    }

    if (input.reminder_type !== undefined) {
      updates.reminderType = String(input.reminder_type).toLowerCase().trim();
    }

    if (input.reference_type !== undefined) {
      updates.referenceType = input.reference_type ? String(input.reference_type).toLowerCase().trim() : null;
    }

    if (input.reference_id !== undefined) {
      const refId = input.reference_id !== null ? Number(input.reference_id) : null;
      if (refId !== null && (isNaN(refId) || refId <= 0)) {
        const error = new Error('reference_id must be a positive integer');
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
      updates.referenceId = refId;
    }

    if (input.repeat_type !== undefined) {
      const repeatType = String(input.repeat_type).toLowerCase().trim();
      if (!VALID_REPEAT_TYPES.includes(repeatType)) {
        const error = new Error(`Invalid repeat_type '${repeatType}'. Allowed values: ${VALID_REPEAT_TYPES.join(', ')}`);
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
      updates.repeatType = repeatType;
    }

    if (input.is_active !== undefined) {
      updates.isActive = Boolean(input.is_active);
    }

    if (input.scheduled_at !== undefined || input.date !== undefined) {
      updates.scheduledAt = this._resolveScheduledAt(input);
    }

    const updated = await reminderRepository.updateReminder(reminderId, userId, updates);
    return updated;
  }

  /**
   * Delete a reminder
   */
  async deleteReminder(id, userId) {
    const reminderId = validateId(id, 'Reminder ID');

    const existing = await reminderRepository.findById(reminderId, userId);
    if (!existing) {
      const error = new Error('Reminder not found');
      error.statusCode = HTTP_STATUS.NOT_FOUND;
      throw error;
    }

    await reminderRepository.deleteReminder(reminderId, userId);
    return {
      deleted_id: reminderId,
      message: 'Reminder deleted successfully'
    };
  }

  /**
   * Toggle enable/disable state of a reminder
   */
  async toggleReminder(id, userId) {
    const reminderId = validateId(id, 'Reminder ID');

    const existing = await reminderRepository.findById(reminderId, userId);
    if (!existing) {
      const error = new Error('Reminder not found');
      error.statusCode = HTTP_STATUS.NOT_FOUND;
      throw error;
    }

    const toggled = await reminderRepository.toggleReminder(reminderId, userId);
    return toggled;
  }

  /**
   * Process all active reminders due at or before referenceDate (in UTC)
   * Generates notifications and advances/deactivates recurring reminders idempotently.
   *
   * @param {Date} [referenceDate=new Date()] - UTC cutoff date
   * @returns {Promise<{ processed_count: number, created_notifications_count: number, results: Array }>}
   */
  async processDueReminders(referenceDate = new Date()) {
    const cutoffUtc = referenceDate instanceof Date ? referenceDate : new Date(referenceDate);
    const dueReminders = await reminderRepository.getDueReminders(cutoffUtc);

    let processedCount = 0;
    let createdCount = 0;
    const results = [];

    for (const reminder of dueReminders) {
      processedCount++;
      const scheduledUtc = new Date(reminder.scheduled_at);

      // 1. Generate notification (idempotent due to UNIQUE KEY uq_notification_reminder_scheduled)
      const notification = await notificationRepository.createNotification({
        userId: reminder.user_id,
        reminderId: reminder.id,
        title: reminder.title,
        message: reminder.message,
        notificationType: reminder.reminder_type || 'reminder',
        referenceType: reminder.reference_type,
        referenceId: reminder.reference_id,
        scheduledAt: scheduledUtc
      });

      if (notification) {
        createdCount++;
      }

      // 2. Advance or deactivate reminder
      let nextScheduledAt = null;
      let deactivate = false;

      if (reminder.repeat_type === 'none') {
        deactivate = true;
        await reminderRepository.advanceReminder(reminder.id, null, true);
      } else if (reminder.repeat_type === 'daily') {
        // Advance by 1 day (86400000ms), catching up to after cutoff if behind
        let candidate = new Date(scheduledUtc.getTime() + 86400000);
        while (candidate.getTime() <= cutoffUtc.getTime()) {
          candidate = new Date(candidate.getTime() + 86400000);
        }
        nextScheduledAt = candidate;
        await reminderRepository.advanceReminder(reminder.id, nextScheduledAt, false);
      } else if (reminder.repeat_type === 'weekly') {
        // Advance by 7 days (7 * 86400000ms), catching up to after cutoff if behind
        let candidate = new Date(scheduledUtc.getTime() + 7 * 86400000);
        while (candidate.getTime() <= cutoffUtc.getTime()) {
          candidate = new Date(candidate.getTime() + 7 * 86400000);
        }
        nextScheduledAt = candidate;
        await reminderRepository.advanceReminder(reminder.id, nextScheduledAt, false);
      }

      results.push({
        reminder_id: reminder.id,
        title: reminder.title,
        repeat_type: reminder.repeat_type,
        notification_created: Boolean(notification),
        notification_id: notification ? notification.id : null,
        deactivated: deactivate,
        next_scheduled_at: nextScheduledAt ? nextScheduledAt.toISOString() : null
      });
    }

    return {
      processed_count: processedCount,
      created_notifications_count: createdCount,
      results
    };
  }
}

module.exports = new ReminderService();
