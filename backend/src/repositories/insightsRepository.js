const pool = require('../config/database');

class InsightsRepository {
  /**
   * Fetch aggregated summary metrics for backward compatibility.
   * Dates provided in YYYY-MM-DD format (IST).
   */
  async getMetrics(userId, startDate, endDate) {
    // 1. Learning (study_sessions)
    const [learningRows] = await pool.query(`
      SELECT
        COUNT(id) as session_count,
        COALESCE(SUM(duration_minutes), 0) as total_minutes,
        COUNT(DISTINCT DATE(CONVERT_TZ(start_time, '+00:00', '+05:30'))) as active_days
      FROM study_sessions
      WHERE user_id = ?
        AND DATE(CONVERT_TZ(start_time, '+00:00', '+05:30')) BETWEEN ? AND ?
        AND end_time IS NOT NULL
        AND (status IS NULL OR status = 'completed')
    `, [userId, startDate, endDate]);

    // 2. Coding (coding_logs)
    const [codingRows] = await pool.query(`
      SELECT
        COUNT(id) as log_count,
        COALESCE(SUM(time_spent_minutes), 0) as total_minutes,
        COALESCE(SUM(problems_solved), 0) as problems_solved,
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
        AND (status = 'active' OR status = 'in_progress')
    `, [userId]);

    // 6. Fitness (workouts)
    const [fitnessRows] = await pool.query(`
      SELECT
        COUNT(id) as workout_count,
        COUNT(DISTINCT DATE(CONVERT_TZ(performed_at, '+00:00', '+05:30'))) as active_days,
        COALESCE(SUM(duration_minutes), 0) as total_duration_minutes,
        COALESCE(SUM(calories_burned), 0) as total_calories_burned
      FROM workouts
      WHERE user_id = ?
        AND DATE(CONVERT_TZ(performed_at, '+00:00', '+05:30')) BETWEEN ? AND ?
    `, [userId, startDate, endDate]);

    // 7. General active days (via activity_timeline)
    const [activeDayRows] = await pool.query(`
      SELECT COUNT(DISTINCT DATE(CONVERT_TZ(timestamp, '+00:00', '+05:30'))) as active_days
      FROM activity_timeline
      WHERE user_id = ?
        AND DATE(CONVERT_TZ(timestamp, '+00:00', '+05:30')) BETWEEN ? AND ?
    `, [userId, startDate, endDate]);

    return {
      learning: {
        sessionCount: Number(learningRows[0]?.session_count || 0),
        totalMinutes: Number(learningRows[0]?.total_minutes || 0),
        activeDays: Number(learningRows[0]?.active_days || 0)
      },
      coding: {
        logCount: Number(codingRows[0]?.log_count || 0),
        totalMinutes: Number(codingRows[0]?.total_minutes || 0),
        problemsSolved: Number(codingRows[0]?.problems_solved || 0),
        activeDays: Number(codingRows[0]?.active_days || 0)
      },
      tasks: {
        createdCount: Number(taskRows[0]?.created_count || 0),
        completedCount: Number(taskCompletedRows[0]?.completed_in_period || 0)
      },
      habits: {
        logCount: Number(habitRows[0]?.log_count || 0),
        completedCount: Number(habitRows[0]?.completed_count || 0),
        activeDays: Number(habitRows[0]?.active_days || 0)
      },
      goals: {
        activeCount: Number(goalRows[0]?.active_count || 0)
      },
      fitness: {
        workoutCount: Number(fitnessRows[0]?.workout_count || 0),
        activeDays: Number(fitnessRows[0]?.active_days || 0),
        totalDurationMinutes: Number(fitnessRows[0]?.total_duration_minutes || 0)
      },
      general: {
        activeDays: Number(activeDayRows[0]?.active_days || 0)
      }
    };
  }

