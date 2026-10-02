const pool = require('../config/database');

/**
 * Validate and convert input to a valid Date object or null
 */
const toDateOrNull = (dateInput) => {
  if (!dateInput) return null;
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return null;
  return d;
};

/**
 * Map raw database row to standardized study session object
 */
const mapSessionRow = (row) => {
  if (!row) return null;
  return {
    id: Number(row.id),
    user_id: Number(row.user_id),
    subject_id: row.subject_id !== null ? Number(row.subject_id) : null,
    subject_name: row.subject_name || null,
    subject_code: row.subject_code || null,
    subject_color: row.subject_color || null,
    session_type: row.session_type,
    started_at: row.started_at !== undefined ? row.started_at : row.start_time,
    ended_at: row.ended_at !== undefined ? row.ended_at : row.end_time,
    duration_minutes: row.duration_minutes !== null && row.duration_minutes !== undefined ? Number(row.duration_minutes) : null,
    paused_duration_minutes: row.paused_duration_minutes !== null && row.paused_duration_minutes !== undefined ? Number(row.paused_duration_minutes) : 0,
    last_heartbeat_at: row.last_heartbeat_at || null,
    target_duration_minutes: row.target_duration_minutes !== null && row.target_duration_minutes !== undefined ? Number(row.target_duration_minutes) : null,
    status: row.status || (row.end_time ? 'completed' : 'active'),
    notes: row.notes || null,
    rating: row.rating !== undefined ? (row.rating !== null ? Number(row.rating) : null) : (row.productivity_rating !== null ? Number(row.productivity_rating) : null),
    created_at: row.created_at
  };
};

/**
 * Insert a new study session for the authenticated user
 * @param {number} userId - Authenticated user ID
 * @param {object} sessionData - Validated study session parameters
 * @returns {Promise<object>} Created study session
 */
const createSession = async (userId, sessionData) => {
  const query = `
    INSERT INTO study_sessions (
      user_id,
      subject_id,
      session_type,
      start_time,
      end_time,
      duration_minutes,
      paused_duration_minutes,
      last_heartbeat_at,
      target_duration_minutes,
      notes,
      productivity_rating,
      status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
  `;

  const values = [
    userId,
    sessionData.subject_id || null,
    sessionData.session_type || 'quick_entry',
    toDateOrNull(sessionData.started_at),
    toDateOrNull(sessionData.ended_at),
    sessionData.duration_minutes !== undefined ? sessionData.duration_minutes : null,
    sessionData.paused_duration_minutes !== undefined ? sessionData.paused_duration_minutes : 0,
    toDateOrNull(sessionData.last_heartbeat_at || sessionData.started_at),
    sessionData.target_duration_minutes !== undefined ? sessionData.target_duration_minutes : null,
    sessionData.notes || null,
    sessionData.rating !== undefined ? sessionData.rating : null,
    sessionData.status || (sessionData.ended_at ? 'completed' : 'active')
  ];

  const [result] = await pool.query(query, values);
  return getSessionByIdAndUserId(result.insertId, userId);
};

/**
 * Get all study sessions for a user with optional filters
 * @param {number} userId - Authenticated user ID
 * @param {object} filters - { subject_id, date, start_date, end_date }
 * @returns {Promise<Array<object>>} List of study sessions
 */
const getSessionsByUserId = async (userId, filters = {}) => {
  let query = `
    SELECT 
      ss.id,
      ss.user_id,
      ss.subject_id,
      s.name AS subject_name,
      s.code AS subject_code,
      s.color_hex AS subject_color,
      ss.session_type,
      ss.start_time AS started_at,
      ss.end_time AS ended_at,
      ss.duration_minutes,
      ss.paused_duration_minutes,
      ss.last_heartbeat_at,
      ss.target_duration_minutes,
      ss.status,
      ss.notes,
      ss.productivity_rating AS rating,
      ss.created_at
    FROM study_sessions ss
    LEFT JOIN subjects s ON s.id = ss.subject_id
    WHERE ss.user_id = ?
  `;

  const values = [userId];

  // 1. Filter by subject_id
  if (filters.subject_id !== undefined && filters.subject_id !== null && String(filters.subject_id).trim() !== '') {
    query += ' AND ss.subject_id = ?';
    values.push(Number(filters.subject_id));
  }

  // 2. Filter by exact single date (YYYY-MM-DD)
  if (filters.date && String(filters.date).trim() !== '') {
    query += ' AND DATE(ss.start_time) = ?';
    values.push(String(filters.date).trim());
  }

  // 3. Filter by date range (from / start_date to to / end_date)
  const startDate = filters.start_date || filters.from_date || filters.from;
  if (startDate && String(startDate).trim() !== '') {
    query += ' AND DATE(ss.start_time) >= ?';
    values.push(String(startDate).trim());
  }

  const endDate = filters.end_date || filters.to_date || filters.to;
  if (endDate && String(endDate).trim() !== '') {
    query += ' AND DATE(ss.start_time) <= ?';
    values.push(String(endDate).trim());
  }

  query += ' ORDER BY ss.start_time DESC, ss.id DESC;';

  const [rows] = await pool.query(query, values);
  const sessions = rows.map(mapSessionRow);
  for (const s of sessions) {
    if (s.status === 'active' || s.status === 'paused') {
      s.pauses = await getPausesBySessionId(s.id);
      s.current_pause = s.pauses.find(p => !p.resumed_at) || null;
    }
  }
  return sessions;
};

