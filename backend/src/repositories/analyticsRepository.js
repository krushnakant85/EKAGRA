const pool = require('../config/database');

/**
 * Repository for Module 10: Analytics & Reports
 * Direct SQL queries across all domain tables with parameterized security
 */
class AnalyticsRepository {
  // ==========================================================================
  // LEARNING / STUDY SESSIONS
  // ==========================================================================

  async getLearningStats(userId, startDate, endDate) {
    const query = `
      SELECT 
        COALESCE(SUM(duration_minutes), 0) AS study_minutes,
        COUNT(*) AS sessions,
        COALESCE(AVG(duration_minutes), 0) AS average_session_minutes
      FROM study_sessions
      WHERE user_id = ? 
        AND DATE(start_time) BETWEEN ? AND ?
        AND end_time IS NOT NULL
        AND (status IS NULL OR status = 'completed');
    `;
    const [rows] = await pool.query(query, [userId, startDate, endDate]);
    const studyMinutes = Number(rows[0]?.study_minutes || 0);
    const sessions = Number(rows[0]?.sessions || 0);
    const averageSessionMinutes = Math.round(Number(rows[0]?.average_session_minutes || 0) * 10) / 10;
    const studyHours = Math.round((studyMinutes / 60) * 100) / 100;

    return {
      study_minutes: studyMinutes,
      study_hours: studyHours,
      sessions,
      average_session_minutes: averageSessionMinutes
    };
  }

  async getLearningBySubject(userId, startDate, endDate) {
    const query = `
      SELECT 
        s.id AS subject_id,
        COALESCE(s.name, 'Unassigned') AS subject_name,
        COALESCE(s.color_hex, '#38bdf8') AS subject_color,
        COALESCE(SUM(ss.duration_minutes), 0) AS study_minutes,
        COUNT(ss.id) AS sessions
      FROM study_sessions ss
      LEFT JOIN subjects s ON ss.subject_id = s.id
      WHERE ss.user_id = ? 
        AND DATE(ss.start_time) BETWEEN ? AND ?
        AND ss.end_time IS NOT NULL
        AND (ss.status IS NULL OR ss.status = 'completed')
      GROUP BY s.id, s.name, s.color_hex
      ORDER BY study_minutes DESC;
    `;
    const [rows] = await pool.query(query, [userId, startDate, endDate]);
    const totalMinutes = rows.reduce((acc, r) => acc + Number(r.study_minutes || 0), 0);

    return rows.map(r => {
      const mins = Number(r.study_minutes || 0);
      const pct = totalMinutes > 0 ? Math.round((mins / totalMinutes) * 1000) / 10 : 0;
      return {
        subject_id: r.subject_id,
        subject_name: r.subject_name,
        subject_color: r.subject_color,
        study_minutes: mins,
        study_hours: Math.round((mins / 60) * 100) / 100,
        sessions: Number(r.sessions || 0),
        percentage: pct
      };
    });
  }

  async getLearningBySessionType(userId, startDate, endDate) {
    const query = `
      SELECT 
        session_type,
        COALESCE(SUM(duration_minutes), 0) AS study_minutes,
        COUNT(*) AS sessions
      FROM study_sessions
      WHERE user_id = ? 
        AND DATE(start_time) BETWEEN ? AND ?
        AND end_time IS NOT NULL
        AND (status IS NULL OR status = 'completed')
      GROUP BY session_type
      ORDER BY study_minutes DESC;
    `;
    const [rows] = await pool.query(query, [userId, startDate, endDate]);
    const totalMinutes = rows.reduce((acc, r) => acc + Number(r.study_minutes || 0), 0);

    return rows.map(r => {
      const mins = Number(r.study_minutes || 0);
      const pct = totalMinutes > 0 ? Math.round((mins / totalMinutes) * 1000) / 10 : 0;
      return {
        session_type: r.session_type || 'timer',
        study_minutes: mins,
        study_hours: Math.round((mins / 60) * 100) / 100,
        sessions: Number(r.sessions || 0),
        percentage: pct
      };
    });
  }

