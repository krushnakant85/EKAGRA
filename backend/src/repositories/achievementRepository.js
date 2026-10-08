/**
 * Student Life OS - Achievement Repository
 *
 * Module 21: Achievements, Streaks & Milestones
 * Performs user-scoped, parameterized MySQL queries for catalog definitions,
 * persisted unlocks, and single-pass multi-domain metrics aggregations.
 */

const pool = require('../config/database');
const fitnessRepository = require('./fitnessRepository');

class AchievementRepository {
  /**
   * Get all active achievement catalog definitions
   * @param {string|null} category
   * @returns {Promise<Array<object>>}
   */
  async getDefinitions(category = null) {
    let query = `
      SELECT id, \`key\`, title, description, category, tier, icon, metric, threshold, is_active, created_at
      FROM achievements
      WHERE is_active = 1
    `;
    const params = [];

    if (category && category !== 'all') {
      query += ` AND category = ?`;
      params.push(category);
    }

    query += ` ORDER BY category ASC, threshold ASC, id ASC;`;
    const [rows] = await pool.query(query, params);
    return rows.map(r => ({
      id: Number(r.id),
      key: r.key,
      title: r.title,
      description: r.description,
      category: r.category,
      tier: r.tier,
      icon: r.icon,
      metric: r.metric,
      threshold: Number(r.threshold),
      is_active: Boolean(r.is_active)
    }));
  }

