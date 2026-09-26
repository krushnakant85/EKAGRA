const timelineRepo = require('../repositories/timelineRepository');
const { HTTP_STATUS } = require('../config/constants');
const { isValidIntegerId } = require('../utils/validation.util');

const VALID_ACTIVITY_TYPES = [
  'study',
  'coding',
  'task',
  'habit',
  'workout',
  'meal',
  'weight',
  'goal',
  'goal_milestone',
  'profile',
  'system'
];

const VALID_EVENT_ACTIONS = [
  'created',
  'completed',
  'cancelled',
  'reopened',
  'recorded',
  'updated'
];

/**
 * Validate YYYY-MM-DD date format and calendar validity
 */
function isValidDate(dateStr) {
  if (!dateStr || typeof dateStr !== 'string') return false;
  const regex = /^\d{4}-\d{2}-\d{2}$/;
  if (!regex.test(dateStr)) return false;
  const d = new Date(`${dateStr}T00:00:00Z`);
  return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === dateStr;
}

class TimelineService {
  /**
   * Helper: throw an HTTP error with specific status code
   */
  _throwError(message, statusCode = HTTP_STATUS.BAD_REQUEST) {
    const error = new Error(message);
    error.statusCode = statusCode;
    throw error;
  }

  /**
   * List paginated timeline events with filters and search
   */
  async getTimeline(userId, query = {}) {
    let { activity_type, start_date, end_date, search, page = 1, limit = 20 } = query;

    // 1. Validate activity_type filter if provided
    if (activity_type !== undefined && activity_type !== null && String(activity_type).trim() !== '') {
      const type = String(activity_type).trim().toLowerCase();
      if (!VALID_ACTIVITY_TYPES.includes(type)) {
        this._throwError(`Invalid activity_type filter: '${activity_type}'. Allowed types: ${VALID_ACTIVITY_TYPES.join(', ')}`, HTTP_STATUS.BAD_REQUEST);
      }
      activity_type = type;
    } else {
      activity_type = null;
    }

    // 2. Validate start_date
    if (start_date !== undefined && start_date !== null && String(start_date).trim() !== '') {
      const s = String(start_date).trim();
      if (!isValidDate(s)) {
        this._throwError('Invalid start_date format. Expected YYYY-MM-DD', HTTP_STATUS.BAD_REQUEST);
      }
      start_date = s;
    } else {
      start_date = null;
    }

    // 3. Validate end_date
    if (end_date !== undefined && end_date !== null && String(end_date).trim() !== '') {
      const e = String(end_date).trim();
      if (!isValidDate(e)) {
        this._throwError('Invalid end_date format. Expected YYYY-MM-DD', HTTP_STATUS.BAD_REQUEST);
      }
      end_date = e;
    } else {
      end_date = null;
    }

    // 4. Validate range
    if (start_date && end_date && start_date > end_date) {
      this._throwError('start_date cannot be after end_date', HTTP_STATUS.BAD_REQUEST);
    }

    // 5. Validate pagination
    const parsedPage = parseInt(page, 10);
    if (isNaN(parsedPage) || parsedPage < 1) {
      this._throwError('page must be a positive integer greater than or equal to 1', HTTP_STATUS.BAD_REQUEST);
    }

    const parsedLimit = parseInt(limit, 10);
    if (isNaN(parsedLimit) || parsedLimit < 1) {
      this._throwError('limit must be a positive integer', HTTP_STATUS.BAD_REQUEST);
    }
    if (parsedLimit > 100) {
      this._throwError('limit cannot exceed 100', HTTP_STATUS.BAD_REQUEST);
    }

    // 6. Validate search term
    let cleanSearch = null;
    if (search !== undefined && search !== null) {
      cleanSearch = String(search).trim();
      if (cleanSearch.length > 100) {
        this._throwError('search term cannot exceed 100 characters', HTTP_STATUS.BAD_REQUEST);
      }
      if (cleanSearch === '') cleanSearch = null;
    }

    const result = await timelineRepo.findEvents({
      userId,
      activity_type,
      start_date,
      end_date,
      search: cleanSearch,
      page: parsedPage,
      limit: parsedLimit
    });

    const totalPages = Math.ceil(result.total / parsedLimit) || 1;

    return {
      items: result.items,
      pagination: {
        page: parsedPage,
        limit: parsedLimit,
        total: result.total,
        total_pages: totalPages,
        has_next: parsedPage * parsedLimit < result.total,
        has_previous: parsedPage > 1
      }
    };
  }

