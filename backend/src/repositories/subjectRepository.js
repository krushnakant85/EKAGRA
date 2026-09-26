const pool = require('../config/database');

/**
 * Helper to map DB row to standardized subject model
 */
const mapSubjectRow = (row) => {
  if (!row) return null;
  return {
    id: Number(row.id),
    user_id: Number(row.user_id),
    name: row.name,
    code: row.code || null,
    color: row.color !== undefined ? row.color : (row.color_hex || null),
    weekly_target_hours: Number(row.weekly_target_hours !== undefined ? row.weekly_target_hours : row.target_hours_per_week),
    created_at: row.created_at,
    updated_at: row.updated_at
  };
};

/**
 * Insert a new subject for the authenticated user
 * @param {number} userId - Authenticated user ID
 * @param {object} subjectData - Subject details { name, code, color, weekly_target_hours }
 * @returns {Promise<object>} Created subject
 */
const createSubject = async (userId, subjectData) => {
  const query = `
    INSERT INTO subjects (user_id, name, code, color_hex, target_hours_per_week)
    VALUES (?, ?, ?, ?, ?);
  `;

  const values = [
    userId,
    subjectData.name,
    subjectData.code || null,
    subjectData.color || null,
    subjectData.weekly_target_hours !== undefined ? subjectData.weekly_target_hours : 5.00
  ];

  const [result] = await pool.query(query, values);
  return getSubjectByIdAndUserId(result.insertId, userId);
};

/**
 * Get all subjects belonging to the authenticated user
 * @param {number} userId - Authenticated user ID
 * @returns {Promise<Array<object>>} List of subjects
 */
const getSubjectsByUserId = async (userId) => {
  const query = `
    SELECT 
      id,
      user_id,
      name,
      code,
      color_hex AS color,
      target_hours_per_week AS weekly_target_hours,
      created_at,
      updated_at
    FROM subjects
    WHERE user_id = ?
    ORDER BY created_at DESC, id DESC;
  `;

  const [rows] = await pool.query(query, [userId]);
  return rows.map(mapSubjectRow);
};

/**
 * Get a specific subject by ID and user ID
 * @param {number} id - Subject ID
 * @param {number} userId - Authenticated user ID
 * @returns {Promise<object|null>} Subject or null
 */
const getSubjectByIdAndUserId = async (id, userId) => {
  const query = `
    SELECT 
      id,
      user_id,
      name,
      code,
      color_hex AS color,
      target_hours_per_week AS weekly_target_hours,
      created_at,
      updated_at
    FROM subjects
    WHERE id = ? AND user_id = ?
    LIMIT 1;
  `;

  const [rows] = await pool.query(query, [id, userId]);
  return rows.length > 0 ? mapSubjectRow(rows[0]) : null;
};

/**
 * Check if a subject exists by ID regardless of owner (for access control checks)
 * @param {number} id - Subject ID
 * @returns {Promise<object|null>}
 */
const getSubjectById = async (id) => {
  const query = `
    SELECT id, user_id, name
    FROM subjects
    WHERE id = ?
    LIMIT 1;
  `;

  const [rows] = await pool.query(query, [id]);
  return rows.length > 0 ? rows[0] : null;
};

/**
 * Update allowed fields for a subject belonging to user
 * @param {number} id - Subject ID
 * @param {number} userId - Authenticated user ID
 * @param {object} fieldsToUpdate - Columns to update
 * @returns {Promise<object|null>} Updated subject
 */
const updateSubject = async (id, userId, fieldsToUpdate) => {
  const ALLOWED_COLUMNS = ['name', 'code', 'color_hex', 'target_hours_per_week'];
  const setClauses = [];
  const values = [];

  for (const [column, value] of Object.entries(fieldsToUpdate)) {
    if (ALLOWED_COLUMNS.includes(column)) {
      setClauses.push(`${column} = ?`);
      values.push(value);
    }
  }

  if (setClauses.length === 0) {
    return getSubjectByIdAndUserId(id, userId);
  }

  values.push(id, userId);

  const query = `
    UPDATE subjects
    SET ${setClauses.join(', ')}
    WHERE id = ? AND user_id = ?;
  `;

  const [result] = await pool.query(query, values);
  if (result.affectedRows === 0) {
    return null;
  }

  return getSubjectByIdAndUserId(id, userId);
};

/**
 * Delete a subject belonging to user
 * @param {number} id - Subject ID
 * @param {number} userId - Authenticated user ID
 * @returns {Promise<boolean>} True if deleted
 */
const deleteSubject = async (id, userId) => {
  const query = `
    DELETE FROM subjects
    WHERE id = ? AND user_id = ?;
  `;

  const [result] = await pool.query(query, [id, userId]);
  return result.affectedRows > 0;
};

module.exports = {
  createSubject,
  getSubjectsByUserId,
  getSubjectByIdAndUserId,
  getSubjectById,
  updateSubject,
  deleteSubject
};
