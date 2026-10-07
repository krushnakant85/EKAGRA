const pool = require('../config/database');

/**
 * Goal Repository
 * Parameterized MySQL queries for the goals table and activity data sources
 */
class GoalRepository {
  /**
   * Create a new goal
   * @param {number} userId
   * @param {object} goalData
   * @returns {Promise<object>}
   */
  async create(userId, {
    title,
    category = 'general',
    trackingType = 'automatic',
    metricSource,
    filterEntityId = null,
    targetValue,
    initialValue = 0,
    cachedCurrentValue = 0,
    unit,
    startDate,
    endDate,
    status = 'active'
  }) {
    const query = `
      INSERT INTO goals (
        user_id, title, category, tracking_type, metric_source,
        filter_entity_id, target_value, initial_value, cached_current_value,
        unit, start_date, end_date, status
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
    `;

    const [result] = await pool.query(query, [
      userId,
      title,
      category,
      trackingType,
      metricSource,
      filterEntityId,
      targetValue,
      initialValue,
      cachedCurrentValue,
      unit,
      startDate,
      endDate,
      status
    ]);

    return this.findById(result.insertId, userId);
  }

  /**
   * Find goal by ID for authenticated user
   * @param {number} id
   * @param {number} userId
   * @returns {Promise<object|null>}
   */
  async findById(id, userId) {
    const query = `
      SELECT
        id, user_id, title, category, tracking_type, metric_source,
        filter_entity_id, target_value, initial_value, cached_current_value,
        unit, start_date, end_date, status, created_at, updated_at
      FROM goals
      WHERE id = ? AND user_id = ?
      LIMIT 1;
    `;
    const [rows] = await pool.query(query, [id, userId]);
    return rows.length > 0 ? rows[0] : null;
  }

  /**
   * Find goal by ID regardless of user (for strict ownership authorization)
   * @param {number} id
   * @returns {Promise<object|null>}
   */
  async findRawById(id) {
    const query = `
      SELECT
        id, user_id, title, category, tracking_type, metric_source,
        filter_entity_id, target_value, initial_value, cached_current_value,
        unit, start_date, end_date, status, created_at, updated_at
      FROM goals
      WHERE id = ?
      LIMIT 1;
    `;
    const [rows] = await pool.query(query, [id]);
    return rows.length > 0 ? rows[0] : null;
  }

