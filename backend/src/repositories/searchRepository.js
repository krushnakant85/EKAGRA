const pool = require('../config/database');

/**
 * Repository handling user-scoped database queries for Global Search.
 * All queries strictly enforce user_id isolation and use parameterized statements.
 */
class SearchRepository {
  /**
   * Search tasks for the user
   * @param {number} userId
   * @param {string} term
   * @param {number} limit
   * @param {number} offset
   */
  async searchTasks(userId, term, limit = 20, offset = 0) {
    const likePattern = `%${term}%`;
    const [countRows] = await pool.query(
      `SELECT COUNT(*) AS total
       FROM tasks
       WHERE user_id = ? AND (title LIKE ? OR description LIKE ?)`,
      [userId, likePattern, likePattern]
    );

    const [rows] = await pool.query(
      `SELECT id, title, description, category, priority, status, due_date, created_at
       FROM tasks
       WHERE user_id = ? AND (title LIKE ? OR description LIKE ?)
       ORDER BY created_at DESC
       LIMIT ? OFFSET ?`,
      [userId, likePattern, likePattern, limit, offset]
    );

    return { total: countRows[0].total, rows };
  }

  /**
   * Search habits for the user
   * @param {number} userId
   * @param {string} term
   * @param {number} limit
   * @param {number} offset
   */
  async searchHabits(userId, term, limit = 20, offset = 0) {
    const likePattern = `%${term}%`;
    const [countRows] = await pool.query(
      `SELECT COUNT(*) AS total
       FROM habits
       WHERE user_id = ? AND title LIKE ?`,
      [userId, likePattern]
    );

    const [rows] = await pool.query(
      `SELECT id, title, frequency, target_days_per_week, is_archived, created_at
       FROM habits
       WHERE user_id = ? AND title LIKE ?
       ORDER BY created_at DESC
       LIMIT ? OFFSET ?`,
      [userId, likePattern, limit, offset]
    );

    return { total: countRows[0].total, rows };
  }

  /**
   * Search goals for the user
   * @param {number} userId
   * @param {string} term
   * @param {number} limit
   * @param {number} offset
   */
  async searchGoals(userId, term, limit = 20, offset = 0) {
    const likePattern = `%${term}%`;
    const [countRows] = await pool.query(
      `SELECT COUNT(*) AS total
       FROM goals
       WHERE user_id = ? AND (title LIKE ? OR category LIKE ?)`,
      [userId, likePattern, likePattern]
    );

    const [rows] = await pool.query(
      `SELECT id, title, category, tracking_type, metric_source, target_value, unit, status, created_at
       FROM goals
       WHERE user_id = ? AND (title LIKE ? OR category LIKE ?)
       ORDER BY created_at DESC
       LIMIT ? OFFSET ?`,
      [userId, likePattern, likePattern, limit, offset]
    );

    return { total: countRows[0].total, rows };
  }

  /**
   * Search learning (subjects and study sessions) for the user
   * @param {number} userId
   * @param {string} term
   * @param {number} limit
   * @param {number} offset
   */
  async searchLearning(userId, term, limit = 20, offset = 0) {
    const likePattern = `%${term}%`;

    const [subjCount] = await pool.query(
      `SELECT COUNT(*) AS total
       FROM subjects
       WHERE user_id = ? AND (name LIKE ? OR code LIKE ?)`,
      [userId, likePattern, likePattern]
    );

    const [sessCount] = await pool.query(
      `SELECT COUNT(*) AS total
       FROM study_sessions
       WHERE user_id = ? AND notes LIKE ?`,
      [userId, likePattern]
    );

    const total = subjCount[0].total + sessCount[0].total;

    // Fetch matching subjects
    const [subjects] = await pool.query(
      `SELECT id, name AS title, code, color_hex, target_hours_per_week, created_at
       FROM subjects
       WHERE user_id = ? AND (name LIKE ? OR code LIKE ?)
       ORDER BY created_at DESC
       LIMIT ?`,
      [userId, likePattern, likePattern, limit]
    );

    // Fetch matching study sessions
    const [sessions] = await pool.query(
      `SELECT ss.id, ss.notes, ss.session_type, ss.duration_minutes, ss.created_at,
              s.name AS subject_name, s.code AS subject_code
       FROM study_sessions ss
       LEFT JOIN subjects s ON ss.subject_id = s.id
       WHERE ss.user_id = ? AND ss.notes LIKE ?
       ORDER BY ss.created_at DESC
       LIMIT ?`,
      [userId, likePattern, limit]
    );

    return { total, subjects, sessions };
  }

