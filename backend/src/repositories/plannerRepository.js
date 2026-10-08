/**
 * Planner Repository
 * Multi-domain aggregations for the Smart Daily Planner
 * Timezone-aware queries converting UTC to IST (+05:30)
 */

const pool = require('../config/database');

class PlannerRepository {
  /**
   * Fetch tasks relevant to the target IST date
   * - Tasks due on targetDate
   * - Overdue uncompleted tasks (if isToday)
   * - Tasks completed on targetDate
   * 
   * @param {number} userId 
   * @param {string} targetDate - YYYY-MM-DD
   * @param {boolean} isToday 
   * @returns {Promise<Array<object>>}
   */
  async getTasks(userId, targetDate, isToday = true) {
    let query = `
      SELECT 
        id, 
        user_id, 
        title, 
        description, 
        category, 
        priority, 
        status, 
        due_date, 
        completed_at, 
        created_at,
        DATE_FORMAT(CONVERT_TZ(due_date, '+00:00', '+05:30'), '%Y-%m-%d') as ist_due_date,
        DATE_FORMAT(CONVERT_TZ(completed_at, '+00:00', '+05:30'), '%Y-%m-%d') as ist_completed_date
      FROM tasks
      WHERE user_id = ?
        AND (
          DATE(CONVERT_TZ(due_date, '+00:00', '+05:30')) = ?
          OR DATE(CONVERT_TZ(completed_at, '+00:00', '+05:30')) = ?
    `;

    const params = [userId, targetDate, targetDate];

    // If today or past, also include overdue uncompleted tasks
    if (isToday) {
      query += `
          OR (
            due_date IS NOT NULL 
            AND status != 'completed' 
            AND DATE(CONVERT_TZ(due_date, '+00:00', '+05:30')) < ?
          )
      `;
      params.push(targetDate);
    }

    query += `
        )
      ORDER BY 
        CASE 
          WHEN status != 'completed' AND due_date IS NOT NULL AND DATE(CONVERT_TZ(due_date, '+00:00', '+05:30')) < ? THEN 0
          WHEN status != 'completed' AND priority = 'high' THEN 1
          WHEN status != 'completed' AND priority = 'medium' THEN 2
          WHEN status != 'completed' THEN 3
          ELSE 4
        END ASC,
        due_date ASC,
        id ASC;
    `;
    params.push(targetDate);

    const [rows] = await pool.query(query, params);
    return rows;
  }

  /**
   * Fetch active habits and their completion log status for target date
   * 
   * @param {number} userId 
   * @param {string} targetDate - YYYY-MM-DD
   * @returns {Promise<Array<object>>}
   */
  async getHabits(userId, targetDate) {
    const query = `
      SELECT 
        h.id,
        h.user_id,
        h.title,
        h.frequency,
        h.target_days_per_week,
        h.icon,
        h.color_hex,
        hl.id as log_id,
        hl.status as log_status,
        hl.notes as log_notes,
        hl.created_at as logged_at
      FROM habits h
      LEFT JOIN habit_logs hl 
        ON h.id = hl.habit_id 
        AND hl.log_date = ?
      WHERE h.user_id = ?
        AND h.is_archived = 0
      ORDER BY h.id ASC;
    `;

    const [rows] = await pool.query(query, [targetDate, userId]);
    return rows;
  }

  /**
   * Fetch active reminders scheduled on target date in IST
   * 
   * @param {number} userId 
   * @param {string} targetDate - YYYY-MM-DD
   * @returns {Promise<Array<object>>}
   */
  async getReminders(userId, targetDate) {
    const query = `
      SELECT 
        id,
        user_id,
        title,
        message,
        reminder_type,
        reference_type,
        reference_id,
        scheduled_at,
        repeat_type,
        is_active,
        created_at
      FROM reminders
      WHERE user_id = ?
        AND DATE(CONVERT_TZ(scheduled_at, '+00:00', '+05:30')) = ?
        AND is_active = 1
      ORDER BY scheduled_at ASC, id ASC;
    `;

    const [rows] = await pool.query(query, [userId, targetDate]);
    return rows;
  }