/**
 * Get a specific study session by ID and user ID
 * @param {number} id - Session ID
 * @param {number} userId - Authenticated user ID
 * @returns {Promise<object|null>} Session or null
 */
const getSessionByIdAndUserId = async (id, userId) => {
  const query = `
    SELECT 
      ss.id,
      ss.user_id,
      ss.subject_id,
      s.name AS subject_name,
      s.code AS subject_code,
      s.color_hex AS subject_color,
      ss.session_type,
      ss.start_time AS started_at,
      ss.end_time AS ended_at,
      ss.duration_minutes,
      ss.paused_duration_minutes,
      ss.last_heartbeat_at,
      ss.target_duration_minutes,
      ss.status,
      ss.notes,
      ss.productivity_rating AS rating,
      ss.created_at
    FROM study_sessions ss
    LEFT JOIN subjects s ON s.id = ss.subject_id
    WHERE ss.id = ? AND ss.user_id = ?
    LIMIT 1;
  `;

  const [rows] = await pool.query(query, [id, userId]);
  if (rows.length === 0) return null;
  const session = mapSessionRow(rows[0]);
  session.pauses = await getPausesBySessionId(session.id);
  session.current_pause = session.pauses.find(p => !p.resumed_at) || null;
  return session;
};

/**
 * Find session by ID regardless of owner (for access control checks)
 * @param {number} id - Session ID
 * @returns {Promise<object|null>}
 */
const getSessionById = async (id) => {
  const query = `
    SELECT id, user_id, status, end_time, start_time, last_heartbeat_at, paused_duration_minutes
    FROM study_sessions
    WHERE id = ?
    LIMIT 1;
  `;

  const [rows] = await pool.query(query, [id]);
  return rows.length > 0 ? rows[0] : null;
};

/**
 * Find currently active or paused session for a specific user
 * @param {number} userId - Authenticated user ID
 * @returns {Promise<object|null>}
 */
const findActiveSessionByUserId = async (userId) => {
  const query = `
    SELECT 
      ss.id,
      ss.user_id,
      ss.subject_id,
      s.name AS subject_name,
      s.code AS subject_code,
      s.color_hex AS subject_color,
      ss.session_type,
      ss.start_time AS started_at,
      ss.end_time AS ended_at,
      ss.duration_minutes,
      ss.paused_duration_minutes,
      ss.last_heartbeat_at,
      ss.target_duration_minutes,
      ss.status,
      ss.notes,
      ss.productivity_rating AS rating,
      ss.created_at
    FROM study_sessions ss
    LEFT JOIN subjects s ON s.id = ss.subject_id
    WHERE ss.user_id = ? AND (ss.status = 'active' OR ss.status = 'paused') AND ss.end_time IS NULL
    ORDER BY ss.id DESC
    LIMIT 1;
  `;

  const [rows] = await pool.query(query, [userId]);
  if (rows.length === 0) return null;
  const session = mapSessionRow(rows[0]);
  session.pauses = await getPausesBySessionId(session.id);
  session.current_pause = session.pauses.find(p => !p.resumed_at) || null;
  return session;
};

/**
 * Record a heartbeat timestamp for an active study session
 * @param {number} id - Session ID
 * @param {number} userId - Authenticated user ID
 * @param {Date} heartbeatDate - Heartbeat timestamp
 * @returns {Promise<boolean>} True if updated
 */