  /**
   * Find all goals for a user with optional filters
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

    if (filters.category) {
      conditions.push('category = ?');
      params.push(filters.category);
    }

    if (filters.tracking_type) {
      conditions.push('tracking_type = ?');
      params.push(filters.tracking_type);
    }

    if (filters.metric_source) {
      conditions.push('metric_source = ?');
      params.push(filters.metric_source);
    }

    const whereClause = conditions.join(' AND ');
    const query = `
      SELECT
        id, user_id, title, category, tracking_type, metric_source,
        filter_entity_id, target_value, initial_value, cached_current_value,
        unit, start_date, end_date, status, created_at, updated_at
      FROM goals
      WHERE ${whereClause}
      ORDER BY
        CASE
          WHEN status = 'active' THEN 0
          WHEN status = 'completed' THEN 1
          ELSE 2
        END ASC,
        end_date ASC,
        created_at DESC;
    `;

    const [rows] = await pool.query(query, params);
    return rows;
  }

  /**
   * Update goal fields
   * @param {number} id
   * @param {number} userId
   * @param {object} updates
   * @returns {Promise<object|null>}
   */
  async update(id, userId, updates) {
    const allowed = [
      'title', 'category', 'target_value', 'initial_value',
      'cached_current_value', 'unit', 'start_date', 'end_date',
      'status', 'filter_entity_id'
    ];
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
      UPDATE goals
      SET ${setClauses.join(', ')}
      WHERE id = ? AND user_id = ?;
    `;

    await pool.query(query, params);
    return this.findById(id, userId);
  }

  /**
   * Set goal status
   * @param {number} id
   * @param {number} userId
   * @param {string} status
   * @returns {Promise<object|null>}
   */
  async setStatus(id, userId, status) {
    const query = `
      UPDATE goals
      SET status = ?
      WHERE id = ? AND user_id = ?;
    `;
    await pool.query(query, [status, id, userId]);
    return this.findById(id, userId);
  }

  /**
   * Update cached current value
   * @param {number} id
   * @param {number} value
   * @returns {Promise<void>}
   */
  async updateCachedValue(id, value) {
    const query = `UPDATE goals SET cached_current_value = ? WHERE id = ?;`;
    await pool.query(query, [value, id]);
  }

  /**
   * Delete goal
   * @param {number} id
   * @param {number} userId
   * @returns {Promise<boolean>}
   */
  async delete(id, userId) {
    const query = `DELETE FROM goals WHERE id = ? AND user_id = ?;`;
    const [result] = await pool.query(query, [id, userId]);
    return result.affectedRows > 0;
  }

  // ============================================================
  // ACTIVITY AGGREGATORS (Scoped to User & Date Range)
  // ============================================================

  /**
   * 1 & 2. Study hours (total or subject-specific)
   * @param {number} userId
   * @param {string} startDate
   * @param {string} endDate
   * @param {number|null} subjectId
   * @returns {Promise<number>} Hours with 2-decimal precision
   */
  async getStudyHours(userId, startDate, endDate, subjectId = null) {
    let query = `
      SELECT COALESCE(SUM(duration_minutes), 0) AS total_minutes
      FROM study_sessions
      WHERE user_id = ?
        AND DATE(start_time) BETWEEN ? AND ?
        AND end_time IS NOT NULL
        AND (status IS NULL OR status = 'completed')
    `;
    const params = [userId, startDate, endDate];

    if (subjectId) {
      query += ' AND subject_id = ?';
      params.push(subjectId);
    }

    const [rows] = await pool.query(query, params);
    const minutes = Number(rows[0]?.total_minutes || 0);
    return Math.round((minutes / 60) * 100) / 100;
  }

  /**
   * 3 & 4. Coding stats: problems solved and hours coded
   * @param {number} userId
   * @param {string} startDate
   * @param {string} endDate
   * @returns {Promise<{ problems: number, hours: number }>}
   */
  async getCodingStats(userId, startDate, endDate) {
    const query = `
      SELECT
        COALESCE(SUM(problems_solved), 0) AS total_problems,
        COALESCE(SUM(time_spent_minutes), 0) AS total_minutes
      FROM coding_logs
      WHERE user_id = ? AND log_date BETWEEN ? AND ?;
    `;
    const [rows] = await pool.query(query, [userId, startDate, endDate]);
    const problems = Number(rows[0]?.total_problems || 0);
    const minutes = Number(rows[0]?.total_minutes || 0);
    const hours = Math.round((minutes / 60) * 100) / 100;
    return { problems, hours };
  }

  /**
   * 5. Workout sessions count
   * @param {number} userId
   * @param {string} startDate
   * @param {string} endDate
   * @returns {Promise<number>}
   */
  async getWorkoutSessionsCount(userId, startDate, endDate) {
    const query = `
      SELECT COUNT(*) AS total_workouts
      FROM workouts
      WHERE user_id = ? AND DATE(performed_at) BETWEEN ? AND ?;
    `;
    const [rows] = await pool.query(query, [userId, startDate, endDate]);
    return Number(rows[0]?.total_workouts || 0);
  }

  /**
   * 6. Muscle sets count
   * @param {number} userId
   * @param {string} startDate
   * @param {string} endDate
   * @returns {Promise<number>}
   */
  async getMuscleSetsCount(userId, startDate, endDate) {
    const query = `
      SELECT COUNT(we.id) AS total_sets
      FROM workout_exercises we
      JOIN workouts w ON we.workout_id = w.id
      WHERE w.user_id = ? AND DATE(w.performed_at) BETWEEN ? AND ?;
    `;
    const [rows] = await pool.query(query, [userId, startDate, endDate]);
    return Number(rows[0]?.total_sets || 0);
  }

  /**
   * 7. Step count total
   * @param {number} userId
   * @param {string} startDate
   * @param {string} endDate
   * @returns {Promise<number>}
   */
  async getStepCountTotal(userId, startDate, endDate) {
    const query = `
      SELECT COALESCE(SUM(step_count), 0) AS total_steps
      FROM daily_metrics
      WHERE user_id = ? AND metric_date BETWEEN ? AND ?;
    `;
    const [rows] = await pool.query(query, [userId, startDate, endDate]);
    return Number(rows[0]?.total_steps || 0);
  }

  /**
   * 8. Habit completions count
   * @param {number} userId
   * @param {string} startDate
   * @param {string} endDate
   * @param {number|null} habitId
   * @returns {Promise<number>}
   */
  async getHabitCompletions(userId, startDate, endDate, habitId = null) {
    let query = `
      SELECT COUNT(*) AS total_completions
      FROM habit_logs
      WHERE user_id = ?
        AND status = 'completed'
        AND log_date BETWEEN ? AND ?
    `;
    const params = [userId, startDate, endDate];

    if (habitId) {
      query += ' AND habit_id = ?';
      params.push(habitId);
    }

    const [rows] = await pool.query(query, params);
    return Number(rows[0]?.total_completions || 0);
  }

  /**
   * 9. Latest recorded weight in or before goal period
   * @param {number} userId
   * @param {string} startDate
   * @param {string} endDate
   * @returns {Promise<number|null>}
   */
  async getLatestWeight(userId, startDate, endDate) {
    const query = `
      SELECT weight_kg
      FROM daily_metrics
      WHERE user_id = ?
        AND weight_kg IS NOT NULL
        AND metric_date BETWEEN ? AND ?
      ORDER BY metric_date DESC, id DESC
      LIMIT 1;
    `;
    const [rows] = await pool.query(query, [userId, startDate, endDate]);
    if (rows.length > 0) {
      return Number(rows[0].weight_kg);
    }
    return null;
  }

  /**
   * Baseline weight recorded on or before start_date
   * @param {number} userId
   * @param {string} startDate
   * @returns {Promise<number|null>}
   */
  async getBaselineWeight(userId, startDate) {
    const query = `
      SELECT weight_kg
      FROM daily_metrics
      WHERE user_id = ?
        AND weight_kg IS NOT NULL
        AND metric_date <= ?
      ORDER BY metric_date DESC, id DESC
      LIMIT 1;
    `;
    const [rows] = await pool.query(query, [userId, startDate]);
    if (rows.length > 0) {
      return Number(rows[0].weight_kg);
    }
    return null;
  }

  /**
   * Verify subject ownership
   * @param {number} subjectId
   * @param {number} userId
   * @returns {Promise<boolean>}
   */
  async checkSubjectOwnership(subjectId, userId) {
    const query = `SELECT id FROM subjects WHERE id = ? AND user_id = ? LIMIT 1;`;
    const [rows] = await pool.query(query, [subjectId, userId]);
    return rows.length > 0;
  }

  /**
   * Verify habit ownership
   * @param {number} habitId
   * @param {number} userId
   * @returns {Promise<boolean>}
   */
  async checkHabitOwnership(habitId, userId) {
    const query = `SELECT id FROM habits WHERE id = ? AND user_id = ? LIMIT 1;`;
    const [rows] = await pool.query(query, [habitId, userId]);
    return rows.length > 0;
  }
  async getMaxExerciseWeight(userId, startDate, endDate, exerciseId) {
    const query = `
      SELECT MAX(we.weight_kg) as max_weight
      FROM workout_exercises we
      JOIN workouts w ON we.workout_id = w.id
      WHERE w.user_id = ? AND we.exercise_id = ?
        AND DATE(w.performed_at) >= ? AND DATE(w.performed_at) <= ?
    `;
    const [rows] = await pool.query(query, [userId, exerciseId, startDate, endDate]);
    return rows.length > 0 && rows[0].max_weight ? Number(rows[0].max_weight) : 0;
  }
}

module.exports = new GoalRepository();