  /**
   * Fetch study sessions tracked on target date in IST
   * 
   * @param {number} userId 
   * @param {string} targetDate - YYYY-MM-DD
   * @returns {Promise<Array<object>>}
   */
  async getStudySessions(userId, targetDate) {
    const query = `
      SELECT 
        ss.id,
        ss.user_id,
        ss.subject_id,
        COALESCE(s.name, 'General Study') as subject_name,
        s.color_hex as subject_color,
        ss.session_type,
        ss.start_time,
        ss.end_time,
        ss.duration_minutes,
        ss.status,
        ss.notes
      FROM study_sessions ss
      LEFT JOIN subjects s ON ss.subject_id = s.id
      WHERE ss.user_id = ?
        AND DATE(CONVERT_TZ(ss.start_time, '+00:00', '+05:30')) = ?
      ORDER BY ss.start_time ASC;
    `;

    const [rows] = await pool.query(query, [userId, targetDate]);
    return rows;
  }

  /**
   * Fetch coding logs logged on target date
   * 
   * @param {number} userId 
   * @param {string} targetDate - YYYY-MM-DD
   * @returns {Promise<Array<object>>}
   */
  async getCodingLogs(userId, targetDate) {
    const query = `
      SELECT 
        id,
        user_id,
        platform,
        topic_tag,
        problems_solved,
        easy_count,
        medium_count,
        hard_count,
        time_spent_minutes,
        log_date,
        notes
      FROM coding_logs
      WHERE user_id = ?
        AND log_date = ?
      ORDER BY id ASC;
    `;

    const [rows] = await pool.query(query, [userId, targetDate]);
    return rows;
  }

  /**
   * Fetch workouts performed on target date in IST
   * 
   * @param {number} userId 
   * @param {string} targetDate - YYYY-MM-DD
   * @returns {Promise<Array<object>>}
   */
  async getWorkouts(userId, targetDate) {
    const query = `
      SELECT 
        id,
        user_id,
        title,
        workout_type,
        duration_minutes,
        calories_burned,
        performed_at
      FROM workouts
      WHERE user_id = ?
        AND DATE(CONVERT_TZ(performed_at, '+00:00', '+05:30')) = ?
      ORDER BY performed_at ASC;
    `;

    const [rows] = await pool.query(query, [userId, targetDate]);
    return rows;
  }

  /**
   * Fetch available workout templates
   * 
   * @param {number} userId 
   * @returns {Promise<Array<object>>}
   */
  async getWorkoutTemplates(userId) {
    const query = `
      SELECT id, user_id, title, description, workout_type
      FROM workout_templates
      WHERE user_id = ?
      ORDER BY id ASC
      LIMIT 3;
    `;

    const [rows] = await pool.query(query, [userId]);
    return rows;
  }

  /**
   * Fetch active goals or goals ending on target date
   * 
   * @param {number} userId 
   * @param {string} targetDate - YYYY-MM-DD
   * @returns {Promise<Array<object>>}
   */
  async getGoals(userId, targetDate) {
    const query = `
      SELECT 
        id, 
        user_id, 
        title, 
        category, 
        metric_source, 
        filter_entity_id,
        initial_value,
        target_value, 
        cached_current_value, 
        unit, 
        DATE_FORMAT(start_date, '%Y-%m-%d') as start_date, 
        DATE_FORMAT(end_date, '%Y-%m-%d') as end_date, 
        status
      FROM goals
      WHERE user_id = ?
        AND (
          end_date = ?
          OR (status IN ('active', 'in_progress') AND start_date <= ? AND end_date >= ?)
        )
      ORDER BY end_date ASC;
    `;

    const [rows] = await pool.query(query, [userId, targetDate, targetDate, targetDate]);
    return rows;
  }
}

module.exports = new PlannerRepository();