  /**
   * Search coding logs for the user
   * @param {number} userId
   * @param {string} term
   * @param {number} limit
   * @param {number} offset
   */
  async searchCoding(userId, term, limit = 20, offset = 0) {
    const likePattern = `%${term}%`;
    const [countRows] = await pool.query(
      `SELECT COUNT(*) AS total
       FROM coding_logs
       WHERE user_id = ? AND (topic_tag LIKE ? OR platform LIKE ? OR notes LIKE ?)`,
      [userId, likePattern, likePattern, likePattern]
    );

    const [rows] = await pool.query(
      `SELECT id, platform, topic_tag, problems_solved, easy_count, medium_count, hard_count,
              time_spent_minutes, log_date, notes, created_at
       FROM coding_logs
       WHERE user_id = ? AND (topic_tag LIKE ? OR platform LIKE ? OR notes LIKE ?)
       ORDER BY log_date DESC, created_at DESC
       LIMIT ? OFFSET ?`,
      [userId, likePattern, likePattern, likePattern, limit, offset]
    );

    return { total: countRows[0].total, rows };
  }

  /**
   * Search reminders for the user
   * @param {number} userId
   * @param {string} term
   * @param {number} limit
   * @param {number} offset
   */
  async searchReminders(userId, term, limit = 20, offset = 0) {
    const likePattern = `%${term}%`;
    const [countRows] = await pool.query(
      `SELECT COUNT(*) AS total
       FROM reminders
       WHERE user_id = ? AND (title LIKE ? OR message LIKE ?)`,
      [userId, likePattern, likePattern]
    );

    const [rows] = await pool.query(
      `SELECT id, title, message, reminder_type, repeat_type, is_active, scheduled_at, created_at
       FROM reminders
       WHERE user_id = ? AND (title LIKE ? OR message LIKE ?)
       ORDER BY created_at DESC
       LIMIT ? OFFSET ?`,
      [userId, likePattern, likePattern, limit, offset]
    );

    return { total: countRows[0].total, rows };
  }

  /**
   * Search notifications for the user
   * @param {number} userId
   * @param {string} term
   * @param {number} limit
   * @param {number} offset
   */
  async searchNotifications(userId, term, limit = 20, offset = 0) {
    const likePattern = `%${term}%`;
    const [countRows] = await pool.query(
      `SELECT COUNT(*) AS total
       FROM notifications
       WHERE user_id = ? AND (title LIKE ? OR message LIKE ?)`,
      [userId, likePattern, likePattern]
    );

    const [rows] = await pool.query(
      `SELECT id, title, message, notification_type, read_at, created_at
       FROM notifications
       WHERE user_id = ? AND (title LIKE ? OR message LIKE ?)
       ORDER BY created_at DESC
       LIMIT ? OFFSET ?`,
      [userId, likePattern, likePattern, limit, offset]
    );

    return { total: countRows[0].total, rows };
  }

  /**
   * Search fitness (workouts and custom/global exercises) for the user
   * @param {number} userId
   * @param {string} term
   * @param {number} limit
   * @param {number} offset
   */
  async searchFitness(userId, term, limit = 20, offset = 0) {
    const likePattern = `%${term}%`;
    const [workoutCount] = await pool.query(
      `SELECT COUNT(*) AS total
       FROM workouts
       WHERE user_id = ? AND (title LIKE ? OR workout_type LIKE ? OR notes LIKE ?)`,
      [userId, likePattern, likePattern, likePattern]
    );

    const [exerciseCount] = await pool.query(
      `SELECT COUNT(*) AS total
       FROM exercises
       WHERE (created_by_user_id = ? OR created_by_user_id IS NULL) AND name LIKE ?`,
      [userId, likePattern]
    );

    const total = workoutCount[0].total + exerciseCount[0].total;

    const [workouts] = await pool.query(
      `SELECT id, title, workout_type, duration_minutes, notes, created_at
       FROM workouts
       WHERE user_id = ? AND (title LIKE ? OR workout_type LIKE ? OR notes LIKE ?)
       ORDER BY created_at DESC
       LIMIT ?`,
      [userId, likePattern, likePattern, likePattern, limit]
    );

    const [exercises] = await pool.query(
      `SELECT id, name AS title, equipment_type, is_custom
       FROM exercises
       WHERE (created_by_user_id = ? OR created_by_user_id IS NULL) AND name LIKE ?
       ORDER BY name ASC
       LIMIT ?`,
      [userId, likePattern, limit]
    );

    return { total, workouts, exercises };
  }
}

module.exports = new SearchRepository();