  /**
   * Get single timeline event by ID with ownership check
   */
  async getTimelineEvent(id, userId) {
    if (!isValidIntegerId(id)) {
      this._throwError('Invalid timeline event ID', HTTP_STATUS.BAD_REQUEST);
    }
    const eventId = Number(id);

    const event = await timelineRepo.findEventById(eventId, userId);
    if (!event) {
      this._throwError('Timeline event not found', HTTP_STATUS.NOT_FOUND);
    }

    return event;
  }

  /**
   * Delete a single timeline event
   * CRITICAL: Deleting timeline event does NOT delete source activity!
   */
  async deleteTimelineEvent(id, userId) {
    if (!isValidIntegerId(id)) {
      this._throwError('Invalid timeline event ID', HTTP_STATUS.BAD_REQUEST);
    }
    const eventId = Number(id);

    const event = await timelineRepo.findEventById(eventId, userId);
    if (!event) {
      this._throwError('Timeline event not found', HTTP_STATUS.NOT_FOUND);
    }

    const deleted = await timelineRepo.deleteEvent(eventId, userId);
    return {
      deleted,
      id: eventId
    };
  }

  /**
   * Create a generic manual timeline event (strictly system-level events only)
   */
  async createManualEvent(userId, body = {}) {
    const { activity_type, title, summary, occurred_at, timestamp } = body;

    // Only allow activity_type = 'system'
    if (activity_type && String(activity_type).trim().toLowerCase() !== 'system') {
      this._throwError(
        'Manual timeline creation is only permitted for activity_type "system". Domain activities (study, coding, task, habit, workout, meal, weight, goal) must be logged in their respective modules.',
        HTTP_STATUS.BAD_REQUEST
      );
    }

    // Title validation
    if (!title || typeof title !== 'string' || !title.trim()) {
      this._throwError('title is required and cannot be empty', HTTP_STATUS.BAD_REQUEST);
    }
    const cleanTitle = title.trim();
    if (cleanTitle.length > 150) {
      this._throwError('title cannot exceed 150 characters', HTTP_STATUS.BAD_REQUEST);
    }

    // Summary validation
    let cleanSummary = null;
    if (summary !== undefined && summary !== null) {
      cleanSummary = String(summary).trim();
      if (cleanSummary.length > 1000) {
        this._throwError('summary cannot exceed 1000 characters', HTTP_STATUS.BAD_REQUEST);
      }
      if (cleanSummary === '') cleanSummary = null;
    }

    // Timestamp validation
    const rawTime = occurred_at || timestamp;
    let eventTime = new Date();
    if (rawTime !== undefined && rawTime !== null && String(rawTime).trim() !== '') {
      const d = new Date(rawTime);
      if (isNaN(d.getTime())) {
        this._throwError('Invalid occurred_at date format', HTTP_STATUS.BAD_REQUEST);
      }
      eventTime = d;
    }

    return await timelineRepo.createOrUpdateEvent({
      user_id: userId,
      activity_type: 'system',
      reference_id: null,
      event_action: 'recorded',
      title: cleanTitle,
      summary: cleanSummary,
      timestamp: eventTime
    });
  }

  /**
   * Daily timeline for a single calendar date (chronological order)
   */
  async getDailyTimeline(userId, dateStr) {
    if (!dateStr || !isValidDate(String(dateStr).trim())) {
      this._throwError('Valid date in YYYY-MM-DD format is required', HTTP_STATUS.BAD_REQUEST);
    }
    const cleanDate = String(dateStr).trim();
    const items = await timelineRepo.findDailyTimeline(userId, cleanDate);

    return {
      date: cleanDate,
      items
    };
  }