  async getDailyLearning(userId, startDate, endDate) {
    const query = `
      SELECT 
        DATE_FORMAT(start_time, '%Y-%m-%d') AS date,
        COALESCE(SUM(duration_minutes), 0) AS study_minutes,
        COUNT(*) AS sessions
      FROM study_sessions
      WHERE user_id = ? 
        AND DATE(start_time) BETWEEN ? AND ?
        AND end_time IS NOT NULL
        AND (status IS NULL OR status = 'completed')
      GROUP BY DATE_FORMAT(start_time, '%Y-%m-%d')
      ORDER BY date ASC;
    `;
    const [rows] = await pool.query(query, [userId, startDate, endDate]);
    return rows.map(r => ({
      date: r.date,
      study_minutes: Number(r.study_minutes || 0),
      sessions: Number(r.sessions || 0)
    }));
  }

  // ==========================================================================
  // CODING TRACKER
  // ==========================================================================

  async getCodingStats(userId, startDate, endDate) {
    const query = `
      SELECT 
        COALESCE(SUM(time_spent_minutes), 0) AS coding_minutes,
        COALESCE(SUM(problems_solved), 0) AS problems_solved,
        COALESCE(SUM(easy_count), 0) AS easy_problems,
        COALESCE(SUM(medium_count), 0) AS medium_problems,
        COALESCE(SUM(hard_count), 0) AS hard_problems,
        COUNT(DISTINCT log_date) AS days_active
      FROM coding_logs
      WHERE user_id = ? AND log_date BETWEEN ? AND ?;
    `;
    const [rows] = await pool.query(query, [userId, startDate, endDate]);
    const codingMinutes = Number(rows[0]?.coding_minutes || 0);
    const problemsSolved = Number(rows[0]?.problems_solved || 0);

    return {
      coding_minutes: codingMinutes,
      coding_hours: Math.round((codingMinutes / 60) * 100) / 100,
      problems_solved: problemsSolved,
      easy_problems: Number(rows[0]?.easy_problems || 0),
      medium_problems: Number(rows[0]?.medium_problems || 0),
      hard_problems: Number(rows[0]?.hard_problems || 0),
      days_active: Number(rows[0]?.days_active || 0)
    };
  }

  async getCodingByPlatform(userId, startDate, endDate) {
    const query = `
      SELECT 
        platform,
        COALESCE(SUM(problems_solved), 0) AS problems_solved,
        COALESCE(SUM(time_spent_minutes), 0) AS coding_minutes
      FROM coding_logs
      WHERE user_id = ? AND log_date BETWEEN ? AND ?
      GROUP BY platform
      ORDER BY problems_solved DESC, coding_minutes DESC;
    `;
    const [rows] = await pool.query(query, [userId, startDate, endDate]);
    const totalProblems = rows.reduce((acc, r) => acc + Number(r.problems_solved || 0), 0);

    return rows.map(r => ({
      platform: r.platform,
      problems_solved: Number(r.problems_solved || 0),
      coding_minutes: Number(r.coding_minutes || 0),
      percentage: totalProblems > 0 ? Math.round((Number(r.problems_solved || 0) / totalProblems) * 1000) / 10 : 0
    }));
  }

  async getCodingByTopic(userId, startDate, endDate) {
    const query = `
      SELECT 
        COALESCE(topic_tag, 'General') AS topic,
        COALESCE(SUM(problems_solved), 0) AS problems_solved,
        COALESCE(SUM(time_spent_minutes), 0) AS coding_minutes
      FROM coding_logs
      WHERE user_id = ? AND log_date BETWEEN ? AND ?
      GROUP BY topic_tag
      ORDER BY problems_solved DESC, coding_minutes DESC;
    `;
    const [rows] = await pool.query(query, [userId, startDate, endDate]);
    const totalProblems = rows.reduce((acc, r) => acc + Number(r.problems_solved || 0), 0);

    return rows.map(r => ({
      topic: r.topic,
      problems_solved: Number(r.problems_solved || 0),
      coding_minutes: Number(r.coding_minutes || 0),
      percentage: totalProblems > 0 ? Math.round((Number(r.problems_solved || 0) / totalProblems) * 1000) / 10 : 0
    }));
  }

