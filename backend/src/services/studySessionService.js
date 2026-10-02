const studySessionRepository = require('../repositories/studySessionRepository');
const subjectRepository = require('../repositories/subjectRepository');
const timelineService = require('./timelineService');
const { HTTP_STATUS } = require('../config/constants');
const { isValidIntegerId } = require('../utils/validation.util');
const pool = require('../config/database');

const VALID_SESSION_TYPES = ['pomodoro', 'manual_timer', 'quick_entry'];
// Stale heartbeat threshold (seconds) for auto-recovering abandoned or offline sessions.
// Set to 120s (2 minutes) to ensure throttled background tabs (which Chromium throttles to 60s)
// or normal user inactivity while reading/watching lectures do NOT trigger false auto-pauses.
const STALE_HEARTBEAT_THRESHOLD_SECONDS = 120;

/**
 * Service handling business logic, validation, pause/resume, heartbeat, and lifecycle for Study Sessions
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

    // Auto-recover any stale sessions first
    await studySessionRepository.autoRecoverStaleSessions(userId, STALE_HEARTBEAT_THRESHOLD_SECONDS);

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

    // 2. Validate ended_at (Optional)
    const rawEnded = input.ended_at !== undefined ? input.ended_at : input.end_time;
    let endDate = null;
    let durationMinutes = null;

    if (rawEnded !== undefined && rawEnded !== null && String(rawEnded).trim() !== '') {
      endDate = new Date(rawEnded);
      if (isNaN(endDate.getTime())) {
        const error = new Error('Invalid ended_at date format');
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }

      if (endDate.getTime() < startDate.getTime()) {
        const error = new Error('Ended at cannot be earlier than started at');
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }

      durationMinutes = Math.round((endDate.getTime() - startDate.getTime()) / (1000 * 60));
    } else {
      // Starting an active live session - verify user doesn't already have one
      const existingActive = await studySessionRepository.findActiveSessionByUserId(userId);
      if (existingActive) {
        const error = new Error('An active study session is already in progress. Please complete, cancel, or stop the current session before starting a new one.');
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
    }

    // 3. Subject validation
    let subjectId = null;
    if (input.subject_id !== undefined && input.subject_id !== null && String(input.subject_id).trim() !== '') {
      const parsedSubId = Number(input.subject_id);
      if (isNaN(parsedSubId) || parsedSubId <= 0) {
        const error = new Error('Invalid subject ID');
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }

      const subject = await subjectRepository.getSubjectByIdAndUserId(parsedSubId, userId);
      if (!subject) {
        const existingAny = await subjectRepository.getSubjectById(parsedSubId);
        if (existingAny && Number(existingAny.user_id) !== Number(userId)) {
          const error = new Error('Selected subject does not belong to you');
          error.statusCode = HTTP_STATUS.FORBIDDEN;
          throw error;
        }
        const error = new Error('Selected subject does not exist');
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
      subjectId = parsedSubId;
    }

    // 4. Session type validation
    let sessionType = 'quick_entry';
    if (input.session_type !== undefined && input.session_type !== null) {
      const trimmedType = String(input.session_type).trim().toLowerCase();
      if (!VALID_SESSION_TYPES.includes(trimmedType)) {
        const error = new Error(`Invalid session_type: must be one of: ${VALID_SESSION_TYPES.join(', ')}`);
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
      sessionType = trimmedType;
    } else if (!endDate) {
      sessionType = 'manual_timer';
    }

    // 5. Target duration minutes (Optional)
    let targetDuration = null;
    if (input.target_duration_minutes !== undefined && input.target_duration_minutes !== null && String(input.target_duration_minutes).trim() !== '') {
      const parsedTarget = Number(input.target_duration_minutes);
      if (isNaN(parsedTarget) || parsedTarget < 0) {
        const error = new Error('Target duration minutes must be a non-negative number');
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
      targetDuration = Math.round(parsedTarget);
    }

    // 6. Productivity Rating (Optional, 1 - 5)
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

    // 7. Notes (Optional)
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
      paused_duration_minutes: 0,
      last_heartbeat_at: startDate,
      target_duration_minutes: targetDuration,
      status: endDate ? 'completed' : 'active',
      notes,
      rating
    };

    const created = await studySessionRepository.createSession(userId, sessionData);

    if (created && created.status === 'completed') {
      const subjectName = created.subject_name || (subjectId ? (await subjectRepository.getSubjectById(subjectId))?.name : null) || 'General';
      const dur = created.duration_minutes || 0;
      await timelineService.logActivityEvent({
        userId,
        activityType: 'study',
        referenceId: created.id,
        eventAction: 'completed',
        title: `Study Session — ${subjectName}`,
        summary: `Studied ${subjectName} for ${dur} minute${dur === 1 ? '' : 's'}`,
        timestamp: created.ended_at || created.end_time || new Date()
      });
    }

    return created;
  }

  /**
   * Pause an active study session
   * @param {number|string} id - Session ID
   * @param {number} userId - Authenticated user ID
   * @param {'manual'|'system_interruption'} pauseType - Type of pause
   * @returns {Promise<object>} Paused session
   */
  async pauseSession(id, userId, pauseType = 'manual') {
    if (!isValidIntegerId(id)) {
      const error = new Error('Invalid session ID');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }
    const sessionId = Number(id);

    const session = await studySessionRepository.getSessionByIdAndUserId(sessionId, userId);
    if (!session) {
      const existingAny = await studySessionRepository.getSessionById(sessionId);
      if (existingAny && Number(existingAny.user_id) !== Number(userId)) {
        const error = new Error('Access denied: You do not have permission to pause this study session');
        error.statusCode = HTTP_STATUS.FORBIDDEN;
        throw error;
      }
      const error = new Error('Study session not found');
      error.statusCode = HTTP_STATUS.NOT_FOUND;
      throw error;
    }

    // State transition validations
    if (session.status === 'completed' || session.status === 'cancelled') {
      const error = new Error(`Cannot pause a session that is already ${session.status}`);
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    if (session.status === 'paused') {
      const error = new Error('Session is already paused');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    if (session.status !== 'active') {
      const error = new Error(`Cannot pause session in status '${session.status}'`);
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    const now = new Date();
    await studySessionRepository.addPause(sessionId, now, pauseType);
    await studySessionRepository.updateSession(sessionId, userId, {
      status: 'paused',
      last_heartbeat_at: now
    });

    return studySessionRepository.getSessionByIdAndUserId(sessionId, userId);
  }

  /**
   * Resume a paused study session
   * @param {number|string} id - Session ID
   * @param {number} userId - Authenticated user ID
   * @returns {Promise<object>} Resumed session
   */
  async resumeSession(id, userId) {
    if (!isValidIntegerId(id)) {
      const error = new Error('Invalid session ID');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }
    const sessionId = Number(id);

    const session = await studySessionRepository.getSessionByIdAndUserId(sessionId, userId);
    if (!session) {
      const existingAny = await studySessionRepository.getSessionById(sessionId);
      if (existingAny && Number(existingAny.user_id) !== Number(userId)) {
        const error = new Error('Access denied: You do not have permission to resume this study session');
        error.statusCode = HTTP_STATUS.FORBIDDEN;
        throw error;
      }
      const error = new Error('Study session not found');
      error.statusCode = HTTP_STATUS.NOT_FOUND;
      throw error;
    }

    // State transition validations
    if (session.status === 'completed' || session.status === 'cancelled') {
      const error = new Error(`Cannot resume a session that is ${session.status}`);
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    if (session.status === 'active') {
      const error = new Error('Session is already running');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    if (session.status !== 'paused') {
      const error = new Error(`Cannot resume session in status '${session.status}'`);
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    const now = new Date();
    await studySessionRepository.closeOpenPause(sessionId, now);
    await studySessionRepository.updateSession(sessionId, userId, {
      status: 'active',
      last_heartbeat_at: now
    });

    return studySessionRepository.getSessionByIdAndUserId(sessionId, userId);
  }

  /**
   * Finish and save an active or paused study session
   * @param {number|string} id - Session ID
   * @param {number} userId - Authenticated user ID
   * @param {object} input - Finish details (rating, notes, ended_at)
   * @returns {Promise<object>} Completed session
   */
  async finishSession(id, userId, input = {}) {
    if (!isValidIntegerId(id)) {
      const error = new Error('Invalid session ID');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }
    const sessionId = Number(id);

    const session = await studySessionRepository.getSessionByIdAndUserId(sessionId, userId);
    if (!session) {
      const existingAny = await studySessionRepository.getSessionById(sessionId);
      if (existingAny && Number(existingAny.user_id) !== Number(userId)) {
        const error = new Error('Access denied: You do not have permission to finish this study session');
        error.statusCode = HTTP_STATUS.FORBIDDEN;
        throw error;
      }
      const error = new Error('Study session not found');
      error.statusCode = HTTP_STATUS.NOT_FOUND;
      throw error;
    }

    if (session.status === 'completed') {
      const error = new Error('Session is already completed');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    if (session.status === 'cancelled') {
      const error = new Error('Cannot finish a cancelled session');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    let effectiveEndDate = input.ended_at ? new Date(input.ended_at) : new Date();
    if (isNaN(effectiveEndDate.getTime())) {
      const error = new Error('Invalid ended_at date format');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    const startDate = new Date(session.started_at);
    if (effectiveEndDate.getTime() < startDate.getTime()) {
      if (!input.ended_at && (startDate.getTime() - effectiveEndDate.getTime() < 2000)) {
        effectiveEndDate = new Date(startDate.getTime());
      } else {
        const error = new Error('Ended at cannot be earlier than started at');
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
    }

    // Close any open pause record up to effectiveEndDate
    await studySessionRepository.closeOpenPause(sessionId, effectiveEndDate);

    // Calculate net focused duration excluding all pause intervals
    const durationDetails = await studySessionRepository.calculateNetFocusedDuration(
      sessionId,
      startDate,
      effectiveEndDate
    );

    const fieldsToUpdate = {
      end_time: effectiveEndDate,
      duration_minutes: durationDetails.netFocusedMinutes,
      paused_duration_minutes: durationDetails.totalPausedMinutes,
      status: 'completed'
    };

    if (input.notes !== undefined) {
      fieldsToUpdate.notes = input.notes === null ? null : String(input.notes).trim();
    }

    const rawRating = input.rating !== undefined ? input.rating : input.productivity_rating;
    if (rawRating !== undefined && rawRating !== null && String(rawRating).trim() !== '') {
      const rNum = Number(rawRating);
      if (!Number.isInteger(rNum) || rNum < 1 || rNum > 5) {
        const error = new Error('Productivity rating must be an integer between 1 and 5');
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
      fieldsToUpdate.productivity_rating = rNum;
    }

    const updated = await studySessionRepository.updateSession(sessionId, userId, fieldsToUpdate);

    if (updated && updated.status === 'completed') {
      const subjectName = updated.subject_name || (session.subject_id ? (await subjectRepository.getSubjectById(session.subject_id))?.name : null) || 'General';
      const dur = updated.duration_minutes || 0;
      await timelineService.logActivityEvent({
        userId,
        activityType: 'study',
        referenceId: updated.id,
        eventAction: 'completed',
        title: `Study Session — ${subjectName}`,
        summary: `Studied ${subjectName} for ${dur} minute${dur === 1 ? '' : 's'}`,
        timestamp: updated.ended_at || updated.end_time || effectiveEndDate
      });
    }

    return updated;
  }

  /**
   * Cancel an active or paused study session (excluded from analytics)
   * @param {number|string} id - Session ID
   * @param {number} userId - Authenticated user ID
   * @returns {Promise<object>} Cancelled session
   */
  async cancelSession(id, userId) {
    if (!isValidIntegerId(id)) {
      const error = new Error('Invalid session ID');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }
    const sessionId = Number(id);

    const session = await studySessionRepository.getSessionByIdAndUserId(sessionId, userId);
    if (!session) {
      const existingAny = await studySessionRepository.getSessionById(sessionId);
      if (existingAny && Number(existingAny.user_id) !== Number(userId)) {
        const error = new Error('Access denied: You do not have permission to cancel this study session');
        error.statusCode = HTTP_STATUS.FORBIDDEN;
        throw error;
      }
      const error = new Error('Study session not found');
      error.statusCode = HTTP_STATUS.NOT_FOUND;
      throw error;
    }

    if (session.status === 'completed') {
      const error = new Error('Cannot cancel a completed session');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    if (session.status === 'cancelled') {
      const error = new Error('Session is already cancelled');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    const now = new Date();
    await studySessionRepository.closeOpenPause(sessionId, now);

    const fieldsToUpdate = {
      end_time: now,
      duration_minutes: 0,
      status: 'cancelled'
    };

    return studySessionRepository.updateSession(sessionId, userId, fieldsToUpdate);
  }

  /**
   * Record a heartbeat from an active running session
   * @param {number|string} id - Session ID
   * @param {number} userId - Authenticated user ID
   * @returns {Promise<object>} Heartbeat confirmation
   */
  async recordHeartbeat(id, userId) {
    if (!isValidIntegerId(id)) {
      const error = new Error('Invalid session ID');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }
    const sessionId = Number(id);

    const session = await studySessionRepository.getSessionByIdAndUserId(sessionId, userId);
    if (!session) {
      const existingAny = await studySessionRepository.getSessionById(sessionId);
      if (existingAny && Number(existingAny.user_id) !== Number(userId)) {
        const error = new Error('Access denied: You do not have permission to update this study session');
        error.statusCode = HTTP_STATUS.FORBIDDEN;
        throw error;
      }
      const error = new Error('Study session not found');
      error.statusCode = HTTP_STATUS.NOT_FOUND;
      throw error;
    }

    if (session.status === 'paused') {
      const error = new Error('Cannot record heartbeat on a paused study session');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    if (session.status === 'completed' || session.status === 'cancelled') {
      const error = new Error('Cannot record heartbeat on completed or cancelled session');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    if (session.status !== 'active' || session.ended_at !== null) {
      const error = new Error('Cannot record heartbeat on inactive session');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    const now = new Date();
    await studySessionRepository.updateHeartbeat(sessionId, userId, now);

    return {
      session_id: sessionId,
      last_heartbeat_at: now.toISOString()
    };
  }

  /**
   * Get list of study sessions for authenticated user with optional filtering
   * @param {number} userId - Authenticated user ID
   * @param {object} filters - { subject_id, date, start_date, end_date }
   * @returns {Promise<Array<object>>} List of study sessions
   */
  async getSessions(userId, filters = {}) {
    await studySessionRepository.autoRecoverStaleSessions(userId, STALE_HEARTBEAT_THRESHOLD_SECONDS);
    return studySessionRepository.getSessionsByUserId(userId, filters);
  }

  /**
   * Get single study session by ID
   * @param {number|string} id - Session ID
   * @param {number} userId - Authenticated user ID
   * @returns {Promise<object>} Study session
   */
  async getSessionById(id, userId) {
    if (!isValidIntegerId(id)) {
      const error = new Error('Invalid session ID');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }
    const sessionId = Number(id);

    await studySessionRepository.autoRecoverStaleSessions(userId, STALE_HEARTBEAT_THRESHOLD_SECONDS);

    const session = await studySessionRepository.getSessionByIdAndUserId(sessionId, userId);
    if (!session) {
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
   * Update study session fields
   * @param {number|string} id - Session ID
   * @param {number} userId - Authenticated user ID
   * @param {object} input - Update payload
   * @returns {Promise<object>} Updated study session
   */
  async updateSession(id, userId, input) {
    if (!isValidIntegerId(id)) {
      const error = new Error('Invalid session ID');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }
    const sessionId = Number(id);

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

    const existing = await studySessionRepository.getSessionByIdAndUserId(sessionId, userId);
    if (!existing) {
      const existingAny = await studySessionRepository.getSessionById(sessionId);
      if (existingAny && Number(existingAny.user_id) !== Number(userId)) {
        const error = new Error('Access denied: You do not have permission to update this study session');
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
      fieldsToUpdate.start_time = effectiveStartDate;
    }

    if (rawEnded !== undefined) {
      if (rawEnded === null || String(rawEnded).trim() === '') {
        effectiveEndDate = null;
        fieldsToUpdate.end_time = null;
        fieldsToUpdate.duration_minutes = null;
        fieldsToUpdate.status = 'active';
      } else {
        if (isNaN(effectiveEndDate.getTime())) {
          const error = new Error('Invalid ended_at date format');
          error.statusCode = HTTP_STATUS.BAD_REQUEST;
          throw error;
        }
        fieldsToUpdate.end_time = effectiveEndDate;
        fieldsToUpdate.status = input.status || 'completed';
      }
    }

    // Duration calculation with pause deduction
    if (effectiveStartDate && effectiveEndDate) {
      if (effectiveEndDate.getTime() < effectiveStartDate.getTime()) {
        const error = new Error('Ended at cannot be earlier than started at');
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
      
      const isManualTimeEdit = rawStarted !== undefined || rawEnded !== undefined;

      if (isManualTimeEdit) {
        // If the user manually overrides start or end time, original pauses are no longer valid.
        // We delete them and strictly compute duration based on wall clock time.
        await pool.query('DELETE FROM study_session_pauses WHERE study_session_id = ?', [sessionId]).catch(() => {});
        const totalMs = effectiveEndDate.getTime() - effectiveStartDate.getTime();
        fieldsToUpdate.duration_minutes = Math.round(totalMs / 60000);
        fieldsToUpdate.paused_duration_minutes = 0;
      } else {
        const durationDetails = await studySessionRepository.calculateNetFocusedDuration(
          sessionId,
          effectiveStartDate,
          effectiveEndDate
        );
        fieldsToUpdate.duration_minutes = durationDetails.netFocusedMinutes;
        fieldsToUpdate.paused_duration_minutes = durationDetails.totalPausedMinutes;
      }
    }

    // 4. target_duration_minutes
    if (input.target_duration_minutes !== undefined) {
      if (input.target_duration_minutes === null || String(input.target_duration_minutes).trim() === '') {
        fieldsToUpdate.target_duration_minutes = null;
      } else {
        const tNum = Number(input.target_duration_minutes);
        if (isNaN(tNum) || tNum < 0) {
          const error = new Error('Target duration minutes must be a non-negative number');
          error.statusCode = HTTP_STATUS.BAD_REQUEST;
          throw error;
        }
        fieldsToUpdate.target_duration_minutes = Math.round(tNum);
      }
    }

    // 5. status override with transition validation
    if (input.status !== undefined) {
      const s = String(input.status).trim().toLowerCase();
      if (!VALID_STATUSES.includes(s)) {
        const error = new Error(`Invalid status: must be one of: ${VALID_STATUSES.join(', ')}`);
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
      fieldsToUpdate.status = s;
    }

    // 6. Notes
    if (input.notes !== undefined) {
      fieldsToUpdate.notes = input.notes === null ? null : String(input.notes).trim();
    }

    // 7. Rating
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
    if (!isValidIntegerId(id)) {
      const error = new Error('Invalid session ID');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }
    const sessionId = Number(id);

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

    const deleted = await studySessionRepository.deleteSession(sessionId, userId);
    if (deleted) {
      await timelineService.deleteTimelineByReference(userId, 'study', sessionId);
    }
    return deleted;
  }
}

module.exports = new StudySessionService();
