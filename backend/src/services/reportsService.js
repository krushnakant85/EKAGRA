/**
 * Student Life OS - Progress Reports Service
 * Module 25: Progress Reports & Period Comparisons
 *
 * Core reporting engine:
 * - Resolves reporting periods and immediately preceding equivalent periods
 * - Aggregates domain metrics via analyticsRepository, reportsRepository, and goalProgressService
 * - Calculates absolute and percentage changes safely without NaN / Infinity
 * - Constructs transparent scorecards and factual observations
 * - Generates injection-safe CSV exports
 */

const analyticsRepo = require('../repositories/analyticsRepository');
const analyticsService = require('./analyticsService');
const reportsRepo = require('../repositories/reportsRepository');
const goalProgressService = require('./goalProgressService');
const { HTTP_STATUS } = require('../config/constants');

const pad = (n) => String(n).padStart(2, '0');
const formatDateStr = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/**
 * Get current calendar date in Indian Standard Time (Asia/Kolkata, UTC+05:30)
 * or parse a custom reference date for deterministic testing.
 * @param {string|Date|null} [referenceDate]
 * @returns {Date}
 */
const getTodayInIST = (referenceDate = null) => {
  if (referenceDate) {
    if (typeof referenceDate === 'string') {
      const parts = referenceDate.trim().split('-');
      return new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
    }
    return new Date(referenceDate);
  }
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  });
  const parts = formatter.formatToParts(new Date());
  const y = parseInt(parts.find(p => p.type === 'year').value, 10);
  const m = parseInt(parts.find(p => p.type === 'month').value, 10);
  const d = parseInt(parts.find(p => p.type === 'day').value, 10);
  return new Date(y, m - 1, d);
};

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
 * Neutralize formula injection in CSV cells while preserving valid numbers
 * @param {*} value
 * @returns {string}
 */
const escapeCsvCell = (value) => {
  if (value === null || value === undefined) {
    return '""';
  }
  const str = String(value);

  // If strictly numeric (including negative numbers like -10.5), output directly
  if (/^-?\d+(\.\d+)?$/.test(str.trim())) {
    return str.trim();
  }

  // If starts with dangerous spreadsheet formula triggers, prefix with single quote
  let sanitized = str;
  if (/^[=+\-@\t\r]/.test(sanitized)) {
    sanitized = `'${sanitized}`;
  }

  // Escape internal double quotes
  return `"${sanitized.replace(/"/g, '""')}"`;
};

class ReportsService {
  /**
   * Resolve selected reporting period and its immediately preceding equivalent period
   * @param {string} periodStr
   * @param {string} [startDateInput]
   * @param {string} [endDateInput]
   * @returns {object} { current: { start_date, end_date, days, label, period }, previous: { start_date, end_date, days, label } }
   */
  resolveComparisonPeriods(periodStr, startDateInput, endDateInput, referenceDate = null) {
    const today = getTodayInIST(referenceDate);
    const todayStr = formatDateStr(today);

    // 1. Custom Date Range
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
      const diffDays = Math.round((eDate - sDate) / (1000 * 60 * 60 * 24)) + 1;

      if (diffDays > 366) {
        const error = new Error('Reporting date range cannot exceed 366 days');
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }

      // Preceding period: same number of days immediately preceding start_date
      const prevEnd = new Date(sDate);
      prevEnd.setDate(prevEnd.getDate() - 1);
      const prevStart = new Date(prevEnd);
      prevStart.setDate(prevStart.getDate() - (diffDays - 1));

      return {
        current: {
          start_date: s,
          end_date: e,
          days: diffDays,
          label: `Custom (${s} to ${e})`,
          period: 'custom'
        },
        previous: {
          start_date: formatDateStr(prevStart),
          end_date: formatDateStr(prevEnd),
          days: diffDays,
          label: `Prior ${diffDays} Days (${formatDateStr(prevStart)} to ${formatDateStr(prevEnd)})`
        }
      };
    }

