const historyRepo = require('../repositories/historyRepository');
const taskService = require('./taskService');
const studySessionService = require('./studySessionService');
const nutritionService = require('./nutritionService');
const weightCaloriesService = require('./weightCaloriesService');
const achievementService = require('./achievementService');
const { HTTP_STATUS } = require('../config/constants');
const { isValidDate } = require('../utils/validation.util');

class HistoryService {
  _throwError(message, statusCode = HTTP_STATUS.BAD_REQUEST) {
    const error = new Error(message);
    error.statusCode = statusCode;
    throw error;
  }

  /**
   * Parse ID input into timelineId or { type, sourceId }
   */
  _parseCompositeId(idStr) {
    if (!idStr) return null;
    const str = String(idStr).trim();
    if (str.includes(':')) {
      const parts = str.split(':');
      const type = parts[0].toLowerCase();
      const sourceId = parseInt(parts[1], 10);
      if (isNaN(sourceId)) return null;
      return { type, sourceId };
    }
    const num = parseInt(str, 10);
    if (isNaN(num)) return null;
    return { timelineId: num };
  }

  /**
   * Determine domain edit URL
   */
  _getEditUrl(type, sourceId) {
    switch (type) {
      case 'learning':
      case 'study':
        return `/learning.html?session=${sourceId}`;
      case 'coding':
        return `/coding.html?log=${sourceId}`;
      case 'task':
        return `/tasks-habits.html?task=${sourceId}`;
      case 'habit':
        return `/tasks-habits.html?habit=${sourceId}`;
      case 'fitness':
      case 'workout':
        return `/fitness.html?workout=${sourceId}`;
      case 'nutrition':
      case 'meal':
        return `/nutrition.html?meal=${sourceId}`;
      case 'weight':
        return `/weight-calories.html`;
      case 'goal':
        return `/goals.html?goal=${sourceId}`;
      default:
        return null;
    }
  }

  /**
   * Normalize database record into common activity representation
   */
  _normalizeRecord(row) {
    const displayType = historyRepo.mapToDisplayType(row.activity_type);
    const sourceId = row.reference_id !== null ? Number(row.reference_id) : null;
    const compositeId = sourceId ? `${displayType}:${sourceId}` : `timeline:${row.id}`;

    // Editing capabilities
    const canEdit = Boolean(sourceId && ['task', 'learning', 'nutrition', 'fitness', 'goal', 'weight'].includes(displayType));

    // Deletion capabilities
    const canDelete = Boolean(
      sourceId || row.activity_type === 'system' || row.id
    );

    return {
      id: compositeId,
      timelineId: Number(row.id),
      type: displayType,
      activityType: row.activity_type,
      title: row.title,
      description: row.summary || '',
      date: row.ist_date,
      timestamp: row.timestamp,
      status: row.event_action,
      sourceId,
      source: displayType,
      canEdit,
      canDelete,
      editUrl: this._getEditUrl(displayType, sourceId),
      dependencies: [
        'Daily Planner',
        'Personal Insights',
        'Achievements & Streaks',
        'Timeline'
      ]
    };
  }