  /**
   * Fetch comprehensive learning domain details.
   */
  async getLearningDetails(userId, startDate, endDate) {
    const [summaryRows] = await pool.query(`
      SELECT
        COUNT(id) as session_count,
        COALESCE(SUM(duration_minutes), 0) as total_minutes,
        COUNT(DISTINCT DATE(CONVERT_TZ(start_time, '+00:00', '+05:30'))) as active_days,
        COALESCE(AVG(duration_minutes), 0) as avg_session_minutes
      FROM study_sessions
      WHERE user_id = ?
        AND DATE(CONVERT_TZ(start_time, '+00:00', '+05:30')) BETWEEN ? AND ?
        AND end_time IS NOT NULL
        AND (status IS NULL OR status = 'completed')
    `, [userId, startDate, endDate]);

    const [subjectRows] = await pool.query(`
      SELECT
        s.id as subject_id,
        COALESCE(s.name, 'General Study') as subject_name,
        COALESCE(SUM(ss.duration_minutes), 0) as minutes,
        COUNT(ss.id) as sessions
      FROM study_sessions ss
      LEFT JOIN subjects s ON ss.subject_id = s.id
      WHERE ss.user_id = ?
        AND DATE(CONVERT_TZ(ss.start_time, '+00:00', '+05:30')) BETWEEN ? AND ?
        AND ss.end_time IS NOT NULL
        AND (ss.status IS NULL OR ss.status = 'completed')
      GROUP BY s.id, s.name
      ORDER BY minutes DESC
    `, [userId, startDate, endDate]);

    const totalMinutes = Number(summaryRows[0]?.total_minutes || 0);

    const subjects = subjectRows.map(r => ({
      id: r.subject_id,
      name: r.subject_name,
      minutes: Number(r.minutes || 0),
      sessions: Number(r.sessions || 0),
      percentage: totalMinutes > 0 ? Math.round((Number(r.minutes || 0) / totalMinutes) * 100) : 0
    }));

    return {
      sessionCount: Number(summaryRows[0]?.session_count || 0),
      totalMinutes,
      totalHours: Math.round((totalMinutes / 60) * 10) / 10,
      activeDays: Number(summaryRows[0]?.active_days || 0),
      avgSessionMinutes: Math.round(Number(summaryRows[0]?.avg_session_minutes || 0)),
      subjects,
      mostStudiedSubject: subjects.length > 0 ? subjects[0] : null,
      leastStudiedSubject: subjects.length > 1 ? subjects[subjects.length - 1] : null
    };
  }

  /**
   * Fetch comprehensive coding domain details.
   */
  async getCodingDetails(userId, startDate, endDate) {
    const [summaryRows] = await pool.query(`
      SELECT
        COUNT(id) as log_count,
        COALESCE(SUM(time_spent_minutes), 0) as total_minutes,
        COALESCE(SUM(problems_solved), 0) as problems_solved,
        COALESCE(SUM(easy_count), 0) as easy_problems,
        COALESCE(SUM(medium_count), 0) as medium_problems,
        COALESCE(SUM(hard_count), 0) as hard_problems,
        COUNT(DISTINCT log_date) as active_days
      FROM coding_logs
      WHERE user_id = ?
        AND log_date BETWEEN ? AND ?
    `, [userId, startDate, endDate]);

    const [platformRows] = await pool.query(`
      SELECT
        platform,
        COALESCE(SUM(problems_solved), 0) as problems,
        COALESCE(SUM(time_spent_minutes), 0) as minutes
      FROM coding_logs
      WHERE user_id = ?
        AND log_date BETWEEN ? AND ?
      GROUP BY platform
      ORDER BY problems DESC, minutes DESC
    `, [userId, startDate, endDate]);

    const totalMinutes = Number(summaryRows[0]?.total_minutes || 0);
    const problemsSolved = Number(summaryRows[0]?.problems_solved || 0);

    const platforms = platformRows.map(r => ({
      platform: r.platform,
      problems: Number(r.problems || 0),
      minutes: Number(r.minutes || 0),
      percentage: problemsSolved > 0 ? Math.round((Number(r.problems || 0) / problemsSolved) * 100) : 0
    }));

    return {
      logCount: Number(summaryRows[0]?.log_count || 0),
      totalMinutes,
      totalHours: Math.round((totalMinutes / 60) * 10) / 10,
      problemsSolved,
      easyProblems: Number(summaryRows[0]?.easy_problems || 0),
      mediumProblems: Number(summaryRows[0]?.medium_problems || 0),
      hardProblems: Number(summaryRows[0]?.hard_problems || 0),
      activeDays: Number(summaryRows[0]?.active_days || 0),
      platforms,
      primaryPlatform: platforms.length > 0 ? platforms[0] : null
    };
  }

