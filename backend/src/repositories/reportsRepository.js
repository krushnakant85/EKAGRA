/**
 * Student Life OS - Progress Reports Repository
 * Module 25: Progress Reports & Period Comparisons
 *
 * Parameterized MySQL queries for reporting periods, goals completed in period,
 * achievements unlocked in period, and multi-domain aggregations.
 */

const pool = require('../config/database');

class ReportsRepository {
  /**
   * Get achievements unlocked by a user within a calendar date range (IST)
   * @param {number} userId
   * @param {string} startDate YYYY-MM-DD
   * @param {string} endDate YYYY-MM-DD
   * @returns {Promise<Array<object>>}
   */
  async getAchievementsUnlockedInPeriod(userId, startDate, endDate) {
    const query = `
      SELECT
        ua.id AS unlock_id,
        ua.achievement_id,
        ua.unlocked_at,
        ua.progress_snapshot,
        a.\`key\`,
        a.title,
        a.description,
        a.category,
        a.tier,
        a.icon,
        a.metric,
        a.threshold
      FROM user_achievements ua
      JOIN achievements a ON ua.achievement_id = a.id
      WHERE ua.user_id = ?
        AND DATE(CONVERT_TZ(ua.unlocked_at, '+00:00', '+05:30')) BETWEEN ? AND ?
      ORDER BY ua.unlocked_at DESC, ua.id DESC;
    `;
    const [rows] = await pool.query(query, [userId, startDate, endDate]);
    return rows.map(r => ({
      unlockId: Number(r.unlock_id),
      achievementId: Number(r.achievement_id),
      unlockedAt: r.unlocked_at ? new Date(r.unlocked_at).toISOString() : null,
      key: r.key,
      title: r.title,
      description: r.description,
      category: r.category,
      tier: r.tier,
      icon: r.icon,
      metric: r.metric,
      threshold: Number(r.threshold)
    }));
  }

  /**
   * Get total all-time achievements unlocked by user
   * @param {number} userId
   * @returns {Promise<number>}
   */
  async getTotalAchievementsCount(userId) {
    const query = `
      SELECT COUNT(*) AS total
      FROM user_achievements
      WHERE user_id = ?;
    `;
    const [rows] = await pool.query(query, [userId]);
    return Number(rows[0]?.total || 0);
  }

  /**
   * Get goals completed by user within a calendar date range (IST)
   * @param {number} userId
   * @param {string} startDate YYYY-MM-DD
   * @param {string} endDate YYYY-MM-DD
   * @returns {Promise<Array<object>>}
   */
  async getGoalsCompletedInPeriod(userId, startDate, endDate) {
    const query = `
      SELECT
        id, user_id, title, category, tracking_type, metric_source,
        target_value, initial_value, cached_current_value,
        unit, start_date, end_date, status, created_at, updated_at
      FROM goals
      WHERE user_id = ?
        AND status = 'completed'
        AND (
          DATE(CONVERT_TZ(updated_at, '+00:00', '+05:30')) BETWEEN ? AND ?
          OR (end_date BETWEEN ? AND ?)
        )
      ORDER BY updated_at DESC, id DESC;
    `;
    const [rows] = await pool.query(query, [userId, startDate, endDate, startDate, endDate]);
    return rows.map(r => ({
      id: Number(r.id),
      title: r.title,
      category: r.category,
      metricSource: r.metric_source,
      targetValue: Number(r.target_value),
      unit: r.unit,
      startDate: r.start_date ? String(r.start_date).slice(0, 10) : null,
      endDate: r.end_date ? String(r.end_date).slice(0, 10) : null,
      status: r.status,
      completedAt: r.updated_at ? new Date(r.updated_at).toISOString() : null
    }));
  }

  /**
   * Get distinct coding practice days within period
   * @param {number} userId
   * @param {string} startDate YYYY-MM-DD
   * @param {string} endDate YYYY-MM-DD
   * @returns {Promise<number>}
   */
  async getCodingPracticeDays(userId, startDate, endDate) {
    const query = `
      SELECT COUNT(DISTINCT log_date) AS practice_days
      FROM coding_logs
      WHERE user_id = ?
        AND log_date BETWEEN ? AND ?
        AND (time_spent_minutes > 0 OR problems_solved > 0);
    `;
    const [rows] = await pool.query(query, [userId, startDate, endDate]);
    return Number(rows[0]?.practice_days || 0);
  }

  /**
   * Get user habits count and completion count in date range
   * @param {number} userId
   * @param {string} startDate
   * @param {string} endDate
   * @returns {Promise<object>}
   */
  async getHabitPeriodDetails(userId, startDate, endDate) {
    const activeHabitsQuery = `
      SELECT COUNT(*) AS active_count
      FROM habits
      WHERE user_id = ? AND is_archived = 0;
    `;
    const logsQuery = `
      SELECT
        COUNT(*) AS total_logs,
        COUNT(DISTINCT log_date) AS distinct_logged_days
      FROM habit_logs hl
      JOIN habits h ON hl.habit_id = h.id
      WHERE h.user_id = ?
        AND hl.status = 'completed'
        AND hl.log_date BETWEEN ? AND ?;
    `;
    const [[activeRows], [logRows]] = await Promise.all([
      pool.query(activeHabitsQuery, [userId]),
      pool.query(logsQuery, [userId, startDate, endDate])
    ]);

    return {
      activeHabits: Number(activeRows[0]?.active_count || 0),
      completedLogs: Number(logRows[0]?.total_logs || 0),
      distinctLoggedDays: Number(logRows[0]?.distinct_logged_days || 0)
    };
  }
}

module.exports = new ReportsRepository();