  async getDailyCoding(userId, startDate, endDate) {
    const query = `
      SELECT 
        DATE_FORMAT(log_date, '%Y-%m-%d') AS date,
        COALESCE(SUM(time_spent_minutes), 0) AS coding_minutes,
        COALESCE(SUM(problems_solved), 0) AS problems_solved
      FROM coding_logs
      WHERE user_id = ? AND log_date BETWEEN ? AND ?
      GROUP BY DATE_FORMAT(log_date, '%Y-%m-%d')
      ORDER BY date ASC;
    `;
    const [rows] = await pool.query(query, [userId, startDate, endDate]);
    return rows.map(r => ({
      date: r.date,
      coding_minutes: Number(r.coding_minutes || 0),
      coding_problems: Number(r.problems_solved || 0)
    }));
  }

  async getCodingStreaks(userId) {
    const query = `
      SELECT DISTINCT DATE_FORMAT(log_date, '%Y-%m-%d') AS date
      FROM coding_logs
      WHERE user_id = ?
      ORDER BY date DESC;
    `;
    const [rows] = await pool.query(query, [userId]);
    if (rows.length === 0) return { current_streak: 0, longest_streak: 0 };

    const dates = rows.map(r => r.date);
    const today = new Date();
    const pad = n => String(n).padStart(2, '0');
    const todayStr = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;

    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayStr = `${yesterday.getFullYear()}-${pad(yesterday.getMonth() + 1)}-${pad(yesterday.getDate())}`;

    let currentStreak = 0;
    let longestStreak = 0;
    let tempStreak = 0;

    // Check if streak is active today or yesterday
    let checkDate = dates[0] === todayStr ? today : (dates[0] === yesterdayStr ? yesterday : null);

    if (checkDate) {
      const cur = new Date(checkDate);
      for (const dStr of dates) {
        const expected = `${cur.getFullYear()}-${pad(cur.getMonth() + 1)}-${pad(cur.getDate())}`;
        if (dStr === expected) {
          currentStreak++;
          cur.setDate(cur.getDate() - 1);
        } else {
          break;
        }
      }
    }

    // Longest streak calculation
    for (let i = 0; i < dates.length; i++) {
      tempStreak = 1;
      let d = new Date(dates[i]);
      for (let j = i + 1; j < dates.length; j++) {
        d.setDate(d.getDate() - 1);
        const nextExpected = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
        if (dates[j] === nextExpected) {
          tempStreak++;
        } else {
          break;
        }
      }
      if (tempStreak > longestStreak) longestStreak = tempStreak;
    }

    return {
      current_streak: currentStreak,
      longest_streak: Math.max(longestStreak, currentStreak)
    };
  }

  // ==========================================================================
  // TASKS & HABITS
  // ==========================================================================

  async getTaskStats(userId, startDate, endDate) {
    const query = `
      SELECT 
        COUNT(CASE WHEN DATE(created_at) BETWEEN ? AND ? THEN 1 END) AS created,
        COUNT(CASE WHEN status = 'completed' AND DATE(completed_at) BETWEEN ? AND ? THEN 1 END) AS completed,
        COUNT(CASE WHEN status = 'pending' AND (due_date IS NULL OR due_date <= ?) THEN 1 END) AS pending,
        COUNT(CASE WHEN status = 'cancelled' AND DATE(updated_at) BETWEEN ? AND ? THEN 1 END) AS cancelled
      FROM tasks
      WHERE user_id = ?;
    `;
    const [rows] = await pool.query(query, [startDate, endDate, startDate, endDate, endDate, startDate, endDate, userId]);
    const created = Number(rows[0]?.created || 0);
    const completed = Number(rows[0]?.completed || 0);
    const pending = Number(rows[0]?.pending || 0);
    const cancelled = Number(rows[0]?.cancelled || 0);
    const totalInteracted = completed + pending;
    const completionRate = totalInteracted > 0
      ? Math.round((completed / totalInteracted) * 1000) / 10
      : (created > 0 ? Math.round((completed / created) * 1000) / 10 : 0);

    return {
      created,
      completed,
      pending,
      cancelled,
      completion_rate: completionRate
    };
  }

  async getDailyTasks(userId, startDate, endDate) {
    const query = `
      SELECT 
        DATE_FORMAT(completed_at, '%Y-%m-%d') AS date,
        COUNT(*) AS tasks_completed
      FROM tasks
      WHERE user_id = ? 
        AND status = 'completed' 
        AND DATE(completed_at) BETWEEN ? AND ?
      GROUP BY DATE_FORMAT(completed_at, '%Y-%m-%d')
      ORDER BY date ASC;
    `;
    const [rows] = await pool.query(query, [userId, startDate, endDate]);
    return rows.map(r => ({
      date: r.date,
      tasks_completed: Number(r.tasks_completed || 0)
    }));
  }