  /**
   * Fetch comprehensive task and habit domain details.
   */
  async getTaskHabitDetails(userId, startDate, endDate, todayStr) {
    const [taskCreated] = await pool.query(`
      SELECT COUNT(id) as created_count
      FROM tasks
      WHERE user_id = ?
        AND DATE(CONVERT_TZ(created_at, '+00:00', '+05:30')) BETWEEN ? AND ?
    `, [userId, startDate, endDate]);

    const [taskCompleted] = await pool.query(`
      SELECT COUNT(id) as completed_count
      FROM tasks
      WHERE user_id = ?
        AND status = 'completed'
        AND completed_at IS NOT NULL
        AND DATE(CONVERT_TZ(completed_at, '+00:00', '+05:30')) BETWEEN ? AND ?
    `, [userId, startDate, endDate]);

    const [taskOverdue] = await pool.query(`
      SELECT COUNT(id) as overdue_count
      FROM tasks
      WHERE user_id = ?
        AND status != 'completed'
        AND due_date IS NOT NULL
        AND DATE(due_date) < ?
    `, [userId, todayStr]);

    const [habitRows] = await pool.query(`
      SELECT
        COUNT(id) as log_count,
        COUNT(DISTINCT log_date) as active_days,
        SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed_count
      FROM habit_logs
      WHERE user_id = ?
        AND log_date BETWEEN ? AND ?
    `, [userId, startDate, endDate]);

    const created = Number(taskCreated[0]?.created_count || 0);
    const completed = Number(taskCompleted[0]?.completed_count || 0);
    const overdue = Number(taskOverdue[0]?.overdue_count || 0);
    const divisor = Math.max(created, completed, 1);
    const completionRate = Math.min(100, Math.round((completed / divisor) * 100));

    return {
      tasksCreated: created,
      tasksCompleted: completed,
      tasksOverdue: overdue,
      taskCompletionRate: completionRate,
      habitLogs: Number(habitRows[0]?.log_count || 0),
      habitsCompleted: Number(habitRows[0]?.completed_count || 0),
      habitActiveDays: Number(habitRows[0]?.active_days || 0)
    };
  }

  /**
   * Fetch all active goals for live progress calculation.
   */
  async getActiveGoals(userId) {
    const [rows] = await pool.query(`
      SELECT
        id,
        title,
        category,
        metric_source,
        filter_entity_id,
        initial_value,
        target_value,
        cached_current_value,
        start_date,
        end_date,
        status
      FROM goals
      WHERE user_id = ? AND (status = 'active' OR status = 'in_progress')
      ORDER BY end_date ASC
    `, [userId]);
    return rows;
  }

  /**
   * Fetch fitness workouts, volume, sets, and muscle distribution.
   */
  async getFitnessDetails(userId, startDate, endDate) {
    const [workoutRows] = await pool.query(`
      SELECT
        COUNT(id) as workout_count,
        COALESCE(SUM(duration_minutes), 0) as total_duration_minutes,
        COUNT(DISTINCT DATE(CONVERT_TZ(performed_at, '+00:00', '+05:30'))) as active_days
      FROM workouts
      WHERE user_id = ?
        AND DATE(CONVERT_TZ(performed_at, '+00:00', '+05:30')) BETWEEN ? AND ?
    `, [userId, startDate, endDate]);

    const [setVolumeRows] = await pool.query(`
      SELECT
        COUNT(we.id) as total_sets,
        COALESCE(SUM(we.reps * we.weight_kg), 0) as total_volume_kg,
        COALESCE(SUM(we.reps), 0) as total_reps
      FROM workout_exercises we
      JOIN workouts w ON we.workout_id = w.id
      WHERE w.user_id = ?
        AND DATE(CONVERT_TZ(w.performed_at, '+00:00', '+05:30')) BETWEEN ? AND ?
    `, [userId, startDate, endDate]);

    // Muscle group distribution
    const [muscleRows] = await pool.query(`
      SELECT
        COALESCE(mg.name, 'Other') as muscle_name,
        COUNT(we.id) as sets
      FROM workout_exercises we
      JOIN workouts w ON we.workout_id = w.id
      JOIN exercises e ON we.exercise_id = e.id
      LEFT JOIN muscle_groups mg ON e.primary_muscle_group_id = mg.id
      WHERE w.user_id = ?
        AND DATE(CONVERT_TZ(w.performed_at, '+00:00', '+05:30')) BETWEEN ? AND ?
      GROUP BY mg.id, mg.name
      ORDER BY sets DESC
    `, [userId, startDate, endDate]);

    const totalSets = Number(setVolumeRows[0]?.total_sets || 0);
    const muscles = muscleRows.map(r => ({
      muscle: r.muscle_name,
      sets: Number(r.sets || 0),
      percentage: totalSets > 0 ? Math.round((Number(r.sets || 0) / totalSets) * 100) : 0
    }));

    // Detect stalled exercises (exercises logged in period where weight hasn't changed over >= 3 sessions)
    const [stallRows] = await pool.query(`
      SELECT
        e.id as exercise_id,
        e.name as exercise_name,
        COUNT(DISTINCT w.id) as sessions,
        MIN(we.weight_kg) as min_weight,
        MAX(we.weight_kg) as max_weight
      FROM workout_exercises we
      JOIN workouts w ON we.workout_id = w.id
      JOIN exercises e ON we.exercise_id = e.id
      WHERE w.user_id = ?
        AND e.equipment_type != 'bodyweight'
      GROUP BY e.id, e.name
      HAVING sessions >= 3 AND min_weight = max_weight AND max_weight > 0
      LIMIT 2
    `, [userId]);

    return {
      workoutCount: Number(workoutRows[0]?.workout_count || 0),
      totalDurationMinutes: Number(workoutRows[0]?.total_duration_minutes || 0),
      activeDays: Number(workoutRows[0]?.active_days || 0),
      totalSets,
      totalVolumeKg: Math.round(Number(setVolumeRows[0]?.total_volume_kg || 0)),
      totalReps: Number(setVolumeRows[0]?.total_reps || 0),
      muscles,
      topMuscle: muscles.length > 0 ? muscles[0] : null,
      stalledExercises: stallRows.map(r => ({
        id: r.exercise_id,
        name: r.exercise_name,
        sessions: Number(r.sessions),
        weightKg: Number(r.max_weight)
      }))
    };
  }

