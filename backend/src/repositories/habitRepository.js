const pool = require('../config/database');

/**
 * Habit Repository
 * Parameterized MySQL queries for the habits and habit_logs tables
 */
class HabitRepository {
  /**
   * Create a new habit
   * @param {number} userId
   * @param {object} habitData
   * @returns {Promise<object>}
   */
  async create(userId, { title, frequency = 'daily', targetDaysPerWeek = 7, icon = 'check-circle', colorHex = null }) {
    const query = `
      INSERT INTO habits (user_id, title, frequency, target_days_per_week, icon, color_hex, is_archived)
      VALUES (?, ?, ?, ?, ?, ?, 0);
    `;
    const [result] = await pool.query(query, [
      userId,
      title,
      frequency,
      targetDaysPerWeek,
      icon,
      colorHex
    ]);

    return this.findById(result.insertId, userId);
  }

  /**
   * Find habit by ID for a specific user
   * @param {number} id
   * @param {number} userId
   * @returns {Promise<object|null>}
   */
  async findById(id, userId) {
    const query = `
      SELECT id, user_id, title, frequency, target_days_per_week, icon, color_hex, is_archived, created_at, updated_at
      FROM habits
      WHERE id = ? AND user_id = ?
      LIMIT 1;
    `;
    const [rows] = await pool.query(query, [id, userId]);
    return rows.length > 0 ? rows[0] : null;
  }

  /**
   * Find habit by ID regardless of user (for ownership authorization)
   * @param {number} id
   * @returns {Promise<object|null>}
   */
  async findRawById(id) {
    const query = `
      SELECT id, user_id, title, frequency, target_days_per_week, icon, color_hex, is_archived, created_at, updated_at
      FROM habits
      WHERE id = ?
      LIMIT 1;
    `;
    const [rows] = await pool.query(query, [id]);
    return rows.length > 0 ? rows[0] : null;
  }

  /**
   * Find all habits for user
   * @param {number} userId
   * @param {boolean} isArchived
   * @returns {Promise<Array<object>>}
   */
  async findAll(userId, isArchived = false) {
    const query = `
      SELECT id, user_id, title, frequency, target_days_per_week, icon, color_hex, is_archived, created_at, updated_at
      FROM habits
      WHERE user_id = ? AND is_archived = ?
      ORDER BY created_at ASC;
    `;
    const [rows] = await pool.query(query, [userId, isArchived ? 1 : 0]);
    return rows;
  }

  /**
   * Update habit
   * @param {number} id
   * @param {number} userId
   * @param {object} updates
   * @returns {Promise<object|null>}
   */
  async update(id, userId, updates) {
    const allowed = ['title', 'frequency', 'target_days_per_week', 'icon', 'color_hex'];
    const setClauses = [];
    const params = [];

    for (const [key, value] of Object.entries(updates)) {
      if (allowed.includes(key)) {
        setClauses.push(`${key} = ?`);
        params.push(value);
      }
    }

    if (setClauses.length === 0) {
      return this.findById(id, userId);
    }

    params.push(id, userId);
    const query = `
      UPDATE habits
      SET ${setClauses.join(', ')}
      WHERE id = ? AND user_id = ?;
    `;
    await pool.query(query, params);
    return this.findById(id, userId);
  }

  /**
   * Set habit archived state
   * @param {number} id
   * @param {number} userId
   * @param {boolean} isArchived
   * @returns {Promise<object|null>}
   */
  async setArchived(id, userId, isArchived) {
    const query = `
      UPDATE habits
      SET is_archived = ?
      WHERE id = ? AND user_id = ?;
    `;
    await pool.query(query, [isArchived ? 1 : 0, id, userId]);
    return this.findById(id, userId);
  }

  /**
   * Delete habit
   * @param {number} id
   * @param {number} userId
   * @returns {Promise<boolean>}
   */
  async delete(id, userId) {
    const query = `DELETE FROM habits WHERE id = ? AND user_id = ?;`;
    const [result] = await pool.query(query, [id, userId]);
    return result.affectedRows > 0;
  }

  /**
   * Find a specific log by habit ID and date
   * @param {number} habitId
   * @param {string} logDate - YYYY-MM-DD
   * @returns {Promise<object|null>}
   */
  async findLog(habitId, logDate) {
    const query = `
      SELECT id, habit_id, user_id, log_date, status, notes, created_at
      FROM habit_logs
      WHERE habit_id = ? AND log_date = ?
      LIMIT 1;
    `;
    const [rows] = await pool.query(query, [habitId, logDate]);
    return rows.length > 0 ? rows[0] : null;
  }