  async getHabitStats(userId, startDate, endDate) {
    const logsQuery = `
      SELECT COUNT(*) AS completed
      FROM habit_logs
      WHERE user_id = ? 
        AND status = 'completed' 
        AND log_date BETWEEN ? AND ?;
    `;
    const habitsQuery = `
      SELECT id, title, target_days_per_week, frequency
      FROM habits
      WHERE user_id = ? AND is_archived = 0;
    `;

    const [[logsRows], [habitRows]] = await Promise.all([
      pool.query(logsQuery, [userId, startDate, endDate]),
      pool.query(habitsQuery, [userId])
    ]);

    const completed = Number(logsRows[0]?.completed || 0);
    const activeHabits = habitRows.length;

    // Expected logs = activeHabits * days in period (capped at 100%)
    const startD = new Date(startDate + 'T00:00:00');
    const endD = new Date(endDate + 'T00:00:00');
    const daysInPeriod = Math.max(1, Math.round((endD - startD) / (1000 * 60 * 60 * 24)) + 1);
    const expected = activeHabits * daysInPeriod;
    const completionRate = expected > 0
      ? Math.min(100, Math.round((completed / expected) * 1000) / 10)
      : 0;

    return {
      completed,
      active_habits: activeHabits,
      completion_rate: completionRate
    };
  }

  async getDailyHabits(userId, startDate, endDate) {
    const query = `
      SELECT 
        DATE_FORMAT(log_date, '%Y-%m-%d') AS date,
        COUNT(*) AS habits_completed
      FROM habit_logs
      WHERE user_id = ? 
        AND status = 'completed' 
        AND log_date BETWEEN ? AND ?
      GROUP BY DATE_FORMAT(log_date, '%Y-%m-%d')
      ORDER BY date ASC;
    `;
    const [rows] = await pool.query(query, [userId, startDate, endDate]);
    return rows.map(r => ({
      date: r.date,
      habits_completed: Number(r.habits_completed || 0)
    }));
  }

  async getHabitStreaks(userId) {
    const query = `
      SELECT 
        h.id,
        h.title,
        COUNT(DISTINCT hl.log_date) AS total_logged
      FROM habits h
      LEFT JOIN habit_logs hl ON h.id = hl.habit_id AND hl.status = 'completed'
      WHERE h.user_id = ? AND h.is_archived = 0
      GROUP BY h.id, h.title;
    `;
    const [rows] = await pool.query(query, [userId]);
    // For each habit compute streak
    let bestCurrent = 0;
    let bestLongest = 0;

    for (const h of rows) {
      const [logRows] = await pool.query(`
        SELECT DATE_FORMAT(log_date, '%Y-%m-%d') AS date
        FROM habit_logs
        WHERE habit_id = ? AND status = 'completed'
        ORDER BY log_date DESC;
      `, [h.id]);

      if (logRows.length === 0) continue;

      const dates = logRows.map(r => r.date);
      const today = new Date();
      const pad = n => String(n).padStart(2, '0');
      const todayStr = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
      const yest = new Date(today);
      yest.setDate(yest.getDate() - 1);
      const yestStr = `${yest.getFullYear()}-${pad(yest.getMonth() + 1)}-${pad(yest.getDate())}`;

      let curStreak = 0;
      let checkD = dates[0] === todayStr ? today : (dates[0] === yestStr ? yest : null);
      if (checkD) {
        const c = new Date(checkD);
        for (const d of dates) {
          const exp = `${c.getFullYear()}-${pad(c.getMonth() + 1)}-${pad(c.getDate())}`;
          if (d === exp) {
            curStreak++;
            c.setDate(c.getDate() - 1);
          } else break;
        }
      }

      let longest = 0;
      for (let i = 0; i < dates.length; i++) {
        let t = 1;
        let d = new Date(dates[i]);
        for (let j = i + 1; j < dates.length; j++) {
          d.setDate(d.getDate() - 1);
          const exp = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
          if (dates[j] === exp) t++;
          else break;
        }
        if (t > longest) longest = t;
      }

      if (curStreak > bestCurrent) bestCurrent = curStreak;
      if (longest > bestLongest) bestLongest = longest;
    }

    return {
      current_streak_best: bestCurrent,
      longest_streak_best: Math.max(bestCurrent, bestLongest)
    };
  }

