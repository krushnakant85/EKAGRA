const pool = require('../config/database');

/**
 * Task Repository
 * Parameterized MySQL queries for the tasks table
 */
class TaskRepository {
  /**
   * Create a new task
   * @param {number} userId
   * @param {object} taskData
   * @returns {Promise<object>}
   */
  async create(userId, { title, description = null, category = 'academic', priority = 'medium', status = 'pending', dueDate = null }) {
    const query = `
      INSERT INTO tasks (user_id, title, description, category, priority, status, due_date)
      VALUES (?, ?, ?, ?, ?, ?, ?);
    `;
    const [result] = await pool.query(query, [
      userId,
      title,
      description,
      category,
      priority,
      status,
      dueDate
    ]);

    return this.findById(result.insertId, userId);
  }

  /**
   * Find a task by ID for a specific user
   * @param {number} id
   * @param {number} userId
   * @returns {Promise<object|null>}
   */
  async findById(id, userId) {
    const query = `
      SELECT id, user_id, title, description, category, priority, status, due_date, completed_at, created_at, updated_at
      FROM tasks
      WHERE id = ? AND user_id = ?
      LIMIT 1;
    `;
    const [rows] = await pool.query(query, [id, userId]);
    return rows.length > 0 ? rows[0] : null;
  }

  /**
   * Find a task by ID regardless of user (useful for ownership checks)
   * @param {number} id
   * @returns {Promise<object|null>}
   */
  async findRawById(id) {
    const query = `
      SELECT id, user_id, title, description, category, priority, status, due_date, completed_at, created_at, updated_at
      FROM tasks
      WHERE id = ?
      LIMIT 1;
    `;
    const [rows] = await pool.query(query, [id]);
    return rows.length > 0 ? rows[0] : null;
  }

  /**
   * Find all tasks for a user with optional filtering and ordered sorting
   * @param {number} userId
   * @param {object} filters
   * @returns {Promise<Array<object>>}
   */
  async findAll(userId, filters = {}) {
    const conditions = ['user_id = ?'];
    const params = [userId];

    if (filters.status) {
      conditions.push('status = ?');
      params.push(filters.status);
    }

    if (filters.priority) {
      conditions.push('priority = ?');
      params.push(filters.priority);
    }

    if (filters.category) {
      conditions.push('category = ?');
      params.push(filters.category);
    }

    if (filters.due_date) {
      conditions.push('DATE(due_date) = ?');
      params.push(filters.due_date);
    }

    if (filters.start_date) {
      conditions.push('DATE(due_date) >= ?');
      params.push(filters.start_date);
    }

    if (filters.end_date) {
      conditions.push('DATE(due_date) <= ?');
      params.push(filters.end_date);
    }

    const whereClause = conditions.join(' AND ');
    const query = `
      SELECT id, user_id, title, description, category, priority, status, due_date, completed_at, created_at, updated_at
      FROM tasks
      WHERE ${whereClause}
      ORDER BY 
        CASE 
          WHEN status = 'pending' THEN 0 
          WHEN status = 'completed' THEN 1 
          ELSE 2 
        END ASC,
        CASE WHEN due_date IS NULL THEN 1 ELSE 0 END ASC,
        due_date ASC,
        created_at DESC;
    `;

    const [rows] = await pool.query(query, params);
    return rows;
  }

  /**
   * Update an existing task
   * @param {number} id
   * @param {number} userId
   * @param {object} updates
   * @returns {Promise<object|null>}
   */
  async update(id, userId, updates) {
    const allowedFields = ['title', 'description', 'category', 'priority', 'status', 'due_date', 'completed_at'];
    const setClauses = [];
    const params = [];

    for (const [key, value] of Object.entries(updates)) {
      if (allowedFields.includes(key)) {
        setClauses.push(`${key} = ?`);
        params.push(value);
      }
    }

    if (setClauses.length === 0) {
      return this.findById(id, userId);
    }

    params.push(id, userId);
    const query = `
      UPDATE tasks
      SET ${setClauses.join(', ')}
      WHERE id = ? AND user_id = ?;
    `;

    await pool.query(query, params);
    return this.findById(id, userId);
  }

  /**
   * Set task completion status
   * @param {number} id
   * @param {number} userId
   * @param {string} status - 'completed' or 'pending'
   * @param {Date|null} completedAt
   * @returns {Promise<object|null>}
   */
  async setStatus(id, userId, status, completedAt = null) {
    const query = `
      UPDATE tasks
      SET status = ?, completed_at = ?
      WHERE id = ? AND user_id = ?;
    `;
    await pool.query(query, [status, completedAt, id, userId]);
    return this.findById(id, userId);
  }

  /**
   * Delete a task
   * @param {number} id
   * @param {number} userId
   * @returns {Promise<boolean>}
   */
  async delete(id, userId) {
    const query = `DELETE FROM tasks WHERE id = ? AND user_id = ?;`;
    const [result] = await pool.query(query, [id, userId]);
    return result.affectedRows > 0;
  }

  /**
   * Calculate task summary metrics for a user
   * @param {number} userId
   * @param {string} todayDate - YYYY-MM-DD
   * @returns {Promise<object>}
   */
  async getSummary(userId, todayDate) {
    const query = `
      SELECT
        COALESCE(SUM(CASE WHEN DATE(due_date) = ? THEN 1 ELSE 0 END), 0) AS today_total,
        COALESCE(SUM(CASE WHEN status = 'completed' AND DATE(completed_at) = ? THEN 1 ELSE 0 END), 0) AS today_completed,
        COALESCE(SUM(CASE WHEN status = 'pending' AND DATE(due_date) = ? THEN 1 ELSE 0 END), 0) AS today_pending,
        COALESCE(SUM(CASE WHEN status = 'pending' AND due_date IS NOT NULL AND DATE(due_date) < ? THEN 1 ELSE 0 END), 0) AS overdue,
        COALESCE(SUM(CASE WHEN status = 'pending' AND priority = 'high' THEN 1 ELSE 0 END), 0) AS high_priority_pending,
        COALESCE(SUM(CASE WHEN status = 'completed' AND completed_at >= DATE_SUB(?, INTERVAL (WEEKDAY(?)) DAY) THEN 1 ELSE 0 END), 0) AS completed_this_week,
        COALESCE(SUM(CASE WHEN status = 'completed' AND YEAR(completed_at) = YEAR(?) AND MONTH(completed_at) = MONTH(?) THEN 1 ELSE 0 END), 0) AS completed_this_month
      FROM tasks
      WHERE user_id = ?;
    `;

    const [rows] = await pool.query(query, [
      todayDate,
      todayDate,
      todayDate,
      todayDate,
      todayDate,
      todayDate,
      todayDate,
      todayDate,
      userId
    ]);

    const result = rows[0] || {};
    return {
      today_total: Number(result.today_total || 0),
      today_completed: Number(result.today_completed || 0),
      today_pending: Number(result.today_pending || 0),
      overdue: Number(result.overdue || 0),
      high_priority_pending: Number(result.high_priority_pending || 0),
      completed_this_week: Number(result.completed_this_week || 0),
      completed_this_month: Number(result.completed_this_month || 0)
    };
  }
}

module.exports = new TaskRepository();