  /**
   * Create a habit log
   * @param {number} habitId
   * @param {number} userId
   * @param {string} logDate - YYYY-MM-DD
   * @param {string} status - 'completed', 'missed', 'skipped'
   * @param {string|null} notes
   * @returns {Promise<object>}
   */
  async createLog(habitId, userId, logDate, status = 'completed', notes = null) {
    const query = `
      INSERT INTO habit_logs (habit_id, user_id, log_date, status, notes)
      VALUES (?, ?, ?, ?, ?);
    `;
    const [result] = await pool.query(query, [habitId, userId, logDate, status, notes]);
    return this.findLogById(result.insertId);
  }

  /**
   * Find log by primary key ID
   * @param {number} id
   * @returns {Promise<object|null>}
   */
  async findLogById(id) {
    const query = `
      SELECT id, habit_id, user_id, log_date, status, notes, created_at
      FROM habit_logs
      WHERE id = ?
      LIMIT 1;
    `;
    const [rows] = await pool.query(query, [id]);
    return rows.length > 0 ? rows[0] : null;
  }

  /**
   * Delete habit log by habit ID and log date
   * @param {number} habitId
   * @param {number} userId
   * @param {string} logDate - YYYY-MM-DD
   * @returns {Promise<boolean>}
   */
  async deleteLog(habitId, userId, logDate) {
    const query = `
      DELETE FROM habit_logs
      WHERE habit_id = ? AND user_id = ? AND log_date = ?;
    `;
    const [result] = await pool.query(query, [habitId, userId, logDate]);
    return result.affectedRows > 0;
  }

  /**
   * Get all completed logs for a habit ordered by date descending
   * @param {number} habitId
   * @param {number} userId
   * @returns {Promise<Array<object>>}
   */
  async getCompletedLogs(habitId, userId) {
    const query = `
      SELECT DATE_FORMAT(log_date, '%Y-%m-%d') AS log_date, status
      FROM habit_logs
      WHERE habit_id = ? AND user_id = ? AND status = 'completed'
      ORDER BY log_date DESC;
    `;
    const [rows] = await pool.query(query, [habitId, userId]);
    return rows;
  }

  /**
   * Get logs for a habit within a date range
   * @param {number} habitId
   * @param {number} userId
   * @param {string} startDate - YYYY-MM-DD
   * @param {string} endDate - YYYY-MM-DD
   * @returns {Promise<Array<object>>}
   */
  async getLogsInRange(habitId, userId, startDate, endDate) {
    const query = `
      SELECT DATE_FORMAT(log_date, '%Y-%m-%d') AS log_date, status
      FROM habit_logs
      WHERE habit_id = ? AND user_id = ? AND log_date BETWEEN ? AND ?;
    `;
    const [rows] = await pool.query(query, [habitId, userId, startDate, endDate]);
    return rows;
  }

  /**
   * Check if habit is logged for today
   * @param {number} habitId
   * @param {string} todayDate
   * @returns {Promise<boolean>}
   */
  async isLoggedToday(habitId, todayDate) {
    const query = `
      SELECT 1 FROM habit_logs
      WHERE habit_id = ? AND log_date = ? AND status = 'completed'
      LIMIT 1;
    `;
    const [rows] = await pool.query(query, [habitId, todayDate]);
    return rows.length > 0;
  }

  /**
   * Get all active habits for user along with today's completed log count
   * @param {number} userId
   * @param {string} todayDate
   * @returns {Promise<Array<object>>}
   */
  async getActiveHabitsSummary(userId, todayDate) {
    const query = `
      SELECT 
        h.id,
        h.title,
        h.frequency,
        h.target_days_per_week,
        CASE WHEN hl.id IS NOT NULL THEN 1 ELSE 0 END AS completed_today
      FROM habits h
      LEFT JOIN habit_logs hl 
        ON h.id = hl.habit_id 
        AND hl.log_date = ? 
        AND hl.status = 'completed'
      WHERE h.user_id = ? AND h.is_archived = 0;
    `;
    const [rows] = await pool.query(query, [todayDate, userId]);
    return rows;
  }
}

module.exports = new HabitRepository();