  // ==========================================================================
  // FITNESS TRACKER
  // ==========================================================================

  async getFitnessStats(userId, startDate, endDate) {
    const workoutsQuery = `
      SELECT 
        COUNT(id) AS workout_count,
        COALESCE(SUM(duration_minutes), 0) AS workout_duration_minutes,
        COALESCE(SUM(calories_burned), 0) AS calories_burned
      FROM workouts
      WHERE user_id = ? AND DATE(performed_at) BETWEEN ? AND ?;
    `;
    const setsQuery = `
      SELECT 
        COUNT(we.id) AS total_sets,
        COALESCE(SUM(we.reps), 0) AS total_reps,
        COALESCE(SUM(we.reps * we.weight_kg), 0) AS total_volume_kg
      FROM workouts w
      JOIN workout_exercises we ON w.id = we.workout_id
      WHERE w.user_id = ? AND DATE(w.performed_at) BETWEEN ? AND ?;
    `;
    const [[wRows], [sRows]] = await Promise.all([
      pool.query(workoutsQuery, [userId, startDate, endDate]),
      pool.query(setsQuery, [userId, startDate, endDate])
    ]);
    const w = wRows[0] || {};
    const s = sRows[0] || {};

    return {
      workouts: Number(w.workout_count || 0),
      duration_minutes: Number(w.workout_duration_minutes || 0),
      duration_hours: Math.round((Number(w.workout_duration_minutes || 0) / 60) * 100) / 100,
      sets: Number(s.total_sets || 0),
      reps: Number(s.total_reps || 0),
      volume_kg: Math.round(Number(s.total_volume_kg || 0) * 100) / 100,
      calories_burned: Number(w.calories_burned || 0)
    };
  }

  async getFitnessByMuscleGroup(userId, startDate, endDate) {
    const query = `
      SELECT 
        COALESCE(mg.name, 'Full Body') AS muscle_group,
        COALESCE(mg.body_region, 'other') AS body_region,
        COUNT(we.id) AS sets
      FROM workout_exercises we
      JOIN workouts w ON we.workout_id = w.id
      JOIN exercises e ON we.exercise_id = e.id
      JOIN muscle_groups mg ON e.primary_muscle_group_id = mg.id
      WHERE w.user_id = ? AND DATE(w.performed_at) BETWEEN ? AND ?
      GROUP BY mg.id, mg.name, mg.body_region
      ORDER BY sets DESC;
    `;
    const [rows] = await pool.query(query, [userId, startDate, endDate]);
    const totalSets = rows.reduce((acc, r) => acc + Number(r.sets || 0), 0);

    return rows.map(r => ({
      muscle_group: r.muscle_group,
      body_region: r.body_region,
      sets: Number(r.sets || 0),
      percentage: totalSets > 0 ? Math.round((Number(r.sets || 0) / totalSets) * 1000) / 10 : 0
    }));
  }

  async getFitnessByWorkoutType(userId, startDate, endDate) {
    const query = `
      SELECT 
        workout_type,
        COUNT(*) AS count,
        COALESCE(SUM(duration_minutes), 0) AS duration_minutes
      FROM workouts
      WHERE user_id = ? AND DATE(performed_at) BETWEEN ? AND ?
      GROUP BY workout_type
      ORDER BY count DESC;
    `;
    const [rows] = await pool.query(query, [userId, startDate, endDate]);
    return rows.map(r => ({
      workout_type: r.workout_type,
      count: Number(r.count || 0),
      duration_minutes: Number(r.duration_minutes || 0)
    }));
  }

  async getDailyFitness(userId, startDate, endDate) {
    const query = `
      SELECT 
        DATE_FORMAT(performed_at, '%Y-%m-%d') AS date,
        COUNT(*) AS workouts,
        COALESCE(SUM(duration_minutes), 0) AS duration_minutes
      FROM workouts
      WHERE user_id = ? AND DATE(performed_at) BETWEEN ? AND ?
      GROUP BY DATE_FORMAT(performed_at, '%Y-%m-%d')
      ORDER BY date ASC;
    `;
    const [rows] = await pool.query(query, [userId, startDate, endDate]);
    return rows.map(r => ({
      date: r.date,
      workouts: Number(r.workouts || 0),
      duration_minutes: Number(r.duration_minutes || 0)
    }));
  }

