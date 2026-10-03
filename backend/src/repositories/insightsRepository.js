const pool = require('../config/database');

class InsightsRepository {
  /**
   * Fetch aggregated metrics for a specific date range.
   * Dates should be provided in YYYY-MM-DD format (IST).
   */
  async getMetrics(userId, startDate, endDate) {
    const tz = "'+00:00', '+05:30'"; // UTC to IST

    // 1. Learning (study_sessions)
    const [learningRows] = await pool.query(`
      SELECT 
        COUNT(id) as session_count,
        COALESCE(SUM(duration_minutes), 0) as total_minutes,
        COUNT(DISTINCT DATE(CONVERT_TZ(start_time, '+00:00', '+05:30'))) as active_days
      FROM study_sessions
      WHERE user_id = ? 
        AND DATE(CONVERT_TZ(start_time, '+00:00', '+05:30')) BETWEEN ? AND ?
        AND status = 'completed'
    `, [userId, startDate, endDate]);

    // 2. Coding (coding_logs)
    const [codingRows] = await pool.query(`
      SELECT 
        COUNT(id) as log_count,
        COALESCE(SUM(time_spent_minutes), 0) as total_minutes,
        COUNT(DISTINCT log_date) as active_days
      FROM coding_logs
      WHERE user_id = ? 
        AND log_date BETWEEN ? AND ?
    `, [userId, startDate, endDate]);

    // 3. Tasks (tasks)
    const [taskRows] = await pool.query(`
      SELECT 
        COUNT(id) as created_count,
        SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed_count
      FROM tasks
      WHERE user_id = ? 
        AND DATE(CONVERT_TZ(created_at, '+00:00', '+05:30')) BETWEEN ? AND ?
    `, [userId, startDate, endDate]);

    const [taskCompletedRows] = await pool.query(`
      SELECT COUNT(id) as completed_in_period
      FROM tasks
      WHERE user_id = ? 
        AND status = 'completed'
        AND completed_at IS NOT NULL
        AND DATE(CONVERT_TZ(completed_at, '+00:00', '+05:30')) BETWEEN ? AND ?
    `, [userId, startDate, endDate]);

    // 4. Habits (habit_logs)
    const [habitRows] = await pool.query(`
      SELECT 
        COUNT(id) as log_count,
        COUNT(DISTINCT log_date) as active_days,
        SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed_count
      FROM habit_logs
      WHERE user_id = ? 
        AND log_date BETWEEN ? AND ?
    `, [userId, startDate, endDate]);

    // 5. Goals
    const [goalRows] = await pool.query(`
      SELECT COUNT(id) as active_count
      FROM goals
      WHERE user_id = ? 
        AND status = 'in_progress'
    `, [userId]);

    // 6. Fitness (workouts)
    const [fitnessRows] = await pool.query(`
      SELECT 
        COUNT(id) as workout_count,
        COUNT(DISTINCT DATE(CONVERT_TZ(performed_at, '+00:00', '+05:30'))) as active_days,
        COALESCE(SUM(calories_burned), 0) as total_calories_burned
      FROM workouts
      WHERE user_id = ? 
        AND DATE(CONVERT_TZ(performed_at, '+00:00', '+05:30')) BETWEEN ? AND ?
    `, [userId, startDate, endDate]);
    
    // 7. Active Days across everything (using timeline or combining days)
    // We can use activity_timeline
    const [activeDayRows] = await pool.query(`
      SELECT COUNT(DISTINCT DATE(CONVERT_TZ(timestamp, '+00:00', '+05:30'))) as active_days
      FROM activity_timeline
      WHERE user_id = ?
        AND DATE(CONVERT_TZ(timestamp, '+00:00', '+05:30')) BETWEEN ? AND ?
    `, [userId, startDate, endDate]);

    return {
      learning: {
        sessionCount: Number(learningRows[0].session_count),
        totalMinutes: Number(learningRows[0].total_minutes),
        activeDays: Number(learningRows[0].active_days)
      },
      coding: {
        logCount: Number(codingRows[0].log_count),
        totalMinutes: Number(codingRows[0].total_minutes),
        activeDays: Number(codingRows[0].active_days)
      },
      tasks: {
        createdCount: Number(taskRows[0].created_count),
        completedCount: Number(taskCompletedRows[0].completed_in_period)
      },
      habits: {
        logCount: Number(habitRows[0].log_count),
        completedCount: Number(habitRows[0].completed_count),
        activeDays: Number(habitRows[0].active_days)
      },
      goals: {
        activeCount: Number(goalRows[0].active_count)
      },
      fitness: {
        workoutCount: Number(fitnessRows[0].workout_count),
        activeDays: Number(fitnessRows[0].active_days)
      },
      general: {
        activeDays: Number(activeDayRows[0].active_days)
      }
    };
  }
  
  /**
   * Fetch active goals details
   */
  async getActiveGoals(userId) {
    const [rows] = await pool.query(`
      SELECT id, title, target_value, cached_current_value as current_value, end_date as target_date
      FROM goals
      WHERE user_id = ? AND status = 'in_progress'
      ORDER BY end_date ASC
    `, [userId]);
    return rows;
  }
  
  /**
   * Fetch daily activity breakdown for patterns
   */
  async getActivityTimelinePatterns(userId, startDate, endDate) {
    const [rows] = await pool.query(`
      SELECT 
        activity_type, 
        DATE(CONVERT_TZ(timestamp, '+00:00', '+05:30')) as act_date,
        DAYOFWEEK(CONVERT_TZ(timestamp, '+00:00', '+05:30')) as weekday
      FROM activity_timeline
      WHERE user_id = ?
        AND DATE(CONVERT_TZ(timestamp, '+00:00', '+05:30')) BETWEEN ? AND ?
    `, [userId, startDate, endDate]);
    return rows;
  }
}

module.exports = new InsightsRepository();
