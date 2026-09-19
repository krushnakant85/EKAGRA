const studySessionRepository = require('../repositories/studySessionRepository');
const subjectRepository = require('../repositories/subjectRepository');
const { HTTP_STATUS } = require('../config/constants');

const VALID_SESSION_TYPES = ['pomodoro', 'manual_timer', 'quick_entry'];

/**
 * Service handling business logic and validation for Study Sessions
 */
class StudySessionService {
  /**
   * Create a new study session for the authenticated user
   * @param {number} userId - Authenticated user ID
   * @param {object} input - Study session payload
   * @returns {Promise<object>} Created study session
   */
  async createSession(userId, input) {
    if (!input || typeof input !== 'object') {
      const error = new Error('Invalid request payload');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    // Strictly forbid client-supplied user_id
    if ('user_id' in input || 'userId' in input) {
      const error = new Error('Client-supplied user_id is not permitted');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    // 1. Validate started_at (Required)
    const rawStarted = input.started_at !== undefined ? input.started_at : input.start_time;
    if (!rawStarted) {
      const error = new Error('Session started_at is required');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    const startDate = new Date(rawStarted);
    if (isNaN(startDate.getTime())) {
      const error = new Error('Invalid started_at date format');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    // 2. Validate ended_at (Optional while active)
    let endDate = null;
    let durationMinutes = null;
    const rawEnded = input.ended_at !== undefined ? input.ended_at : input.end_time;

    if (rawEnded !== undefined && rawEnded !== null && String(rawEnded).trim() !== '') {
      endDate = new Date(rawEnded);
      if (isNaN(endDate.getTime())) {
        const error = new Error('Invalid ended_at date format');
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }

      // Check: ended_at cannot be earlier than started_at
      if (endDate.getTime() < startDate.getTime()) {
        const error = new Error('Ended at cannot be earlier than started at');
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }

      // Calculate duration_minutes on the backend (Requirement 9 & 10)
      durationMinutes = Math.round((endDate.getTime() - startDate.getTime()) / (1000 * 60));
    }

    // 3. Validate subject_id (Optional; verify ownership if provided)
    let subjectId = null;
    if (input.subject_id !== undefined && input.subject_id !== null && String(input.subject_id).trim() !== '') {
      const sId = Number(input.subject_id);
      if (isNaN(sId) || sId <= 0) {
        const error = new Error('Invalid subject ID');
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }

      const subject = await subjectRepository.getSubjectByIdAndUserId(sId, userId);
      if (!subject) {
        const existingAny = await subjectRepository.getSubjectById(sId);
        if (existingAny && Number(existingAny.user_id) !== Number(userId)) {
          const error = new Error('Selected subject does not belong to you');
          error.statusCode = HTTP_STATUS.FORBIDDEN;
          throw error;
        }
        const error = new Error('Selected subject does not exist');
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
      subjectId = sId;
    }

    // 4. Validate session_type (Must be from database ENUM)
    let sessionType = 'quick_entry';
    if (input.session_type !== undefined && input.session_type !== null && String(input.session_type).trim() !== '') {
      const trimmedType = String(input.session_type).trim().toLowerCase();
      if (!VALID_SESSION_TYPES.includes(trimmedType)) {
        const error = new Error(`Invalid session_type: must be one of: ${VALID_SESSION_TYPES.join(', ')}`);
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
      sessionType = trimmedType;
    }

    // 5. Validate rating (Optional; 1-5 integer)
    let rating = null;
    const rawRating = input.rating !== undefined ? input.rating : input.productivity_rating;
    if (rawRating !== undefined && rawRating !== null && String(rawRating).trim() !== '') {
      const rNum = Number(rawRating);
      if (!Number.isInteger(rNum) || rNum < 1 || rNum > 5) {
        const error = new Error('Productivity rating must be an integer between 1 and 5');
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
      rating = rNum;
    }

    // 6. Notes (Optional)
    let notes = null;
    if (input.notes !== undefined && input.notes !== null) {
      notes = String(input.notes).trim();
    }

    const sessionData = {
      subject_id: subjectId,
      session_type: sessionType,
      started_at: startDate,
      ended_at: endDate,
      duration_minutes: durationMinutes,
      notes,
      rating
    };

    return studySessionRepository.createSession(userId, sessionData);
  }

  /**
   * Get list of study sessions for authenticated user with optional filtering
   * @param {number} userId - Authenticated user ID
   * @param {object} filters - { subject_id, date, start_date, end_date }
   * @returns {Promise<Array<object>>} List of study sessions
   */
  async getSessions(userId, filters = {}) {
    return studySessionRepository.getSessionsByUserId(userId, filters);
  }

  /**
   * Get single study session by ID
   * @param {number|string} id - Session ID
   * @param {number} userId - Authenticated user ID
   * @returns {Promise<object>} Study session
   */
  async getSessionById(id, userId) {
    const sessionId = Number(id);
    if (!sessionId || isNaN(sessionId) || sessionId <= 0) {
      const error = new Error('Invalid session ID');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    const session = await studySessionRepository.getSessionByIdAndUserId(sessionId, userId);
    if (!session) {
      // Check cross-user existence
      const existingAny = await studySessionRepository.getSessionById(sessionId);
      if (existingAny && Number(existingAny.user_id) !== Number(userId)) {
        const error = new Error('Access denied: You do not have permission to view this study session');
        error.statusCode = HTTP_STATUS.FORBIDDEN;
        throw error;
      }

      const error = new Error('Study session not found');
      error.statusCode = HTTP_STATUS.NOT_FOUND;
      throw error;
    }

    return session;
  }

  /**
   * Update an existing study session
   * @param {number|string} id - Session ID
   * @param {number} userId - Authenticated user ID
   * @param {object} input - Update payload
   * @returns {Promise<object>} Updated session
   */
  async updateSession(id, userId, input) {
    const sessionId = Number(id);
    if (!sessionId || isNaN(sessionId) || sessionId <= 0) {
      const error = new Error('Invalid session ID');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    if (!input || typeof input !== 'object') {
      const error = new Error('Invalid request payload');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    // Forbid user_id tampering
    if ('user_id' in input || 'userId' in input) {
      const error = new Error('Updating session owner is not permitted');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    // Verify ownership
    const existing = await studySessionRepository.getSessionByIdAndUserId(sessionId, userId);
    if (!existing) {
      const existingAny = await studySessionRepository.getSessionById(sessionId);
      if (existingAny && Number(existingAny.user_id) !== Number(userId)) {
        const error = new Error('Access denied: You do not have permission to modify this study session');
        error.statusCode = HTTP_STATUS.FORBIDDEN;
        throw error;
      }
      const error = new Error('Study session not found');
      error.statusCode = HTTP_STATUS.NOT_FOUND;
      throw error;
    }

    const fieldsToUpdate = {};

    // 1. subject_id
    if (input.subject_id !== undefined) {
      if (input.subject_id === null || String(input.subject_id).trim() === '') {
        fieldsToUpdate.subject_id = null;
      } else {
        const sId = Number(input.subject_id);
        if (isNaN(sId) || sId <= 0) {
          const error = new Error('Invalid subject ID');
          error.statusCode = HTTP_STATUS.BAD_REQUEST;
          throw error;
        }
        const subject = await subjectRepository.getSubjectByIdAndUserId(sId, userId);
        if (!subject) {
          const existingAny = await subjectRepository.getSubjectById(sId);
          if (existingAny && Number(existingAny.user_id) !== Number(userId)) {
            const error = new Error('Selected subject does not belong to you');
            error.statusCode = HTTP_STATUS.FORBIDDEN;
            throw error;
          }
          const error = new Error('Selected subject does not exist');
          error.statusCode = HTTP_STATUS.BAD_REQUEST;
          throw error;
        }
        fieldsToUpdate.subject_id = sId;
      }
    }

    // 2. session_type
    if (input.session_type !== undefined) {
      const trimmedType = String(input.session_type).trim().toLowerCase();
      if (!VALID_SESSION_TYPES.includes(trimmedType)) {
        const error = new Error(`Invalid session_type: must be one of: ${VALID_SESSION_TYPES.join(', ')}`);
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
      fieldsToUpdate.session_type = trimmedType;
    }

    // 3. Timestamps & duration calculation
    const rawStarted = input.started_at !== undefined ? input.started_at : input.start_time;
    const rawEnded = input.ended_at !== undefined ? input.ended_at : input.end_time;

    let effectiveStartDate = rawStarted !== undefined ? (rawStarted ? new Date(rawStarted) : null) : new Date(existing.started_at);
    let effectiveEndDate = rawEnded !== undefined ? (rawEnded ? new Date(rawEnded) : null) : (existing.ended_at ? new Date(existing.ended_at) : null);

    if (rawStarted !== undefined) {
      if (!rawStarted || isNaN(effectiveStartDate.getTime())) {
        const error = new Error('Invalid started_at date format');
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
      fieldsToUpdate.start_time = studySessionRepository.toMySqlDateTime(effectiveStartDate);
    }

    if (rawEnded !== undefined) {
      if (rawEnded === null || String(rawEnded).trim() === '') {
        effectiveEndDate = null;
        fieldsToUpdate.end_time = null;
        fieldsToUpdate.duration_minutes = null;
      } else {
        if (isNaN(effectiveEndDate.getTime())) {
          const error = new Error('Invalid ended_at date format');
          error.statusCode = HTTP_STATUS.BAD_REQUEST;
          throw error;
        }
        fieldsToUpdate.end_time = studySessionRepository.toMySqlDateTime(effectiveEndDate);
      }
    }

    // Check relationship if both exist
    if (effectiveStartDate && effectiveEndDate) {
      if (effectiveEndDate.getTime() < effectiveStartDate.getTime()) {
        const error = new Error('Ended at cannot be earlier than started at');
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
      fieldsToUpdate.duration_minutes = Math.round((effectiveEndDate.getTime() - effectiveStartDate.getTime()) / (1000 * 60));
    }

    // 4. Notes
    if (input.notes !== undefined) {
      fieldsToUpdate.notes = input.notes === null ? null : String(input.notes).trim();
    }

    // 5. Rating
    const rawRating = input.rating !== undefined ? input.rating : input.productivity_rating;
    if (rawRating !== undefined) {
      if (rawRating === null || String(rawRating).trim() === '') {
        fieldsToUpdate.productivity_rating = null;
      } else {
        const rNum = Number(rawRating);
        if (!Number.isInteger(rNum) || rNum < 1 || rNum > 5) {
          const error = new Error('Productivity rating must be an integer between 1 and 5');
          error.statusCode = HTTP_STATUS.BAD_REQUEST;
          throw error;
        }
        fieldsToUpdate.productivity_rating = rNum;
      }
    }

    return studySessionRepository.updateSession(sessionId, userId, fieldsToUpdate);
  }

  /**
   * Delete a study session belonging to user
   * @param {number|string} id - Session ID
   * @param {number} userId - Authenticated user ID
   * @returns {Promise<boolean>} True on success
   */
  async deleteSession(id, userId) {
    const sessionId = Number(id);
    if (!sessionId || isNaN(sessionId) || sessionId <= 0) {
      const error = new Error('Invalid session ID');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    const existing = await studySessionRepository.getSessionByIdAndUserId(sessionId, userId);
    if (!existing) {
      const existingAny = await studySessionRepository.getSessionById(sessionId);
      if (existingAny && Number(existingAny.user_id) !== Number(userId)) {
        const error = new Error('Access denied: You do not have permission to delete this study session');
        error.statusCode = HTTP_STATUS.FORBIDDEN;
        throw error;
      }
      const error = new Error('Study session not found');
      error.statusCode = HTTP_STATUS.NOT_FOUND;
      throw error;
    }

    return studySessionRepository.deleteSession(sessionId, userId);
  }
}

module.exports = new StudySessionService();