  // ==========================================================================
  // ACTIVITY & DAILY METRICS (STEPS, WEIGHT)
  // ==========================================================================

  async getActivityStats(userId, startDate, endDate) {
    const query = `
      SELECT 
        COALESCE(SUM(step_count), 0) AS steps,
        COUNT(CASE WHEN step_count > 0 THEN 1 END) AS active_days,
        COALESCE(SUM(water_intake_ml), 0) AS water_ml,
        COALESCE(AVG(sleep_hours), 0) AS avg_sleep_hours
      FROM daily_metrics
      WHERE user_id = ? AND metric_date BETWEEN ? AND ?;
    `;
    const [rows] = await pool.query(query, [userId, startDate, endDate]);
    const r = rows[0] || {};
    return {
      steps: Number(r.steps || 0),
      active_days: Number(r.active_days || 0),
      water_ml: Number(r.water_ml || 0),
      avg_sleep_hours: Math.round(Number(r.avg_sleep_hours || 0) * 10) / 10
    };
  }

  async getDailyMetrics(userId, startDate, endDate) {
    const query = `
      SELECT 
        DATE_FORMAT(metric_date, '%Y-%m-%d') AS date,
        COALESCE(step_count, 0) AS steps,
        weight_kg,
        water_intake_ml,
        sleep_hours
      FROM daily_metrics
      WHERE user_id = ? AND metric_date BETWEEN ? AND ?
      ORDER BY metric_date ASC;
    `;
    const [rows] = await pool.query(query, [userId, startDate, endDate]);
    return rows.map(r => ({
      date: r.date,
      steps: Number(r.steps || 0),
      weight_kg: r.weight_kg !== null ? Number(r.weight_kg) : null,
      water_intake_ml: Number(r.water_intake_ml || 0),
      sleep_hours: r.sleep_hours !== null ? Number(r.sleep_hours) : null
    }));
  }

  // ==========================================================================
  // NUTRITION TRACKER
  // ==========================================================================

  async getNutritionStats(userId, startDate, endDate) {
    const query = `
      SELECT 
        COALESCE(SUM(total_calories), 0) AS calories_consumed,
        COALESCE(SUM(total_protein_g), 0) AS protein_g,
        COALESCE(SUM(total_carbs_g), 0) AS carbs_g,
        COALESCE(SUM(total_fat_g), 0) AS fat_g,
        COALESCE(SUM(total_fiber_g), 0) AS fiber_g,
        COUNT(DISTINCT DATE(consumed_at)) AS days_tracked
      FROM meals
      WHERE user_id = ? AND DATE(consumed_at) BETWEEN ? AND ?;
    `;
    const [rows] = await pool.query(query, [userId, startDate, endDate]);
    const r = rows[0] || {};
    const daysTracked = Number(r.days_tracked || 0);
    const calories = Math.round(Number(r.calories_consumed || 0) * 100) / 100;
    const avgCalories = daysTracked > 0 ? Math.round(calories / daysTracked) : 0;

    return {
      calories_consumed: calories,
      average_calories: avgCalories,
      protein_g: Math.round(Number(r.protein_g || 0) * 10) / 10,
      carbs_g: Math.round(Number(r.carbs_g || 0) * 10) / 10,
      fat_g: Math.round(Number(r.fat_g || 0) * 10) / 10,
      fiber_g: Math.round(Number(r.fiber_g || 0) * 10) / 10,
      days_tracked: daysTracked
    };
  }

