const pool = require('../config/database');

/**
 * Find user by email including password hash for credential verification
 * @param {string} email
 * @returns {Promise<object|null>}
 */
const findUserByEmail = async (email) => {
  const query = `
    SELECT 
      id, 
      email, 
      password_hash, 
      full_name, 
      university, 
      major, 
      current_semester,
      target_study_hours_daily,
      target_steps_daily,
      target_calories_daily,
      target_water_ml_daily,
      created_at,
      updated_at
    FROM users 
    WHERE email = ? 
    LIMIT 1;
  `;
  const [rows] = await pool.query(query, [email]);
  return rows.length > 0 ? rows[0] : null;
};

/**
 * Find safe user by ID (excludes password_hash)
 * @param {number|string} id
 * @returns {Promise<object|null>}
 */
const findUserById = async (id) => {
  const query = `
    SELECT 
      id, 
      email, 
      full_name, 
      university, 
      major, 
      current_semester,
      target_study_hours_daily,
      target_steps_daily,
      target_calories_daily,
      target_water_ml_daily,
      created_at,
      updated_at
    FROM users 
    WHERE id = ? 
    LIMIT 1;
  `;
  const [rows] = await pool.query(query, [id]);
  return rows.length > 0 ? rows[0] : null;
};

/**
 * Create a new user and initialize their default productivity preferences within a transaction
 * @param {object} userData - { email, password_hash, full_name, university, major, current_semester }
 * @returns {Promise<object>} - Safe created user object
 */
const createUserWithPreferences = async (userData) => {
  const {
    email,
    password_hash,
    full_name,
    university = null,
    major = null,
    current_semester = null
  } = userData;

  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    // 1. Insert user
    const insertUserQuery = `
      INSERT INTO users (
        email, 
        password_hash, 
        full_name, 
        university, 
        major, 
        current_semester
      ) VALUES (?, ?, ?, ?, ?, ?);
    `;
    const [userResult] = await connection.query(insertUserQuery, [
      email,
      password_hash,
      full_name,
      university,
      major,
      current_semester
    ]);

    const newUserId = userResult.insertId;

    // 2. Insert default row into user_productivity_preferences
    const insertPrefQuery = `
      INSERT INTO user_productivity_preferences (
        user_id,
        is_score_enabled,
        study_weight,
        coding_weight,
        habits_weight,
        tasks_weight,
        fitness_weight
      ) VALUES (?, TRUE, 0.35, 0.25, 0.20, 0.10, 0.10);
    `;
    await connection.query(insertPrefQuery, [newUserId]);

    await connection.commit();

    // 3. Return safe created user
    const [userRows] = await connection.query(
      `SELECT 
        id, 
        email, 
        full_name, 
        university, 
        major, 
        current_semester,
        target_study_hours_daily,
        target_steps_daily,
        target_calories_daily,
        target_water_ml_daily,
        created_at,
        updated_at
      FROM users WHERE id = ? LIMIT 1;`,
      [newUserId]
    );

    return userRows[0];
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
};

/**
 * Fetch productivity preferences for a user
 * @param {number|string} userId
 * @returns {Promise<object|null>}
 */
const getUserPreferences = async (userId) => {
  const query = `
    SELECT 
      user_id,
      is_score_enabled,
      study_weight,
      coding_weight,
      habits_weight,
      tasks_weight,
      fitness_weight,
      updated_at
    FROM user_productivity_preferences
    WHERE user_id = ?
    LIMIT 1;
  `;
  const [rows] = await pool.query(query, [userId]);
  return rows.length > 0 ? rows[0] : null;
};

module.exports = {
  findUserByEmail,
  findUserById,
  createUserWithPreferences,
  getUserPreferences
};