const updateHeartbeat = async (id, userId, heartbeatDate = new Date()) => {
  const query = `
    UPDATE study_sessions
    SET last_heartbeat_at = ?
    WHERE id = ? AND user_id = ? AND status = 'active' AND end_time IS NULL;
  `;

  const [result] = await pool.query(query, [heartbeatDate, id, userId]);
  return result.affectedRows > 0;
};

/**
 * Add a pause interval record
 * @param {number} sessionId - Study session ID
 * @param {Date} pausedAt - Pause timestamp
 * @param {'manual'|'system_interruption'} pauseType - Type of pause
 * @returns {Promise<object>} Created pause record
 */
const addPause = async (sessionId, pausedAt = new Date(), pauseType = 'manual') => {
  const query = `
    INSERT INTO study_session_pauses (study_session_id, paused_at, pause_type)
    VALUES (?, ?, ?);
  `;
  const [result] = await pool.query(query, [sessionId, toDateOrNull(pausedAt), pauseType]);
  return {
    id: result.insertId,
    study_session_id: sessionId,
    paused_at: pausedAt,
    resumed_at: null,
    pause_type: pauseType
  };
};

/**
 * Close any open pause interval for a study session
 * @param {number} sessionId - Study session ID
 * @param {Date} resumedAt - Resume timestamp
 * @returns {Promise<object|null>} Closed pause record or null
 */
const closeOpenPause = async (sessionId, resumedAt = new Date()) => {
  const findQuery = `
    SELECT id, paused_at, pause_type
    FROM study_session_pauses
    WHERE study_session_id = ? AND resumed_at IS NULL
    ORDER BY id DESC
    LIMIT 1;
  `;
  const [rows] = await pool.query(findQuery, [sessionId]);
  if (rows.length === 0) return null;

  const openPause = rows[0];
  const updateQuery = `
    UPDATE study_session_pauses
    SET resumed_at = ?
    WHERE id = ?;
  `;
  await pool.query(updateQuery, [toDateOrNull(resumedAt), openPause.id]);
  return {
    id: openPause.id,
    study_session_id: sessionId,
    paused_at: openPause.paused_at,
    resumed_at: resumedAt,
    pause_type: openPause.pause_type
  };
};

/**
 * Fetch all pause records for a session
 * @param {number} sessionId - Study session ID
 * @returns {Promise<Array<object>>} List of pauses
 */
const getPausesBySessionId = async (sessionId) => {
  const query = `
    SELECT id, study_session_id, paused_at, resumed_at, pause_type, created_at
    FROM study_session_pauses
    WHERE study_session_id = ?
    ORDER BY paused_at ASC, id ASC;
  `;
  const [rows] = await pool.query(query, [sessionId]);
  return rows.map(r => ({
    id: Number(r.id),
    study_session_id: Number(r.study_session_id),
    paused_at: r.paused_at,
    resumed_at: r.resumed_at || null,
    pause_type: r.pause_type,
    created_at: r.created_at
  }));
};

/**
 * Calculate net focused duration by deducting all pause intervals from total wall-clock time
 * @param {number} sessionId - Session ID
 * @param {Date|string} startTime - Start timestamp
 * @param {Date|string} endTime - End timestamp
 * @returns {Promise<object>} Calculation breakdown
 */
const calculateNetFocusedDuration = async (sessionId, startTime, endTime) => {
  const startMs = new Date(startTime).getTime();
  const endMs = new Date(endTime).getTime();
  const totalWallClockSeconds = Math.max(0, (endMs - startMs) / 1000);

  const pauses = await getPausesBySessionId(sessionId);
  let totalPausedSeconds = 0;

  for (const p of pauses) {
    const pStartMs = new Date(p.paused_at).getTime();
    const pEndMs = p.resumed_at ? new Date(p.resumed_at).getTime() : endMs;
    const pDurationSec = Math.max(0, (pEndMs - pStartMs) / 1000);
    totalPausedSeconds += pDurationSec;
  }

  const netFocusedSeconds = Math.max(0, totalWallClockSeconds - totalPausedSeconds);
  const totalWallClockMinutes = Math.round(totalWallClockSeconds / 60);
  const totalPausedMinutes = Math.round(totalPausedSeconds / 60);
  const netFocusedMinutes = Math.round(netFocusedSeconds / 60);

  return {
    totalWallClockMinutes,
    totalPausedMinutes,
    netFocusedMinutes,
    totalWallClockSeconds: Math.round(totalWallClockSeconds),
    totalPausedSeconds: Math.round(totalPausedSeconds),
    netFocusedSeconds: Math.round(netFocusedSeconds),
    pauses
  };
};