  async getDailyNutrition(userId, startDate, endDate) {
    const query = `
      SELECT 
        DATE_FORMAT(consumed_at, '%Y-%m-%d') AS date,
        COALESCE(SUM(total_calories), 0) AS calories,
        COALESCE(SUM(total_protein_g), 0) AS protein_g,
        COALESCE(SUM(total_carbs_g), 0) AS carbs_g,
        COALESCE(SUM(total_fat_g), 0) AS fat_g,
        COALESCE(SUM(total_fiber_g), 0) AS fiber_g
      FROM meals
      WHERE user_id = ? AND DATE(consumed_at) BETWEEN ? AND ?
      GROUP BY DATE_FORMAT(consumed_at, '%Y-%m-%d')
      ORDER BY date ASC;
    `;
    const [rows] = await pool.query(query, [userId, startDate, endDate]);
    return rows.map(r => ({
      date: r.date,
      calories: Math.round(Number(r.calories || 0) * 100) / 100,
      protein: Math.round(Number(r.protein_g || 0) * 10) / 10,
      carbs: Math.round(Number(r.carbs_g || 0) * 10) / 10,
      fat: Math.round(Number(r.fat_g || 0) * 10) / 10,
      fiber: Math.round(Number(r.fiber_g || 0) * 10) / 10
    }));
  }

  // ==========================================================================
  // WEIGHT & BODY METRICS
  // ==========================================================================

  async getWeightStats(userId, startDate, endDate) {
    const aggQuery = `
      SELECT 
        COUNT(weight_kg) AS number_of_records,
        MIN(weight_kg) AS min_weight,
        MAX(weight_kg) AS max_weight,
        AVG(weight_kg) AS avg_weight
      FROM daily_metrics
      WHERE user_id = ? AND metric_date BETWEEN ? AND ? AND weight_kg IS NOT NULL;
    `;
    const [aggRows] = await pool.query(aggQuery, [userId, startDate, endDate]);
    const numRecords = Number(aggRows[0]?.number_of_records || 0);

    // Earliest weight on or before endDate, prioritizing within period
    const [earliestRows] = await pool.query(`
      SELECT weight_kg, DATE_FORMAT(metric_date, '%Y-%m-%d') AS date
      FROM daily_metrics
      WHERE user_id = ? AND weight_kg IS NOT NULL AND metric_date BETWEEN ? AND ?
      ORDER BY metric_date ASC, id ASC
      LIMIT 1;
    `, [userId, startDate, endDate]);

    // Fallback baseline if no weight recorded inside the period
    let startingWeight = earliestRows.length > 0 ? Number(earliestRows[0].weight_kg) : null;
    if (startingWeight === null) {
      const [baselineRows] = await pool.query(`
        SELECT weight_kg
        FROM daily_metrics
        WHERE user_id = ? AND weight_kg IS NOT NULL AND metric_date < ?
        ORDER BY metric_date DESC, id DESC
        LIMIT 1;
      `, [userId, startDate]);
      if (baselineRows.length > 0) startingWeight = Number(baselineRows[0].weight_kg);
    }

    // Latest weight on or before endDate
    const [latestRows] = await pool.query(`
      SELECT weight_kg, DATE_FORMAT(metric_date, '%Y-%m-%d') AS date
      FROM daily_metrics
      WHERE user_id = ? AND weight_kg IS NOT NULL AND metric_date <= ?
      ORDER BY metric_date DESC, id DESC
      LIMIT 1;
    `, [userId, endDate]);
    const endingWeight = latestRows.length > 0 ? Number(latestRows[0].weight_kg) : null;

    let change = null;
    if (startingWeight !== null && endingWeight !== null) {
      change = Math.round((endingWeight - startingWeight) * 100) / 100;
    }

    return {
      starting_weight_kg: startingWeight,
      ending_weight_kg: endingWeight,
      latest_recorded_weight_kg: endingWeight,
      change_kg: change,
      total_change_kg: change,
      min_weight_kg: aggRows[0]?.min_weight !== null ? Number(aggRows[0].min_weight) : null,
      max_weight_kg: aggRows[0]?.max_weight !== null ? Number(aggRows[0].max_weight) : null,
      average_weight_kg: aggRows[0]?.avg_weight !== null ? Math.round(Number(aggRows[0].avg_weight) * 100) / 100 : null,
      number_of_records: numRecords
    };
  }

  async getWeightHistory(userId, startDate, endDate) {
    const query = `
      SELECT 
        DATE_FORMAT(metric_date, '%Y-%m-%d') AS date,
        weight_kg
      FROM daily_metrics
      WHERE user_id = ? AND metric_date BETWEEN ? AND ? AND weight_kg IS NOT NULL
      ORDER BY metric_date ASC;
    `;
    const [rows] = await pool.query(query, [userId, startDate, endDate]);
    return rows.map(r => ({
      date: r.date,
      weight_kg: Number(r.weight_kg)
    }));
  }

