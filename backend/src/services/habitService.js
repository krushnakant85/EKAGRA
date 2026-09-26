const habitRepository = require('../repositories/habitRepository');
const timelineService = require('./timelineService');
const { HTTP_STATUS } = require('../config/constants');
const { validateId } = require('../utils/validation.util');

const VALID_FREQUENCIES = ['daily', 'weekdays', 'weekly'];

/**
 * Format local Date object to YYYY-MM-DD
 * @param {Date} date
 * @returns {string}
 */
const formatDate = (date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

/**
 * Get today's local date string
 * @returns {string}
 */
const getTodayDateString = () => formatDate(new Date());

/**
 * Day names short array
 */
const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

class HabitService {
  /**
   * Create a new habit
   * @param {number} userId
   * @param {object} habitData
   * @returns {Promise<object>}
   */
  async createHabit(userId, { title, frequency, target_days_per_week, icon, color, color_hex }) {
    if (!title || typeof title !== 'string' || !title.trim()) {
      const error = new Error('Habit title is required and cannot be empty');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    const trimmedTitle = title.trim();
    if (trimmedTitle.length > 100) {
      const error = new Error('Habit title exceeds maximum length of 100 characters');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    const habitFrequency = frequency ? frequency.toLowerCase().trim() : 'daily';
    if (!VALID_FREQUENCIES.includes(habitFrequency)) {
      const error = new Error(`Invalid frequency. Allowed: ${VALID_FREQUENCIES.join(', ')}`);
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    let targetDays = 7;
    if (target_days_per_week !== undefined && target_days_per_week !== null) {
      const parsedDays = Number(target_days_per_week);
      if (!Number.isInteger(parsedDays) || parsedDays < 1 || parsedDays > 7) {
        const error = new Error('target_days_per_week must be an integer between 1 and 7');
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
      targetDays = parsedDays;
    } else {
      if (habitFrequency === 'weekdays') targetDays = 5;
      else if (habitFrequency === 'weekly') targetDays = 1;
      else targetDays = 7;
    }

    const habitIcon = icon && typeof icon === 'string' && icon.trim() ? icon.trim() : 'check-circle';
    const hexColor = (color || color_hex || '#6366f1').trim();

    const createdHabit = await habitRepository.create(userId, {
      title: trimmedTitle,
      frequency: habitFrequency,
      targetDaysPerWeek: targetDays,
      icon: habitIcon,
      colorHex: hexColor
    });

    return this.enrichHabit(createdHabit, userId);
  }

  /**
   * Get all habits for user (active or archived)
   * @param {number} userId
   * @param {object} query
   * @returns {Promise<Array<object>>}
   */
  async getHabits(userId, query = {}) {
    const isArchived = query.archived === 'true' || query.archived === true;
    const habits = await habitRepository.findAll(userId, isArchived);

    const enriched = await Promise.all(
      habits.map((habit) => this.enrichHabit(habit, userId))
    );
    return enriched;
  }

  /**
   * Get habit by ID with ownership verification
   * @param {number} id
   * @param {number} userId
   * @returns {Promise<object>}
   */
  async getHabitById(id, userId) {
    const habitId = validateId(id, 'habit ID');
    const rawHabit = await habitRepository.findRawById(habitId);
    if (!rawHabit) {
      const error = new Error('Habit not found');
      error.statusCode = HTTP_STATUS.NOT_FOUND;
      throw error;
    }

    if (Number(rawHabit.user_id) !== Number(userId)) {
      const error = new Error('Access denied: You do not own this habit');
      error.statusCode = HTTP_STATUS.FORBIDDEN;
      throw error;
    }

    return this.enrichHabit(rawHabit, userId);
  }

  /**
   * Update habit by ID
   * @param {number} id
   * @param {number} userId
   * @param {object} updates
   * @returns {Promise<object>}
   */
  async updateHabit(id, userId, updates) {
    await this.getHabitById(id, userId);

    const dataToUpdate = {};

    if (updates.title !== undefined) {
      if (!updates.title || typeof updates.title !== 'string' || !updates.title.trim()) {
        const error = new Error('Habit title cannot be empty');
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
      dataToUpdate.title = updates.title.trim();
    }

    if (updates.frequency !== undefined) {
      const freq = updates.frequency.toLowerCase().trim();
      if (!VALID_FREQUENCIES.includes(freq)) {
        const error = new Error(`Invalid frequency. Allowed: ${VALID_FREQUENCIES.join(', ')}`);
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
      dataToUpdate.frequency = freq;
    }

    if (updates.target_days_per_week !== undefined) {
      const parsedDays = Number(updates.target_days_per_week);
      if (!Number.isInteger(parsedDays) || parsedDays < 1 || parsedDays > 7) {
        const error = new Error('target_days_per_week must be an integer between 1 and 7');
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
      dataToUpdate.target_days_per_week = parsedDays;
    }

    if (updates.icon !== undefined) {
      dataToUpdate.icon = updates.icon.trim();
    }

    if (updates.color !== undefined || updates.color_hex !== undefined) {
      dataToUpdate.color_hex = (updates.color || updates.color_hex).trim();
    }

    const updated = await habitRepository.update(id, userId, dataToUpdate);
    return this.enrichHabit(updated, userId);
  }

  /**
   * Archive habit
   * @param {number} id
   * @param {number} userId
   * @returns {Promise<object>}
   */
  async archiveHabit(id, userId) {
    await this.getHabitById(id, userId);
    const updated = await habitRepository.setArchived(id, userId, true);
    return this.enrichHabit(updated, userId);
  }

  /**
   * Unarchive habit
   * @param {number} id
   * @param {number} userId
   * @returns {Promise<object>}
   */
  async unarchiveHabit(id, userId) {
    await this.getHabitById(id, userId);
    const updated = await habitRepository.setArchived(id, userId, false);
    return this.enrichHabit(updated, userId);
  }

  /**
   * Delete habit
   * @param {number} id
   * @param {number} userId
   * @returns {Promise<boolean>}
   */
  async deleteHabit(id, userId) {
    await this.getHabitById(id, userId);
    return habitRepository.delete(id, userId);
  }

  /**
   * Log daily habit completion
   * @param {number} id
   * @param {number} userId
   * @param {object} body - { log_date, notes }
   * @returns {Promise<object>}
   */
  async logHabit(id, userId, { log_date, notes } = {}) {
    const habit = await this.getHabitById(id, userId);

    const todayDate = getTodayDateString();
    const targetDate = log_date ? log_date.trim() : todayDate;

    // Validate date format
    if (!/^\d{4}-\d{2}-\d{2}$/.test(targetDate) || isNaN(new Date(targetDate).getTime())) {
      const error = new Error('Invalid log_date format. Expected YYYY-MM-DD');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    // Reject future dates
    if (targetDate > todayDate) {
      const error = new Error('Cannot log habit for future dates');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    // Check if duplicate
    const existingLog = await habitRepository.findLog(id, targetDate);
    if (existingLog) {
      if (existingLog.status === 'completed') {
        const error = new Error('Habit is already logged for this date');
        error.statusCode = HTTP_STATUS.CONFLICT;
        error.data = existingLog;
        throw error;
      }
    }

    const createdLog = await habitRepository.createLog(id, userId, targetDate, 'completed', notes || null);

    if (createdLog) {
      await timelineService.logActivityEvent({
        userId,
        activityType: 'habit',
        referenceId: createdLog.id,
        eventAction: 'completed',
        title: `Habit Completed — ${habit.title}`,
        summary: `Daily habit logged as completed for ${targetDate}`,
        timestamp: createdLog.created_at || `${targetDate} 08:00:00`
      });
    }

    return createdLog;
  }

  /**
   * Unlog a habit completion
   * @param {number} id
   * @param {number} userId
   * @param {object} body - { log_date }
   * @returns {Promise<boolean>}
   */
  async unlogHabit(id, userId, { log_date } = {}) {
    await this.getHabitById(id, userId);

    const todayDate = getTodayDateString();
    const targetDate = log_date ? log_date.trim() : todayDate;

    // Reject future dates
    if (targetDate > todayDate) {
      const error = new Error('Cannot unlog habit for future dates');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    return habitRepository.deleteLog(id, userId, targetDate);
  }

  /**
   * Get streak information for a habit
   * @param {number} id
   * @param {number} userId
   * @returns {Promise<object>}
   */
  async getStreak(id, userId) {
    await this.getHabitById(id, userId);
    const completedLogs = await habitRepository.getCompletedLogs(id, userId);
    const todayDate = getTodayDateString();
    return this.calculateStreak(completedLogs, todayDate);
  }

  /**
   * Get 7-day weekly progress for a habit
   * @param {number} id
   * @param {number} userId
   * @returns {Promise<Array<object>>}
   */
  async getWeeklyProgress(id, userId) {
    await this.getHabitById(id, userId);
    const completedLogs = await habitRepository.getCompletedLogs(id, userId);
    const todayDate = getTodayDateString();
    return this.calculateWeeklyProgress(completedLogs, todayDate);
  }

  /**
   * Get habit summary across all active habits
   * @param {number} userId
   * @returns {Promise<object>}
   */
  async getSummary(userId) {
    const todayDate = getTodayDateString();
    const activeHabits = await habitRepository.findAll(userId, false);

    let completedToday = 0;
    let totalToday = 0;
    let totalCurrentStreaks = 0;
    let bestCurrentStreak = 0;

    const todayObj = new Date(todayDate + 'T00:00:00');
    const todayDayOfWeek = todayObj.getDay(); // 0 is Sunday, 1 is Monday ... 6 is Saturday

    for (const habit of activeHabits) {
      // Determine if scheduled for today
      let isScheduledToday = true;
      if (habit.frequency === 'weekdays') {
        isScheduledToday = todayDayOfWeek >= 1 && todayDayOfWeek <= 5;
      }
      if (isScheduledToday) {
        totalToday++;
      }

      const completedLogs = await habitRepository.getCompletedLogs(habit.id, userId);
      const isCompletedToday = completedLogs.some((l) => l.log_date === todayDate);
      if (isCompletedToday) {
        completedToday++;
      }

      const streak = this.calculateStreak(completedLogs, todayDate);
      totalCurrentStreaks += streak.current_streak;
      if (streak.current_streak > bestCurrentStreak) {
        bestCurrentStreak = streak.current_streak;
      }
    }

    const completionRateToday = totalToday > 0 ? Math.round((completedToday / totalToday) * 100) : 0;

    return {
      active_habits: activeHabits.length,
      completed_today: completedToday,
      total_today: totalToday,
      completion_rate_today: completionRateToday,
      total_current_streaks: totalCurrentStreaks,
      best_current_streak: bestCurrentStreak
    };
  }

  /**
   * Helper: Enrich a habit object with computed metrics
   * @param {object} habit
   * @param {number} userId
   * @returns {Promise<object>}
   */
  async enrichHabit(habit, userId) {
    const todayDate = getTodayDateString();
    const completedLogs = await habitRepository.getCompletedLogs(habit.id, userId);

    const isCompletedToday = completedLogs.some((l) => l.log_date === todayDate);
    const streak = this.calculateStreak(completedLogs, todayDate);
    const completionRate = this.calculateCompletionRate(habit, completedLogs, todayDate);
    const weeklyProgress = this.calculateWeeklyProgress(completedLogs, todayDate);

    return {
      id: habit.id,
      user_id: habit.user_id,
      title: habit.title,
      frequency: habit.frequency,
      target_days_per_week: habit.target_days_per_week,
      icon: habit.icon,
      color: habit.color_hex,
      color_hex: habit.color_hex,
      archived: Boolean(habit.is_archived),
      is_archived: Boolean(habit.is_archived),
      completed_today: isCompletedToday,
      current_streak: streak.current_streak,
      longest_streak: streak.longest_streak,
      completion_count: streak.total_completed_days,
      completion_rate: completionRate,
      weekly_progress: weeklyProgress,
      created_at: habit.created_at,
      updated_at: habit.updated_at
    };
  }

  /**
   * Calculate current streak, longest streak, and total completed days
   * @param {Array<object>} completedLogs - Sorted desc by log_date
   * @param {string} todayDate - YYYY-MM-DD
   * @returns {object}
   */
  calculateStreak(completedLogs, todayDate) {
    const datesSet = new Set(completedLogs.map((l) => l.log_date));
    const totalCompletedDays = datesSet.size;

    if (totalCompletedDays === 0) {
      return {
        current_streak: 0,
        longest_streak: 0,
        total_completed_days: 0
      };
    }

    // 1. Current Streak calculation
    let currentStreak = 0;
    const todayObj = new Date(todayDate + 'T00:00:00');

    // Check if today is completed
    if (datesSet.has(todayDate)) {
      currentStreak = 1;
      const cursor = new Date(todayObj);
      cursor.setDate(cursor.getDate() - 1);

      while (datesSet.has(formatDate(cursor))) {
        currentStreak++;
        cursor.setDate(cursor.getDate() - 1);
      }
    } else {
      // If today is not completed, check if yesterday was completed
      const yesterdayObj = new Date(todayObj);
      yesterdayObj.setDate(yesterdayObj.getDate() - 1);
      const yesterdayStr = formatDate(yesterdayObj);

      if (datesSet.has(yesterdayStr)) {
        currentStreak = 1;
        const cursor = new Date(yesterdayObj);
        cursor.setDate(cursor.getDate() - 1);

        while (datesSet.has(formatDate(cursor))) {
          currentStreak++;
          cursor.setDate(cursor.getDate() - 1);
        }
      }
    }

    // 2. Longest Streak calculation
    const sortedDates = Array.from(datesSet).sort();
    let longestStreak = 1;
    let runningStreak = 1;

    for (let i = 1; i < sortedDates.length; i++) {
      const prevDate = new Date(sortedDates[i - 1] + 'T00:00:00');
      const currDate = new Date(sortedDates[i] + 'T00:00:00');
      const diffMs = currDate.getTime() - prevDate.getTime();
      const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));

      if (diffDays === 1) {
        runningStreak++;
        if (runningStreak > longestStreak) {
          longestStreak = runningStreak;
        }
      } else if (diffDays > 1) {
        runningStreak = 1;
      }
    }

    return {
      current_streak: currentStreak,
      longest_streak: Math.max(longestStreak, currentStreak),
      total_completed_days: totalCompletedDays
    };
  }

  /**
   * Calculate 7 calendar days progress ending on todayDate
   * @param {Array<object>} completedLogs
   * @param {string} todayDate
   * @returns {Array<object>}
   */
  calculateWeeklyProgress(completedLogs, todayDate) {
    const datesSet = new Set(completedLogs.map((l) => l.log_date));
    const progress = [];
    const baseDate = new Date(todayDate + 'T00:00:00');

    for (let i = 6; i >= 0; i--) {
      const d = new Date(baseDate);
      d.setDate(d.getDate() - i);
      const dateStr = formatDate(d);
      const dayName = DAY_NAMES[d.getDay()];

      progress.push({
        date: dateStr,
        day_name: dayName,
        completed: datesSet.has(dateStr),
        is_today: dateStr === todayDate
      });
    }

    return progress;
  }

  /**
   * Calculate completion rate percentage based on habit schedule
   * @param {object} habit
   * @param {Array<object>} completedLogs
   * @param {string} todayDate
   * @returns {number} Percentage 0-100
   */
  calculateCompletionRate(habit, completedLogs, todayDate) {
    if (!completedLogs || completedLogs.length === 0) return 0;

    const today = new Date(todayDate + 'T00:00:00');
    const created = habit.created_at ? new Date(habit.created_at) : today;
    const thirtyDaysAgo = new Date(today);
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 29);

    // Analyze over window between start date and today
    const windowStart = created > thirtyDaysAgo ? new Date(created.getFullYear(), created.getMonth(), created.getDate()) : thirtyDaysAgo;
    const diffDays = Math.max(1, Math.round((today - windowStart) / (1000 * 60 * 60 * 24)) + 1);

    const windowStartStr = formatDate(windowStart);
    const completedInWindow = completedLogs.filter((l) => l.log_date >= windowStartStr && l.log_date <= todayDate).length;

    // Expected scheduled days in window
    let scheduledDays = diffDays;
    if (habit.target_days_per_week < 7) {
      scheduledDays = Math.max(1, Math.round((diffDays / 7) * habit.target_days_per_week));
    }

    const rate = Math.min(100, Math.round((completedInWindow / scheduledDays) * 100));
    return rate;
  }
}

module.exports = new HabitService();
