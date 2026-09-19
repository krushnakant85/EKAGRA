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
    duration_minutes: row.duration_minutes !== null ? Number(row.duration_minutes) : null,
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
      notes,
      productivity_rating
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?);
  `;

  const values = [
    userId,
    sessionData.subject_id || null,
    sessionData.session_type || 'quick_entry',
    toDateOrNull(sessionData.started_at),
    toDateOrNull(sessionData.ended_at),
    sessionData.duration_minutes !== undefined ? sessionData.duration_minutes : null,
    sessionData.notes || null,
    sessionData.rating !== undefined ? sessionData.rating : null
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
  return rows.map(mapSessionRow);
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
      ss.notes,
      ss.productivity_rating AS rating,
      ss.created_at
    FROM study_sessions ss
    LEFT JOIN subjects s ON s.id = ss.subject_id
    WHERE ss.id = ? AND ss.user_id = ?
    LIMIT 1;
  `;

  const [rows] = await pool.query(query, [id, userId]);
  return rows.length > 0 ? mapSessionRow(rows[0]) : null;
};

/**
 * Find session by ID regardless of owner (for access control checks)
 * @param {number} id - Session ID
 * @returns {Promise<object|null>}
 */
const getSessionById = async (id) => {
  const query = `
    SELECT id, user_id
    FROM study_sessions
    WHERE id = ?
    LIMIT 1;
  `;

  const [rows] = await pool.query(query, [id]);
  return rows.length > 0 ? rows[0] : null;
};

/**
 * Update allowed fields for a study session belonging to user
 * @param {number} id - Session ID
 * @param {number} userId - Authenticated user ID
 * @param {object} fieldsToUpdate - Columns to update
 * @returns {Promise<object|null>} Updated session
 */
const updateSession = async (id, userId, fieldsToUpdate) => {
  const setClauses = [];
  const values = [];

  for (const [column, value] of Object.entries(fieldsToUpdate)) {
    setClauses.push(`${column} = ?`);
    values.push(value);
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
  updateSession,
  deleteSession
};