  // ==========================================================================
  // GOALS SUMMARY
  // ==========================================================================

  async getRawGoals(userId) {
    const query = `
      SELECT 
        id,
        user_id,
        category,
        title,
        metric_source,
        tracking_type,
        target_value,
        initial_value,
        cached_current_value,
        filter_entity_id,
        start_date,
        end_date,
        status
      FROM goals
      WHERE user_id = ?;
    `;
    const [rows] = await pool.query(query, [userId]);
    return rows;
  }

  // ==========================================================================
  // USER PREFERENCES & METRICS
  // ==========================================================================

  async getUserSettings(userId) {
    const query = `
      SELECT 
        u.id,
        u.target_study_hours_daily,
        u.target_steps_daily,
        u.target_calories_daily,
        u.target_water_ml_daily,
        u.target_weight_kg,
        p.is_score_enabled,
        p.study_weight,
        p.coding_weight,
        p.habits_weight,
        p.tasks_weight,
        p.fitness_weight
      FROM users u
      LEFT JOIN user_productivity_preferences p ON u.id = p.user_id
      WHERE u.id = ?
      LIMIT 1;
    `;
    const [rows] = await pool.query(query, [userId]);
    return rows.length > 0 ? rows[0] : null;
  }

  // ==========================================================================
  // SNAPSHOT CACHE MANAGEMENT
  // ==========================================================================

  async getSnapshot(userId, date) {
    const query = `
      SELECT *
      FROM daily_analytics_snapshots
      WHERE user_id = ? AND snapshot_date = ?
      LIMIT 1;
    `;
    const [rows] = await pool.query(query, [userId, date]);
    return rows.length > 0 ? rows[0] : null;
  }

  async upsertSnapshot(userId, date, data) {
    const query = `
      INSERT INTO daily_analytics_snapshots (
        user_id,
        snapshot_date,
        study_minutes_total,
        coding_minutes_total,
        dsa_problems_total,
        tasks_completed_count,
        habits_completed_count,
        habits_total_count,
        step_count_total,
        workout_minutes_total,
        weight_kg,
        calories_consumed,
        calories_burned,
        protein_consumed_g,
        carbs_consumed_g,
        fat_consumed_g,
        fiber_consumed_g,
        calculated_productivity_score
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        study_minutes_total = VALUES(study_minutes_total),
        coding_minutes_total = VALUES(coding_minutes_total),
        dsa_problems_total = VALUES(dsa_problems_total),
        tasks_completed_count = VALUES(tasks_completed_count),
        habits_completed_count = VALUES(habits_completed_count),
        habits_total_count = VALUES(habits_total_count),
        step_count_total = VALUES(step_count_total),
        workout_minutes_total = VALUES(workout_minutes_total),
        weight_kg = VALUES(weight_kg),
        calories_consumed = VALUES(calories_consumed),
        calories_burned = VALUES(calories_burned),
        protein_consumed_g = VALUES(protein_consumed_g),
        carbs_consumed_g = VALUES(carbs_consumed_g),
        fat_consumed_g = VALUES(fat_consumed_g),
        fiber_consumed_g = VALUES(fiber_consumed_g),
        calculated_productivity_score = VALUES(calculated_productivity_score);
    `;

    const values = [
      userId,
      date,
      data.study_minutes_total || 0,
      data.coding_minutes_total || 0,
      data.dsa_problems_total || 0,
      data.tasks_completed_count || 0,
      data.habits_completed_count || 0,
      data.habits_total_count || 0,
      data.step_count_total || 0,
      data.workout_minutes_total || 0,
      data.weight_kg !== undefined ? data.weight_kg : null,
      data.calories_consumed || 0,
      data.calories_burned || 0,
      data.protein_consumed_g || 0,
      data.carbs_consumed_g || 0,
      data.fat_consumed_g || 0,
      data.fiber_consumed_g || 0,
      data.calculated_productivity_score !== undefined ? data.calculated_productivity_score : null
    ];

    await pool.query(query, values);
    return this.getSnapshot(userId, date);
  }
}

module.exports = new AnalyticsRepository();
