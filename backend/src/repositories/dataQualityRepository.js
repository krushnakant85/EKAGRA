const pool = require('../config/database');

class DataQualityRepository {
  /**
   * Run comprehensive data quality checks for a user
   */
  async scanQuality(userId) {
    const issues = [];

    // =========================================================================
    // 1. DUPLICATE CHECKS
    // =========================================================================

    // Duplicate Tasks (same title and completed_at timestamp)
    const [dupTasks] = await pool.query(
      `SELECT title, completed_at, COUNT(*) AS count, GROUP_CONCAT(id) AS ids
       FROM tasks
       WHERE user_id = ? AND status = 'completed' AND completed_at IS NOT NULL
       GROUP BY title, completed_at
       HAVING count > 1
       LIMIT 20;`,
      [userId]
    );
    for (const row of dupTasks) {
      issues.push({
        id: `dup-task-${row.title}-${row.completed_at}`,
        category: 'duplicates',
        severity: 'medium',
        type: 'task',
        title: `Duplicate Task Log: "${row.title}"`,
        description: `Found ${row.count} completed task records with identical title and completion timestamp.`,
        recordIds: row.ids ? row.ids.split(',') : [],
        suggestedAction: 'Review and remove redundant task completions'
      });
    }

    // Duplicate Meals (same meal_type and consumed_at minute)
    const [dupMeals] = await pool.query(
      `SELECT meal_type, DATE_FORMAT(consumed_at, '%Y-%m-%d %H:%i') AS min_time, COUNT(*) AS count, GROUP_CONCAT(id) AS ids
       FROM meals
       WHERE user_id = ?
       GROUP BY meal_type, min_time
       HAVING count > 1
       LIMIT 20;`,
      [userId]
    );
    for (const row of dupMeals) {
      issues.push({
        id: `dup-meal-${row.meal_type}-${row.min_time}`,
        category: 'duplicates',
        severity: 'medium',
        type: 'nutrition',
        title: `Duplicate Meal Entry: ${row.meal_type}`,
        description: `Found ${row.count} meal logs for ${row.meal_type} recorded at ${row.min_time}.`,
        recordIds: row.ids ? row.ids.split(',') : [],
        suggestedAction: 'Inspect meal items and delete duplicate meal'
      });
    }

    // Duplicate Weight Entries (same metric_date with weight logged)
    const [dupWeights] = await pool.query(
      `SELECT metric_date, COUNT(*) AS count, GROUP_CONCAT(id) AS ids
       FROM daily_metrics
       WHERE user_id = ? AND weight_kg IS NOT NULL
       GROUP BY metric_date
       HAVING count > 1
       LIMIT 20;`,
      [userId]
    );
    for (const row of dupWeights) {
      issues.push({
        id: `dup-weight-${row.metric_date}`,
        category: 'duplicates',
        severity: 'medium',
        type: 'weight',
        title: `Duplicate Weight Logs on ${row.metric_date}`,
        description: `Multiple scale weights recorded for date ${row.metric_date}.`,
        recordIds: row.ids ? row.ids.split(',') : [],
        suggestedAction: 'Keep preferred weigh-in and delete redundant entry'
      });
    }

    // Duplicate Workouts (same title and performed_at)
    const [dupWorkouts] = await pool.query(
      `SELECT title, performed_at, COUNT(*) AS count, GROUP_CONCAT(id) AS ids
       FROM workouts
       WHERE user_id = ?
       GROUP BY title, performed_at
       HAVING count > 1
       LIMIT 20;`,
      [userId]
    );
    for (const row of dupWorkouts) {
      issues.push({
        id: `dup-workout-${row.title}-${row.performed_at}`,
        category: 'duplicates',
        severity: 'medium',
        type: 'fitness',
        title: `Duplicate Workout: "${row.title}"`,
        description: `Found ${row.count} workout records logged at identical time.`,
        recordIds: row.ids ? row.ids.split(',') : [],
        suggestedAction: 'Delete duplicate workout record'
      });
    }

    // =========================================================================
    // 2. SUSPICIOUS / IMPOSSIBLE VALUE CHECKS
    // =========================================================================

    // Suspicious Bodyweight (<= 0 or > 300 kg)
    const [suspWeights] = await pool.query(
      `SELECT id, weight_kg, metric_date
       FROM daily_metrics
       WHERE user_id = ? AND (weight_kg <= 0 OR weight_kg > 300)
       LIMIT 20;`,
      [userId]
    );
    for (const row of suspWeights) {
      issues.push({
        id: `susp-weight-${row.id}`,
        category: 'suspicious',
        severity: 'high',
        type: 'weight',
        title: `Implausible Weight Value (${row.weight_kg} kg)`,
        description: `Scale reading on ${row.metric_date} is outside reasonable limits (must be between 1 and 300 kg).`,
        recordIds: [String(row.id)],
        suggestedAction: 'Edit or remove incorrect weight entry'
      });
    }

    // Suspicious Calories in Meals (< 0 or > 5000 kcal in single meal)
    const [suspMeals] = await pool.query(
      `SELECT id, meal_type, total_calories, consumed_at
       FROM meals
       WHERE user_id = ? AND (total_calories < 0 OR total_calories > 5000)
       LIMIT 20;`,
      [userId]
    );
    for (const row of suspMeals) {
      issues.push({
        id: `susp-meal-${row.id}`,
        category: 'suspicious',
        severity: 'high',
        type: 'nutrition',
        title: `Questionable Meal Calories (${row.total_calories} kcal)`,
        description: `Meal ${row.meal_type} has an unusual calorie value (${row.total_calories} kcal).`,
        recordIds: [String(row.id)],
        suggestedAction: 'Review meal items and correct serving sizes'
      });
    }

    // Suspicious Workout Duration or Calories (duration <= 0 or calories < 0)
    const [suspWorkouts] = await pool.query(
      `SELECT id, title, duration_minutes, calories_burned
       FROM workouts
       WHERE user_id = ? AND (duration_minutes <= 0 OR calories_burned < 0)
       LIMIT 20;`,
      [userId]
    );
    for (const row of suspWorkouts) {
      issues.push({
        id: `susp-workout-${row.id}`,
        category: 'suspicious',
        severity: 'medium',
        type: 'fitness',
        title: `Invalid Workout Metrics ("${row.title}")`,
        description: `Workout indicates duration: ${row.duration_minutes} min, calories: ${row.calories_burned} kcal.`,
        recordIds: [String(row.id)],
        suggestedAction: 'Update workout with positive duration and calories'
      });
    }

    // Suspicious Workout Sets (weight_kg < 0 or reps <= 0)
    const [suspSets] = await pool.query(
      `SELECT we.id, w.id AS workout_id, w.title, we.weight_kg, we.reps
       FROM workout_exercises we
       JOIN workouts w ON we.workout_id = w.id
       WHERE w.user_id = ? AND (we.weight_kg < 0 OR we.reps <= 0)
       LIMIT 20;`,
      [userId]
    );
    for (const row of suspSets) {
      issues.push({
        id: `susp-set-${row.id}`,
        category: 'suspicious',
        severity: 'medium',
        type: 'fitness',
        title: `Invalid Exercise Set in "${row.title}"`,
        description: `Logged set has non-positive reps (${row.reps}) or negative weight (${row.weight_kg} kg).`,
        recordIds: [String(row.workout_id)],
        suggestedAction: 'Correct exercise set reps and weight'
      });
    }

    // Future-dated activities (> 1 day into future)
    const [futureTasks] = await pool.query(
      `SELECT id, title, completed_at
       FROM tasks
       WHERE user_id = ? AND completed_at > (NOW() + INTERVAL 1 DAY)
       LIMIT 10;`,
      [userId]
    );
    for (const row of futureTasks) {
      issues.push({
        id: `future-task-${row.id}`,
        category: 'suspicious',
        severity: 'medium',
        type: 'task',
        title: `Future Completed Date: "${row.title}"`,
        description: `Task has a completed timestamp dated in the future (${row.completed_at}).`,
        recordIds: [String(row.id)],
        suggestedAction: 'Verify completion date or reset status'
      });
    }

    const [futureWorkouts] = await pool.query(
      `SELECT id, title, performed_at
       FROM workouts
       WHERE user_id = ? AND performed_at > (NOW() + INTERVAL 1 DAY)
       LIMIT 10;`,
      [userId]
    );
    for (const row of futureWorkouts) {
      issues.push({
        id: `future-workout-${row.id}`,
        category: 'suspicious',
        severity: 'medium',
        type: 'fitness',
        title: `Future Workout Date: "${row.title}"`,
        description: `Workout is scheduled/performed in the future (${row.performed_at}).`,
        recordIds: [String(row.id)],
        suggestedAction: 'Update performed timestamp to actual workout time'
      });
    }

    // =========================================================================
    // 3. INCOMPLETE RECORD CHECKS
    // =========================================================================

    // Study sessions marked completed with 0 duration or missing end_time
    const [incompStudy] = await pool.query(
      `SELECT id, start_time, duration_minutes
       FROM study_sessions
       WHERE user_id = ? AND status = 'completed' AND (duration_minutes <= 0 OR end_time IS NULL)
       LIMIT 20;`,
      [userId]
    );
    for (const row of incompStudy) {
      issues.push({
        id: `incomp-study-${row.id}`,
        category: 'incomplete',
        severity: 'low',
        type: 'learning',
        title: `Incomplete Study Session`,
        description: `Completed study session recorded with 0 duration or without end timestamp.`,
        recordIds: [String(row.id)],
        suggestedAction: 'Edit session duration or remove placeholder record'
      });
    }

    // Empty Meals (meals without items or 0 calories)
    const [incompMeals] = await pool.query(
      `SELECT m.id, m.meal_type, m.total_calories
       FROM meals m
       LEFT JOIN meal_items mi ON m.id = mi.meal_id
       WHERE m.user_id = ? AND (m.total_calories <= 0 OR mi.id IS NULL)
       GROUP BY m.id, m.meal_type, m.total_calories
       LIMIT 20;`,
      [userId]
    );
    for (const row of incompMeals) {
      issues.push({
        id: `incomp-meal-${row.id}`,
        category: 'incomplete',
        severity: 'low',
        type: 'nutrition',
        title: `Empty Meal Record (${row.meal_type})`,
        description: `Meal has no tracked foods or indicates 0 total calories.`,
        recordIds: [String(row.id)],
        suggestedAction: 'Add food items to meal or delete empty meal log'
      });
    }

    // Incomplete Tasks (empty title)
    const [incompTasks] = await pool.query(
      `SELECT id, status, created_at
       FROM tasks
       WHERE user_id = ? AND (title IS NULL OR TRIM(title) = '')
       LIMIT 20;`,
      [userId]
    );
    for (const row of incompTasks) {
      issues.push({
        id: `incomp-task-${row.id}`,
        category: 'incomplete',
        severity: 'medium',
        type: 'task',
        title: `Task with Missing Title`,
        description: `Task record created without a descriptive title.`,
        recordIds: [String(row.id)],
        suggestedAction: 'Provide title or delete task'
      });
    }

    // Incomplete Goals (target_value <= 0)
    const [incompGoals] = await pool.query(
      `SELECT id, title, target_value
       FROM goals
       WHERE user_id = ? AND (target_value <= 0 OR target_value IS NULL)
       LIMIT 20;`,
      [userId]
    );
    for (const row of incompGoals) {
      issues.push({
        id: `incomp-goal-${row.id}`,
        category: 'incomplete',
        severity: 'low',
        type: 'goal',
        title: `Goal Without Target Value: "${row.title}"`,
        description: `Goal has non-positive target value (${row.target_value}).`,
        recordIds: [String(row.id)],
        suggestedAction: 'Set positive numeric target value for goal'
      });
    }

    // =========================================================================
    // 4. ORPHAN RECORD CHECKS
    // =========================================================================

    const [orphanEvents] = await pool.query(
      `SELECT id, activity_type, reference_id, title
       FROM activity_timeline
       WHERE user_id = ?
         AND reference_id IS NOT NULL
         AND (
           (activity_type = 'study' AND reference_id NOT IN (SELECT id FROM study_sessions WHERE user_id = ?))
           OR (activity_type = 'workout' AND reference_id NOT IN (SELECT id FROM workouts WHERE user_id = ?))
           OR (activity_type = 'task' AND reference_id NOT IN (SELECT id FROM tasks WHERE user_id = ?))
           OR (activity_type = 'meal' AND reference_id NOT IN (SELECT id FROM meals WHERE user_id = ?))
           OR (activity_type = 'coding' AND reference_id NOT IN (SELECT id FROM coding_logs WHERE user_id = ?))
           OR (activity_type = 'habit' AND reference_id NOT IN (SELECT id FROM habit_logs WHERE user_id = ?))
           OR (activity_type = 'goal' AND reference_id NOT IN (SELECT id FROM goals WHERE user_id = ?))
         )
       LIMIT 20;`,
      [userId, userId, userId, userId, userId, userId, userId, userId]
    );
    for (const row of orphanEvents) {
      issues.push({
        id: `orphan-timeline-${row.id}`,
        category: 'orphans',
        severity: 'low',
        type: row.activity_type,
        title: `Orphaned Timeline Entry: "${row.title}"`,
        description: `Timeline event references a ${row.activity_type} entity (#${row.reference_id}) that no longer exists in database.`,
        recordIds: [String(row.id)],
        suggestedAction: 'Clean up orphaned timeline representation'
      });
    }

    // =========================================================================
    // 5. TOTAL RECORDS COUNT (FOR STATISTICAL DENSITY)
    // =========================================================================
    const [counts] = await pool.query(
      `SELECT
        (SELECT COUNT(*) FROM study_sessions WHERE user_id = ?) AS study_count,
        (SELECT COUNT(*) FROM coding_logs WHERE user_id = ?) AS coding_count,
        (SELECT COUNT(*) FROM tasks WHERE user_id = ?) AS task_count,
        (SELECT COUNT(*) FROM habit_logs WHERE user_id = ?) AS habit_count,
        (SELECT COUNT(*) FROM workouts WHERE user_id = ?) AS workout_count,
        (SELECT COUNT(*) FROM meals WHERE user_id = ?) AS meal_count,
        (SELECT COUNT(*) FROM daily_metrics WHERE user_id = ? AND weight_kg IS NOT NULL) AS weight_count,
        (SELECT COUNT(*) FROM goals WHERE user_id = ?) AS goal_count;`,
      [userId, userId, userId, userId, userId, userId, userId, userId]
    );

    const stats = counts[0] || {};
    const totalRecords =
      Number(stats.study_count || 0) +
      Number(stats.coding_count || 0) +
      Number(stats.task_count || 0) +
      Number(stats.habit_count || 0) +
      Number(stats.workout_count || 0) +
      Number(stats.meal_count || 0) +
      Number(stats.weight_count || 0) +
      Number(stats.goal_count || 0);

    return {
      issues,
      totalRecords
    };
  }
}

module.exports = new DataQualityRepository();