    const p = String(periodStr || 'this_week').toLowerCase().trim();

    // 2. This Week (Monday of current week to today)
    if (p === 'this_week') {
      const dayOfWeek = today.getDay(); // 0 is Sunday, 1 is Monday
      const distToMon = (dayOfWeek + 6) % 7;
      const mon = new Date(today);
      mon.setDate(mon.getDate() - distToMon);

      const daysCount = distToMon + 1;

      // Prior week: Monday of previous week to the equivalent day of that week
      const prevMon = new Date(mon);
      prevMon.setDate(prevMon.getDate() - 7);
      const prevEnd = new Date(prevMon);
      prevEnd.setDate(prevEnd.getDate() + (daysCount - 1));

      return {
        current: {
          start_date: formatDateStr(mon),
          end_date: todayStr,
          days: daysCount,
          label: 'This Week',
          period: 'this_week'
        },
        previous: {
          start_date: formatDateStr(prevMon),
          end_date: formatDateStr(prevEnd),
          days: daysCount,
          label: 'Prior Week (Equivalent Days)'
        }
      };
    }

    // 3. Last Week (Full Monday-Sunday of previous week)
    if (p === 'last_week') {
      const dayOfWeek = today.getDay();
      const distToMon = (dayOfWeek + 6) % 7;
      const prevMon = new Date(today);
      prevMon.setDate(prevMon.getDate() - distToMon - 7);
      const prevSun = new Date(prevMon);
      prevSun.setDate(prevSun.getDate() + 6);

      // Prior to last week: 2 weeks ago Monday to Sunday
      const twoWeeksAgoMon = new Date(prevMon);
      twoWeeksAgoMon.setDate(twoWeeksAgoMon.getDate() - 7);
      const twoWeeksAgoSun = new Date(twoWeeksAgoMon);
      twoWeeksAgoSun.setDate(twoWeeksAgoSun.getDate() + 6);

      return {
        current: {
          start_date: formatDateStr(prevMon),
          end_date: formatDateStr(prevSun),
          days: 7,
          label: 'Last Week',
          period: 'last_week'
        },
        previous: {
          start_date: formatDateStr(twoWeeksAgoMon),
          end_date: formatDateStr(twoWeeksAgoSun),
          days: 7,
          label: 'Two Weeks Ago'
        }
      };
    }

    // 4. This Month (1st of month to today)
    if (p === 'this_month') {
      const firstCur = new Date(today.getFullYear(), today.getMonth(), 1);
      const curDays = today.getDate();

      // Preceding period: 1st of previous month to equivalent day (capped by last day of previous month)
      const firstPrev = new Date(today.getFullYear(), today.getMonth() - 1, 1);
      const lastPrev = new Date(today.getFullYear(), today.getMonth(), 0);
      const prevEndDay = Math.min(curDays, lastPrev.getDate());
      const endPrev = new Date(today.getFullYear(), today.getMonth() - 1, prevEndDay);

      return {
        current: {
          start_date: formatDateStr(firstCur),
          end_date: todayStr,
          days: curDays,
          label: 'This Month',
          period: 'this_month'
        },
        previous: {
          start_date: formatDateStr(firstPrev),
          end_date: formatDateStr(endPrev),
          days: prevEndDay,
          label: 'Prior Month (Equivalent Days)'
        }
      };
    }

    // 5. Last Month (Full calendar month)
    if (p === 'last_month') {
      const firstPrev = new Date(today.getFullYear(), today.getMonth() - 1, 1);
      const lastPrev = new Date(today.getFullYear(), today.getMonth(), 0);
      const prevDays = lastPrev.getDate();

      // Two months ago full calendar month
      const firstTwoAgo = new Date(today.getFullYear(), today.getMonth() - 2, 1);
      const lastTwoAgo = new Date(today.getFullYear(), today.getMonth() - 1, 0);
      const twoAgoDays = lastTwoAgo.getDate();

      return {
        current: {
          start_date: formatDateStr(firstPrev),
          end_date: formatDateStr(lastPrev),
          days: prevDays,
          label: 'Last Month',
          period: 'last_month'
        },
        previous: {
          start_date: formatDateStr(firstTwoAgo),
          end_date: formatDateStr(lastTwoAgo),
          days: twoAgoDays,
          label: 'Two Months Ago'
        }
      };
    }