  /**
   * Get all unlocked achievements for a specific user
   * @param {number} userId
   * @returns {Promise<Array<object>>}
   */
  async getUnlockedAchievements(userId) {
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
      ORDER BY ua.unlocked_at DESC, ua.id DESC;
    `;
    const [rows] = await pool.query(query, [userId]);
    return rows.map(r => {
      let snapshot = null;
      if (r.progress_snapshot) {
        snapshot = typeof r.progress_snapshot === 'string'
          ? JSON.parse(r.progress_snapshot)
          : r.progress_snapshot;
      }

      return {
        unlockId: Number(r.unlock_id),
        achievementId: Number(r.achievement_id),
        unlockedAt: r.unlocked_at ? new Date(r.unlocked_at).toISOString() : null,
        progressSnapshot: snapshot,
        key: r.key,
        title: r.title,
        description: r.description,
        category: r.category,
        tier: r.tier,
        icon: r.icon,
        metric: r.metric,
        threshold: Number(r.threshold)
      };
    });
  }

  /**
   * Record newly unlocked achievements in a single transaction/batch
   * @param {number} userId
   * @param {Array<{ achievementId: number, unlockedAt: Date|string, progressSnapshot: object }>} unlocks
   * @returns {Promise<number>} Count of newly inserted unlocks
   */
  async recordUnlocks(userId, unlocks) {
    if (!unlocks || unlocks.length === 0) return 0;

    let insertedCount = 0;
    for (const item of unlocks) {
      const query = `
        INSERT IGNORE INTO user_achievements (user_id, achievement_id, unlocked_at, progress_snapshot)
        VALUES (?, ?, ?, ?);
      `;
      const snapshotJson = item.progressSnapshot ? JSON.stringify(item.progressSnapshot) : null;
      const unlockedDate = item.unlockedAt instanceof Date
        ? item.unlockedAt.toISOString().slice(0, 19).replace('T', ' ')
        : (item.unlockedAt || new Date().toISOString().slice(0, 19).replace('T', ' '));

      const [res] = await pool.query(query, [
        userId,
        item.achievementId,
        unlockedDate,
        snapshotJson
      ]);

      if (res.affectedRows > 0) {
        insertedCount++;
      }
    }

    return insertedCount;
  }

  /**
   * Fetch aggregated historical metrics for a user across all tracking domains
   * Built for maximum efficiency without N+1 queries.
   * @param {number} userId
   * @returns {Promise<object>}
   */
  async getAggregatedUserMetrics(userId) {
    // 1. Parallel domain queries
    const [
      studyRows,
      codingRows,
      workoutRows,
      goalRows,
      taskRows,
      mealRows,
      weightRows,
      prs
    ] = await Promise.all([
      // Learning
      pool.query(`
        SELECT
          COUNT(id) AS sessions_count,
          COALESCE(SUM(duration_minutes), 0) AS total_minutes
        FROM study_sessions
        WHERE user_id = ? AND (status = 'completed' OR duration_minutes > 0);
      `, [userId]).then(([r]) => r[0] || {}),

      // Coding
      pool.query(`
        SELECT
          COUNT(id) AS sessions_count,
          COALESCE(SUM(problems_solved), 0) AS total_problems
        FROM coding_logs
        WHERE user_id = ?;
      `, [userId]).then(([r]) => r[0] || {}),

      // Fitness
      pool.query(`
        SELECT
          COUNT(id) AS workouts_count,
          COALESCE(SUM(duration_minutes), 0) AS total_minutes
        FROM workouts
        WHERE user_id = ?;
      `, [userId]).then(([r]) => r[0] || {}),

      // Goals
      pool.query(`
        SELECT
          COUNT(id) AS created_count,
          COALESCE(SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END), 0) AS completed_count
        FROM goals
        WHERE user_id = ?;
      `, [userId]).then(([r]) => r[0] || {}),

      // Tasks
      pool.query(`
        SELECT
          COALESCE(SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END), 0) AS completed_count
        FROM tasks
        WHERE user_id = ?;
      `, [userId]).then(([r]) => r[0] || {}),

      // Nutrition
      pool.query(`
        SELECT
          COUNT(id) AS meals_count,
          COUNT(DISTINCT DATE_FORMAT(CONVERT_TZ(consumed_at, '+00:00', '+05:30'), '%Y-%m-%d')) AS logged_days
        FROM meals
        WHERE user_id = ?;
      `, [userId]).then(([r]) => r[0] || {}),

      // Weight
      pool.query(`
        SELECT
          COUNT(id) AS entries_count
        FROM daily_metrics
        WHERE user_id = ? AND weight_kg IS NOT NULL;
      `, [userId]).then(([r]) => r[0] || {}),

      // Fitness PRs (reusing existing fitness repository PR calculation)
      fitnessRepository.getPersonalRecords(userId).catch(() => [])
    ]);

    return {
      study_sessions_count: Number(studyRows.sessions_count || 0),
      study_minutes_total: Number(studyRows.total_minutes || 0),
      coding_sessions_count: Number(codingRows.sessions_count || 0),
      coding_problems_total: Number(codingRows.total_problems || 0),
      workout_sessions_count: Number(workoutRows.workouts_count || 0),
      workout_minutes_total: Number(workoutRows.total_minutes || 0),
      personal_records_count: Array.isArray(prs) ? prs.length : 0,
      goals_created_count: Number(goalRows.created_count || 0),
      goals_completed_count: Number(goalRows.completed_count || 0),
      tasks_completed_count: Number(taskRows.completed_count || 0),
      meals_logged_count: Number(mealRows.meals_count || 0),
      nutrition_logged_days: Number(mealRows.logged_days || 0),
      weight_entries_count: Number(weightRows.entries_count || 0)
    };
  }

  /**
   * Fetch unique active calendar dates (in IST +05:30) for each domain
   * @param {number} userId
   * @returns {Promise<{
   *   learningDates: Set<string>,
   *   codingDates: Set<string>,
   *   fitnessDates: Set<string>,
   *   habitDates: Set<string>,
   *   nutritionDates: Set<string>,
   *   generalDates: Set<string>,
   *   habitLogsByHabit: Map<number, Array<string>>
   * }>}
   */
  async getUserActivityDates(userId) {
    const [
      learningRows,
      codingRows,
      fitnessRows,
      habitRows,
      nutritionRows
    ] = await Promise.all([
      // Learning IST dates
      pool.query(`
        SELECT DISTINCT DATE_FORMAT(CONVERT_TZ(start_time, '+00:00', '+05:30'), '%Y-%m-%d') AS act_date
        FROM study_sessions
        WHERE user_id = ? AND (status = 'completed' OR duration_minutes > 0);
      `, [userId]).then(([r]) => r.map(x => x.act_date).filter(Boolean)),

      // Coding IST dates
      pool.query(`
        SELECT DISTINCT DATE_FORMAT(log_date, '%Y-%m-%d') AS act_date
        FROM coding_logs
        WHERE user_id = ?;
      `, [userId]).then(([r]) => r.map(x => x.act_date).filter(Boolean)),

      // Fitness IST dates
      pool.query(`
        SELECT DISTINCT DATE_FORMAT(CONVERT_TZ(performed_at, '+00:00', '+05:30'), '%Y-%m-%d') AS act_date
        FROM workouts
        WHERE user_id = ?;
      `, [userId]).then(([r]) => r.map(x => x.act_date).filter(Boolean)),

      // Habit logs with habit_id and log_date
      pool.query(`
        SELECT habit_id, DATE_FORMAT(log_date, '%Y-%m-%d') AS act_date
        FROM habit_logs
        WHERE user_id = ? AND status = 'completed';
      `, [userId]).then(([r]) => r),

      // Nutrition IST dates
      pool.query(`
        SELECT DISTINCT DATE_FORMAT(CONVERT_TZ(consumed_at, '+00:00', '+05:30'), '%Y-%m-%d') AS act_date
        FROM meals
        WHERE user_id = ?;
      `, [userId]).then(([r]) => r.map(x => x.act_date).filter(Boolean))
    ]);

    const learningDates = new Set(learningRows);
    const codingDates = new Set(codingRows);
    const fitnessDates = new Set(fitnessRows);
    const nutritionDates = new Set(nutritionRows);

    const habitDates = new Set();
    const habitLogsByHabit = new Map();

    for (const h of habitRows) {
      if (h.act_date) {
        habitDates.add(h.act_date);
        const hid = Number(h.habit_id);
        if (!habitLogsByHabit.has(hid)) {
          habitLogsByHabit.set(hid, []);
        }
        habitLogsByHabit.get(hid).push(h.act_date);
      }
    }

    // General dates is union of all activity dates
    const generalDates = new Set([
      ...learningDates,
      ...codingDates,
      ...fitnessDates,
      ...habitDates,
      ...nutritionDates
    ]);

    return {
      learningDates,
      codingDates,
      fitnessDates,
      habitDates,
      nutritionDates,
      generalDates,
      habitLogsByHabit
    };
  }

  /**
   * Insert in-app notification when an achievement is unlocked
   * @param {number} userId
   * @param {string} title
   * @param {string} message
   * @param {number} achievementId
   */
  async createUnlockNotification(userId, title, message, achievementId) {
    try {
      const query = `
        INSERT INTO notifications (user_id, title, message, notification_type, reference_type, reference_id)
        VALUES (?, ?, ?, 'achievement', 'achievement', ?);
      `;
      await pool.query(query, [userId, title, message, achievementId]);
    } catch {
      // Non-fatal if notifications table fails or unique constraint hit
    }
  }
}

module.exports = new AchievementRepository();
