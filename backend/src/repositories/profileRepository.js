const pool = require('../config/database');

/**
 * Fetch user profile row from users table
 * @param {number} userId - Authenticated user ID
 * @returns {Promise<object|null>}
 */
const getProfileByUserId = async (userId) => {
  const query = `
    SELECT 
      id,
      full_name,
      email,
      age,
      gender,
      height_cm,
      target_weight_kg,
      activity_level,
      university,
      major,
      current_semester,
      target_study_hours_daily AS target_study_hours,
      target_steps_daily AS target_steps,
      target_calories_daily AS target_calories,
      ROUND(target_water_ml_daily / 1000.0, 2) AS target_water_liters
    FROM users
    WHERE id = ?
    LIMIT 1;
  `;

  const [rows] = await pool.query(query, [userId]);
  return rows.length > 0 ? rows[0] : null;
};

/**
 * Fetch the latest recorded weight_kg from daily_metrics for the user
 * @param {number} userId - Authenticated user ID
 * @returns {Promise<number|null>}
 */
const getLatestWeightByUserId = async (userId) => {
  const query = `
    SELECT weight_kg
    FROM daily_metrics
    WHERE user_id = ? AND weight_kg IS NOT NULL
    ORDER BY metric_date DESC, id DESC
    LIMIT 1;
  `;

  const [rows] = await pool.query(query, [userId]);
  if (rows.length > 0 && rows[0].weight_kg !== null) {
    return Number(rows[0].weight_kg);
  }
  return null;
};

/**
 * Update allowed profile fields for the authenticated user using parameterized SQL
 * @param {number} userId - Authenticated user ID
 * @param {object} fieldsToUpdate - Key-value pairs of columns to update
 * @returns {Promise<boolean>}
 */
const updateProfile = async (userId, fieldsToUpdate) => {
  const ALLOWED_COLUMNS = [
    'full_name',
    'age',
    'gender',
    'height_cm',
    'target_weight_kg',
    'activity_level',
    'university',
    'major',
    'current_semester',
    'target_study_hours_daily',
    'target_steps_daily',
    'target_calories_daily',
    'target_water_ml_daily'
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
    return false;
  }

  values.push(userId);

  const query = `
    UPDATE users
    SET ${setClauses.join(', ')}
    WHERE id = ?;
  `;

  const [result] = await pool.query(query, values);
  return result.affectedRows > 0;
};

/**
 * Record or update today's weight in daily_metrics for the user
 * @param {number} userId - Authenticated user ID
 * @param {number} weightKg - Weight in kilograms
 * @returns {Promise<boolean>}
 */
const recordTodayWeight = async (userId, weightKg) => {
  const query = `
    INSERT INTO daily_metrics (user_id, metric_date, weight_kg)
    VALUES (?, CURRENT_DATE(), ?)
    ON DUPLICATE KEY UPDATE weight_kg = VALUES(weight_kg);
  `;

  const [result] = await pool.query(query, [userId, weightKg]);
  return result.affectedRows > 0;
};

module.exports = {
  getProfileByUserId,
  getLatestWeightByUserId,
  updateProfile,
  recordTodayWeight
};