    // 6. Last 7 Days, Last 30 Days, or Last 90 Days
    let days = 7;
    let label = 'Last 7 Days';
    let code = 'last_7_days';

    if (p === 'last_30_days' || p === '30d' || p === '30') {
      days = 30;
      label = 'Last 30 Days';
      code = 'last_30_days';
    } else if (p === 'last_90_days' || p === '90d' || p === '90') {
      days = 90;
      label = 'Last 90 Days';
      code = 'last_90_days';
    } else if (p === 'today') {
      days = 1;
      label = 'Today';
      code = 'today';
    }

    const curStart = new Date(today);
    curStart.setDate(curStart.getDate() - (days - 1));

    const prevEnd = new Date(curStart);
    prevEnd.setDate(prevEnd.getDate() - 1);
    const prevStart = new Date(prevEnd);
    prevStart.setDate(prevStart.getDate() - (days - 1));

    return {
      current: {
        start_date: formatDateStr(curStart),
        end_date: todayStr,
        days: days,
        label: label,
        period: code
      },
      previous: {
        start_date: formatDateStr(prevStart),
        end_date: formatDateStr(prevEnd),
        days: days,
        label: `Prior ${days} Days`
      }
    };
  }

  /**
   * Safely calculate period comparison change and percentage
   * @param {number} current
   * @param {number} previous
   * @param {string} [unit='']
   * @param {boolean} [higherIsBetter=true]
   * @returns {object}
   */
  calculateMetricComparison(current, previous, unit = '', higherIsBetter = true) {
    const cur = Number(current || 0);
    const prev = Number(previous || 0);
    const absDiff = Math.round((cur - prev) * 100) / 100;

    let pctChange = null;
    let isNew = false;

    if (prev > 0) {
      pctChange = Math.round(((cur - prev) / prev) * 1000) / 10;
    } else if (prev === 0 && cur > 0) {
      isNew = true;
    } else if (prev === 0 && cur === 0) {
      pctChange = 0;
    }

    let status = 'neutral';
    if (absDiff !== 0) {
      if (higherIsBetter) {
        status = absDiff > 0 ? 'improved' : 'declined';
      } else {
        status = absDiff < 0 ? 'improved' : 'declined';
      }
    }

    return {
      current: cur,
      previous: prev,
      absolute_change: absDiff,
      percentage_change: pctChange,
      is_new: isNew,
      status: status,
      unit: unit
    };
  }

  /**
   * Build transparent observations and scorecard
   * @param {object} comparisons
   * @param {object} metadata
   * @returns {object}
   */
  generateScorecard(comparisons, metadata) {
    const improvements = [];
    const declines = [];
    const trackingGaps = [];
    const targets = [];

    // 1. Learning observations
    const studyHours = comparisons.learning.study_hours;
    if (studyHours.status === 'improved' && (studyHours.absolute_change >= 1 || studyHours.percentage_change >= 5)) {
      improvements.push({
        domain: 'learning',
        metric: 'Study Hours',
        summary: `Study time increased by ${studyHours.absolute_change}h${studyHours.percentage_change ? ` (+${studyHours.percentage_change}%)` : ''} compared to the previous period.`
      });
    } else if (studyHours.status === 'declined' && Math.abs(studyHours.absolute_change) >= 1) {
      declines.push({
        domain: 'learning',
        metric: 'Study Hours',
        summary: `Study time decreased by ${Math.abs(studyHours.absolute_change)}h${studyHours.percentage_change ? ` (${studyHours.percentage_change}%)` : ''} compared to the previous period.`
      });
    }
    if (studyHours.current === 0) {
      trackingGaps.push({
        domain: 'learning',
        summary: 'No study sessions recorded during this period.'
      });
    }

    // 2. Coding observations
    const codingProblems = comparisons.coding.problems_solved;
    const codingMins = comparisons.coding.coding_minutes;
    if (codingProblems.status === 'improved' && codingProblems.absolute_change > 0) {
      improvements.push({
        domain: 'coding',
        metric: 'Coding Problems',
        summary: `Solved ${codingProblems.absolute_change} more coding problem(s)${codingProblems.percentage_change ? ` (+${codingProblems.percentage_change}%)` : ''}.`
      });
    } else if (codingProblems.status === 'declined' && Math.abs(codingProblems.absolute_change) >= 2) {
      declines.push({
        domain: 'coding',
        metric: 'Coding Problems',
        summary: `Solved ${Math.abs(codingProblems.absolute_change)} fewer coding problem(s)${codingProblems.percentage_change ? ` (${codingProblems.percentage_change}%)` : ''}.`
      });
    }
    if (codingMins.current === 0 && codingProblems.current === 0) {
      trackingGaps.push({
        domain: 'coding',
        summary: 'No coding practice sessions logged during this period.'
      });
    }

    // 3. Tasks & Habits observations
    const tasksDone = comparisons.tasks_habits.tasks_completed;
    if (tasksDone.status === 'improved' && tasksDone.absolute_change > 0) {
      improvements.push({
        domain: 'tasks',
        metric: 'Tasks Completed',
        summary: `Completed ${tasksDone.absolute_change} more task(s)${tasksDone.percentage_change ? ` (+${tasksDone.percentage_change}%)` : ''}.`
      });
    } else if (tasksDone.status === 'declined' && Math.abs(tasksDone.absolute_change) >= 2) {
      declines.push({
        domain: 'tasks',
        metric: 'Tasks Completed',
        summary: `Completed ${Math.abs(tasksDone.absolute_change)} fewer task(s) than in the previous period.`
      });
    }

    const habitsDone = comparisons.tasks_habits.habits_completed;
    if (habitsDone.status === 'improved' && habitsDone.absolute_change > 0) {
      improvements.push({
        domain: 'habits',
        metric: 'Habits Completed',
        summary: `Logged ${habitsDone.absolute_change} more habit check-in(s)${habitsDone.percentage_change ? ` (+${habitsDone.percentage_change}%)` : ''}.`
      });
    }

    // 4. Fitness observations
    const workouts = comparisons.fitness.workouts;
    if (workouts.status === 'improved' && workouts.absolute_change > 0) {
      improvements.push({
        domain: 'fitness',
        metric: 'Workouts',
        summary: `Completed ${workouts.absolute_change} more workout session(s).`
      });
    } else if (workouts.status === 'declined' && Math.abs(workouts.absolute_change) >= 1) {
      declines.push({
        domain: 'fitness',
        metric: 'Workouts',
        summary: `Completed ${Math.abs(workouts.absolute_change)} fewer workout session(s).`
      });
    }
    if (workouts.current === 0) {
      trackingGaps.push({
        domain: 'fitness',
        summary: 'No fitness workouts recorded during this period.'
      });
    }

    // 5. Goals & Achievements observations
    const goalsCompleted = comparisons.goals_achievements.goals_completed;
    if (goalsCompleted.current > 0) {
      targets.push({
        domain: 'goals',
        summary: `${goalsCompleted.current} goal(s) successfully achieved in this reporting period!`
      });
    }
    const achievesUnlocked = comparisons.goals_achievements.achievements_unlocked;
    if (achievesUnlocked.current > 0) {
      improvements.push({
        domain: 'achievements',
        metric: 'Achievements Unlocked',
        summary: `Unlocked ${achievesUnlocked.current} new achievement milestone(s) during this period!`
      });
    }

    // Confidence assessment based on active tracking
    let trackedDomains = 0;
    if (comparisons.learning.study_minutes.current > 0) trackedDomains++;
    if (comparisons.coding.coding_minutes.current > 0 || comparisons.coding.problems_solved.current > 0) trackedDomains++;
    if (comparisons.tasks_habits.tasks_completed.current > 0 || comparisons.tasks_habits.habits_completed.current > 0) trackedDomains++;
    if (comparisons.fitness.workouts.current > 0) trackedDomains++;
    if (comparisons.nutrition.calories_consumed.current > 0) trackedDomains++;
    if (comparisons.weight.records_count.current > 0) trackedDomains++;

    let confidence = 'high';
    if (trackedDomains <= 1) {
      confidence = 'low';
    } else if (trackedDomains <= 3) {
      confidence = 'moderate';
    }

    return {
      confidence,
      active_domains_tracked: trackedDomains,
      total_domains_supported: 6,
      improvements,
      declines,
      targets,
      tracking_gaps: trackingGaps
    };
  }

  /**
   * Main reporting method: gathers stats for current and previous periods and computes period-over-period comparison
   * @param {number} userId
   * @param {object} query
   * @returns {Promise<object>}
   */
  async getProgressReport(userId, query = {}) {
    const periods = this.resolveComparisonPeriods(query.period, query.start_date, query.end_date);
    const { current, previous } = periods;

    // Concurrently fetch all current and previous domain stats
    const [
      curLearn, prevLearn,
      curCode, prevCode,
      curCodeDays, prevCodeDays,
      curTasks, prevTasks,
      curHabits, prevHabits,
      curFit, prevFit,
      curNut, prevNut,
      curWeight, prevWeight,
      curGoalsCompleted, prevGoalsCompleted,
      curAchieveUnlocked, prevAchieveUnlocked,
      totalAchieveCount,
      curGoalAnalytics,
      curSubjects,
      curPlatforms,
      trends
    ] = await Promise.all([
      analyticsRepo.getLearningStats(userId, current.start_date, current.end_date),
      analyticsRepo.getLearningStats(userId, previous.start_date, previous.end_date),
      analyticsRepo.getCodingStats(userId, current.start_date, current.end_date),
      analyticsRepo.getCodingStats(userId, previous.start_date, previous.end_date),
      reportsRepo.getCodingPracticeDays(userId, current.start_date, current.end_date),
      reportsRepo.getCodingPracticeDays(userId, previous.start_date, previous.end_date),
      analyticsRepo.getTaskStats(userId, current.start_date, current.end_date),
      analyticsRepo.getTaskStats(userId, previous.start_date, previous.end_date),
      analyticsRepo.getHabitStats(userId, current.start_date, current.end_date),
      analyticsRepo.getHabitStats(userId, previous.start_date, previous.end_date),
      analyticsRepo.getFitnessStats(userId, current.start_date, current.end_date),
      analyticsRepo.getFitnessStats(userId, previous.start_date, previous.end_date),
      analyticsRepo.getNutritionStats(userId, current.start_date, current.end_date),
      analyticsRepo.getNutritionStats(userId, previous.start_date, previous.end_date),
      analyticsRepo.getWeightStats(userId, current.start_date, current.end_date),
      analyticsRepo.getWeightStats(userId, previous.start_date, previous.end_date),
      reportsRepo.getGoalsCompletedInPeriod(userId, current.start_date, current.end_date),
      reportsRepo.getGoalsCompletedInPeriod(userId, previous.start_date, previous.end_date),
      reportsRepo.getAchievementsUnlockedInPeriod(userId, current.start_date, current.end_date),
      reportsRepo.getAchievementsUnlockedInPeriod(userId, previous.start_date, previous.end_date),
      reportsRepo.getTotalAchievementsCount(userId),
      this.getGoalAnalyticsSummary(userId),
      analyticsRepo.getLearningBySubject(userId, current.start_date, current.end_date),
      analyticsRepo.getCodingByPlatform(userId, current.start_date, current.end_date),
      analyticsService.getTrends(userId, { start_date: current.start_date, end_date: current.end_date })
    ]);

    // Metric comparisons across domains
    const comparisons = {
      learning: {
        study_minutes: this.calculateMetricComparison(curLearn.study_minutes, prevLearn.study_minutes, 'mins', true),
        study_hours: this.calculateMetricComparison(curLearn.study_hours, prevLearn.study_hours, 'hrs', true),
        sessions_count: this.calculateMetricComparison(curLearn.sessions_count, prevLearn.sessions_count, 'sessions', true),
        daily_average_minutes: Math.round(curLearn.study_minutes / Math.max(1, current.days))
      },
      coding: {
        coding_minutes: this.calculateMetricComparison(curCode.coding_minutes, prevCode.coding_minutes, 'mins', true),
        coding_hours: this.calculateMetricComparison(curCode.coding_hours, prevCode.coding_hours, 'hrs', true),
        problems_solved: this.calculateMetricComparison(curCode.problems_solved, prevCode.problems_solved, 'problems', true),
        sessions_count: this.calculateMetricComparison(curCode.sessions_count, prevCode.sessions_count, 'sessions', true),
        practice_days: this.calculateMetricComparison(curCodeDays, prevCodeDays, 'days', true)
      },
      tasks_habits: {
        tasks_completed: this.calculateMetricComparison(curTasks.completed, prevTasks.completed, 'tasks', true),
        tasks_pending: this.calculateMetricComparison(curTasks.pending, prevTasks.pending, 'tasks', false),
        tasks_completion_rate: this.calculateMetricComparison(curTasks.completion_rate, prevTasks.completion_rate, '%', true),
        habits_completed: this.calculateMetricComparison(curHabits.completed, prevHabits.completed, 'check-ins', true),
        active_habits: curHabits.active_habits,
        habit_consistency_rate: curHabits.completion_rate
      },
      goals_achievements: {
        goals_completed: this.calculateMetricComparison(curGoalsCompleted.length, prevGoalsCompleted.length, 'goals', true),
        achievements_unlocked: this.calculateMetricComparison(curAchieveUnlocked.length, prevAchieveUnlocked.length, 'badges', true),
        total_achievements_unlocked: totalAchieveCount,
        active_goals_count: curGoalAnalytics.active_count,
        average_goal_progress: curGoalAnalytics.average_progress
      },
      fitness: {
        workouts: this.calculateMetricComparison(curFit.workouts, prevFit.workouts, 'workouts', true),
        duration_minutes: this.calculateMetricComparison(curFit.duration_minutes, prevFit.duration_minutes, 'mins', true),
        calories_burned: this.calculateMetricComparison(curFit.calories_burned, prevFit.calories_burned, 'kcal', true)
      },
      nutrition: {
        calories_consumed: this.calculateMetricComparison(curNut.calories_consumed, prevNut.calories_consumed, 'kcal', true),
        average_daily_calories: this.calculateMetricComparison(curNut.average_calories, prevNut.average_calories, 'kcal/day', true),
        protein_g: curNut.protein_g,
        carbs_g: curNut.carbs_g,
        fat_g: curNut.fat_g,
        days_tracked: curNut.days_tracked
      },
      weight: {
        starting_weight_kg: curWeight.starting_weight_kg,
        ending_weight_kg: curWeight.ending_weight_kg,
        total_change_kg: curWeight.total_change_kg,
        records_count: this.calculateMetricComparison(curWeight.number_of_records, prevWeight.number_of_records, 'logs', true)
      }
    };

    const scorecard = this.generateScorecard(comparisons, { current, previous });

    return {
      period: current,
      previous_period: previous,
      generated_at: new Date().toISOString(),
      scorecard,
      metrics: comparisons,
      breakdowns: {
        learning_subjects: curSubjects,
        coding_platforms: curPlatforms,
        completed_goals: curGoalsCompleted,
        unlocked_achievements: curAchieveUnlocked
      },
      daily_trends: trends
    };
  }

  /**
   * Quick summary of active goals progress
   * @param {number} userId
   * @returns {Promise<object>}
   */
  async getGoalAnalyticsSummary(userId) {
    try {
      const rawGoals = await analyticsRepo.getRawGoals(userId);
      let activeCount = 0;
      let totalProgress = 0;

      for (const g of rawGoals) {
        if (g.status === 'active') {
          activeCount++;
          const prog = await goalProgressService.calculateProgress(g, userId);
          totalProgress += prog.percentage || 0;
        }
      }

      return {
        active_count: activeCount,
        average_progress: activeCount > 0 ? Math.round((totalProgress / activeCount) * 10) / 10 : 0
      };
    } catch {
      return { active_count: 0, average_progress: 0 };
    }
  }

  /**
   * Export progress report as sanitized CSV
   * @param {number} userId
   * @param {object} query
   * @returns {Promise<object>} { filename, csv }
   */
  async exportCsvReport(userId, query = {}) {
    const report = await this.getProgressReport(userId, query);
    const { period, previous_period, metrics, daily_trends, breakdowns } = report;

    const lines = [];

    // Metadata section
    lines.push(escapeCsvCell('STUDENT LIFE OS — PROGRESS REPORT'));
    lines.push([escapeCsvCell('Reporting Period'), escapeCsvCell(`${period.label} (${period.start_date} to ${period.end_date})`)].join(','));
    lines.push([escapeCsvCell('Comparison Period'), escapeCsvCell(`${previous_period.label} (${previous_period.start_date} to ${previous_period.end_date})`)].join(','));
    lines.push([escapeCsvCell('Generated At (UTC)'), escapeCsvCell(report.generated_at)].join(','));
    lines.push([escapeCsvCell('Tracking Confidence'), escapeCsvCell(report.scorecard.confidence.toUpperCase())].join(','));
    lines.push('');

    // Summary Comparison Table
    lines.push(escapeCsvCell('--- PERIOD-OVER-PERIOD COMPARISON SUMMARY ---'));
    lines.push([
      escapeCsvCell('Domain'),
      escapeCsvCell('Metric'),
      escapeCsvCell('Current Value'),
      escapeCsvCell('Previous Value'),
      escapeCsvCell('Absolute Change'),
      escapeCsvCell('Percentage Change'),
      escapeCsvCell('Unit'),
      escapeCsvCell('Status')
    ].join(','));

    const addMetricRow = (domain, name, comp) => {
      const pctStr = comp.is_new ? 'New' : comp.percentage_change !== null ? `${comp.percentage_change}%` : 'N/A';
      lines.push([
        escapeCsvCell(domain),
        escapeCsvCell(name),
        escapeCsvCell(comp.current),
        escapeCsvCell(comp.previous),
        escapeCsvCell(comp.absolute_change),
        escapeCsvCell(pctStr),
        escapeCsvCell(comp.unit),
        escapeCsvCell(comp.status)
      ].join(','));
    };

    addMetricRow('Learning', 'Study Hours', metrics.learning.study_hours);
    addMetricRow('Learning', 'Study Minutes', metrics.learning.study_minutes);
    addMetricRow('Learning', 'Study Sessions', metrics.learning.sessions_count);
    addMetricRow('Coding', 'Coding Hours', metrics.coding.coding_hours);
    addMetricRow('Coding', 'Problems Solved', metrics.coding.problems_solved);
    addMetricRow('Coding', 'Practice Days', metrics.coding.practice_days);
    addMetricRow('Tasks & Habits', 'Tasks Completed', metrics.tasks_habits.tasks_completed);
    addMetricRow('Tasks & Habits', 'Tasks Pending', metrics.tasks_habits.tasks_pending);
    addMetricRow('Tasks & Habits', 'Habits Logged', metrics.tasks_habits.habits_completed);
    addMetricRow('Fitness', 'Workouts Count', metrics.fitness.workouts);
    addMetricRow('Fitness', 'Workout Minutes', metrics.fitness.duration_minutes);
    addMetricRow('Fitness', 'Calories Burned', metrics.fitness.calories_burned);
    addMetricRow('Nutrition', 'Calories Consumed', metrics.nutrition.calories_consumed);
    addMetricRow('Nutrition', 'Daily Average Calories', metrics.nutrition.average_daily_calories);
    addMetricRow('Goals', 'Goals Completed in Period', metrics.goals_achievements.goals_completed);
    addMetricRow('Achievements', 'Achievements Unlocked in Period', metrics.goals_achievements.achievements_unlocked);
    lines.push('');

    // Daily Trend Section
    if (daily_trends && daily_trends.length > 0) {
      lines.push(escapeCsvCell('--- DAILY ACTIVITY LOGS IN PERIOD ---'));
      lines.push([
        escapeCsvCell('Date'),
        escapeCsvCell('Study Minutes'),
        escapeCsvCell('Coding Minutes'),
        escapeCsvCell('Coding Problems'),
        escapeCsvCell('Tasks Completed'),
        escapeCsvCell('Habits Completed'),
        escapeCsvCell('Workouts'),
        escapeCsvCell('Calories Consumed'),
        escapeCsvCell('Weight (kg)')
      ].join(','));

      for (const row of daily_trends) {
        lines.push([
          escapeCsvCell(row.date),
          escapeCsvCell(row.study_minutes || 0),
          escapeCsvCell(row.coding_minutes || 0),
          escapeCsvCell(row.coding_problems || 0),
          escapeCsvCell(row.tasks_completed || 0),
          escapeCsvCell(row.habits_completed || 0),
          escapeCsvCell(row.workouts || 0),
          escapeCsvCell(row.calories || 0),
          escapeCsvCell(row.weight_kg !== null ? row.weight_kg : '')
        ].join(','));
      }
      lines.push('');
    }

    // Goals Completed List
    if (breakdowns.completed_goals && breakdowns.completed_goals.length > 0) {
      lines.push(escapeCsvCell('--- GOALS COMPLETED IN PERIOD ---'));
      lines.push([
        escapeCsvCell('Goal Title'),
        escapeCsvCell('Category'),
        escapeCsvCell('Target Value'),
        escapeCsvCell('Unit'),
        escapeCsvCell('Completed Date')
      ].join(','));
      for (const g of breakdowns.completed_goals) {
        lines.push([
          escapeCsvCell(g.title),
          escapeCsvCell(g.category),
          escapeCsvCell(g.targetValue),
          escapeCsvCell(g.unit),
          escapeCsvCell(g.completedAt || g.endDate || '')
        ].join(','));
      }
      lines.push('');
    }

    // Achievements Unlocked List
    if (breakdowns.unlocked_achievements && breakdowns.unlocked_achievements.length > 0) {
      lines.push(escapeCsvCell('--- ACHIEVEMENTS UNLOCKED IN PERIOD ---'));
      lines.push([
        escapeCsvCell('Achievement Key'),
        escapeCsvCell('Title'),
        escapeCsvCell('Category'),
        escapeCsvCell('Tier'),
        escapeCsvCell('Unlocked Date')
      ].join(','));
      for (const a of breakdowns.unlocked_achievements) {
        lines.push([
          escapeCsvCell(a.key),
          escapeCsvCell(a.title),
          escapeCsvCell(a.category),
          escapeCsvCell(a.tier),
          escapeCsvCell(a.unlockedAt || '')
        ].join(','));
      }
    }

    const filename = `progress_report_${period.start_date}_to_${period.end_date}.csv`;
    return {
      filename,
      csv: lines.join('\r\n')
    };
  }
}

module.exports = new ReportsService();