  /**
   * Get paginated history records with filters, search, and sorting
   */
  async getHistory(userId, query = {}) {
    let {
      page = 1,
      limit = 25,
      type,
      start,
      end,
      search,
      sort = 'newest',
      status
    } = query;

    // 1. Pagination Validation
    const parsedPage = parseInt(page, 10);
    if (isNaN(parsedPage) || parsedPage < 1) {
      this._throwError('page must be a positive integer greater than or equal to 1', HTTP_STATUS.BAD_REQUEST);
    }

    const parsedLimit = parseInt(limit, 10);
    if (isNaN(parsedLimit) || parsedLimit < 1) {
      this._throwError('limit must be a positive integer', HTTP_STATUS.BAD_REQUEST);
    }
    if (parsedLimit > 100) {
      this._throwError('limit cannot exceed 100 records per page', HTTP_STATUS.BAD_REQUEST);
    }

    // 2. Type validation
    let activityType = null;
    if (type && String(type).trim() !== '' && String(type).toLowerCase() !== 'all') {
      activityType = historyRepo.mapActivityType(type);
      if (!activityType) {
        this._throwError(`Unsupported activity type filter: '${type}'`, HTTP_STATUS.BAD_REQUEST);
      }
    }

    // 3. Date validation
    let startDate = null;
    if (start && String(start).trim() !== '') {
      const s = String(start).trim();
      if (!isValidDate(s)) {
        this._throwError('Invalid start date format. Expected YYYY-MM-DD', HTTP_STATUS.BAD_REQUEST);
      }
      startDate = s;
    }

    let endDate = null;
    if (end && String(end).trim() !== '') {
      const e = String(end).trim();
      if (!isValidDate(e)) {
        this._throwError('Invalid end date format. Expected YYYY-MM-DD', HTTP_STATUS.BAD_REQUEST);
      }
      endDate = e;
    }

    if (startDate && endDate && startDate > endDate) {
      this._throwError('start date cannot be after end date', HTTP_STATUS.BAD_REQUEST);
    }

    // 4. Search validation
    let cleanSearch = null;
    if (search && String(search).trim() !== '') {
      cleanSearch = String(search).trim();
      if (cleanSearch.length > 100) {
        this._throwError('search term cannot exceed 100 characters', HTTP_STATUS.BAD_REQUEST);
      }
    }

    // 5. Sort validation
    const cleanSort = sort === 'oldest' ? 'oldest' : 'newest';

    // 6. Query execution
    const result = await historyRepo.findHistory({
      userId,
      activityType,
      startDate,
      endDate,
      search: cleanSearch,
      sort: cleanSort,
      status: status ? String(status).trim() : null,
      page: parsedPage,
      limit: parsedLimit
    });

    const items = result.items.map(row => this._normalizeRecord(row));
    const totalPages = Math.ceil(result.total / parsedLimit) || 1;

    return {
      items,
      pagination: {
        page: parsedPage,
        limit: parsedLimit,
        total: result.total,
        totalPages,
        hasNext: parsedPage < totalPages,
        hasPrevious: parsedPage > 1
      }
    };
  }

  /**
   * Get single activity details
   */
  async getActivityDetails(id, userId) {
    const parsed = this._parseCompositeId(id);
    if (!parsed) {
      this._throwError('Invalid activity ID format', HTTP_STATUS.BAD_REQUEST);
    }

    let row = null;
    if (parsed.timelineId) {
      row = await historyRepo.findById(parsed.timelineId, userId);
    } else {
      const internalActType = historyRepo.mapActivityType(parsed.type);
      if (internalActType) {
        row = await historyRepo.findByReference(internalActType, parsed.sourceId, userId);
      }
    }

    if (!row) {
      this._throwError('Activity record not found', HTTP_STATUS.NOT_FOUND);
    }

    const normalized = this._normalizeRecord(row);

    // Fetch deep domain details
    const domainDetails = await historyRepo.getDomainDetails(
      row.activity_type,
      row.reference_id,
      userId
    );

    return {
      ...normalized,
      details: domainDetails || {}
    };
  }

