const analyticsRepo = require('../repositories/analyticsRepository');
const goalProgressService = require('./goalProgressService');
const { HTTP_STATUS } = require('../config/constants');

/**
 * Utility to pad numbers to 2 digits
 */
const pad = (n) => String(n).padStart(2, '0');

/**
 * Format a Date object to YYYY-MM-DD
 */
const formatDateStr = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/**
 * Validate YYYY-MM-DD date format and calendar validity
 */
const validateDate = (dateStr, fieldName = 'date') => {
  if (!dateStr || typeof dateStr !== 'string') {
    const error = new Error(`${fieldName} is required in YYYY-MM-DD format`);
    error.statusCode = HTTP_STATUS.BAD_REQUEST;
    throw error;
  }
  const trimmed = dateStr.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const error = new Error(`${fieldName} must be in YYYY-MM-DD format`);
    error.statusCode = HTTP_STATUS.BAD_REQUEST;
    throw error;
  }
  const parts = trimmed.split('-');
  const y = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10);
  const d = parseInt(parts[2], 10);
  const dateObj = new Date(y, m - 1, d);
  if (dateObj.getFullYear() !== y || dateObj.getMonth() !== m - 1 || dateObj.getDate() !== d) {
    const error = new Error(`${fieldName} is not a valid calendar date`);
    error.statusCode = HTTP_STATUS.BAD_REQUEST;
    throw error;
  }
  return trimmed;
};

/**
 * Generate a continuous array of YYYY-MM-DD date strings between start and end
 */
const generateDateRange = (startDateStr, endDateStr) => {
  const dates = [];
  const cur = new Date(startDateStr + 'T00:00:00');
  const end = new Date(endDateStr + 'T00:00:00');
  while (cur <= end) {
    dates.push(formatDateStr(cur));
    cur.setDate(cur.getDate() + 1);
  }
  return dates;
};

/**
 * Calculate difference and percentage change safely (no Infinity or NaN)
 */
const calculateChange = (current, previous) => {
  const cur = Number(current || 0);
  const prev = Number(previous || 0);
  const diff = Math.round((cur - prev) * 100) / 100;

  let pct = null;
  if (prev > 0) {
    pct = Math.round(((cur - prev) / prev) * 10000) / 100;
  }

  return {
    current: cur,
    previous: prev,
    change: diff,
    change_percentage: pct
  };
};