  /**
   * Fetch nutrition intake, daily averages, and calorie target.
   */
  async getNutritionDetails(userId, startDate, endDate) {
    const [mealRows] = await pool.query(`
      SELECT
        COUNT(id) as meal_count,
        COUNT(DISTINCT DATE(CONVERT_TZ(consumed_at, '+00:00', '+05:30'))) as logged_days,
        COALESCE(SUM(total_calories), 0) as total_calories,
        COALESCE(SUM(total_protein_g), 0) as total_protein,
        COALESCE(SUM(total_carbs_g), 0) as total_carbs,
        COALESCE(SUM(total_fat_g), 0) as total_fat
      FROM meals
      WHERE user_id = ?
        AND DATE(CONVERT_TZ(consumed_at, '+00:00', '+05:30')) BETWEEN ? AND ?
    `, [userId, startDate, endDate]);

    const [userRows] = await pool.query(`
      SELECT target_calories_daily
      FROM users
      WHERE id = ?
    `, [userId]);

    const loggedDays = Number(mealRows[0]?.logged_days || 0);
    const totalCalories = Number(mealRows[0]?.total_calories || 0);
    const totalProtein = Number(mealRows[0]?.total_protein || 0);
    const targetCalories = userRows[0]?.target_calories_daily ? Number(userRows[0].target_calories_daily) : null;

    const avgDailyCalories = loggedDays > 0 ? Math.round(totalCalories / loggedDays) : 0;
    const avgDailyProtein = loggedDays > 0 ? Math.round(totalProtein / loggedDays) : 0;

    return {
      mealCount: Number(mealRows[0]?.meal_count || 0),
      loggedDays,
      totalCalories: Math.round(totalCalories),
      totalProtein: Math.round(totalProtein),
      totalCarbs: Math.round(Number(mealRows[0]?.total_carbs || 0)),
      totalFat: Math.round(Number(mealRows[0]?.total_fat || 0)),
      avgDailyCalories,
      avgDailyProtein,
      targetCalories
    };
  }

  /**
   * Fetch weight metrics, trends, and steps.
   */
  async getWeightDetails(userId, startDate, endDate) {
    const [metricsRows] = await pool.query(`
      SELECT
        metric_date,
        weight_kg,
        step_count
      FROM daily_metrics
      WHERE user_id = ?
        AND metric_date BETWEEN ? AND ?
      ORDER BY metric_date ASC
    `, [userId, startDate, endDate]);

    const weights = metricsRows.filter(r => r.weight_kg !== null && Number(r.weight_kg) > 0);
    const steps = metricsRows.filter(r => r.step_count !== null && Number(r.step_count) > 0);

    const startWeight = weights.length > 0 ? Number(weights[0].weight_kg) : null;
    const endWeight = weights.length > 0 ? Number(weights[weights.length - 1].weight_kg) : null;
    const weightDelta = (startWeight !== null && endWeight !== null) ? Math.round((endWeight - startWeight) * 10) / 10 : null;

    const avgSteps = steps.length > 0
      ? Math.round(steps.reduce((acc, r) => acc + Number(r.step_count), 0) / steps.length)
      : 0;

    return {
      trackedDays: metricsRows.length,
      startWeight,
      endWeight,
      weightDelta,
      avgSteps
    };
  }

  /**
   * Fetch daily activity breakdown for timeline pattern analysis.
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
