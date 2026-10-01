const pool = require('../config/database');

/**
 * Fetch all today's activity metrics for the authenticated user using parameterized SQL
 * @param {number} userId - Authenticated user ID
 * @param {string} targetDate - Date in YYYY-MM-DD format
 * @returns {Promise<object>} - Aggregated dashboard metrics
 */
const getDashboardSummaryData = async (userId, targetDate) => {
  // 1. Fetch user basic info
  const userQuery = `
    SELECT id, full_name, email, target_calories_daily 
    FROM users 
    WHERE id = ? 
    LIMIT 1;
  `;

  // 2. Study sessions duration today (only where end_time is not NULL)
  // Stored timestamps are UTC DATETIME values. Convert to application timezone (+05:30)
  // so that calendar day boundaries match the user's intended local calendar date.
  const studyQuery = `
    SELECT COALESCE(SUM(duration_minutes), 0) AS total_study_minutes
    FROM study_sessions
    WHERE user_id = ? 
      AND DATE(CONVERT_TZ(start_time, '+00:00', '+05:30')) = ?
      AND end_time IS NOT NULL
      AND (status IS NULL OR status = 'completed');
  `;

  // 3. Coding logs: time spent and problems solved today
  const codingQuery = `
    SELECT 
      COALESCE(SUM(time_spent_minutes), 0) AS total_coding_minutes,
      COALESCE(SUM(problems_solved), 0) AS total_coding_problems
    FROM coding_logs
    WHERE user_id = ? AND log_date = ?;
  `;

  // 4. Completed tasks today
  const tasksQuery = `
    SELECT COUNT(*) AS completed_tasks
    FROM tasks
    WHERE user_id = ? 
      AND status = 'completed' 
      AND DATE(completed_at) = ?;
  `;

  // 5. Completed habit logs today
  const habitsQuery = `
    SELECT COUNT(*) AS completed_habits
    FROM habit_logs
    WHERE user_id = ? 
      AND status = 'completed' 
      AND log_date = ?;
  `;

  // 6. Workouts performed today
  const workoutsQuery = `
    SELECT COUNT(*) AS total_workouts
    FROM workouts
    WHERE user_id = ? 
      AND DATE(performed_at) = ?;
  `;

  // 7. Steps from daily metrics today
  const stepsQuery = `
    SELECT COALESCE(step_count, 0) AS steps
    FROM daily_metrics
    WHERE user_id = ? AND metric_date = ?
    LIMIT 1;
  `;

  // 8. Calories consumed from meals today
  const mealsQuery = `
    SELECT COALESCE(SUM(total_calories), 0) AS total_calories
    FROM meals
    WHERE user_id = ? AND DATE(consumed_at) = ?;
  `;

  // 9. Current weight from latest daily metrics
  const weightQuery = `
    SELECT weight_kg
    FROM daily_metrics
    WHERE user_id = ? AND weight_kg IS NOT NULL
    ORDER BY metric_date DESC, id DESC
    LIMIT 1;
  `;

  // Execute queries concurrently using connection pool
  const [
    [userRows],
    [studyRows],
    [codingRows],
    [taskRows],
    [habitRows],
    [workoutRows],
    [stepRows],
    [mealRows],
    [weightRows]
  ] = await Promise.all([
    pool.query(userQuery, [userId]),
    pool.query(studyQuery, [userId, targetDate]),
    pool.query(codingQuery, [userId, targetDate]),
    pool.query(tasksQuery, [userId, targetDate]),
    pool.query(habitsQuery, [userId, targetDate]),
    pool.query(workoutsQuery, [userId, targetDate]),
    pool.query(stepsQuery, [userId, targetDate]),
    pool.query(mealsQuery, [userId, targetDate]),
    pool.query(weightQuery, [userId])
  ]);

  return {
    user: userRows.length > 0 ? userRows[0] : null,
    studyMinutes: Number(studyRows[0]?.total_study_minutes || 0),
    codingMinutes: Number(codingRows[0]?.total_coding_minutes || 0),
    codingProblems: Number(codingRows[0]?.total_coding_problems || 0),
    completedTasks: Number(taskRows[0]?.completed_tasks || 0),
    completedHabits: Number(habitRows[0]?.completed_habits || 0),
    workouts: Number(workoutRows[0]?.total_workouts || 0),
    steps: Number(stepRows[0]?.steps || 0),
    caloriesConsumed: Number(mealRows[0]?.total_calories || 0),
    currentWeight: weightRows.length > 0 && weightRows[0].weight_kg !== null ? Number(weightRows[0].weight_kg) : null
  };
};

module.exports = {
  getDashboardSummaryData
};