/**
 * Automatically recover stale active sessions (no heartbeat > staleThresholdSeconds).
 * Automatically pauses them as system interruptions so offline/sleep time is never counted.
 * @param {number|null} userId - Optional user ID filter
 * @param {number} staleThresholdSeconds - Seconds without heartbeat before auto-pausing (default 120s)
 * @returns {Promise<Array<object>>} List of auto-paused sessions
 */
const autoRecoverStaleSessions = async (userId = null, staleThresholdSeconds = 120) => {
  let findQuery = `
    SELECT id, user_id, start_time, last_heartbeat_at, notes
    FROM study_sessions
    WHERE status = 'active' 
      AND end_time IS NULL
      AND TIMESTAMPDIFF(SECOND, COALESCE(last_heartbeat_at, start_time), UTC_TIMESTAMP()) > ?
  `;
  const params = [staleThresholdSeconds];
  if (userId) {
    findQuery += ' AND user_id = ?';
    params.push(userId);
  }

  const [staleRows] = await pool.query(findQuery, params);
  if (staleRows.length === 0) return [];

  const recoveredList = [];

  for (const row of staleRows) {
    const pauseTime = row.last_heartbeat_at || row.start_time;

    // Transition status to 'paused'
    const updateQuery = `
      UPDATE study_sessions
      SET status = 'paused'
      WHERE id = ? AND status = 'active';
    `;
    await pool.query(updateQuery, [row.id]);

    // Check if an open pause already exists, otherwise create system_interruption pause
    const [openP] = await pool.query(
      'SELECT id FROM study_session_pauses WHERE study_session_id = ? AND resumed_at IS NULL',
      [row.id]
    );

    if (openP.length === 0) {
      await pool.query(
        `INSERT INTO study_session_pauses (study_session_id, paused_at, pause_type) VALUES (?, ?, 'system_interruption')`,
        [row.id, toDateOrNull(pauseTime)]
      );
    }

    recoveredList.push({
      id: row.id,
      user_id: row.user_id,
      paused_at: pauseTime,
      pause_type: 'system_interruption'
    });
  }

  return recoveredList;
};

/**
 * Update allowed fields for a study session belonging to user
 * @param {number} id - Session ID
 * @param {number} userId - Authenticated user ID
 * @param {object} fieldsToUpdate - Columns to update
 * @returns {Promise<object|null>} Updated session
 */
const updateSession = async (id, userId, fieldsToUpdate) => {
  const ALLOWED_COLUMNS = [
    'subject_id',
    'session_type',
    'topic_tag',
    'notes',
    'status',
    'duration_minutes',
    'paused_duration_minutes',
    'start_time',
    'end_time',
    'last_heartbeat_at',
    'productivity_rating'
  ];
  const setClauses = [];
  const values = [];

  for (const [column, value] of Object.entries(fieldsToUpdate)) {
    if (ALLOWED_COLUMNS.includes(column)) {
      setClauses.push(`${column} = ?`);
      values.push(value);
    }
  }

  if (setClauses.length === 0) {
    return getSessionByIdAndUserId(id, userId);
  }

  values.push(id, userId);

  const query = `
    UPDATE study_sessions
    SET ${setClauses.join(', ')}
    WHERE id = ? AND user_id = ?;
  `;

  const [result] = await pool.query(query, values);
  if (result.affectedRows === 0) {
    return null;
  }

  return getSessionByIdAndUserId(id, userId);
};

/**
 * Delete a study session belonging to user
 * @param {number} id - Session ID
 * @param {number} userId - Authenticated user ID
 * @returns {Promise<boolean>} True if deleted
 */
const deleteSession = async (id, userId) => {
  const query = `
    DELETE FROM study_sessions
    WHERE id = ? AND user_id = ?;
  `;

  const [result] = await pool.query(query, [id, userId]);
  return result.affectedRows > 0;
};

module.exports = {
  toDateOrNull,
  toMySqlDateTime: toDateOrNull,
  createSession,
  getSessionsByUserId,
  getSessionByIdAndUserId,
  getSessionById,
  findActiveSessionByUserId,
  updateHeartbeat,
  addPause,
  closeOpenPause,
  getPausesBySessionId,
  calculateNetFocusedDuration,
  autoRecoverStaleSessions,
  updateSession,
  deleteSession
};
