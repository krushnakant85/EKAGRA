const pool = require('../config/database');

/**
 * Helper to ensure calendar end-date string (YYYY-MM-DD) includes entire day up to 23:59:59
 * for DATETIME and TIMESTAMP database columns.
 */
function formatEndDateTime(dateStr) {
  if (!dateStr) return dateStr;
  const trimmed = String(dateStr).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return `${trimmed} 23:59:59`;
  }
  return trimmed;
}

/**
 * Repository handling user-scoped database queries for Global & Advanced Search.
 * All queries strictly enforce user_id isolation and use parameterized statements.
 * Safe column allowlists ensure zero SQL injection vulnerabilities during sorting.
 */
class SearchRepository {
  /**
   * Search tasks for the user
   * @param {number} userId
   * @param {string|null} term
   * @param {number} limit
   * @param {number} offset
   * @param {object} options - { status, priority, category, startDate, endDate, sortBy, sortOrder }
   */
  async searchTasks(userId, term, limit = 20, offset = 0, options = {}) {
    const where = ['user_id = ?'];
    const params = [userId];

    if (term && term.trim()) {
      const likePattern = `%${term.trim()}%`;
      where.push('(title LIKE ? OR description LIKE ?)');
      params.push(likePattern, likePattern);
    }

    if (options.status) {
      where.push('status = ?');
      params.push(options.status);
    }
    if (options.priority) {
      where.push('priority = ?');
      params.push(options.priority);
    }
    if (options.category) {
      where.push('category = ?');
      params.push(options.category);
    }
    if (options.startDate) {
      where.push('created_at >= ?');
      params.push(options.startDate);
    }
    if (options.endDate) {
      where.push('created_at <= ?');
      params.push(formatEndDateTime(options.endDate));
    }

    const allowedSort = {
      'created_at': 'created_at',
      'due_date': 'due_date',
      'title': 'title',
      'priority': 'priority'
    };
    const sortCol = allowedSort[options.sortBy] || 'created_at';
    const sortDir = options.sortOrder && options.sortOrder.toLowerCase() === 'asc' ? 'ASC' : 'DESC';

    const whereSql = where.join(' AND ');
    const [countRows] = await pool.query(
      `SELECT COUNT(*) AS total FROM tasks WHERE ${whereSql}`,
      params
    );

    const [rows] = await pool.query(
      `SELECT id, title, description, category, priority, status, due_date, created_at
       FROM tasks
       WHERE ${whereSql}
       ORDER BY ${sortCol} ${sortDir}, id DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    return { total: countRows[0].total, rows };
  }

  /**
   * Search habits for the user
   * @param {number} userId
   * @param {string|null} term
   * @param {number} limit
   * @param {number} offset
   * @param {object} options - { status, frequency, startDate, endDate, sortBy, sortOrder }
   */
  async searchHabits(userId, term, limit = 20, offset = 0, options = {}) {
    const where = ['user_id = ?'];
    const params = [userId];

    if (term && term.trim()) {
      where.push('title LIKE ?');
      params.push(`%${term.trim()}%`);
    }

    if (options.status) {
      if (options.status === 'archived') {
        where.push('is_archived = 1');
      } else if (options.status === 'active') {
        where.push('is_archived = 0');
      }
    }
    if (options.frequency) {
      where.push('frequency = ?');
      params.push(options.frequency);
    }
    if (options.startDate) {
      where.push('created_at >= ?');
      params.push(options.startDate);
    }
    if (options.endDate) {
      where.push('created_at <= ?');
      params.push(formatEndDateTime(options.endDate));
    }

    const allowedSort = {
      'created_at': 'created_at',
      'title': 'title'
    };
    const sortCol = allowedSort[options.sortBy] || 'created_at';
    const sortDir = options.sortOrder && options.sortOrder.toLowerCase() === 'asc' ? 'ASC' : 'DESC';

    const whereSql = where.join(' AND ');
    const [countRows] = await pool.query(
      `SELECT COUNT(*) AS total FROM habits WHERE ${whereSql}`,
      params
    );

    const [rows] = await pool.query(
      `SELECT id, title, frequency, target_days_per_week, is_archived, created_at
       FROM habits
       WHERE ${whereSql}
       ORDER BY ${sortCol} ${sortDir}, id DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    return { total: countRows[0].total, rows };
  }

  /**
   * Search goals for the user
   * @param {number} userId
   * @param {string|null} term
   * @param {number} limit
   * @param {number} offset
   * @param {object} options - { status, category, startDate, endDate, sortBy, sortOrder }
   */
  async searchGoals(userId, term, limit = 20, offset = 0, options = {}) {
    const where = ['user_id = ?'];
    const params = [userId];

    if (term && term.trim()) {
      const likePattern = `%${term.trim()}%`;
      where.push('(title LIKE ? OR category LIKE ?)');
      params.push(likePattern, likePattern);
    }

    if (options.status) {
      where.push('status = ?');
      params.push(options.status);
    }
    if (options.category) {
      where.push('category = ?');
      params.push(options.category);
    }
    if (options.startDate) {
      where.push('created_at >= ?');
      params.push(options.startDate);
    }
    if (options.endDate) {
      where.push('created_at <= ?');
      params.push(formatEndDateTime(options.endDate));
    }

    const allowedSort = {
      'created_at': 'created_at',
      'end_date': 'end_date',
      'target_date': 'end_date',
      'title': 'title'
    };
    const sortCol = allowedSort[options.sortBy] || 'created_at';
    const sortDir = options.sortOrder && options.sortOrder.toLowerCase() === 'asc' ? 'ASC' : 'DESC';

    const whereSql = where.join(' AND ');
    const [countRows] = await pool.query(
      `SELECT COUNT(*) AS total FROM goals WHERE ${whereSql}`,
      params
    );

    const [rows] = await pool.query(
      `SELECT id, title, category, tracking_type, metric_source, target_value, unit, status, created_at
       FROM goals
       WHERE ${whereSql}
       ORDER BY ${sortCol} ${sortDir}, id DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    return { total: countRows[0].total, rows };
  }

  /**
   * Search learning (subjects and study sessions) for the user
   * @param {number} userId
   * @param {string|null} term
   * @param {number} limit
   * @param {number} offset
   * @param {object} options - { session_type, status, startDate, endDate, sortBy, sortOrder }
   */
  async searchLearning(userId, term, limit = 20, offset = 0, options = {}) {
    const subjWhere = ['user_id = ?'];
    const subjParams = [userId];
    const sessWhere = ['ss.user_id = ?'];
    const sessParams = [userId];

    if (term && term.trim()) {
      const likePattern = `%${term.trim()}%`;
      subjWhere.push('(name LIKE ? OR code LIKE ?)');
      subjParams.push(likePattern, likePattern);
      sessWhere.push('(ss.notes LIKE ? OR s.name LIKE ?)');
      sessParams.push(likePattern, likePattern);
    }

    if (options.session_type) {
      sessWhere.push('ss.session_type = ?');
      sessParams.push(options.session_type);
    }
    if (options.status) {
      sessWhere.push('ss.status = ?');
      sessParams.push(options.status);
    }
    if (options.startDate) {
      subjWhere.push('created_at >= ?');
      subjParams.push(options.startDate);
      sessWhere.push('ss.created_at >= ?');
      sessParams.push(options.startDate);
    }
    if (options.endDate) {
      subjWhere.push('created_at <= ?');
      subjParams.push(formatEndDateTime(options.endDate));
      sessWhere.push('ss.created_at <= ?');
      sessParams.push(formatEndDateTime(options.endDate));
    }

    const [subjCount] = await pool.query(
      `SELECT COUNT(*) AS total FROM subjects WHERE ${subjWhere.join(' AND ')}`,
      subjParams
    );

    const [sessCount] = await pool.query(
      `SELECT COUNT(*) AS total FROM study_sessions ss LEFT JOIN subjects s ON ss.subject_id = s.id WHERE ${sessWhere.join(' AND ')}`,
      sessParams
    );

    const total = subjCount[0].total + sessCount[0].total;

    // Fetch matching subjects
    const [subjects] = await pool.query(
      `SELECT id, name AS title, code, color_hex, target_hours_per_week, created_at
       FROM subjects
       WHERE ${subjWhere.join(' AND ')}
       ORDER BY created_at DESC, id DESC
       LIMIT ?`,
      [...subjParams, limit]
    );

    // Fetch matching study sessions
    const allowedSort = {
      'created_at': 'ss.created_at',
      'duration_minutes': 'ss.duration_minutes',
      'start_time': 'ss.start_time'
    };
    const sortCol = allowedSort[options.sortBy] || 'ss.created_at';
    const sortDir = options.sortOrder && options.sortOrder.toLowerCase() === 'asc' ? 'ASC' : 'DESC';

    const [sessions] = await pool.query(
      `SELECT ss.id, ss.notes, ss.session_type, ss.duration_minutes, ss.created_at,
              s.name AS subject_name, s.code AS subject_code
       FROM study_sessions ss
       LEFT JOIN subjects s ON ss.subject_id = s.id
       WHERE ${sessWhere.join(' AND ')}
       ORDER BY ${sortCol} ${sortDir}, ss.id DESC
       LIMIT ? OFFSET ?`,
      [...sessParams, limit, offset]
    );

    return { total, subjects, sessions };
  }

  /**
   * Search coding logs for the user
   * @param {number} userId
   * @param {string|null} term
   * @param {number} limit
   * @param {number} offset
   * @param {object} options - { platform, startDate, endDate, sortBy, sortOrder }
   */
  async searchCoding(userId, term, limit = 20, offset = 0, options = {}) {
    const where = ['user_id = ?'];
    const params = [userId];

    if (term && term.trim()) {
      const likePattern = `%${term.trim()}%`;
      where.push('(topic_tag LIKE ? OR platform LIKE ? OR notes LIKE ?)');
      params.push(likePattern, likePattern, likePattern);
    }

    if (options.platform) {
      where.push('platform = ?');
      params.push(options.platform);
    }
    if (options.startDate) {
      where.push('log_date >= ?');
      params.push(options.startDate);
    }
    if (options.endDate) {
      where.push('log_date <= ?');
      params.push(options.endDate);
    }

    const allowedSort = {
      'log_date': 'log_date',
      'created_at': 'created_at',
      'problems_solved': 'problems_solved',
      'time_spent_minutes': 'time_spent_minutes'
    };
    const sortCol = allowedSort[options.sortBy] || 'log_date';
    const sortDir = options.sortOrder && options.sortOrder.toLowerCase() === 'asc' ? 'ASC' : 'DESC';

    const whereSql = where.join(' AND ');
    const [countRows] = await pool.query(
      `SELECT COUNT(*) AS total FROM coding_logs WHERE ${whereSql}`,
      params
    );

    const [rows] = await pool.query(
      `SELECT id, platform, topic_tag, problems_solved, easy_count, medium_count, hard_count,
              time_spent_minutes, log_date, notes, created_at
       FROM coding_logs
       WHERE ${whereSql}
       ORDER BY ${sortCol} ${sortDir}, id DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    return { total: countRows[0].total, rows };
  }

  /**
   * Search fitness (workouts & exercises) for the user
   * @param {number} userId
   * @param {string|null} term
   * @param {number} limit
   * @param {number} offset
   * @param {object} options - { workout_type, startDate, endDate, sortBy, sortOrder }
   */
  async searchFitness(userId, term, limit = 20, offset = 0, options = {}) {
    const where = ['user_id = ?'];
    const params = [userId];

    if (term && term.trim()) {
      const likePattern = `%${term.trim()}%`;
      where.push('(title LIKE ? OR workout_type LIKE ? OR notes LIKE ?)');
      params.push(likePattern, likePattern, likePattern);
    }

    if (options.workout_type) {
      where.push('workout_type = ?');
      params.push(options.workout_type);
    }
    if (options.startDate) {
      where.push('created_at >= ?');
      params.push(options.startDate);
    }
    if (options.endDate) {
      where.push('created_at <= ?');
      params.push(formatEndDateTime(options.endDate));
    }

    const allowedSort = {
      'created_at': 'created_at',
      'duration_minutes': 'duration_minutes'
    };
    const sortCol = allowedSort[options.sortBy] || 'created_at';
    const sortDir = options.sortOrder && options.sortOrder.toLowerCase() === 'asc' ? 'ASC' : 'DESC';

    const whereSql = where.join(' AND ');
    const [workoutCount] = await pool.query(
      `SELECT COUNT(*) AS total FROM workouts WHERE ${whereSql}`,
      params
    );

    const exParams = [userId];
    let exWhere = '(created_by_user_id = ? OR created_by_user_id IS NULL)';
    if (term && term.trim()) {
      exWhere += ' AND name LIKE ?';
      exParams.push(`%${term.trim()}%`);
    }

    const [exerciseCount] = await pool.query(
      `SELECT COUNT(*) AS total FROM exercises WHERE ${exWhere}`,
      exParams
    );

    const total = workoutCount[0].total + exerciseCount[0].total;

    const [workouts] = await pool.query(
      `SELECT id, title, workout_type, duration_minutes, notes, created_at
       FROM workouts
       WHERE ${whereSql}
       ORDER BY ${sortCol} ${sortDir}, id DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    const [exercises] = await pool.query(
      `SELECT id, name AS title, equipment_type, is_custom
       FROM exercises
       WHERE ${exWhere}
       ORDER BY name ASC, id ASC
       LIMIT ?`,
      [...exParams, limit]
    );

    return { total, workouts, exercises };
  }

  /**
   * Search meals (nutrition) for the user
   * @param {number} userId
   * @param {string|null} term
   * @param {number} limit
   * @param {number} offset
   * @param {object} options - { meal_type, startDate, endDate, sortBy, sortOrder }
   */
  async searchMeals(userId, term, limit = 20, offset = 0, options = {}) {
    const where = ['user_id = ?'];
    const params = [userId];

    if (term && term.trim()) {
      const likePattern = `%${term.trim()}%`;
      where.push('(notes LIKE ? OR meal_type LIKE ?)');
      params.push(likePattern, likePattern);
    }

    if (options.meal_type) {
      where.push('meal_type = ?');
      params.push(options.meal_type);
    }
    if (options.startDate) {
      where.push('consumed_at >= ?');
      params.push(options.startDate);
    }
    if (options.endDate) {
      where.push('consumed_at <= ?');
      params.push(formatEndDateTime(options.endDate));
    }

    const allowedSort = {
      'consumed_at': 'consumed_at',
      'created_at': 'created_at',
      'total_calories': 'total_calories'
    };
    const sortCol = allowedSort[options.sortBy] || 'consumed_at';
    const sortDir = options.sortOrder && options.sortOrder.toLowerCase() === 'asc' ? 'ASC' : 'DESC';

    const whereSql = where.join(' AND ');
    const [countRows] = await pool.query(
      `SELECT COUNT(*) AS total FROM meals WHERE ${whereSql}`,
      params
    );

    const [rows] = await pool.query(
      `SELECT id, meal_type, consumed_at, total_calories, total_protein_g, total_carbs_g, total_fat_g, notes, created_at
       FROM meals
       WHERE ${whereSql}
       ORDER BY ${sortCol} ${sortDir}, id DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    return { total: countRows[0].total, rows };
  }

  /**
   * Search activity history for the user
   * @param {number} userId
   * @param {string|null} term
   * @param {number} limit
   * @param {number} offset
   * @param {object} options - { activity_type, entity_type, startDate, endDate, sortBy, sortOrder }
   */
  async searchActivityHistory(userId, term, limit = 20, offset = 0, options = {}) {
    const where = ['user_id = ?'];
    const params = [userId];

    if (term && term.trim()) {
      const likePattern = `%${term.trim()}%`;
      where.push('(title LIKE ? OR summary LIKE ?)');
      params.push(likePattern, likePattern);
    }

    if (options.activity_type) {
      where.push('activity_type = ?');
      params.push(options.activity_type);
    }
    if (options.startDate) {
      where.push('created_at >= ?');
      params.push(options.startDate);
    }
    if (options.endDate) {
      where.push('created_at <= ?');
      params.push(formatEndDateTime(options.endDate));
    }

    const allowedSort = {
      'created_at': 'created_at',
      'title': 'title'
    };
    const sortCol = allowedSort[options.sortBy] || 'created_at';
    const sortDir = options.sortOrder && options.sortOrder.toLowerCase() === 'asc' ? 'ASC' : 'DESC';

    const whereSql = where.join(' AND ');
    const [countRows] = await pool.query(
      `SELECT COUNT(*) AS total FROM activity_timeline WHERE ${whereSql}`,
      params
    );

    const [rows] = await pool.query(
      `SELECT id, activity_type, reference_id, event_action, title, summary, created_at
       FROM activity_timeline
       WHERE ${whereSql}
       ORDER BY ${sortCol} ${sortDir}, id DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    return { total: countRows[0].total, rows };
  }

  /**
   * Search reminders for the user
   * @param {number} userId
   * @param {string|null} term
   * @param {number} limit
   * @param {number} offset
   * @param {object} options - { reminder_type, is_active, startDate, endDate, sortBy, sortOrder }
   */
  async searchReminders(userId, term, limit = 20, offset = 0, options = {}) {
    const where = ['user_id = ?'];
    const params = [userId];

    if (term && term.trim()) {
      const likePattern = `%${term.trim()}%`;
      where.push('(title LIKE ? OR message LIKE ?)');
      params.push(likePattern, likePattern);
    }

    if (options.reminder_type) {
      where.push('reminder_type = ?');
      params.push(options.reminder_type);
    }
    if (options.is_active !== undefined) {
      where.push('is_active = ?');
      params.push(options.is_active ? 1 : 0);
    }
    if (options.startDate) {
      where.push('created_at >= ?');
      params.push(options.startDate);
    }
    if (options.endDate) {
      where.push('created_at <= ?');
      params.push(formatEndDateTime(options.endDate));
    }

    const allowedSort = {
      'created_at': 'created_at',
      'scheduled_at': 'scheduled_at'
    };
    const sortCol = allowedSort[options.sortBy] || 'created_at';
    const sortDir = options.sortOrder && options.sortOrder.toLowerCase() === 'asc' ? 'ASC' : 'DESC';

    const whereSql = where.join(' AND ');
    const [countRows] = await pool.query(
      `SELECT COUNT(*) AS total FROM reminders WHERE ${whereSql}`,
      params
    );

    const [rows] = await pool.query(
      `SELECT id, title, message, reminder_type, repeat_type, is_active, scheduled_at, created_at
       FROM reminders
       WHERE ${whereSql}
       ORDER BY ${sortCol} ${sortDir}, id DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    return { total: countRows[0].total, rows };
  }

  /**
   * Search notifications for the user
   * @param {number} userId
   * @param {string|null} term
   * @param {number} limit
   * @param {number} offset
   * @param {object} options - { notification_type, is_read, startDate, endDate, sortBy, sortOrder }
   */
  async searchNotifications(userId, term, limit = 20, offset = 0, options = {}) {
    const where = ['user_id = ?'];
    const params = [userId];

    if (term && term.trim()) {
      const likePattern = `%${term.trim()}%`;
      where.push('(title LIKE ? OR message LIKE ?)');
      params.push(likePattern, likePattern);
    }

    if (options.notification_type) {
      where.push('notification_type = ?');
      params.push(options.notification_type);
    }
    if (options.is_read !== undefined) {
      if (options.is_read === true || options.is_read === 'true') {
        where.push('read_at IS NOT NULL');
      } else if (options.is_read === false || options.is_read === 'false') {
        where.push('read_at IS NULL');
      }
    }
    if (options.startDate) {
      where.push('created_at >= ?');
      params.push(options.startDate);
    }
    if (options.endDate) {
      where.push('created_at <= ?');
      params.push(formatEndDateTime(options.endDate));
    }

    const sortDir = options.sortOrder && options.sortOrder.toLowerCase() === 'asc' ? 'ASC' : 'DESC';
    const whereSql = where.join(' AND ');

    const [countRows] = await pool.query(
      `SELECT COUNT(*) AS total FROM notifications WHERE ${whereSql}`,
      params
    );

    const [rows] = await pool.query(
      `SELECT id, title, message, notification_type, read_at, created_at
       FROM notifications
       WHERE ${whereSql}
       ORDER BY created_at ${sortDir}, id DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    return { total: countRows[0].total, rows };
  }
}

module.exports = new SearchRepository();