  /**
   * Delete single activity safely with domain synchronization and achievement reconciliation
   */
  async deleteActivity(id, userId) {
    const parsed = this._parseCompositeId(id);
    if (!parsed) {
      this._throwError('Invalid activity ID format', HTTP_STATUS.BAD_REQUEST);
    }

    let activityType = null;
    let sourceId = null;
    let timelineId = null;

    if (parsed.timelineId) {
      timelineId = parsed.timelineId;
      const row = await historyRepo.findById(timelineId, userId);
      if (!row) {
        this._throwError('Activity record not found', HTTP_STATUS.NOT_FOUND);
      }
      activityType = row.activity_type;
      sourceId = row.reference_id;
    } else {
      activityType = historyRepo.mapActivityType(parsed.type);
      sourceId = parsed.sourceId;
      const row = await historyRepo.findByReference(activityType, sourceId, userId);
      if (row) timelineId = row.id;
    }

    let deleted = false;

    // Route to appropriate domain deletion logic
    switch (activityType) {
      case 'task':
        deleted = await taskService.deleteTask(sourceId, userId);
        break;
      case 'study':
        deleted = await studySessionService.deleteSession(sourceId, userId);
        break;
      case 'meal':
        deleted = await nutritionService.deleteMeal(sourceId, userId);
        break;
      case 'weight':
        if (sourceId) {
          const detail = await historyRepo.getDomainDetails('weight', sourceId, userId);
          if (detail && detail.metric_date) {
            await weightCaloriesService.deleteWeight(userId, detail.metric_date);
            deleted = true;
          }
        }
        break;
      case 'workout':
        deleted = await historyRepo.deleteWorkout(sourceId, userId);
        break;
      case 'coding':
        deleted = await historyRepo.deleteCodingLog(sourceId, userId);
        break;
      case 'habit':
        deleted = await historyRepo.deleteHabitLog(sourceId, userId);
        break;
      default:
        if (timelineId) {
          deleted = await historyRepo.deleteTimelineEvent(timelineId, userId);
        }
        break;
    }

    if (!deleted) {
      this._throwError('Unable to delete activity record or record not found', HTTP_STATUS.NOT_FOUND);
    }

    // Trigger safe achievement reconciliation
    try {
      await achievementService.reconcileUserAchievements(userId);
    } catch (recErr) {
      console.warn('[HistoryService] Achievement reconciliation warning after deletion:', recErr.message);
    }

    return {
      success: true,
      deletedId: id,
      message: 'Record deleted successfully',
      affectedDependencies: [
        'Daily Planner',
        'Personal Insights',
        'Achievements & Streaks',
        'Timeline'
      ]
    };
  }

  /**
   * Bulk delete activities
   */
  async bulkDelete(ids, userId) {
    if (!Array.isArray(ids) || ids.length === 0) {
      this._throwError('ids must be a non-empty array of record identifiers', HTTP_STATUS.BAD_REQUEST);
    }
    if (ids.length > 50) {
      this._throwError('Bulk deletion limit is 50 records at a time', HTTP_STATUS.BAD_REQUEST);
    }

    const deleted = [];
    const skipped = [];

    for (const rawId of ids) {
      try {
        await this.deleteActivity(rawId, userId);
        deleted.push(rawId);
      } catch (err) {
        skipped.push({ id: rawId, reason: err.message });
      }
    }

    // Reconcile once at the end of the batch
    if (deleted.length > 0) {
      try {
        await achievementService.reconcileUserAchievements(userId);
      } catch {
        // Non-blocking
      }
    }

    return {
      success: true,
      totalRequested: ids.length,
      deletedCount: deleted.length,
      skippedCount: skipped.length,
      deleted,
      skipped
    };
  }

  /**
   * Export filtered history records
   */
  async exportHistory(userId, query = {}, format = 'csv') {
    const historyData = await this.getHistory(userId, {
      ...query,
      page: 1,
      limit: 100 // Cap to standard bounds
    });

    const items = historyData.items;

    if (format === 'json') {
      return {
        exportVersion: '1.0',
        exportedAt: new Date().toISOString(),
        totalItems: items.length,
        items
      };
    }

    // CSV format
    const headers = ['ID', 'Type', 'Title', 'Description', 'Date', 'Timestamp', 'Status', 'Source'];
    const rows = [headers.join(',')];

    for (const it of items) {
      const escape = (val) => `"${String(val || '').replace(/"/g, '""')}"`;
      rows.push([
        escape(it.id),
        escape(it.type),
        escape(it.title),
        escape(it.description),
        escape(it.date),
        escape(it.timestamp),
        escape(it.status),
        escape(it.source)
      ].join(','));
    }

    return rows.join('\n');
  }
}

module.exports = new HistoryService();