  /**
   * Timeline summary: counts, active days, first/last activity, type breakdown
   */
  async getTimelineSummary(userId, query = {}) {
    const pad = (n) => String(n).padStart(2, '0');
    const toYMD = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

    let startDate = null;
    let endDate = null;

    if (query.start_date || query.end_date) {
      if (query.start_date) {
        if (!isValidDate(query.start_date)) {
          this._throwError('Invalid start_date format. Expected YYYY-MM-DD', HTTP_STATUS.BAD_REQUEST);
        }
        startDate = query.start_date;
      }
      if (query.end_date) {
        if (!isValidDate(query.end_date)) {
          this._throwError('Invalid end_date format. Expected YYYY-MM-DD', HTTP_STATUS.BAD_REQUEST);
        }
        endDate = query.end_date;
      }
      if (startDate && endDate && startDate > endDate) {
        this._throwError('start_date cannot be after end_date', HTTP_STATUS.BAD_REQUEST);
      }
    } else {
      const period = query.period ? String(query.period).trim().toLowerCase() : '7';
      const now = new Date();
      endDate = toYMD(now);

      if (period === 'today') {
        startDate = endDate;
      } else if (period === '30') {
        const past = new Date(now.getTime() - 29 * 24 * 60 * 60 * 1000);
        startDate = toYMD(past);
      } else {
        // Default 7 days
        const past = new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000);
        startDate = toYMD(past);
      }
    }

    return await timelineRepo.getTimelineSummary(userId, startDate, endDate);
  }

  /**
   * Daily activity grouping across calendar days in a date range (zero-filled)
   */
  async getDailyActivityGrouping(userId, query = {}) {
    const pad = (n) => String(n).padStart(2, '0');
    const toYMD = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

    let startDate = query.start_date;
    let endDate = query.end_date;

    if (startDate && !isValidDate(startDate)) {
      this._throwError('Invalid start_date format. Expected YYYY-MM-DD', HTTP_STATUS.BAD_REQUEST);
    }
    if (endDate && !isValidDate(endDate)) {
      this._throwError('Invalid end_date format. Expected YYYY-MM-DD', HTTP_STATUS.BAD_REQUEST);
    }

    if (!startDate || !endDate) {
      const now = new Date();
      endDate = toYMD(now);
      const past = new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000);
      startDate = toYMD(past);
    }

    if (startDate > endDate) {
      this._throwError('start_date cannot be after end_date', HTTP_STATUS.BAD_REQUEST);
    }

    return await timelineRepo.getDailyActivityGrouping(userId, startDate, endDate);
  }

  /**
   * Rebuild user timeline from source tables (idempotent backfill)
   */
  async rebuildTimeline(userId) {
    return await timelineRepo.rebuildUserTimeline(userId);
  }

  /**
   * Non-blocking background event creation helper for source modules.
   * If timeline logging encounters an error, logs it and does NOT break the source module.
   */
  async logActivityEvent({
    userId,
    activityType,
    referenceId = null,
    eventAction = 'completed',
    title,
    summary = null,
    timestamp = new Date()
  }) {
    try {
      if (!userId || !activityType || !title) return null;
      return await timelineRepo.createOrUpdateEvent({
        user_id: userId,
        activity_type: activityType,
        reference_id: referenceId,
        event_action: eventAction,
        title,
        summary,
        timestamp
      });
    } catch (err) {
      console.error(`[TimelineService] Failed to log ${activityType} event for user ${userId}:`, err.message);
      return null;
    }
  }

  /**
   * Delete timeline event by source reference ID
   */
  async deleteTimelineByReference(userId, activityType, referenceId) {
    try {
      if (!userId || !activityType || !referenceId) return false;
      return await timelineRepo.deleteEventByReference(userId, activityType, referenceId);
    } catch (err) {
      console.error(`[TimelineService] Failed to delete timeline event for ${activityType}:${referenceId}:`, err.message);
      return false;
    }
  }
}

module.exports = new TimelineService();
