const codingRepository = require('../repositories/codingRepository');
const timelineService = require('./timelineService');
const { HTTP_STATUS } = require('../config/constants');
const { isValidIntegerId } = require('../utils/validation.util');

/**
 * Validate YYYY-MM-DD date string
 */
function isValidDateString(dateStr) {
  if (!dateStr || typeof dateStr !== 'string') return false;
  const regex = /^\d{4}-\d{2}-\d{2}$/;
  if (!regex.test(dateStr)) return false;
  const d = new Date(dateStr + 'T00:00:00Z');
  return !isNaN(d.getTime());
}

/**
 * Coding Service
 * Business logic and validations for Coding Tracker
 */
class CodingService {
  /**
   * Validate and create a new coding log
   */
  async createLog(userId, input) {
    if (!input || typeof input !== 'object') {
      const error = new Error('Invalid request payload');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    if ('user_id' in input || 'userId' in input) {
      const error = new Error('Client-supplied user_id is not permitted');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    // 1. Platform validation
    if (!input.platform || typeof input.platform !== 'string' || input.platform.trim() === '') {
      const error = new Error('Platform is required and cannot be empty');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }
    const platform = input.platform.trim();
    if (platform.length > 50) {
      const error = new Error('Platform cannot exceed 50 characters');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    // 2. Topic tag validation
    let topicTag = null;
    if (input.topic_tag !== undefined && input.topic_tag !== null) {
      topicTag = String(input.topic_tag).trim();
      if (topicTag.length > 50) {
        const error = new Error('Topic tag cannot exceed 50 characters');
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
      if (topicTag === '') topicTag = null;
    }

    // 3. Problem counts validation
    const problemsSolved = Number(input.problems_solved !== undefined ? input.problems_solved : 0);
    if (!Number.isInteger(problemsSolved) || problemsSolved < 0) {
      const error = new Error('problems_solved must be a non-negative integer');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    const easyCount = Number(input.easy_count !== undefined ? input.easy_count : 0);
    if (!Number.isInteger(easyCount) || easyCount < 0) {
      const error = new Error('easy_count must be a non-negative integer');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    const mediumCount = Number(input.medium_count !== undefined ? input.medium_count : 0);
    if (!Number.isInteger(mediumCount) || mediumCount < 0) {
      const error = new Error('medium_count must be a non-negative integer');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    const hardCount = Number(input.hard_count !== undefined ? input.hard_count : 0);
    if (!Number.isInteger(hardCount) || hardCount < 0) {
      const error = new Error('hard_count must be a non-negative integer');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    // Consistency check: Easy + Medium + Hard MUST equal Problems Solved
    const difficultySum = easyCount + mediumCount + hardCount;
    if (difficultySum !== problemsSolved) {
      const error = new Error(
        `Difficulty count mismatch: Easy (${easyCount}) + Medium (${mediumCount}) + Hard (${hardCount}) = ${difficultySum}, but Total Problems Solved is ${problemsSolved}. Values must be consistent.`
      );
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    // 4. Coding minutes validation
    const rawMinutes = input.coding_minutes !== undefined ? input.coding_minutes : input.time_spent_minutes;
    if (rawMinutes === undefined || rawMinutes === null) {
      const error = new Error('coding_minutes is required');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }
    const codingMinutes = Number(rawMinutes);
    if (!Number.isInteger(codingMinutes) || codingMinutes < 0) {
      const error = new Error('coding_minutes must be a non-negative integer');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    // 5. Date validation
    const rawDate = input.logged_date || input.log_date;
    if (!rawDate || !isValidDateString(String(rawDate).trim())) {
      const error = new Error('logged_date must be a valid date in YYYY-MM-DD format');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }
    const loggedDate = String(rawDate).trim();

    // 6. Notes
    let notes = null;
    if (input.notes !== undefined && input.notes !== null) {
      notes = String(input.notes).trim();
      if (notes === '') notes = null;
    }

    const logData = {
      platform,
      topic_tag: topicTag,
      problems_solved: problemsSolved,
      easy_count: easyCount,
      medium_count: mediumCount,
      hard_count: hardCount,
      coding_minutes: codingMinutes,
      logged_date: loggedDate,
      notes
    };

    const created = await codingRepository.createLog(userId, logData);

    if (created) {
      const probs = created.problems_solved || problemsSolved;
      const topic = created.topic_tag ? ` • ${created.topic_tag}` : (topicTag ? ` • ${topicTag}` : '');
      const summary = `${platform}${topic} • ${probs} problem${probs === 1 ? '' : 's'} • ${codingMinutes} min`;
      await timelineService.logActivityEvent({
        userId,
        activityType: 'coding',
        referenceId: created.id,
        eventAction: 'recorded',
        title: `Coding — ${probs} problem${probs === 1 ? '' : 's'}`,
        summary,
        timestamp: created.created_at || `${loggedDate} 12:00:00`
      });
    }

    return created;
  }

  /**
   * Get all coding logs for authenticated user with optional filtering
   */
  async getLogs(userId, filters = {}) {
    return codingRepository.getLogs(userId, filters);
  }

  /**
   * Get single coding log by ID
   */
  async getLogById(id, userId) {
    if (!isValidIntegerId(id)) {
      const error = new Error('Invalid coding log ID');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }
    const logId = Number(id);

    const log = await codingRepository.getLogByIdAndUserId(logId, userId);
    if (!log) {
      const existingAny = await codingRepository.getLogById(logId);
      if (existingAny && Number(existingAny.user_id) !== Number(userId)) {
        const error = new Error('Access denied: You do not have permission to view this coding log');
        error.statusCode = HTTP_STATUS.FORBIDDEN;
        throw error;
      }
      const error = new Error('Coding log not found');
      error.statusCode = HTTP_STATUS.NOT_FOUND;
      throw error;
    }

    return log;
  }

  /**
   * Update an existing coding log
   */
  async updateLog(id, userId, input) {
    if (!isValidIntegerId(id)) {
      const error = new Error('Invalid coding log ID');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }
    const logId = Number(id);

    if (!input || typeof input !== 'object') {
      const error = new Error('Invalid request payload');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    if ('user_id' in input || 'userId' in input) {
      const error = new Error('Client-supplied user_id is not permitted');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    const existing = await codingRepository.getLogByIdAndUserId(logId, userId);
    if (!existing) {
      const existingAny = await codingRepository.getLogById(logId);
      if (existingAny && Number(existingAny.user_id) !== Number(userId)) {
        const error = new Error('Access denied: You do not have permission to update this coding log');
        error.statusCode = HTTP_STATUS.FORBIDDEN;
        throw error;
      }
      const error = new Error('Coding log not found');
      error.statusCode = HTTP_STATUS.NOT_FOUND;
      throw error;
    }

    const fieldsToUpdate = {};

    // Platform
    if (input.platform !== undefined) {
      if (typeof input.platform !== 'string' || input.platform.trim() === '') {
        const error = new Error('Platform cannot be empty');
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
      const p = input.platform.trim();
      if (p.length > 50) {
        const error = new Error('Platform cannot exceed 50 characters');
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
      fieldsToUpdate.platform = p;
    }

    // Topic tag
    if (input.topic_tag !== undefined) {
      if (input.topic_tag === null) {
        fieldsToUpdate.topic_tag = null;
      } else {
        const t = String(input.topic_tag).trim();
        if (t.length > 50) {
          const error = new Error('Topic tag cannot exceed 50 characters');
          error.statusCode = HTTP_STATUS.BAD_REQUEST;
          throw error;
        }
        fieldsToUpdate.topic_tag = t === '' ? null : t;
      }
    }

    // Difficulty counts & problem count
    const targetProblems = input.problems_solved !== undefined ? Number(input.problems_solved) : existing.problems_solved;
    const targetEasy = input.easy_count !== undefined ? Number(input.easy_count) : existing.easy_count;
    const targetMedium = input.medium_count !== undefined ? Number(input.medium_count) : existing.medium_count;
    const targetHard = input.hard_count !== undefined ? Number(input.hard_count) : existing.hard_count;

    if (!Number.isInteger(targetProblems) || targetProblems < 0) {
      const error = new Error('problems_solved must be a non-negative integer');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }
    if (!Number.isInteger(targetEasy) || targetEasy < 0) {
      const error = new Error('easy_count must be a non-negative integer');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }
    if (!Number.isInteger(targetMedium) || targetMedium < 0) {
      const error = new Error('medium_count must be a non-negative integer');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }
    if (!Number.isInteger(targetHard) || targetHard < 0) {
      const error = new Error('hard_count must be a non-negative integer');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    if (targetEasy + targetMedium + targetHard !== targetProblems) {
      const error = new Error(
        `Difficulty count mismatch: Easy (${targetEasy}) + Medium (${targetMedium}) + Hard (${targetHard}) = ${targetEasy + targetMedium + targetHard}, but Total Problems Solved is ${targetProblems}. Values must be consistent.`
      );
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    if (input.problems_solved !== undefined) fieldsToUpdate.problems_solved = targetProblems;
    if (input.easy_count !== undefined) fieldsToUpdate.easy_count = targetEasy;
    if (input.medium_count !== undefined) fieldsToUpdate.medium_count = targetMedium;
    if (input.hard_count !== undefined) fieldsToUpdate.hard_count = targetHard;

    // Coding minutes
    const rawMinutes = input.coding_minutes !== undefined ? input.coding_minutes : input.time_spent_minutes;
    if (rawMinutes !== undefined) {
      const m = Number(rawMinutes);
      if (!Number.isInteger(m) || m < 0) {
        const error = new Error('coding_minutes must be a non-negative integer');
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
      fieldsToUpdate.coding_minutes = m;
    }

    // Logged date
    const rawDate = input.logged_date !== undefined ? input.logged_date : input.log_date;
    if (rawDate !== undefined) {
      if (!isValidDateString(String(rawDate).trim())) {
        const error = new Error('logged_date must be a valid date in YYYY-MM-DD format');
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
      fieldsToUpdate.logged_date = String(rawDate).trim();
    }

    // Notes
    if (input.notes !== undefined) {
      fieldsToUpdate.notes = input.notes ? String(input.notes).trim() : null;
    }

    return codingRepository.updateLog(logId, userId, fieldsToUpdate);
  }

  /**
   * Delete a coding log
   */
  async deleteLog(id, userId) {
    if (!isValidIntegerId(id)) {
      const error = new Error('Invalid coding log ID');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }
    const logId = Number(id);

    const existing = await codingRepository.getLogByIdAndUserId(logId, userId);
    if (!existing) {
      const existingAny = await codingRepository.getLogById(logId);
      if (existingAny && Number(existingAny.user_id) !== Number(userId)) {
        const error = new Error('Access denied: You do not have permission to delete this coding log');
        error.statusCode = HTTP_STATUS.FORBIDDEN;
        throw error;
      }
      const error = new Error('Coding log not found');
      error.statusCode = HTTP_STATUS.NOT_FOUND;
      throw error;
    }

    await codingRepository.deleteLog(logId, userId);
    await timelineService.deleteTimelineByReference(userId, 'coding', logId);
    return { id: logId };
  }

  /**
   * Get user statistics (today, week, month, all time)
   */
  async getStats(userId) {
    return codingRepository.getStats(userId);
  }

  /**
   * Get daily trend activity
   */
  async getTrends(userId, period = '7d') {
    let days = 7;
    if (period === '30d' || period === '30') days = 30;
    else if (period === '90d' || period === '90') days = 90;

    return codingRepository.getTrends(userId, days);
  }

  /**
   * Get topic breakdown
   */
  async getTopics(userId) {
    return codingRepository.getTopics(userId);
  }

  /**
   * Get platform breakdown
   */
  async getPlatforms(userId) {
    return codingRepository.getPlatforms(userId);
  }

  /**
   * Get coding streak
   */
  async getStreak(userId) {
    return codingRepository.getStreak(userId);
  }
}

module.exports = new CodingService();
