/**
 * EKAGRA - AI Coach Context & Deterministic Data Engine
 * Module 26: DHRUV AI Coach
 *
 * Grounding Engine:
 * - Computes compact numerical JSON summaries of 7-day and 30-day metrics
 * - Computes all arithmetic (durations, streaks, percentages, calories) in code/SQL
 * - Generates deterministic, data-grounded replies with real metrics when no LLM key is configured
 * - Enforces strict focus area scoping, intent classification, zero-data handling, and duration formatting
 */

const pool = require('../config/database');
const reportsService = require('./reportsService');
const achievementService = require('./achievementService');
const habitService = require('./habitService');

const ALLOWED_FOCUS = [
  'all',
  'learning',
  'coding',
  'tasks_habits',
  'goals_achievements',
  'fitness',
  'nutrition'
];

/**
 * Format Date object or string as YYYY-MM-DD
 * @param {Date|string} [dateVal]
 * @returns {string}
 */
function getTodayDateString(dateVal = new Date()) {
  const d = dateVal instanceof Date ? dateVal : new Date(dateVal);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Format Date for user-friendly priority row display (e.g. "Oct 14")
 * @param {Date|string} dateVal
 * @returns {string}
 */
function formatMonthDay(dateVal) {
  if (!dateVal) return '';
  try {
    const d = new Date(dateVal);
    if (isNaN(d.getTime())) return String(dateVal);
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return `${months[d.getMonth()]} ${d.getDate()}`;
  } catch (_) {
    return String(dateVal);
  }
}

/**
 * Shared duration formatter
 * Standard formats: "0m", "45m", "2h 10m"
 * Never "0 hrs" or "11m" for 34 minutes.
 * @param {number|string} minutes
 * @returns {string} Formatted duration string
 */
function formatDuration(minutes) {
  const m = Math.max(0, Math.round(Number(minutes) || 0));
  if (m === 0) return '0m';
  const hrs = Math.floor(m / 60);
  const mins = m % 60;
  if (hrs === 0) return `${mins}m`;
  if (mins === 0) return `${hrs}h`;
  return `${hrs}h ${mins}m`;
}

/**
 * Pluralize a word based on count.
 * Returns e.g. "1 task", "2 tasks", "0 days", "1 day", "1 check-in"
 *
 * @param {number} count
 * @param {string} singular
 * @param {string} [plural]
 * @returns {string} e.g. "1 task" or "2 tasks"
 */
function pluralize(count, singular, plural = null) {
  const n = Number(count) || 0;
  if (n === 1) {
    return `1 ${singular}`;
  }
  const pluralWord = plural || (singular.endsWith('y') && !singular.endsWith('ay') && !singular.endsWith('ey')
    ? singular.slice(0, -1) + 'ies'
    : `${singular}s`);
  return `${n} ${pluralWord}`;
}

/**
 * Calculate median of an array of numbers
 * @param {number[]} numbers
 * @returns {number|null}
 */
function calculateMedian(numbers) {
  if (!Array.isArray(numbers) || numbers.length === 0) return null;
  const valid = numbers.map(Number).filter((n) => typeof n === 'number' && !isNaN(n) && n > 0).sort((a, b) => a - b);
  if (valid.length === 0) return null;
  const mid = Math.floor(valid.length / 2);
  if (valid.length % 2 !== 0) {
    return valid[mid];
  }
  return Math.round((valid[mid - 1] + valid[mid]) / 2);
}

/**
 * Round session length to nearest multiple of 5 minutes (minimum 5)
 * @param {number} minutes
 * @returns {number|null}
 */
function roundToNearest5(minutes) {
  const m = Number(minutes);
  if (isNaN(m) || m <= 0) return null;
  return Math.max(5, Math.round(m / 5) * 5);
}

/**
 * Pick recommendation verb based on state:
 * - If current streak is 0 OR nothing is logged this week: use "Start" / "Restart" / "Get back to"
 * - Use "Maintain" / "Keep" ONLY when current streak is 2 days or more OR the week has activity.
 *
 * @param {number} currentStreak
 * @param {boolean} hasActivityThisWeek
 * @param {boolean} hasPriorHistory
 * @param {object} [options]
 * @returns {string} e.g. "Maintain", "Keep", "Restart", "Get back to", or "Start"
 */
function pickVerb(currentStreak, hasActivityThisWeek, hasPriorHistory = true, options = {}) {
  const streakNum = Number(currentStreak) || 0;
  // If the current streak is 0 or nothing is logged this week, use "Start" / "Restart" / "Get back to"
  if (streakNum === 0 || !hasActivityThisWeek) {
    if (!hasPriorHistory) {
      return 'Start';
    }
    return options.preferGetBackTo ? 'Get back to' : (options.preferStart ? 'Start' : 'Restart');
  }
  // Use "Maintain" / "Keep" only when the current streak is 2 days or more or the week has activity
  return options.preferKeep ? 'Keep' : 'Maintain';
}

/**
 * Extract typical session length (median of last 30 days) rounded to 5 minutes
 * @param {string} domain
 * @param {object} s30
 * @returns {number|null}
 */
function getMedianSessionMinutes(domain, s30 = {}) {
  if (!s30) return null;
  if (domain === 'coding') {
    if (typeof s30.coding_median_session_mins === 'number' && s30.coding_median_session_mins > 0) {
      return roundToNearest5(s30.coding_median_session_mins);
    }
    if (Array.isArray(s30.coding_session_durations) && s30.coding_session_durations.length > 0) {
      const med = calculateMedian(s30.coding_session_durations);
      return med ? roundToNearest5(med) : null;
    }
    if (typeof s30.median_session_minutes === 'number' && s30.median_session_minutes > 0) {
      return roundToNearest5(s30.median_session_minutes);
    }
  } else if (domain === 'learning' || domain === 'study') {
    if (typeof s30.study_median_session_mins === 'number' && s30.study_median_session_mins > 0) {
      return roundToNearest5(s30.study_median_session_mins);
    }
    if (Array.isArray(s30.study_session_durations) && s30.study_session_durations.length > 0) {
      const med = calculateMedian(s30.study_session_durations);
      return med ? roundToNearest5(med) : null;
    }
    if (typeof s30.median_session_minutes === 'number' && s30.median_session_minutes > 0) {
      return roundToNearest5(s30.median_session_minutes);
    }
  }
  return null;
}

class CoachContextService {
  get allowedFocusAreas() {
    return ALLOWED_FOCUS;
  }

  /**
   * Expose shared duration formatter
   */
  formatDuration(minutes) {
    return formatDuration(minutes);
  }

  /**
   * Expose shared pluralize helper
   */
  pluralize(count, singular, plural = null) {
    return pluralize(count, singular, plural);
  }

  /**
   * Expose shared median calculator
   */
  calculateMedian(numbers) {
    return calculateMedian(numbers);
  }

  /**
   * Expose shared rounding helper
   */
  roundToNearest5(minutes) {
    return roundToNearest5(minutes);
  }

  /**
   * Expose recommendation verb picker
   */
  pickVerb(currentStreak, hasActivityThisWeek, hasPriorHistory = true, options = {}) {
    return pickVerb(currentStreak, hasActivityThisWeek, hasPriorHistory, options);
  }

  /**
   * Expose median session minutes getter
   */
  getMedianSessionMinutes(domain, s30 = {}) {
    return getMedianSessionMinutes(domain, s30);
  }

  /**
   * Validate and normalize focus area against allowlist
   * @param {string} [focus='all']
   * @returns {string} Validated focus area
   */
  validateFocus(focus = 'all') {
    if (!focus || typeof focus !== 'string') {
      return 'all';
    }
    const normalized = focus.trim().toLowerCase();
    if (!ALLOWED_FOCUS.includes(normalized)) {
      const err = new Error(`Invalid focus area "${focus}". Allowed values: ${ALLOWED_FOCUS.join(', ')}`);
      err.code = 'INVALID_FOCUS';
      err.statusCode = 400;
      throw err;
    }
    return normalized;
  }

  /**
   * Fetch 30-day coding logs and last session info for median calculation
   * @param {number} userId
   * @returns {Promise<{ durations: number[], medianMinutes: number|null, lastSessionDaysAgo: number|null }>}
   */
  async getCodingSessionStats(userId) {
    if (!userId || typeof userId !== 'number') {
      return { durations: [], medianMinutes: null, lastSessionDaysAgo: null };
    }
    try {
      const [rows] = await pool.query(`
        SELECT time_spent_minutes
        FROM coding_logs
        WHERE user_id = ? AND log_date >= DATE_SUB(CURDATE(), INTERVAL 30 DAY) AND time_spent_minutes > 0
        ORDER BY log_date DESC;
      `, [userId]).catch(() => [[]]);

      const [lastRow] = await pool.query(`
        SELECT DATEDIFF(CURDATE(), MAX(log_date)) AS days_ago
        FROM coding_logs
        WHERE user_id = ?;
      `, [userId]).catch(() => [[{}]]);

      const durations = (rows || []).map((r) => Number(r.time_spent_minutes)).filter((n) => n > 0);
      const daysAgo = lastRow && lastRow[0] && lastRow[0].days_ago !== null && lastRow[0].days_ago !== undefined
        ? Number(lastRow[0].days_ago)
        : null;

      const median = calculateMedian(durations);

      return {
        durations,
        medianMinutes: median,
        lastSessionDaysAgo: daysAgo
      };
    } catch (_) {
      return { durations: [], medianMinutes: null, lastSessionDaysAgo: null };
    }
  }

  /**
   * Fetch 30-day study sessions and last session info for median calculation
   * @param {number} userId
   * @returns {Promise<{ durations: number[], medianMinutes: number|null, lastSessionDaysAgo: number|null }>}
   */
  async getStudySessionStats(userId) {
    if (!userId || typeof userId !== 'number') {
      return { durations: [], medianMinutes: null, lastSessionDaysAgo: null };
    }
    try {
      const [rows] = await pool.query(`
        SELECT duration_minutes
        FROM study_sessions
        WHERE user_id = ?
          AND start_time >= DATE_SUB(CURDATE(), INTERVAL 30 DAY)
          AND status = 'completed'
          AND duration_minutes > 0
        ORDER BY start_time DESC;
      `, [userId]).catch(() => [[]]);

      const [lastRow] = await pool.query(`
        SELECT DATEDIFF(CURDATE(), DATE(MAX(start_time))) AS days_ago
        FROM study_sessions
        WHERE user_id = ? AND status = 'completed';
      `, [userId]).catch(() => [[{}]]);

      const durations = (rows || []).map((r) => Number(r.duration_minutes)).filter((n) => n > 0);
      const daysAgo = lastRow && lastRow[0] && lastRow[0].days_ago !== null && lastRow[0].days_ago !== undefined
        ? Number(lastRow[0].days_ago)
        : null;

      const median = calculateMedian(durations);

      return {
        durations,
        medianMinutes: median,
        lastSessionDaysAgo: daysAgo
      };
    } catch (_) {
      return { durations: [], medianMinutes: null, lastSessionDaysAgo: null };
    }
  }

  /**
   * Build compact numerical JSON summary of the last 7 and 30 days (numbers only, computed in code/SQL).
   * Passes THAT to the LLM model, not raw database tables.
   * @param {number} userId
   * @returns {Promise<object>} Compact numerical summary
   */
  async buildCompactSummary(userId) {
    if (!userId || typeof userId !== 'number') {
      throw new Error('Valid numeric userId is required to assemble summary');
    }

    // Parallel fetch of verified 7-day and 30-day reports, streaks, strongest weekday, and session stats
    const [report7, report30, streaksData, weekdayData, codingDetails, studyDetails] = await Promise.all([
      reportsService.getProgressReport(userId, { period: 'last_7_days' }).catch(() => ({ metrics: {} })),
      reportsService.getProgressReport(userId, { period: 'last_30_days' }).catch(() => ({ metrics: {} })),
      achievementService.getStreaks(userId).catch(() => ({})),
      this.getStrongestHabitWeekday(userId).catch(() => null),
      this.getCodingSessionStats(userId).catch(() => ({ durations: [], medianMinutes: null, lastSessionDaysAgo: null })),
      this.getStudySessionStats(userId).catch(() => ({ durations: [], medianMinutes: null, lastSessionDaysAgo: null }))
    ]);

    const m7 = (report7 && report7.metrics) || {};
    const m30 = (report30 && report30.metrics) || {};

    const extractMetrics = (m, is30 = false) => {
      const l = m.learning || {};
      const c = m.coding || {};
      const th = m.tasks_habits || {};
      const f = m.fitness || {};
      const n = m.nutrition || {};
      const w = m.weight || {};
      const ga = m.goals_achievements || {};

      const studyMinsCurrent = Number(l.study_minutes?.current !== undefined ? l.study_minutes.current : (l.study_hours?.current ? Math.round(Number(l.study_hours.current) * 60) : 0));
      const studyMinsPrevious = Number(l.study_minutes?.previous !== undefined ? l.study_minutes.previous : (l.study_hours?.previous ? Math.round(Number(l.study_hours.previous) * 60) : 0));

      const codingMinsCurrent = Number(c.coding_minutes?.current !== undefined ? c.coding_minutes.current : (c.coding_hours?.current ? Math.round(Number(c.coding_hours.current) * 60) : 0));
      const codingMinsPrevious = Number(c.coding_minutes?.previous !== undefined ? c.coding_minutes.previous : (c.coding_hours?.previous ? Math.round(Number(c.coding_hours.previous) * 60) : 0));

      const base = {
        // Study metrics
        study_hours: Number(l.study_hours?.current || 0),
        study_hours_prior: Number(l.study_hours?.previous || 0),
        study_minutes: studyMinsCurrent,
        study_minutes_prior: studyMinsPrevious,
        study_sessions_count: Number(l.sessions_count?.current || (studyMinsCurrent > 0 ? 1 : 0)),
        daily_average_study_mins: Number(l.daily_average_minutes || 0),

        // Coding metrics
        coding_hours: Number(c.coding_hours?.current || 0),
        coding_minutes: codingMinsCurrent,
        coding_minutes_prior: codingMinsPrevious,
        coding_problems: Number(c.problems_solved?.current || 0),
        coding_practice_days: Number(c.practice_days?.current || 0),

        // Tasks & Habits metrics
        tasks_completed: Number(th.tasks_completed?.current || 0),
        tasks_pending: Number(th.tasks_pending?.current || 0),
        task_completion_rate_pct: Number(th.tasks_completion_rate?.current || 0),
        habits_completed: Number(th.habits_completed?.current || 0),
        habits_completed_prior: Number(th.habits_completed?.previous || 0),
        active_habits: Number(th.active_habits || 0),
        habit_consistency_rate_pct: Number(th.habit_consistency_rate || 0),
        strongest_weekday: th.strongest_weekday || weekdayData || null,

        // Fitness metrics
        workouts_count: Number(f.workouts?.current || 0),
        workout_minutes: Number(f.duration_minutes?.current || 0),
        calories_burned: Number(f.calories_burned?.current || 0),

        // Nutrition metrics
        avg_daily_calories: Number(n.average_daily_calories?.current || 0),
        protein_g: Number(n.protein_g || 0),
        nutrition_days_tracked: Number(n.days_tracked || 0),

        // Weight metrics
        latest_weight_kg: w.ending_weight_kg !== null && w.ending_weight_kg !== undefined ? Number(w.ending_weight_kg) : (w.starting_weight_kg !== null && w.starting_weight_kg !== undefined ? Number(w.starting_weight_kg) : null),
        weight_change_kg: w.total_change_kg !== null && w.total_change_kg !== undefined ? Number(w.total_change_kg) : null,
        weight_logs_count: Number(w.records_count?.current || 0),

        // Goals & Badges
        active_goals_count: Number(ga.active_goals_count || 0),
        goals_completed: Number(ga.goals_completed?.current || 0),
        total_achievements_unlocked: Number(ga.total_achievements_unlocked || 0)
      };

      if (is30) {
        base.coding_median_session_mins = codingDetails?.medianMinutes ?? null;
        base.coding_last_session_days_ago = codingDetails?.lastSessionDaysAgo ?? null;
        base.coding_session_durations = codingDetails?.durations || [];
        base.study_median_session_mins = studyDetails?.medianMinutes ?? null;
        base.study_last_session_days_ago = studyDetails?.lastSessionDaysAgo ?? null;
        base.study_session_durations = studyDetails?.durations || [];
      }

      return base;
    };

    const streaks = {
      habits: Number(streaksData.habits?.current || 0),
      habits_longest: Number(streaksData.habits?.longest || 0),
      learning: Number(streaksData.learning?.current || 0),
      coding: Number(streaksData.coding?.current || 0),
      fitness: Number(streaksData.fitness?.current || 0),
      general: Number(streaksData.general?.current || 0),
      strongest_weekday: weekdayData || null
    };

    return {
      last_7_days: extractMetrics(m7, false),
      last_30_days: extractMetrics(m30, true),
      streaks
    };
  }

  /**
   * Determine strongest day of week for habit check-ins from database.
   * Minimum-data rule: only report a strongest weekday if there are at least 5 check-ins
   * across at least 2 different weeks. Otherwise return null.
   *
   * @param {number} userId
   * @returns {Promise<string|null>} e.g. "Monday" or null if insufficient data
   */
  async getStrongestHabitWeekday(userId) {
    if (!userId || typeof userId !== 'number') return null;
    try {
      const [stats] = await pool.query(`
        SELECT
          COUNT(*) AS total_logs,
          COUNT(DISTINCT YEARWEEK(log_date, 1)) AS total_weeks
        FROM habit_logs
        WHERE user_id = ? AND status = 'completed';
      `, [userId]);

      const totalLogs = Number(stats[0]?.total_logs || 0);
      const totalWeeks = Number(stats[0]?.total_weeks || 0);

      if (totalLogs < 5 || totalWeeks < 2) {
        return null;
      }

      const [rows] = await pool.query(`
        SELECT DAYNAME(log_date) AS weekday, COUNT(*) AS count
        FROM habit_logs
        WHERE user_id = ? AND status = 'completed'
        GROUP BY DAYNAME(log_date)
        ORDER BY count DESC
        LIMIT 1;
      `, [userId]);
      if (rows && rows.length > 0 && rows[0].weekday) {
        return rows[0].weekday;
      }
    } catch (_) {}
    return null;
  }

  /**
   * Assemble LLM Prompt Context using compact numerical summary and real candidate priority rows
   * @param {number} userId
   * @param {string} userMessage
   * @param {string} focus
   * @returns {Promise<object>}
   */
  async buildUserContext(userId, userMessage = '', focus = 'all') {
    const validFocus = this.validateFocus(focus);
    const summary = await this.buildCompactSummary(userId);

    const relevantDomains = this.detectRelevantDomains(userMessage, validFocus);
    const hasData = this.checkHasAnyData(summary);

    const prioritiesData = await this.fetchPrioritiesData(userId, summary).catch((err) => {
      console.warn('Error fetching priorities data:', err.message);
      return {
        overdueTasks: [],
        tasksDueToday: [],
        goals: [],
        habitsAtRisk: [],
        workouts: {},
        study: {}
      };
    });

    summary.priorities = prioritiesData;

    let contextText = `User Metrics JSON (numbers only, calculated from database):\n\`\`\`json\n${JSON.stringify(summary, null, 2)}\n\`\`\``;
    if (prioritiesData && (prioritiesData.overdueTasks?.length > 0 || prioritiesData.tasksDueToday?.length > 0 || prioritiesData.goals?.length > 0)) {
      contextText += `\n\nCandidate Priority Rows:\n\`\`\`json\n${JSON.stringify(prioritiesData, null, 2)}\n\`\`\``;
    }

    return {
      summary,
      contextText,
      relevantDomains,
      hasData,
      prioritiesData,
      period: { label: 'Last 7 Days', days: 7 }
    };
  }

  /**
   * Fetch real database candidate rows for priorities in strict order:
   * 1. Overdue tasks
   * 2. Tasks due today
   * 3. Active goals (nearest deadline or lowest progress)
   * 4. Habits with streak at risk (active streak > 0, not completed today)
   * 5. Workouts gap and Study gap
   *
   * @param {number} userId
   * @param {object} [summary]
   * @returns {Promise<object>}
   */
  async fetchPrioritiesData(userId, summary = null) {
    if (!userId || typeof userId !== 'number') {
      return {
        overdueTasks: [],
        tasksDueToday: [],
        goals: [],
        habitsAtRisk: [],
        workouts: {},
        study: {}
      };
    }

    try {
      // 1. Overdue tasks (incomplete tasks with due_date < today)
      const [overdueRows] = await pool.query(`
        SELECT id, title, priority, due_date
        FROM tasks
        WHERE user_id = ?
          AND status = 'pending'
          AND due_date IS NOT NULL
          AND DATE(due_date) < CURDATE()
        ORDER BY due_date ASC, CASE priority WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END ASC, id ASC
        LIMIT 10;
      `, [userId]).catch(() => [[]]);

      // 2. Tasks due today (incomplete tasks with due_date = today)
      const [dueTodayRows] = await pool.query(`
        SELECT id, title, priority, due_date
        FROM tasks
        WHERE user_id = ?
          AND status = 'pending'
          AND due_date IS NOT NULL
          AND DATE(due_date) = CURDATE()
        ORDER BY CASE priority WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END ASC, id ASC
        LIMIT 10;
      `, [userId]).catch(() => [[]]);

      // 3. Active goals with nearest deadline or lowest progress
      const [goalRows] = await pool.query(`
        SELECT id, title, category, target_value, cached_current_value, unit, end_date
        FROM goals
        WHERE user_id = ? AND status = 'active'
        ORDER BY
          CASE
            WHEN end_date IS NOT NULL AND DATE(end_date) >= CURDATE() THEN 0
            WHEN end_date IS NOT NULL THEN 1
            ELSE 2
          END ASC,
          end_date ASC,
          (cached_current_value / GREATEST(target_value, 1)) ASC,
          id ASC
        LIMIT 5;
      `, [userId]).catch(() => [[]]);

      // 4. Habits with streak at risk (active habit with streak > 0, not completed today)
      const [activeHabits] = await pool.query(`
        SELECT id, title, frequency, target_days_per_week
        FROM habits
        WHERE user_id = ? AND is_archived = 0;
      `, [userId]).catch(() => [[]]);

      const habitsAtRisk = [];
      if (activeHabits && activeHabits.length > 0) {
        const [todayLogs] = await pool.query(`
          SELECT habit_id
          FROM habit_logs
          WHERE user_id = ? AND log_date = CURDATE() AND status = 'completed';
        `, [userId]).catch(() => [[]]);
        const completedTodaySet = new Set((todayLogs || []).map((l) => l.habit_id));

        const todayDate = getTodayDateString();
        for (const h of activeHabits) {
          if (!completedTodaySet.has(h.id)) {
            const [completedLogs] = await pool.query(`
              SELECT log_date
              FROM habit_logs
              WHERE habit_id = ? AND user_id = ? AND status = 'completed'
              ORDER BY log_date DESC;
            `, [h.id, userId]).catch(() => [[]]);

            if (completedLogs && completedLogs.length > 0) {
              const streak = habitService.calculateStreak(completedLogs, todayDate);
              if (streak && streak.current_streak > 0) {
                habitsAtRisk.push({
                  id: h.id,
                  title: h.title,
                  current_streak: streak.current_streak
                });
              }
            }
          }
        }
        habitsAtRisk.sort((a, b) => b.current_streak - a.current_streak);
      }

      // 5. Workouts gap & Study gap
      const [workoutData] = await pool.query(`
        SELECT DATEDIFF(CURDATE(), MAX(performed_at)) AS days_since_workout, COUNT(*) AS total_workouts
        FROM workouts
        WHERE user_id = ?;
      `, [userId]).catch(() => [[{}]]);

      const s7 = summary?.last_7_days || {};
      const studyMins = s7.study_minutes || (s7.study_hours ? Math.round(s7.study_hours * 60) : 0);
      const studyMinsPrior = s7.study_minutes_prior || (s7.study_hours_prior ? Math.round(s7.study_hours_prior * 60) : 0);

      return {
        overdueTasks: overdueRows || [],
        tasksDueToday: dueTodayRows || [],
        goals: goalRows || [],
        habitsAtRisk,
        workouts: {
          daysSinceLastWorkout: workoutData[0]?.days_since_workout !== undefined && workoutData[0]?.days_since_workout !== null
            ? Number(workoutData[0].days_since_workout)
            : null,
          totalWorkouts: Number(workoutData[0]?.total_workouts || 0)
        },
        study: {
          currentMins: studyMins,
          priorMins: studyMinsPrior
        }
      };
    } catch (err) {
      console.warn('Error in fetchPrioritiesData:', err.message);
      return {
        overdueTasks: [],
        tasksDueToday: [],
        goals: [],
        habitsAtRisk: [],
        workouts: {},
        study: {}
      };
    }
  }

  /**
   * Rank up to three data-grounded priorities from real rows in strict order:
   * 1. Overdue tasks
   * 2. Tasks due today
   * 3. The goal with nearest deadline or lowest progress (at most 1)
   * 4. A habit with a streak at risk (at most 1)
   * 5. Gap area (no workout in 5+ days, study down 30%+ week over week)
   *
   * @param {object} data
   * @returns {Array<{ type: string, title: string, text: string }>}
   */
  rankPriorities(data = {}) {
    const overdueTasks = Array.isArray(data.overdueTasks) ? data.overdueTasks : [];
    const tasksDueToday = Array.isArray(data.tasksDueToday) ? data.tasksDueToday : [];
    const goals = Array.isArray(data.goals) ? data.goals : [];
    const habitsAtRisk = Array.isArray(data.habitsAtRisk) ? data.habitsAtRisk : [];
    const workouts = data.workouts || {};
    const study = data.study || {};

    const items = [];

    // 1. Overdue tasks (incomplete tasks with due_date < today)
    for (const t of overdueTasks) {
      if (items.length >= 3) break;
      const dueStr = t.due_date ? ` (was due ${formatMonthDay(t.due_date)})` : ' (overdue)';
      items.push({
        type: 'overdue_task',
        title: t.title,
        text: `Overdue task: "${t.title}"${dueStr} - complete or reschedule this first.`
      });
    }

    // 2. Tasks due today (incomplete tasks with due_date === today)
    for (const t of tasksDueToday) {
      if (items.length >= 3) break;
      items.push({
        type: 'task_due_today',
        title: t.title,
        text: `Task due today: "${t.title}" - prioritize finishing this today.`
      });
    }

    // 3. Goal with nearest deadline or lowest progress (at most 1)
    if (items.length < 3 && goals.length > 0) {
      const sortedGoals = [...goals].sort((a, b) => {
        const now = new Date();
        const aDate = a.end_date ? new Date(a.end_date) : null;
        const bDate = b.end_date ? new Date(b.end_date) : null;
        const aFuture = aDate && aDate >= now;
        const bFuture = bDate && bDate >= now;
        if (aFuture && bFuture) return aDate - bDate;
        if (aFuture) return -1;
        if (bFuture) return 1;

        const aTarget = Math.max(Number(a.target_value) || 1, 1);
        const bTarget = Math.max(Number(b.target_value) || 1, 1);
        const aPct = (Number(a.cached_current_value) || 0) / aTarget;
        const bPct = (Number(b.cached_current_value) || 0) / bTarget;
        return aPct - bPct;
      });

      const topGoal = sortedGoals[0];
      const targetVal = Math.max(Number(topGoal.target_value) || 1, 1);
      const currVal = Number(topGoal.cached_current_value) || 0;
      const progressPct = Math.min(100, Math.round((currVal / targetVal) * 100));
      const deadlineStr = topGoal.end_date ? `, target date ${formatMonthDay(topGoal.end_date)}` : '';

      items.push({
        type: 'goal',
        title: topGoal.title,
        text: `Goal: "${topGoal.title}" (${progressPct}% completed${deadlineStr}) - make progress toward this objective.`
      });
    }

    // 4. Habit with streak at risk (at most 1)
    if (items.length < 3 && habitsAtRisk.length > 0) {
      const topHabit = habitsAtRisk[0];
      items.push({
        type: 'habit_at_risk',
        title: topHabit.title,
        text: `Protect habit streak: "${topHabit.title}" (${topHabit.current_streak}-day streak at risk today) - check in before midnight.`
      });
    }

    // 5. Gap areas (no workout in 5+ days, study down 30%+ week over week)
    if (items.length < 3) {
      // (a) Workout gap: no workout in 5+ days
      const daysSinceWorkout = workouts.daysSinceLastWorkout;
      if (daysSinceWorkout !== null && daysSinceWorkout !== undefined && daysSinceWorkout >= 5) {
        items.push({
          type: 'gap_workout',
          title: 'Workout session',
          text: `Fitness gap: No workouts logged in ${daysSinceWorkout} days - schedule a training session today.`
        });
      }

      // (b) Study gap: study down 30%+ week over week
      if (items.length < 3) {
        const curMins = Number(study.currentMins) || 0;
        const priorMins = Number(study.priorMins) || 0;
        if (priorMins > 0 && curMins < priorMins * 0.7) {
          const dropPct = Math.round(((priorMins - curMins) / priorMins) * 100);
          items.push({
            type: 'gap_study',
            title: 'Study focus session',
            text: `Study consistency: Study time is down ${dropPct}% week-over-week (${formatDuration(curMins)} vs ${formatDuration(priorMins)} last week) - block a dedicated study session.`
          });
        }
      }
    }

    return items;
  }

  /**
   * Generate data-grounded priorities reply according to strict rules:
   * 1. Build list from real rows in order: overdue tasks, tasks due today, goal with nearest deadline/lowest progress, habit at risk, gap area.
   * 2. If fewer than 3 items, show what exists and say what is missing ("You have 1 task due today. Add two more and I'll rank them").
   * 3. If everything is empty, say that in one sentence and give the single best first action (no generic tips, no zeros).
   *
   * @param {object} prioritiesData
   * @returns {{ reply: string, count: number, hasData: boolean }}
   */
  generatePrioritiesReply(prioritiesData = {}) {
    const items = this.rankPriorities(prioritiesData);

    // 3. If everything is empty, say that in one sentence and give the single best first action.
    // No generic tips list, and no "(building on your 0m...)" fragments: leave a zero out of the sentence.
    if (items.length === 0) {
      return {
        reply: 'You have no pending tasks or active goals scheduled today; add your first task in Tasks & Habits to get started.',
        count: 0,
        hasData: false
      };
    }

    // Exactly 3 items
    if (items.length === 3) {
      const listText = items.map((it, idx) => `${idx + 1}. ${it.text}`).join('\n');
      return {
        reply: `Here are your top three data-grounded priorities for today:\n\n${listText}`,
        count: 3,
        hasData: true
      };
    }

    // 2. If there are fewer than 3 items, show what exists and say what is missing
    const listText = items.map((it, idx) => `${idx + 1}. ${it.text}`).join('\n');
    let missingText = '';

    if (items.length === 1) {
      if (items[0].type === 'task_due_today') {
        missingText = "You have 1 task due today. Add two more and I'll rank them.";
      } else if (items[0].type === 'overdue_task') {
        missingText = "You have 1 overdue task. Add two more and I'll rank them.";
      } else if (items[0].type === 'goal') {
        missingText = "You have 1 active goal. Add two more and I'll rank them.";
      } else if (items[0].type === 'habit_at_risk') {
        missingText = "You have 1 habit streak at risk. Add two more and I'll rank them.";
      } else {
        missingText = "You have 1 priority item tracked. Add two more and I'll rank them.";
      }
      return {
        reply: `Here is your current priority for today:\n\n${listText}\n\n${missingText}`,
        count: 1,
        hasData: true
      };
    }

    // items.length === 2
    missingText = "You have 2 priorities tracked. Add one more and I'll rank them.";
    return {
      reply: `Here are your current priorities for today:\n\n${listText}\n\n${missingText}`,
      count: 2,
      hasData: true
    };
  }

  /**
   * Check if summary has any recorded data
   * @param {object} summary
   * @returns {boolean}
   */
  checkHasAnyData(summary) {
    if (!summary || !summary.last_7_days) return false;
    const s7 = summary.last_7_days;
    return (
      (s7.study_minutes || 0) > 0 ||
      (s7.study_hours || 0) > 0 ||
      (s7.coding_hours || 0) > 0 ||
      (s7.coding_minutes || 0) > 0 ||
      (s7.coding_problems || 0) > 0 ||
      (s7.tasks_completed || 0) > 0 ||
      (s7.habits_completed || 0) > 0 ||
      (s7.workouts_count || 0) > 0 ||
      (s7.nutrition_days_tracked || 0) > 0 ||
      (s7.latest_weight_kg !== null && s7.latest_weight_kg > 0)
    );
  }

  /**
   * Classify user intent into:
   * 1. greeting / small-talk
   * 2. one of the 6 starter intents
   * 3. focus_scoped
   * 4. unknown
   * @param {string} message
   * @param {string} [focus='all']
   * @returns {{ type: string, domain?: string }}
   */
  classifyIntent(message = '', focus = 'all', history = []) {
    const text = message.trim().toLowerCase();

    // 0. Bare "1", "2" or "3" typed right after a help or greeting reply
    const trimmed = text.trim();
    if (trimmed === '1' || trimmed === '2' || trimmed === '3' || trimmed === '1.' || trimmed === '2.' || trimmed === '3.') {
      const num = parseInt(trimmed, 10);
      const lastAssistant = Array.isArray(history)
        ? [...history].reverse().find((m) => m && (m.role === 'assistant' || m.role === 'coach'))
        : null;
      if (lastAssistant && Array.isArray(lastAssistant.followUps) && lastAssistant.followUps[num - 1]) {
        return this.classifyIntent(lastAssistant.followUps[num - 1], focus, history);
      }
      const lastContent = (lastAssistant?.content || '').toLowerCase();
      const wasGreeting = lastContent.includes('dhruv') || lastContent.includes('hello') || lastContent.includes('ekagra ai coach');
      if (wasGreeting) {
        if (num === 1) return { type: 'starter_1_progress' };
        if (num === 2) return { type: 'starter_2_study' };
        if (num === 3) return { type: 'starter_3_habits' };
      } else {
        if (num === 1) return { type: 'starter_1_progress' };
        if (num === 2) return { type: 'starter_4_workouts' };
        if (num === 3) return { type: 'starter_6_priorities' };
      }
    }

    // 1. Greeting / Small talk (e.g. "hello", "hi", "hey", "thanks", "thank you")
    const greetingWords = ['hello', 'hi', 'hey', 'thanks', 'thank you', 'howdy', 'greetings'];
    const isExactGreeting = greetingWords.includes(text) ||
      /^(hi|hello|hey|thanks|thank you|good\s+(morning|afternoon|evening))[\s!.?]*$/i.test(text);

    if (isExactGreeting) {
      return { type: 'greeting' };
    }

    // 2. Focus Area Scoping:
    // "The selected Focus Area must scope the answer. With 'Fitness & Recovery' selected, any question is answered with fitness data only."
    if (focus && focus !== 'all' && ALLOWED_FOCUS.includes(focus)) {
      return { type: 'focus_scoped', domain: focus };
    }

    // 3. 6 Starter Intents
    // Starter 1: Progress this week / overview
    if (text.includes('explain my progress') || text.includes('progress this week') || text.includes('overall progress') || text.includes('weekly progress')) {
      return { type: 'starter_1_progress' };
    }

    // Starter 2: Manage study time
    if (text.includes('manage my study time') || text.includes('study time') || text.includes('study schedule') || text.includes('study routine') || text.includes('study hours')) {
      return { type: 'starter_2_study' };
    }

    // Starter 3: Habit consistency
    if (text.includes('habit consistency') || text.includes('habits') || text.includes('habit streak') || text.includes('routine consistency')) {
      return { type: 'starter_3_habits' };
    }

    // Starter 4: Workout progress / fitness
    if (text.includes('workout progress') || text.includes('workouts') || text.includes('workout') || text.includes('fitness progress') || text.includes('exercise') || text.includes('training volume')) {
      return { type: 'starter_4_workouts' };
    }

    // Starter 5: Calorie and nutrition logs
    if (text.includes('calorie') || text.includes('nutrition') || text.includes('food log') || text.includes('diet') || text.includes('meal')) {
      return { type: 'starter_5_nutrition' };
    }

    // Starter 6: Top three priorities / What should I do today
    if (
      text.includes('what should i do today') ||
      text.includes('what to do today') ||
      text.includes('what should i do') ||
      text.includes('what do i do today') ||
      text.includes('what should i focus on today') ||
      text.includes('what should i focus on') ||
      text.includes('what should i work on today') ||
      text.includes('what should i work on') ||
      text.includes('my priorities') ||
      text.includes("today's priorities") ||
      text.includes('todays priorities') ||
      text.includes('three priorities') ||
      text.includes('top priorities') ||
      text.includes('top 3 priorities') ||
      text.includes('priorities') ||
      text.includes('priority') ||
      text.includes('prioritize')
    ) {
      return { type: 'starter_6_priorities' };
    }

    // 4. Domain question keywords without explicit filter
    if (text.includes('study') || text.includes('learn') || text.includes('subject') || text.includes('exam')) {
      return { type: 'focus_scoped', domain: 'learning' };
    }
    if (text.includes('code') || text.includes('coding') || text.includes('leetcode') || text.includes('dsa') || text.includes('problem')) {
      return { type: 'focus_scoped', domain: 'coding' };
    }
    if (text.includes('gym') || text.includes('fitness') || text.includes('workout')) {
      return { type: 'focus_scoped', domain: 'fitness' };
    }
    if (text.includes('food') || text.includes('protein') || text.includes('nutrition') || text.includes('calories')) {
      return { type: 'focus_scoped', domain: 'nutrition' };
    }
    if (text.includes('task') || text.includes('routine')) {
      return { type: 'focus_scoped', domain: 'tasks_habits' };
    }
    if (text.includes('goal') || text.includes('milestone') || text.includes('badge') || text.includes('achievement')) {
      return { type: 'focus_scoped', domain: 'goals_achievements' };
    }

    // 5. Unknown
    return { type: 'unknown' };
  }

  getSuggestionsForIntent(intentType) {
    if (intentType === 'greeting') {
      return [
        'Explain my progress this week.',
        'Manage my study time.',
        'Explain my habit consistency.'
      ];
    }
    if (intentType === 'unknown') {
      return [
        'Explain my progress this week.',
        'Help me understand my workout progress.',
        'Help me choose my top three priorities.'
      ];
    }
    return null;
  }

  /**
   * Deterministic template answer generator when no AI key is configured (Data-only mode).
   * Injects exact real numbers from database aggregates for the 6 starter questions and focus areas.
   * Enforces zero-data rules, partial data inclusion, duration formatting, and focus scoping.
   *
   * @param {object} summary
   * @param {string} userMessage
   * @param {string} focus
   * @param {Array} [history=[]]
   * @param {object} [prioritiesOverride=null]
   * @returns {string} Real, numbers-grounded answer
   */
  generateDeterministicReply(summary, userMessage = '', focus = 'all', history = [], prioritiesOverride = null) {
    const s7 = summary.last_7_days || {};
    const s30 = summary.last_30_days || {};
    const streaks = summary.streaks || {};

    const intent = this.classifyIntent(userMessage, focus, history);

    // -------------------------------------------------------------------------
    // 1. GREETING / SMALL TALK INTENT
    // "reply in 1-2 sentences, say what you can help with, and suggest 3 example questions. Render suggestions as chips, NOT numbered list."
    // -------------------------------------------------------------------------
    if (intent.type === 'greeting') {
      return `Hello! I am DHRUV, your EKAGRA AI Coach. I can help analyze your study habits, track coding consistency, optimize your daily routines, and evaluate your fitness progress. Try one of these:`;
    }

    // -------------------------------------------------------------------------
    // 2. UNKNOWN INTENT
    // "Unknown: 'I can help with study, coding, tasks and habits, goals, fitness and nutrition. Try one of these:' plus 3 examples. Render suggestions as chips, NOT numbered list."
    // -------------------------------------------------------------------------
    if (intent.type === 'unknown') {
      return `I can help with study, coding, tasks and habits, goals, fitness and nutrition. Try one of these:`;
    }

    // -------------------------------------------------------------------------
    // 3. FOCUS-SCOPED OR DOMAIN QUESTION
    // "The selected Focus Area must scope the answer. With 'Fitness & Recovery' selected, any question is answered with fitness data only."
    // -------------------------------------------------------------------------
    if (intent.type === 'focus_scoped') {
      return this.renderDomainScopedReply(intent.domain, s7, s30, streaks);
    }

    // -------------------------------------------------------------------------
    // 4. STARTER 1: "Explain my progress this week."
    // -------------------------------------------------------------------------
    if (intent.type === 'starter_1_progress') {
      const hasAnyData = this.checkHasAnyData(summary);
      if (!hasAnyData) {
        return `No activity logged this week. Log a study session or task on the Learning or Tasks page and ask me again.`;
      }

      const studyMins = s7.study_minutes || (s7.study_hours ? Math.round(s7.study_hours * 60) : 0);
      const studyMinsPrior = s7.study_minutes_prior || (s7.study_hours_prior ? Math.round(s7.study_hours_prior * 60) : 0);
      const studyDiff = studyMins - studyMinsPrior;
      const studyChangeText = studyDiff >= 0 ? `+${formatDuration(studyDiff)} vs prior week` : `-${formatDuration(Math.abs(studyDiff))} vs prior week`;

      const lines = [];

      // Partial data: only mention metrics that have data
      if (studyMins > 0) {
        lines.push(`• Study & Learning: ${formatDuration(studyMins)} logged (${studyChangeText}, ${pluralize(s7.study_sessions_count, 'session')}).`);
      }

      const codingMins = s7.coding_minutes || (s7.coding_hours ? Math.round(s7.coding_hours * 60) : 0);
      if (codingMins > 0 || (s7.coding_problems || 0) > 0) {
        lines.push(`• Technical Practice: ${formatDuration(codingMins)} coded, solving ${pluralize(s7.coding_problems, 'problem')} across ${pluralize(s7.coding_practice_days, 'active day')}.`);
      }

      if ((s7.tasks_completed || 0) > 0 || (s7.habits_completed || 0) > 0 || (streaks.habits || 0) > 0) {
        lines.push(`• Tasks & Habits: ${pluralize(s7.tasks_completed, 'task')} completed (${s7.task_completion_rate_pct}% completion rate), with a ${streaks.habits || 0}-day active habit streak.`);
      }

      if ((s7.workouts_count || 0) > 0) {
        lines.push(`• Fitness & Recovery: ${pluralize(s7.workouts_count, 'workout session')} completed (${formatDuration(s7.workout_minutes)}, ~${s7.calories_burned} kcal burned).`);
      }

      if ((s7.nutrition_days_tracked || 0) > 0) {
        lines.push(`• Nutrition & Energy: Averaging ${s7.avg_daily_calories} kcal/day and ${s7.protein_g}g protein across ${pluralize(s7.nutrition_days_tracked, 'logged day')}.`);
      }

      if (s7.latest_weight_kg !== null && s7.latest_weight_kg > 0) {
        const wtChange = s7.weight_change_kg !== null ? ` (change: ${s7.weight_change_kg >= 0 ? '+' : ''}${s7.weight_change_kg} kg)` : '';
        lines.push(`• Bodyweight: Latest scale entry is ${s7.latest_weight_kg} kg${wtChange}.`);
      }

      // Track unlogged core domains (never hide the gap)
      const unlogged = [];
      if (studyMins === 0) unlogged.push('study');
      if (codingMins === 0 && (s7.coding_problems || 0) === 0) unlogged.push('coding');
      if ((s7.tasks_completed || 0) === 0 && (s7.habits_completed || 0) === 0 && (streaks.habits || 0) === 0) unlogged.push('tasks and habits');
      if ((s7.workouts_count || 0) === 0) unlogged.push('workouts');
      if ((s7.nutrition_days_tracked || 0) === 0) unlogged.push('nutrition');

      let gapText = '';
      if (unlogged.length > 0) {
        let joined = '';
        if (unlogged.length === 1) {
          joined = unlogged[0];
        } else if (unlogged.length === 2) {
          joined = `${unlogged[0]} or ${unlogged[1]}`;
        } else {
          joined = `${unlogged.slice(0, -1).join(', ')} or ${unlogged[unlogged.length - 1]}`;
        }
        gapText = `\n\nNothing logged yet this week for ${joined}.`;
      }

      const overallStreak = Number(streaks.general || streaks.habits || 0);
      const weekHasActivity = (studyMins > 0) || (codingMins > 0) || ((s7.tasks_completed || 0) > 0) || ((s7.habits_completed || 0) > 0) || ((s7.workouts_count || 0) > 0) || ((s7.nutrition_days_tracked || 0) > 0) || ((s7.weight_logs_count || 0) > 0);
      const verb = pickVerb(overallStreak, weekHasActivity, true, { preferGetBackTo: true });

      return `Here is your verified progress for this week:\n\n${lines.join('\n')}${gapText}\n\n${verb} daily consistency to sustain compounding academic and wellness habits.`;
    }

    // -------------------------------------------------------------------------
    // 5. STARTER 2: "Help me manage my study time."
    // -------------------------------------------------------------------------
    if (intent.type === 'starter_2_study') {
      const studyMins = s7.study_minutes || (s7.study_hours ? Math.round(s7.study_hours * 60) : 0);
      const studyMinsPrior = s7.study_minutes_prior || (s7.study_hours_prior ? Math.round(s7.study_hours_prior * 60) : 0);
      const study30Mins = s30.study_minutes || (s30.study_hours ? Math.round(s30.study_hours * 60) : 0);

      // Zero-data state: ONE short sentence on what is missing and single best action
      if (studyMins === 0 && study30Mins === 0) {
        return `No study sessions logged this week. Log one on the Learning page and ask me again.`;
      }

      const diffMins = studyMins - studyMinsPrior;
      const pacing = s7.daily_average_study_mins > 0
        ? `${formatDuration(s7.daily_average_study_mins)}/day`
        : `${formatDuration(Math.round(studyMins / 7))}/day`;

      let reply = `Based on your tracked study records:\n\n`;
      reply += `• This Week: ${formatDuration(studyMins)} total across ${pluralize(s7.study_sessions_count, 'session')}.\n`;
      reply += `• Last Week: ${formatDuration(studyMinsPrior)} (${diffMins >= 0 ? `+${formatDuration(diffMins)}` : `-${formatDuration(Math.abs(diffMins))}`} delta).\n`;
      reply += `• Current Daily Pacing: ${pacing} across the 7-day period.\n`;
      reply += `• 30-Day Total: ${formatDuration(study30Mins)} logged.\n\n`;

      const sessionsCount = Number(s7.study_sessions_count || 0);
      const studyStreak = Number(streaks.learning || 0);
      const studyThisWeek = studyMins > 0;
      const hasPriorStudy = study30Mins > 0;
      const medianMins = getMedianSessionMinutes('learning', s30);
      const sessionLen = medianMins ? roundToNearest5(medianMins) : 50;
      const verb = pickVerb(studyStreak, studyThisWeek, hasPriorStudy);

      if (studyMins < studyMinsPrior) {
        if (sessionsCount >= 3) {
          if (verb === 'Maintain') {
            reply += `Study time declined by ${formatDuration(Math.abs(diffMins))} compared to last week. Maintain your discipline by scheduling fixed ${sessionLen}-minute blocks before noon to restore consistency.`;
          } else {
            reply += `Study time declined by ${formatDuration(Math.abs(diffMins))} compared to last week. ${verb} your routine by scheduling fixed ${sessionLen}-minute blocks before noon to restore consistency.`;
          }
        } else {
          reply += `Study time is ${formatDuration(Math.abs(diffMins))} below last week across ${pluralize(sessionsCount, 'session')}. Log at least 3 sessions to establish a reliable weekly trend.`;
        }
      } else {
        if (sessionsCount >= 3) {
          reply += `Your study hours are trending positively. ${verb} your current pace and protect your deep focus windows from multitasking.`;
        } else {
          reply += `Study time increased by ${formatDuration(diffMins)} across ${pluralize(sessionsCount, 'session')}. Log at least 3 sessions to establish a reliable weekly trend.`;
        }
      }
      return reply;
    }

    // -------------------------------------------------------------------------
    // 6. STARTER 3: "Explain my habit consistency."
    // Prompt: "check-ins in the last 7 days vs the 7 before, current streak, longest streak, which weekday is strongest, and one specific suggestion."
    // -------------------------------------------------------------------------
    if (intent.type === 'starter_3_habits') {
      const habitsCurrent = Number(s7.habits_completed || 0);
      const habitsPrior = Number(s7.habits_completed_prior || 0);
      const tasksCurrent = Number(s7.tasks_completed || 0);
      const habitStreak = Number(streaks.habits || 0);
      const habits30 = Number(s30.habits_completed || 0);
      const tasks30 = Number(s30.tasks_completed || 0);

      // Zero-data state: ONE short sentence
      if (habitsCurrent === 0 && tasksCurrent === 0 && habitStreak === 0 && habits30 === 0 && tasks30 === 0) {
        return `No tasks or habit check-ins logged this week. Complete a task or check in on a habit in Tasks & Habits and ask me again.`;
      }

      const longestStreak = Number(streaks.habits_longest || habitStreak);
      const strongestWeekday = s7.strongest_weekday || streaks.strongest_weekday || null;
      const habitDiff = habitsCurrent - habitsPrior;
      const changeText = habitDiff >= 0 ? `+${habitDiff}` : `${habitDiff}`;

      let reply = `Here is your habit consistency breakdown:\n\n`;
      reply += `• Weekly Check-ins: ${pluralize(habitsCurrent, 'check-in')} in the last 7 days vs ${habitsPrior} in the 7 days before (${changeText} change).\n`;
      reply += `• Current Streak: ${pluralize(habitStreak, 'day')} active.\n`;
      reply += `• Longest Streak: ${pluralize(longestStreak, 'day')} recorded.\n`;
      if (strongestWeekday) {
        reply += `• Strongest Weekday: ${strongestWeekday} has your highest completion frequency.\n`;
      } else {
        reply += `• Strongest Weekday: Not enough check-ins yet to see a pattern (need about 5).\n`;
      }
      reply += `• Tasks Execution: ${pluralize(tasksCurrent, 'task')} finished (${s7.task_completion_rate_pct}% completion rate, with ${pluralize(s7.tasks_pending, 'task')} pending).\n\n`;

      if (strongestWeekday) {
        reply += `Specific suggestion: Set up a recurring morning anchor for your core habits to build consistency early in the day, especially on your non-${strongestWeekday} days.`;
      } else {
        reply += `Specific suggestion: Set up a recurring morning anchor for your core habits to build consistency early in the day.`;
      }

      const habitThisWeek = habitsCurrent > 0 || tasksCurrent > 0;
      const hasPriorHabits = (s30.habits_completed || 0) > 0 || (s30.tasks_completed || 0) > 0;
      const habitVerb = pickVerb(habitStreak, habitThisWeek, hasPriorHabits);
      if (habitVerb === 'Maintain') {
        reply += `\n\nRecommendation: Maintain your habit streak by completing your check-ins early each morning.`;
      } else {
        reply += `\n\nRecommendation: ${habitVerb} your habit streak with one small check-in today.`;
      }

      return reply;
    }

    // -------------------------------------------------------------------------
    // 7. STARTER 4: "Help me understand my workout progress."
    // -------------------------------------------------------------------------
    if (intent.type === 'starter_4_workouts') {
      const workoutsWeek = Number(s7.workouts_count || 0);
      const workouts30 = Number(s30.workouts_count || 0);

      // Zero-data state: ONE short sentence
      if (workoutsWeek === 0 && workouts30 === 0) {
        return `No workouts logged this week. Log a workout on the Fitness page and ask me again.`;
      }

      let reply = `Here is your verified fitness and workout progress:\n\n`;
      reply += `• Workout Sessions: ${pluralize(workoutsWeek, 'session')} logged this week (${pluralize(workouts30, 'session')} in the last 30 days).\n`;
      reply += `• Training Volume: ${formatDuration(s7.workout_minutes)} total training time (~${s7.calories_burned} kcal expended).\n`;
      reply += `• Fitness Streak: ${pluralize(streaks.fitness || 0, 'active day')}.\n\n`;

      const fitnessStreak = Number(streaks.fitness || 0);
      const fitnessThisWeek = workoutsWeek > 0;
      const hasPriorFitness = workouts30 > 0;
      const verb = pickVerb(fitnessStreak, fitnessThisWeek, hasPriorFitness);

      if (verb === 'Maintain') {
        reply += `Recommendation: With ${pluralize(workoutsWeek, 'workout')} recorded, ensure you program at least 1-2 full rest days for muscular recovery and maintain progressive overload.`;
      } else {
        reply += `Recommendation: ${verb} with a light workout session to rebuild training momentum safely.`;
      }
      return reply;
    }

    // -------------------------------------------------------------------------
    // 8. STARTER 5: "Explain my calorie and nutrition logs."
    // -------------------------------------------------------------------------
    if (intent.type === 'starter_5_nutrition') {
      const daysTracked = Number(s7.nutrition_days_tracked || 0);
      const daysTracked30 = Number(s30.nutrition_days_tracked || 0);

      // Zero-data state: ONE short sentence
      if (daysTracked === 0 && daysTracked30 === 0) {
        return `No meals logged this week. Log your meals on the Nutrition page and ask me again.`;
      }

      let reply = `Here is your nutrition and dietary summary:\n\n`;
      reply += `• Tracking Adherence: Logged on ${pluralize(daysTracked, 'day')} of 7 days this week.\n`;
      reply += `• Daily Average Calories: ${s7.avg_daily_calories} kcal/day.\n`;
      reply += `• Total Protein Recorded: ${s7.protein_g}g total.\n`;

      if (s7.latest_weight_kg !== null && s7.latest_weight_kg > 0) {
        const wtDelta = s7.weight_change_kg !== null ? ` (change: ${s7.weight_change_kg >= 0 ? '+' : ''}${s7.weight_change_kg} kg)` : '';
        reply += `• Bodyweight Correlation: Latest scale weight is ${s7.latest_weight_kg} kg${wtDelta}.\n`;
      }

      const nutritionStreak = Number(streaks.nutrition || 0);
      const nutritionThisWeek = daysTracked > 0;
      const hasPriorNutrition = (s30.nutrition_days_tracked || 0) > 0;
      const verb = pickVerb(nutritionStreak, nutritionThisWeek, hasPriorNutrition);

      if (daysTracked < 3) {
        reply += `\nNotice: Log ${3 - daysTracked} more ${daysTracked === 2 ? 'day' : 'days'} of meals to see reliable weekly averages and metabolic trends.`;
      }

      if (verb === 'Maintain') {
        reply += `\nRecommendation: Maintain your logging consistency to keep calorie and protein intake aligned with your academic and fitness targets.`;
      } else {
        reply += `\nRecommendation: ${verb} your meal logging to keep calorie and protein intake aligned with your academic and fitness targets.`;
      }
      return reply;
    }

    // -------------------------------------------------------------------------
    // 9. STARTER 6: "Help me choose my top three priorities" / "What should I do today"
    // Grounded strictly on real candidate priority rows (overdue tasks, due today, goals, habits at risk, gaps)
    // -------------------------------------------------------------------------
    if (intent.type === 'starter_6_priorities') {
      const prioritiesData = prioritiesOverride || summary?.priorities;
      return this.generatePrioritiesReply(prioritiesData).reply;
    }

    // Fallback: Default data-grounded reply
    return this.renderDomainScopedReply('all', s7, s30, streaks);
  }

  /**
   * Render scoped answers strictly for a specific domain.
   * "The selected Focus Area must scope the answer. With 'Fitness & Recovery' selected, any question is answered with fitness data only."
   *
   * @param {string} domain
   * @param {object} s7
   * @param {object} s30
   * @param {object} streaks
   * @returns {string}
   */
  renderDomainScopedReply(domain, s7, s30, streaks) {
    if (domain === 'fitness') {
      const workouts = Number(s7.workouts_count || 0);
      const workouts30 = Number(s30.workouts_count || 0);
      if (workouts === 0 && workouts30 === 0) {
        return `No workouts logged this week. Log a workout on the Fitness page and ask me again.`;
      }

      const fitnessStreak = Number(streaks.fitness || 0);
      const fitnessThisWeek = workouts > 0;
      const hasPriorFitness = workouts30 > 0;
      const verb = pickVerb(fitnessStreak, fitnessThisWeek, hasPriorFitness);

      let recommendation = '';
      if (verb === 'Maintain') {
        recommendation = `Recommendation: Maintain your training rhythm while protecting recovery with 1-2 rest days between sessions.`;
      } else {
        recommendation = `Recommendation: ${verb} with a light session to rebuild your training routine safely.`;
      }

      return `Here is your verified fitness data:\n\n• Workouts This Week: ${pluralize(workouts, 'session')} (${pluralize(workouts30, 'session')} in last 30 days).\n• Training Volume: ${formatDuration(s7.workout_minutes)} (~${s7.calories_burned} kcal burned).\n• Fitness Streak: ${pluralize(streaks.fitness || 0, 'active day')}.\n\n${recommendation}`;
    }

    if (domain === 'learning') {
      const studyMins = s7.study_minutes || (s7.study_hours ? Math.round(s7.study_hours * 60) : 0);
      const study30Mins = s30.study_minutes || (s30.study_hours ? Math.round(s30.study_hours * 60) : 0);
      if (studyMins === 0 && study30Mins === 0) {
        return `No study sessions logged this week. Log one on the Learning page and ask me again.`;
      }

      const studyStreak = Number(streaks.learning || 0);
      const studyThisWeek = studyMins > 0 || (s7.study_sessions_count || 0) > 0;
      const hasPriorStudy = study30Mins > 0;
      const medianMins = getMedianSessionMinutes('learning', s30);
      const sessionLen = medianMins ? roundToNearest5(medianMins) : null;

      let recommendation = '';
      if (!hasPriorStudy && !sessionLen) {
        recommendation = `Recommendation: Start with a 25-minute session to build your study habit.`;
      } else {
        const len = sessionLen || 25;
        const verb = pickVerb(studyStreak, studyThisWeek, hasPriorStudy);
        if (verb === 'Maintain') {
          recommendation = `Recommendation: Maintain academic momentum with focused ${len}-minute study intervals.`;
        } else {
          recommendation = `Recommendation: ${verb} your study routine with focused ${len}-minute sessions.`;
        }
      }

      return `Here is your verified study data:\n\n• Study Time This Week: ${formatDuration(studyMins)} across ${pluralize(s7.study_sessions_count, 'session')}.\n• 30-Day Study Total: ${formatDuration(study30Mins)}.\n• Daily Average: ${formatDuration(s7.daily_average_study_mins || Math.round(studyMins / 7))}/day.\n\n${recommendation}`;
    }

    if (domain === 'coding') {
      const codingMins = s7.coding_minutes || (s7.coding_hours ? Math.round(s7.coding_hours * 60) : 0);
      const coding30Mins = s30.coding_minutes || (s30.coding_hours ? Math.round(s30.coding_hours * 60) : 0);
      if (codingMins === 0 && (s7.coding_problems || 0) === 0 && coding30Mins === 0) {
        return `No coding sessions logged this week. Log your practice on the Coding Tracker page and ask me again.`;
      }

      const codingStreak = Number(streaks.coding || 0);
      const codingThisWeek = codingMins > 0 || (s7.coding_problems || 0) > 0;
      const hasPriorCoding = coding30Mins > 0;

      const medianMins = getMedianSessionMinutes('coding', s30);
      const sessionLength = medianMins ? roundToNearest5(medianMins) : null;

      const lines = [];
      if (codingMins === 0) {
        const lastDaysAgo = s30.coding_last_session_days_ago !== undefined && s30.coding_last_session_days_ago !== null
          ? Number(s30.coding_last_session_days_ago)
          : (s30.last_session_days_ago !== undefined && s30.last_session_days_ago !== null
            ? Number(s30.last_session_days_ago)
            : null);

        const daysAgoText = lastDaysAgo !== null
          ? `${lastDaysAgo} ${lastDaysAgo === 1 ? 'day' : 'days'} ago`
          : 'never';

        lines.push(`No coding logged this week (${formatDuration(coding30Mins)} in the last 30 days, last session ${daysAgoText}).`);
      } else {
        lines.push(`• Coding Time: ${formatDuration(codingMins)} (${formatDuration(coding30Mins)} in last 30 days).`);
      }

      if ((s7.coding_problems || 0) > 0 || (s7.coding_practice_days || 0) > 0) {
        lines.push(`• Problems Solved: ${pluralize(s7.coding_problems, 'problem')} across ${pluralize(s7.coding_practice_days, 'active day')}.`);
      }

      if (codingStreak > 0) {
        lines.push(`• Coding Streak: ${pluralize(codingStreak, 'active day')}.`);
      }

      let recommendation = '';
      if (!hasPriorCoding && !sessionLength) {
        recommendation = `Recommendation: Start with a 25-minute session to build your coding habit.`;
      } else {
        const len = sessionLength || 25;
        const verb = pickVerb(codingStreak, codingThisWeek, hasPriorCoding);
        recommendation = `Recommendation: ${verb} daily problem solving with focused ${len}-minute implementation sessions.`;
      }

      return `Here is your technical practice breakdown:\n\n${lines.join('\n')}\n\n${recommendation}`;
    }

    if (domain === 'tasks_habits') {
      const tasksCompleted = Number(s7.tasks_completed || 0);
      const habitsCompleted = Number(s7.habits_completed || 0);
      const habitStreak = Number(streaks.habits || 0);
      const tasks30 = Number(s30.tasks_completed || 0);
      const habits30 = Number(s30.habits_completed || 0);
      if (tasksCompleted === 0 && habitsCompleted === 0 && habitStreak === 0 && tasks30 === 0 && habits30 === 0) {
        return `No tasks or habit check-ins logged this week. Complete a task or check in on a habit in Tasks & Habits and ask me again.`;
      }
      const strongestWeekday = s7.strongest_weekday || streaks.strongest_weekday || null;
      const weekdayLine = strongestWeekday
        ? `• Strongest Weekday: ${strongestWeekday}.`
        : `• Strongest Weekday: Not enough check-ins yet to see a pattern (need about 5).`;

      const habitThisWeek = habitsCompleted > 0 || tasksCompleted > 0;
      const hasPriorHabits = (s30.habits_completed || 0) > 0 || (s30.tasks_completed || 0) > 0;
      const verb = pickVerb(habitStreak, habitThisWeek, hasPriorHabits);

      let recommendation = '';
      if (verb === 'Maintain') {
        recommendation = `Recommendation: Maintain daily momentum by completing your highest-leverage task early.`;
      } else {
        recommendation = `Recommendation: ${verb} your daily check-in routine with one small habit anchor.`;
      }

      return `Here is your tasks and habits breakdown:\n\n• Tasks Completed: ${pluralize(tasksCompleted, 'task')} (${s7.task_completion_rate_pct}% rate, ${pluralize(s7.tasks_pending, 'task')} pending).\n• Habit Check-ins: ${pluralize(habitsCompleted, 'check-in')} in last 7 days vs ${s7.habits_completed_prior || 0} in prior 7 days.\n• Habit Streak: ${pluralize(habitStreak, 'day')} current.\n${weekdayLine}\n\n${recommendation}`;
    }

    if (domain === 'nutrition') {
      const daysTracked = Number(s7.nutrition_days_tracked || 0);
      const daysTracked30 = Number(s30.nutrition_days_tracked || 0);
      if (daysTracked === 0 && daysTracked30 === 0) {
        return `No meals logged this week. Log your meals on the Nutrition page and ask me again.`;
      }

      const nutritionStreak = Number(streaks.nutrition || 0);
      const nutritionThisWeek = daysTracked > 0;
      const hasPriorNutrition = (s30.nutrition_days_tracked || 0) > 0;
      const verb = pickVerb(nutritionStreak, nutritionThisWeek, hasPriorNutrition);

      let recommendation = '';
      if (verb === 'Maintain') {
        recommendation = `Recommendation: Maintain logging consistency across all meals for accurate metabolic feedback.`;
      } else {
        recommendation = `Recommendation: ${verb} logging your meals for accurate metabolic feedback.`;
      }

      return `Here is your nutrition breakdown:\n\n• Days Tracked: ${pluralize(daysTracked, 'day')} of 7 days.\n• Daily Average Calories: ${s7.avg_daily_calories} kcal/day.\n• Protein: ${s7.protein_g}g total recorded.\n\n${recommendation}`;
    }

    if (domain === 'goals_achievements') {
      const activeGoals = Number(s7.active_goals_count || 0);
      const goalsCompleted = Number(s7.goals_completed || 0);
      const badges = Number(s7.total_achievements_unlocked || 0);
      if (activeGoals === 0 && goalsCompleted === 0 && badges === 0) {
        return `No goals or milestones created yet. Set a goal on the Goals page and ask me again.`;
      }
      return `Here is your goals and milestones status:\n\n• Active Goals: ${pluralize(activeGoals, 'goal')} in progress.\n• Goals Completed: ${pluralize(goalsCompleted, 'goal')} this period.\n• Achievements Unlocked: ${pluralize(badges, 'total badge')} earned across EKAGRA.\n\nRecommendation: Link daily habits directly to active goals to track milestones automatically.`;
    }

    // Default 'all' summary:
    const studyMins = s7.study_minutes || (s7.study_hours ? Math.round(s7.study_hours * 60) : 0);
    const codingMins = s7.coding_minutes || (s7.coding_hours ? Math.round(s7.coding_hours * 60) : 0);
    const overallStreak = Number(streaks.general || streaks.habits || 0);
    const weekHasActivity = studyMins > 0 || codingMins > 0 || (s7.tasks_completed || 0) > 0 || (s7.workouts_count || 0) > 0;
    const verb = pickVerb(overallStreak, weekHasActivity, true, { preferKeep: true });

    return `Here is a summary of your active metrics:\n\n• Study: ${formatDuration(studyMins)} this week.\n• Coding: ${formatDuration(codingMins)}, ${pluralize(s7.coding_problems, 'problem')} solved.\n• Tasks & Habits: ${pluralize(s7.tasks_completed, 'task')} completed (${s7.task_completion_rate_pct}% rate), ${pluralize(streaks.habits || 0, 'day')} habit streak.\n• Fitness: ${pluralize(s7.workouts_count, 'workout')} logged (${formatDuration(s7.workout_minutes)}).\n\n${verb} logging daily sessions to build rich progress metrics across all domains!`;
  }

  detectRelevantDomains(message = '', domainFilter = 'all') {
    if (domainFilter && domainFilter !== 'all' && ALLOWED_FOCUS.includes(domainFilter)) {
      return [domainFilter];
    }

    const text = message.toLowerCase();
    const domains = new Set();

    if (text.includes('study') || text.includes('learn') || text.includes('subject') || text.includes('exam')) {
      domains.add('learning');
    }
    if (text.includes('code') || text.includes('coding') || text.includes('dsa') || text.includes('problem') || text.includes('leetcode')) {
      domains.add('coding');
    }
    if (text.includes('task') || text.includes('habit') || text.includes('routine') || text.includes('consistency') || text.includes('streak')) {
      domains.add('tasks_habits');
    }
    if (text.includes('workout') || text.includes('exercise') || text.includes('fitness') || text.includes('gym')) {
      domains.add('fitness');
    }
    if (text.includes('calorie') || text.includes('food') || text.includes('nutrition') || text.includes('diet') || text.includes('meal') || text.includes('protein')) {
      domains.add('nutrition');
    }
    if (text.includes('weight') || text.includes('scale') || text.includes('fat') || text.includes('kg')) {
      domains.add('weight');
    }
    if (text.includes('goal') || text.includes('achievement') || text.includes('badge') || text.includes('milestone')) {
      domains.add('goals_achievements');
    }

    if (domains.size === 0) {
      return ['learning', 'coding', 'tasks_habits', 'fitness', 'nutrition'];
    }

    return Array.from(domains);
  }
}

const instance = new CoachContextService();
instance.formatDuration = formatDuration;
instance.pluralize = pluralize;
instance.calculateMedian = calculateMedian;
instance.roundToNearest5 = roundToNearest5;
instance.pickVerb = pickVerb;
instance.getMedianSessionMinutes = getMedianSessionMinutes;

module.exports = instance;