class AnalyticsService {
  /**
   * Resolve time period query to start_date, end_date, and readable label
   */
  resolvePeriod(periodStr, startDateInput, endDateInput) {
    const today = new Date();
    const todayStr = formatDateStr(today);

    // If explicit start and end are provided, treat as custom
    if (startDateInput && endDateInput) {
      const s = validateDate(startDateInput, 'start_date');
      const e = validateDate(endDateInput, 'end_date');
      if (s > e) {
        const error = new Error('start_date cannot be after end_date');
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
      const sDate = new Date(s + 'T00:00:00');
      const eDate = new Date(e + 'T00:00:00');
      const diffDays = Math.round((eDate - sDate) / (1000 * 60 * 60 * 24));
      if (diffDays > 366) {
        const error = new Error('Custom date range cannot exceed 366 days');
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
      return {
        start_date: s,
        end_date: e,
        label: `Custom (${s} to ${e})`,
        period: 'custom'
      };
    }

    const p = String(periodStr || 'last_7_days').toLowerCase().trim();

    if (p === 'today') {
      return { start_date: todayStr, end_date: todayStr, label: 'Today', period: 'today' };
    }

    if (p === 'yesterday') {
      const yest = new Date(today);
      yest.setDate(yest.getDate() - 1);
      const yestStr = formatDateStr(yest);
      return { start_date: yestStr, end_date: yestStr, label: 'Yesterday', period: 'yesterday' };
    }

    if (p === 'this_week') {
      const dayOfWeek = today.getDay(); // 0 is Sunday
      const distToMon = (dayOfWeek + 6) % 7;
      const mon = new Date(today);
      mon.setDate(mon.getDate() - distToMon);
      return {
        start_date: formatDateStr(mon),
        end_date: todayStr,
        label: 'This Week',
        period: 'this_week'
      };
    }

    if (p === 'last_week') {
      const dayOfWeek = today.getDay();
      const distToMon = (dayOfWeek + 6) % 7;
      const prevMon = new Date(today);
      prevMon.setDate(prevMon.getDate() - distToMon - 7);
      const prevSun = new Date(prevMon);
      prevSun.setDate(prevSun.getDate() + 6);
      return {
        start_date: formatDateStr(prevMon),
        end_date: formatDateStr(prevSun),
        label: 'Last Week',
        period: 'last_week'
      };
    }

    if (p === 'this_month') {
      const first = new Date(today.getFullYear(), today.getMonth(), 1);
      return {
        start_date: formatDateStr(first),
        end_date: todayStr,
        label: 'This Month',
        period: 'this_month'
      };
    }

    if (p === 'last_month') {
      const firstOfPrevMonth = new Date(today.getFullYear(), today.getMonth() - 1, 1);
      const lastOfPrevMonth = new Date(today.getFullYear(), today.getMonth(), 0);
      return {
        start_date: formatDateStr(firstOfPrevMonth),
        end_date: formatDateStr(lastOfPrevMonth),
        label: 'Last Month',
        period: 'last_month'
      };
    }

    let days = 7;
    if (p === 'last_30_days' || p === '30d' || p === '30') days = 30;
    else if (p === 'last_90_days' || p === '90d' || p === '90') days = 90;
    else if (p === 'last_7_days' || p === '7d' || p === '7') days = 7;

    const startD = new Date(today);
    startD.setDate(startD.getDate() - (days - 1));

    return {
      start_date: formatDateStr(startD),
      end_date: todayStr,
      label: `Last ${days} Days`,
      period: `last_${days}_days`
    };
  }

  // ==========================================================================
  // 1. MAIN SUMMARY
  // ==========================================================================

  async getSummary(userId, query = {}) {
    const period = this.resolvePeriod(query.period, query.start_date, query.end_date);
    const { start_date, end_date } = period;

    const [
      learning,
      coding,
      tasks,
      habits,
      fitness,
      activity,
      nutrition,
      weight,
      goals,
      settings
    ] = await Promise.all([
      analyticsRepo.getLearningStats(userId, start_date, end_date),
      analyticsRepo.getCodingStats(userId, start_date, end_date),
      analyticsRepo.getTaskStats(userId, start_date, end_date),
      analyticsRepo.getHabitStats(userId, start_date, end_date),
      analyticsRepo.getFitnessStats(userId, start_date, end_date),
      analyticsRepo.getActivityStats(userId, start_date, end_date),
      analyticsRepo.getNutritionStats(userId, start_date, end_date),
      analyticsRepo.getWeightStats(userId, start_date, end_date),
      this.getGoalAnalytics(userId),
      analyticsRepo.getUserSettings(userId)
    ]);

    // Streaks for habits
    const habitStreaks = await analyticsRepo.getHabitStreaks(userId);

    // Optional transparent productivity score
    let productivityScore = null;
    if (settings && (settings.is_score_enabled === 1 || settings.is_score_enabled === true)) {
      const studyWeight = Number(settings.study_weight || 0.35);
      const codingWeight = Number(settings.coding_weight || 0.25);
      const habitWeight = Number(settings.habits_weight || 0.20);
      const taskWeight = Number(settings.tasks_weight || 0.10);
      const fitnessWeight = Number(settings.fitness_weight || 0.10);

      // Compute targets based on period length
      const startD = new Date(start_date + 'T00:00:00');
      const endD = new Date(end_date + 'T00:00:00');
      const daysCount = Math.max(1, Math.round((endD - startD) / (1000 * 60 * 60 * 24)) + 1);

      const targetDailyStudyHours = Number(settings.target_study_hours_daily || 4.0);
      const targetStudyMinutes = targetDailyStudyHours * 60 * daysCount;
      const targetCodingMinutes = 60 * daysCount;
      const targetHabits = Math.max(1, habits.active_habits * daysCount);
      const targetTasks = Math.max(1, tasks.created || daysCount);
      const targetWorkouts = Math.max(1, Math.round((daysCount / 7) * 4));

      const studyProg = targetStudyMinutes > 0 ? Math.min(1, learning.study_minutes / targetStudyMinutes) : 0;
      const codingProg = targetCodingMinutes > 0 ? Math.min(1, coding.coding_minutes / targetCodingMinutes) : 0;
      const habitProg = Math.min(1, habits.completed / targetHabits);
      const taskProg = Math.min(1, tasks.completed / targetTasks);
      const fitnessProg = Math.min(1, fitness.workouts / targetWorkouts);

      const scoreVal = Math.round(
        (studyProg * studyWeight +
         codingProg * codingWeight +
         habitProg * habitWeight +
         taskProg * taskWeight +
         fitnessProg * fitnessWeight) * 100
      );

      productivityScore = {
        is_enabled: true,
        score: Math.min(100, scoreVal),
        weights: {
          study: studyWeight,
          coding: codingWeight,
          habits: habitWeight,
          tasks: taskWeight,
          fitness: fitnessWeight
        },
        components: {
          study_progress: Math.round(studyProg * 100),
          coding_progress: Math.round(codingProg * 100),
          habit_progress: Math.round(habitProg * 100),
          task_progress: Math.round(taskProg * 100),
          fitness_progress: Math.round(fitnessProg * 100)
        }
      };
    } else {
      productivityScore = {
        is_enabled: false,
        score: null
      };
    }

    return {
      period: {
        start_date: period.start_date,
        end_date: period.end_date,
        label: period.label,
        period_type: period.period
      },
      learning: {
        study_minutes: learning.study_minutes,
        study_hours: learning.study_hours,
        sessions: learning.sessions,
        average_session_minutes: learning.average_session_minutes
      },
      coding: {
        coding_minutes: coding.coding_minutes,
        coding_hours: coding.coding_hours,
        problems_solved: coding.problems_solved,
        days_active: coding.days_active
      },
      tasks: {
        created: tasks.created,
        completed: tasks.completed,
        pending: tasks.pending,
        completion_rate: tasks.completion_rate
      },
      habits: {
        completed: habits.completed,
        completion_rate: habits.completion_rate,
        current_streak_best: habitStreaks.current_streak_best
      },
      fitness: {
        workouts: fitness.workouts,
        duration_minutes: fitness.duration_minutes,
        duration_hours: fitness.duration_hours,
        sets: fitness.sets,
        volume_kg: fitness.volume_kg
      },
      activity: {
        steps: activity.steps,
        active_days: activity.active_days
      },
      nutrition: {
        calories_consumed: nutrition.calories_consumed,
        protein_g: nutrition.protein_g,
        carbs_g: nutrition.carbs_g,
        fat_g: nutrition.fat_g
      },
      weight: {
        starting_weight_kg: weight.starting_weight_kg,
        ending_weight_kg: weight.ending_weight_kg,
        change_kg: weight.change_kg
      },
      goals: {
        total: goals.total,
        active: goals.active,
        completed: goals.completed,
        average_progress: goals.average_progress
      },
      productivity_score: productivityScore
    };
  }

  // ==========================================================================
  // 2. DAILY TRENDS (CONTINUOUS CALENDAR DATES, ZERO-FILLED)
  // ==========================================================================

  async getTrends(userId, query = {}) {
    let days = 7;
    if (query.period === '30' || query.period === '30d' || query.period === 'last_30_days') days = 30;
    else if (query.period === '90' || query.period === '90d' || query.period === 'last_90_days') days = 90;
    else if (query.period === '7' || query.period === '7d' || query.period === 'last_7_days') days = 7;

    const period = (query.start_date && query.end_date)
      ? this.resolvePeriod('custom', query.start_date, query.end_date)
      : this.resolvePeriod(`last_${days}_days`);

    const { start_date, end_date } = period;
    const allDates = generateDateRange(start_date, end_date);

    const [
      dailyLearning,
      dailyCoding,
      dailyTasks,
      dailyHabits,
      dailyFitness,
      dailyMetrics,
      dailyNutrition
    ] = await Promise.all([
      analyticsRepo.getDailyLearning(userId, start_date, end_date),
      analyticsRepo.getDailyCoding(userId, start_date, end_date),
      analyticsRepo.getDailyTasks(userId, start_date, end_date),
      analyticsRepo.getDailyHabits(userId, start_date, end_date),
      analyticsRepo.getDailyFitness(userId, start_date, end_date),
      analyticsRepo.getDailyMetrics(userId, start_date, end_date),
      analyticsRepo.getDailyNutrition(userId, start_date, end_date)
    ]);

    // Build lookup maps
    const learningMap = new Map(dailyLearning.map(r => [r.date, r]));
    const codingMap = new Map(dailyCoding.map(r => [r.date, r]));
    const taskMap = new Map(dailyTasks.map(r => [r.date, r]));
    const habitMap = new Map(dailyHabits.map(r => [r.date, r]));
    const fitnessMap = new Map(dailyFitness.map(r => [r.date, r]));
    const metricsMap = new Map(dailyMetrics.map(r => [r.date, r]));
    const nutritionMap = new Map(dailyNutrition.map(r => [r.date, r]));

    const trends = allDates.map(date => {
      const l = learningMap.get(date);
      const c = codingMap.get(date);
      const t = taskMap.get(date);
      const h = habitMap.get(date);
      const f = fitnessMap.get(date);
      const m = metricsMap.get(date);
      const n = nutritionMap.get(date);

      return {
        date,
        study_minutes: l ? l.study_minutes : 0,
        coding_minutes: c ? c.coding_minutes : 0,
        coding_problems: c ? c.coding_problems : 0,
        tasks_completed: t ? t.tasks_completed : 0,
        habits_completed: h ? h.habits_completed : 0,
        workouts: f ? f.workouts : 0,
        steps: m ? m.steps : 0,
        calories: n ? n.calories : 0,
        weight_kg: (m && m.weight_kg !== null && m.weight_kg !== undefined) ? Number(m.weight_kg) : null
      };
    });

    return trends;
  }

  // ==========================================================================
  // 3. TIME DISTRIBUTION
  // ==========================================================================

  async getTimeDistribution(userId, query = {}) {
    const period = this.resolvePeriod(query.period, query.start_date, query.end_date);
    const { start_date, end_date } = period;

    const [learning, coding, fitness] = await Promise.all([
      analyticsRepo.getLearningStats(userId, start_date, end_date),
      analyticsRepo.getCodingStats(userId, start_date, end_date),
      analyticsRepo.getFitnessStats(userId, start_date, end_date)
    ]);

    const studyMinutes = learning.study_minutes;
    const codingMinutes = coding.coding_minutes;
    const fitnessMinutes = fitness.duration_minutes;
    const totalTracked = studyMinutes + codingMinutes + fitnessMinutes;

    return {
      period: {
        start_date,
        end_date,
        label: period.label
      },
      study_minutes: studyMinutes,
      coding_minutes: codingMinutes,
      fitness_minutes: fitnessMinutes,
      total_tracked_minutes: totalTracked,
      total_tracked_hours: Math.round((totalTracked / 60) * 100) / 100,
      study_percentage: totalTracked > 0 ? Math.round((studyMinutes / totalTracked) * 1000) / 10 : 0,
      coding_percentage: totalTracked > 0 ? Math.round((codingMinutes / totalTracked) * 1000) / 10 : 0,
      fitness_percentage: totalTracked > 0 ? Math.round((fitnessMinutes / totalTracked) * 1000) / 10 : 0
    };
  }

  // ==========================================================================
  // 4. DOMAIN ANALYTICS (LEARNING, CODING, PRODUCTIVITY, FITNESS, NUTRITION, WEIGHT)
  // ==========================================================================

  async getLearningAnalytics(userId, query = {}) {
    const period = this.resolvePeriod(query.period, query.start_date, query.end_date);
    const { start_date, end_date } = period;

    const [stats, subjects, sessionTypes, dailyTrend] = await Promise.all([
      analyticsRepo.getLearningStats(userId, start_date, end_date),
      analyticsRepo.getLearningBySubject(userId, start_date, end_date),
      analyticsRepo.getLearningBySessionType(userId, start_date, end_date),
      analyticsRepo.getDailyLearning(userId, start_date, end_date)
    ]);

    const allDates = generateDateRange(start_date, end_date);
    const trendMap = new Map(dailyTrend.map(r => [r.date, r]));
    const continuousTrend = allDates.map(d => ({
      date: d,
      study_minutes: trendMap.get(d)?.study_minutes || 0,
      sessions: trendMap.get(d)?.sessions || 0
    }));

    const topSubject = subjects.length > 0 ? {
      subject_id: subjects[0].subject_id,
      subject_name: subjects[0].subject_name,
      study_minutes: subjects[0].study_minutes
    } : null;

    return {
      period: { start_date, end_date, label: period.label },
      study_hours: stats.study_hours,
      study_minutes: stats.study_minutes,
      sessions: stats.sessions,
      average_session_minutes: stats.average_session_minutes,
      study_by_subject: subjects,
      study_by_session_type: sessionTypes,
      daily_trend: continuousTrend,
      most_studied_subject: topSubject
    };
  }

  async getCodingAnalytics(userId, query = {}) {
    const period = this.resolvePeriod(query.period, query.start_date, query.end_date);
    const { start_date, end_date } = period;

    const [stats, platforms, topics, dailyTrend, streaks] = await Promise.all([
      analyticsRepo.getCodingStats(userId, start_date, end_date),
      analyticsRepo.getCodingByPlatform(userId, start_date, end_date),
      analyticsRepo.getCodingByTopic(userId, start_date, end_date),
      analyticsRepo.getDailyCoding(userId, start_date, end_date),
      analyticsRepo.getCodingStreaks(userId)
    ]);

    const allDates = generateDateRange(start_date, end_date);
    const trendMap = new Map(dailyTrend.map(r => [r.date, r]));
    const continuousTrend = allDates.map(d => ({
      date: d,
      coding_minutes: trendMap.get(d)?.coding_minutes || 0,
      problems_solved: trendMap.get(d)?.coding_problems || 0
    }));

    return {
      period: { start_date, end_date, label: period.label },
      problems_solved: stats.problems_solved,
      coding_hours: stats.coding_hours,
      coding_minutes: stats.coding_minutes,
      active_days: stats.days_active,
      difficulty_breakdown: {
        easy: stats.easy_problems,
        medium: stats.medium_problems,
        hard: stats.hard_problems
      },
      platform_breakdown: platforms,
      topic_breakdown: topics,
      daily_trend: continuousTrend,
      current_streak: streaks.current_streak,
      longest_streak: streaks.longest_streak
    };
  }

  async getProductivityAnalytics(userId, query = {}) {
    const period = this.resolvePeriod(query.period, query.start_date, query.end_date);
    const { start_date, end_date } = period;

    const [tasks, habits, dailyTasks, dailyHabits, streaks] = await Promise.all([
      analyticsRepo.getTaskStats(userId, start_date, end_date),
      analyticsRepo.getHabitStats(userId, start_date, end_date),
      analyticsRepo.getDailyTasks(userId, start_date, end_date),
      analyticsRepo.getDailyHabits(userId, start_date, end_date),
      analyticsRepo.getHabitStreaks(userId)
    ]);

    const allDates = generateDateRange(start_date, end_date);
    const taskMap = new Map(dailyTasks.map(r => [r.date, r.tasks_completed]));
    const habitMap = new Map(dailyHabits.map(r => [r.date, r.habits_completed]));

    const dailyTrend = allDates.map(d => ({
      date: d,
      tasks_completed: taskMap.get(d) || 0,
      habits_completed: habitMap.get(d) || 0
    }));

    return {
      period: { start_date, end_date, label: period.label },
      tasks: {
        created: tasks.created,
        completed: tasks.completed,
        pending: tasks.pending,
        cancelled: tasks.cancelled,
        completion_rate: tasks.completion_rate
      },
      habits: {
        completed: habits.completed,
        active_habits: habits.active_habits,
        completion_rate: habits.completion_rate,
        current_streak_best: streaks.current_streak_best,
        longest_streak_best: streaks.longest_streak_best
      },
      daily_completion_trend: dailyTrend
    };
  }

  async getFitnessAnalytics(userId, query = {}) {
    const period = this.resolvePeriod(query.period, query.start_date, query.end_date);
    const { start_date, end_date } = period;

    const [stats, muscleGroups, workoutTypes, dailyTrend] = await Promise.all([
      analyticsRepo.getFitnessStats(userId, start_date, end_date),
      analyticsRepo.getFitnessByMuscleGroup(userId, start_date, end_date),
      analyticsRepo.getFitnessByWorkoutType(userId, start_date, end_date),
      analyticsRepo.getDailyFitness(userId, start_date, end_date)
    ]);

    const allDates = generateDateRange(start_date, end_date);
    const trendMap = new Map(dailyTrend.map(r => [r.date, r]));
    const continuousTrend = allDates.map(d => ({
      date: d,
      workouts: trendMap.get(d)?.workouts || 0,
      duration_minutes: trendMap.get(d)?.duration_minutes || 0
    }));

    return {
      period: { start_date, end_date, label: period.label },
      workout_count: stats.workouts,
      workout_duration_minutes: stats.duration_minutes,
      workout_duration_hours: stats.duration_hours,
      total_sets: stats.sets,
      total_reps: stats.reps,
      total_volume_kg: stats.volume_kg,
      calories_burned: stats.calories_burned,
      muscle_group_distribution: muscleGroups,
      workout_type_breakdown: workoutTypes,
      daily_trend: continuousTrend
    };
  }

  async getNutritionAnalytics(userId, query = {}) {
    const period = this.resolvePeriod(query.period, query.start_date, query.end_date);
    const { start_date, end_date } = period;

    const [stats, dailyTrend, userSettings] = await Promise.all([
      analyticsRepo.getNutritionStats(userId, start_date, end_date),
      analyticsRepo.getDailyNutrition(userId, start_date, end_date),
      analyticsRepo.getUserSettings(userId)
    ]);

    const targetDaily = Number(userSettings?.target_calories_daily || 2200);
    const allDates = generateDateRange(start_date, end_date);
    const trendMap = new Map(dailyTrend.map(r => [r.date, r]));

    const continuousTrend = allDates.map(d => {
      const n = trendMap.get(d);
      return {
        date: d,
        calories: n ? n.calories : 0,
        protein_g: n ? n.protein_g : 0,
        carbs_g: n ? n.carbs_g : 0,
        fat_g: n ? n.fat_g : 0,
        fiber_g: n ? n.fiber_g : 0,
        target_calories: targetDaily
      };
    });

    return {
      period: { start_date, end_date, label: period.label },
      calories_consumed: stats.calories_consumed,
      average_daily_calories: stats.average_calories,
      protein_g: stats.protein_g,
      carbs_g: stats.carbs_g,
      fat_g: stats.fat_g,
      fiber_g: stats.fiber_g,
      days_tracked: stats.days_tracked,
      target_calories: targetDaily,
      target_comparison: {
        target_calories: targetDaily,
        average_calories: stats.average_calories,
        difference: Math.round((stats.average_calories - targetDaily) * 100) / 100
      },
      daily_trend: continuousTrend
    };
  }

  async getWeightAnalytics(userId, query = {}) {
    const period = this.resolvePeriod(query.period, query.start_date, query.end_date);
    const { start_date, end_date } = period;

    const [stats, history, userSettings] = await Promise.all([
      analyticsRepo.getWeightStats(userId, start_date, end_date),
      analyticsRepo.getWeightHistory(userId, start_date, end_date),
      analyticsRepo.getUserSettings(userId)
    ]);

    const historyWithMA = history.map((item, idx) => {
      const itemDate = new Date(item.date + 'T00:00:00');
      const windowStart = new Date(itemDate);
      windowStart.setDate(windowStart.getDate() - 6);

      const windowRecords = history.filter(r => {
        const d = new Date(r.date + 'T00:00:00');
        return d >= windowStart && d <= itemDate;
      });

      const avg = windowRecords.reduce((sum, r) => sum + r.weight_kg, 0) / windowRecords.length;
      return {
        date: item.date,
        weight_kg: item.weight_kg,
        moving_average_7d: Math.round(avg * 100) / 100
      };
    });

    return {
      period: { start_date, end_date, label: period.label },
      starting_weight_kg: stats.starting_weight_kg,
      ending_weight_kg: stats.ending_weight_kg,
      latest_recorded_weight_kg: stats.latest_recorded_weight_kg,
      total_change_kg: stats.total_change_kg,
      min_weight_kg: stats.min_weight_kg,
      max_weight_kg: stats.max_weight_kg,
      average_weight_kg: stats.average_weight_kg,
      number_of_records: stats.number_of_records,
      target_weight_kg: userSettings?.target_weight_kg ? Number(userSettings.target_weight_kg) : null,
      daily_trend: historyWithMA
    };
  }

  // ==========================================================================
  // 5. GOAL ANALYTICS
  // ==========================================================================

  async getGoalAnalytics(userId) {
    const rawGoals = await analyticsRepo.getRawGoals(userId);

    let activeCount = 0;
    let completedCount = 0;
    let cancelledCount = 0;
    let overdueCount = 0;
    let totalProgress = 0;

    const categoryMap = new Map();
    const sourceMap = new Map();
    const distribution = {
      range_0_25: 0,
      range_26_50: 0,
      range_51_75: 0,
      range_76_100: 0
    };

    for (const g of rawGoals) {
      if (g.status === 'completed') {
        completedCount++;
      } else if (g.status === 'cancelled') {
        cancelledCount++;
      } else if (g.status === 'active') {
        activeCount++;
        const prog = await goalProgressService.calculateProgress(g, userId);
        const pVal = prog.percentage || 0;
        totalProgress += pVal;

        if (prog.is_overdue) overdueCount++;

        if (pVal <= 25) distribution.range_0_25++;
        else if (pVal <= 50) distribution.range_26_50++;
        else if (pVal <= 75) distribution.range_51_75++;
        else distribution.range_76_100++;

        // Category breakdown
        const cat = g.category || 'other';
        const catData = categoryMap.get(cat) || { count: 0, total_progress: 0 };
        catData.count++;
        catData.total_progress += pVal;
        categoryMap.set(cat, catData);

        // Metric source breakdown
        const src = g.metric_source || 'manual_checkpoint';
        const srcData = sourceMap.get(src) || { count: 0, total_progress: 0 };
        srcData.count++;
        srcData.total_progress += pVal;
        sourceMap.set(src, srcData);
      }
    }

    const averageProgress = activeCount > 0 ? Math.round((totalProgress / activeCount) * 10) / 10 : 0;

    const categoryBreakdown = Array.from(categoryMap.entries()).map(([cat, data]) => ({
      category: cat,
      count: data.count,
      average_progress: Math.round((data.total_progress / data.count) * 10) / 10
    }));

    const sourceBreakdown = Array.from(sourceMap.entries()).map(([src, data]) => ({
      metric_source: src,
      count: data.count,
      average_progress: Math.round((data.total_progress / data.count) * 10) / 10
    }));

    return {
      total: rawGoals.length,
      active: activeCount,
      completed: completedCount,
      cancelled: cancelledCount,
      overdue: overdueCount,
      average_progress: averageProgress,
      category_breakdown: categoryBreakdown,
      metric_source_breakdown: sourceBreakdown,
      progress_distribution: distribution
    };
  }

  // ==========================================================================
  // 6. WEEKLY COMPARISON (CURRENT WEEK VS PREVIOUS WEEK)
  // ==========================================================================

  async getWeeklyComparison(userId) {
    const today = new Date();
    const todayStr = formatDateStr(today);

    // Current week: last 7 days (today - 6 to today)
    const curStartD = new Date(today);
    curStartD.setDate(curStartD.getDate() - 6);
    const curStartStr = formatDateStr(curStartD);

    // Previous week: prior 7 days (curStart - 7 to curStart - 1)
    const prevEndD = new Date(curStartD);
    prevEndD.setDate(prevEndD.getDate() - 1);
    const prevStartD = new Date(prevEndD);
    prevStartD.setDate(prevStartD.getDate() - 6);
    const prevStartStr = formatDateStr(prevStartD);
    const prevEndStr = formatDateStr(prevEndD);

    const [
      curLearn, prevLearn,
      curCode, prevCode,
      curTasks, prevTasks,
      curHabits, prevHabits,
      curFit, prevFit,
      curAct, prevAct,
      curNut, prevNut,
      curWeight, prevWeight
    ] = await Promise.all([
      analyticsRepo.getLearningStats(userId, curStartStr, todayStr),
      analyticsRepo.getLearningStats(userId, prevStartStr, prevEndStr),
      analyticsRepo.getCodingStats(userId, curStartStr, todayStr),
      analyticsRepo.getCodingStats(userId, prevStartStr, prevEndStr),
      analyticsRepo.getTaskStats(userId, curStartStr, todayStr),
      analyticsRepo.getTaskStats(userId, prevStartStr, prevEndStr),
      analyticsRepo.getHabitStats(userId, curStartStr, todayStr),
      analyticsRepo.getHabitStats(userId, prevStartStr, prevEndStr),
      analyticsRepo.getFitnessStats(userId, curStartStr, todayStr),
      analyticsRepo.getFitnessStats(userId, prevStartStr, prevEndStr),
      analyticsRepo.getActivityStats(userId, curStartStr, todayStr),
      analyticsRepo.getActivityStats(userId, prevStartStr, prevEndStr),
      analyticsRepo.getNutritionStats(userId, curStartStr, todayStr),
      analyticsRepo.getNutritionStats(userId, prevStartStr, prevEndStr),
      analyticsRepo.getWeightStats(userId, curStartStr, todayStr),
      analyticsRepo.getWeightStats(userId, prevStartStr, prevEndStr)
    ]);

    return {
      current_period: { start_date: curStartStr, end_date: todayStr, label: 'Current Week' },
      previous_period: { start_date: prevStartStr, end_date: prevEndStr, label: 'Previous Week' },
      study_hours: calculateChange(curLearn.study_hours, prevLearn.study_hours),
      study_minutes: calculateChange(curLearn.study_minutes, prevLearn.study_minutes),
      coding_problems: calculateChange(curCode.problems_solved, prevCode.problems_solved),
      coding_hours: calculateChange(curCode.coding_hours, prevCode.coding_hours),
      tasks_completed: calculateChange(curTasks.completed, prevTasks.completed),
      habits_completed: calculateChange(curHabits.completed, prevHabits.completed),
      workouts: calculateChange(curFit.workouts, prevFit.workouts),
      steps: calculateChange(curAct.steps, prevAct.steps),
      calories_consumed: calculateChange(curNut.calories_consumed, prevNut.calories_consumed),
      weight_change: {
        current_weight: curWeight.ending_weight_kg,
        previous_weight: prevWeight.ending_weight_kg,
        change: (curWeight.ending_weight_kg !== null && prevWeight.ending_weight_kg !== null)
          ? Math.round((curWeight.ending_weight_kg - prevWeight.ending_weight_kg) * 100) / 100
          : null
      }
    };
  }

  // ==========================================================================
  // 7. REPORTS (WEEKLY & MONTHLY)
  // ==========================================================================

  async getWeeklyReport(userId, query = {}) {
    const period = this.resolvePeriod(query.period || 'last_7_days', query.start_date, query.end_date);
    const summary = await this.getSummary(userId, { period: period.period, start_date: period.start_date, end_date: period.end_date });
    const comparison = await this.getWeeklyComparison(userId);
    const trends = await this.getTrends(userId, { start_date: period.start_date, end_date: period.end_date });

    return {
      report_type: 'weekly',
      period: period,
      summary: summary,
      comparison_with_previous_week: comparison,
      daily_trend: trends
    };
  }

  async getMonthlyReport(userId, query = {}) {
    const today = new Date();
    const year = parseInt(query.year || today.getFullYear(), 10);
    const month = parseInt(query.month || (today.getMonth() + 1), 10);

    if (isNaN(year) || year < 2000 || year > 2100) {
      const err = new Error('Invalid year provided');
      err.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw err;
    }
    if (isNaN(month) || month < 1 || month > 12) {
      const err = new Error('Invalid month provided (1-12)');
      err.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw err;
    }

    const firstDay = new Date(year, month - 1, 1);
    const lastDay = new Date(year, month, 0);
    const startDate = formatDateStr(firstDay);
    const endDate = formatDateStr(lastDay);

    const [summary, trends, subjects, platforms] = await Promise.all([
      this.getSummary(userId, { start_date: startDate, end_date: endDate }),
      this.getTrends(userId, { start_date: startDate, end_date: endDate }),
      analyticsRepo.getLearningBySubject(userId, startDate, endDate),
      analyticsRepo.getCodingByPlatform(userId, startDate, endDate)
    ]);

    // Build weekly breakdown chunks (weeks of 7 days)
    const weeklyBreakdown = [];
    let curWeekStart = new Date(firstDay);
    let weekIndex = 1;

    while (curWeekStart <= lastDay) {
      const curWeekEnd = new Date(curWeekStart);
      curWeekEnd.setDate(curWeekEnd.getDate() + 6);
      const boundedEnd = curWeekEnd > lastDay ? lastDay : curWeekEnd;

      const wStartStr = formatDateStr(curWeekStart);
      const wEndStr = formatDateStr(boundedEnd);

      // Filter daily trends for this week slice
      const weekDays = trends.filter(d => d.date >= wStartStr && d.date <= wEndStr);

      const wStudyMins = weekDays.reduce((acc, d) => acc + d.study_minutes, 0);
      const wProblems = weekDays.reduce((acc, d) => acc + d.coding_problems, 0);
      const wTasks = weekDays.reduce((acc, d) => acc + d.tasks_completed, 0);
      const wHabits = weekDays.reduce((acc, d) => acc + d.habits_completed, 0);
      const wWorkouts = weekDays.reduce((acc, d) => acc + d.workouts, 0);
      const wSteps = weekDays.reduce((acc, d) => acc + d.steps, 0);

      weeklyBreakdown.push({
        week_number: weekIndex,
        label: `Week ${weekIndex}`,
        start_date: wStartStr,
        end_date: wEndStr,
        study_hours: Math.round((wStudyMins / 60) * 100) / 100,
        coding_problems: wProblems,
        tasks_completed: wTasks,
        habits_completed: wHabits,
        workouts: wWorkouts,
        steps: wSteps
      });

      weekIndex++;
      curWeekStart.setDate(curWeekStart.getDate() + 7);
    }

    return {
      report_type: 'monthly',
      period: {
        year,
        month,
        start_date: startDate,
        end_date: endDate,
        label: `${firstDay.toLocaleString('default', { month: 'long' })} ${year}`
      },
      learning_summary: {
        study_hours: summary.learning.study_hours,
        sessions: summary.learning.sessions,
        average_session_minutes: summary.learning.average_session_minutes,
        top_subject: subjects[0]?.subject_name || null
      },
      coding_summary: {
        coding_hours: summary.coding.coding_hours,
        problems_solved: summary.coding.problems_solved,
        days_active: summary.coding.days_active,
        top_platform: platforms[0]?.platform || null
      },
      tasks_habits_summary: {
        tasks_completed: summary.tasks.completed,
        tasks_created: summary.tasks.created,
        task_completion_rate: summary.tasks.completion_rate,
        habits_completed: summary.habits.completed,
        habit_completion_rate: summary.habits.completion_rate
      },
      fitness_summary: {
        workouts: summary.fitness.workouts,
        duration_minutes: summary.fitness.duration_minutes,
        total_volume_kg: summary.fitness.volume_kg
      },
      nutrition_summary: {
        calories_consumed: summary.nutrition.calories_consumed,
        protein_g: summary.nutrition.protein_g
      },
      weight_summary: {
        starting_weight_kg: summary.weight.starting_weight_kg,
        ending_weight_kg: summary.weight.ending_weight_kg,
        change_kg: summary.weight.change_kg
      },
      goals_summary: summary.goals,
      daily_activity_trend: trends,
      weekly_breakdown: weeklyBreakdown
    };
  }

  // ==========================================================================
  // 8. FACTUAL INSIGHTS (RULE-BASED, OBJECTIVE ONLY)
  // ==========================================================================

  async getInsights(userId, query = {}) {
    const comparison = await this.getWeeklyComparison(userId);
    const summary = await this.getSummary(userId, { period: 'last_7_days' });

    const observations = [];

    // 1. Study time comparison
    if (comparison.study_hours.previous > 0 && comparison.study_hours.change_percentage !== null) {
      const pct = Math.abs(comparison.study_hours.change_percentage);
      const dir = comparison.study_hours.change >= 0 ? 'increased' : 'decreased';
      observations.push(`Study time ${dir} by ${pct}% compared with the previous week (${comparison.study_hours.current}h vs ${comparison.study_hours.previous}h).`);
    } else if (summary.learning.study_hours > 0) {
      observations.push(`Recorded ${summary.learning.study_hours} study hours across ${summary.learning.sessions} sessions during this period.`);
    }

    // 2. Coding activity
    if (comparison.coding_problems.previous > 0 && comparison.coding_problems.change_percentage !== null) {
      const pct = Math.abs(comparison.coding_problems.change_percentage);
      const dir = comparison.coding_problems.change >= 0 ? 'increased' : 'decreased';
      observations.push(`Coding problems solved ${dir} by ${pct}% (${comparison.coding_problems.current} vs ${comparison.coding_problems.previous}).`);
    } else if (summary.coding.problems_solved > 0) {
      observations.push(`Solved ${summary.coding.problems_solved} coding problems across ${summary.coding.days_active} active coding days.`);
    }

    // 3. Workouts
    if (summary.fitness.workouts > 0) {
      observations.push(`Recorded ${summary.fitness.workouts} workout sessions totaling ${summary.fitness.duration_minutes} minutes and ${summary.fitness.volume_kg.toLocaleString()} kg total volume.`);
    }

    // 4. Tasks and habits
    if (summary.tasks.completed > 0 || summary.habits.completed > 0) {
      observations.push(`Completed ${summary.tasks.completed} tasks (${summary.tasks.completion_rate}% completion rate) and logged ${summary.habits.completed} habit completions.`);
    }

    // 5. Weight change
    if (summary.weight.change_kg !== null && summary.weight.starting_weight_kg !== null) {
      const sign = summary.weight.change_kg > 0 ? '+' : '';
      observations.push(`Recorded scale weight changed by ${sign}${summary.weight.change_kg} kg during this period (${summary.weight.starting_weight_kg} kg to ${summary.weight.ending_weight_kg} kg).`);
    }

    // 6. Calorie intake
    if (summary.nutrition.calories_consumed > 0) {
      observations.push(`Total logged nutrition intake was ${Math.round(summary.nutrition.calories_consumed).toLocaleString()} kcal with ${summary.nutrition.protein_g}g protein.`);
    }

    if (observations.length === 0) {
      observations.push('Insufficient data for comparison.');
    }

    return {
      period: summary.period,
      insights_count: observations.length,
      observations: observations,
      disclaimer: 'These factual observations are rule-based summaries of recorded activity and do not constitute physiological or medical evaluations.'
    };
  }

  // ==========================================================================
  // 9. DAILY SNAPSHOT MANAGEMENT
  // ==========================================================================

  async getDailySnapshot(userId, dateStr) {
    const validDate = validateDate(dateStr, 'date');
    const snapshot = await analyticsRepo.getSnapshot(userId, validDate);
    if (!snapshot) {
      // Calculate live on the fly if not cached
      return this.refreshDailySnapshot(userId, validDate);
    }
    return snapshot;
  }

  async refreshDailySnapshot(userId, dateStr) {
    const validDate = validateDate(dateStr, 'date');

    const [
      learning,
      coding,
      tasks,
      habits,
      fitness,
      metrics,
      nutrition,
      settings
    ] = await Promise.all([
      analyticsRepo.getLearningStats(userId, validDate, validDate),
      analyticsRepo.getCodingStats(userId, validDate, validDate),
      analyticsRepo.getTaskStats(userId, validDate, validDate),
      analyticsRepo.getHabitStats(userId, validDate, validDate),
      analyticsRepo.getFitnessStats(userId, validDate, validDate),
      analyticsRepo.getDailyMetrics(userId, validDate, validDate),
      analyticsRepo.getNutritionStats(userId, validDate, validDate),
      analyticsRepo.getUserSettings(userId)
    ]);

    const dayMetrics = metrics[0] || {};
    const habitsCount = habits.active_habits;

    // Optional score calculation for the single day
    let score = null;
    if (settings && (settings.is_score_enabled === 1 || settings.is_score_enabled === true)) {
      const sw = Number(settings.study_weight || 0.35);
      const cw = Number(settings.coding_weight || 0.25);
      const hw = Number(settings.habits_weight || 0.20);
      const tw = Number(settings.tasks_weight || 0.10);
      const fw = Number(settings.fitness_weight || 0.10);

      const targetMins = Number(settings.target_study_hours_daily || 4.0) * 60;
      const studyP = targetMins > 0 ? Math.min(1, learning.study_minutes / targetMins) : 0;
      const codingP = Math.min(1, coding.coding_minutes / 60);
      const habitP = habitsCount > 0 ? Math.min(1, habits.completed / habitsCount) : 0;
      const taskP = Math.min(1, tasks.completed / Math.max(1, tasks.created || 1));
      const fitP = Math.min(1, fitness.workouts / 1);

      score = Math.round((studyP * sw + codingP * cw + habitP * hw + taskP * tw + fitP * fw) * 100);
    }

    const snapshotData = {
      study_minutes_total: learning.study_minutes,
      coding_minutes_total: coding.coding_minutes,
      dsa_problems_total: coding.problems_solved,
      tasks_completed_count: tasks.completed,
      habits_completed_count: habits.completed,
      habits_total_count: habitsCount,
      step_count_total: dayMetrics.steps || 0,
      workout_minutes_total: fitness.duration_minutes,
      weight_kg: dayMetrics.weight_kg !== undefined ? dayMetrics.weight_kg : null,
      calories_consumed: nutrition.calories_consumed,
      calories_burned: fitness.calories_burned || 0,
      protein_consumed_g: nutrition.protein_g,
      carbs_consumed_g: nutrition.carbs_g,
      fat_consumed_g: nutrition.fat_g,
      fiber_consumed_g: nutrition.fiber_g,
      calculated_productivity_score: score
    };

    return analyticsRepo.upsertSnapshot(userId, validDate, snapshotData);
  }

  // ==========================================================================
  // 10. CSV EXPORT
  // ==========================================================================

  async exportCsv(userId, query = {}) {
    const period = this.resolvePeriod(query.period, query.start_date, query.end_date);
    const trends = await this.getTrends(userId, { start_date: period.start_date, end_date: period.end_date });

    const headers = [
      'date',
      'study_minutes',
      'coding_minutes',
      'coding_problems',
      'tasks_completed',
      'habits_completed',
      'workouts',
      'steps',
      'calories',
      'weight_kg'
    ];

    const lines = [headers.join(',')];

    for (const row of trends) {
      const line = [
        row.date,
        row.study_minutes,
        row.coding_minutes,
        row.coding_problems,
        row.tasks_completed,
        row.habits_completed,
        row.workouts,
        row.steps,
        row.calories,
        row.weight_kg !== null ? row.weight_kg : ''
      ].join(',');
      lines.push(line);
    }

    return {
      filename: `analytics_export_${period.start_date}_${period.end_date}.csv`,
      csv: lines.join('\n')
    };
  }
}

module.exports = new AnalyticsService();
