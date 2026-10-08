/**
 * Student Life OS - Achievement Service
 *
 * Module 21: Achievements, Streaks & Milestones
 * Pure deterministic rule evaluation, streak calculation, milestone unlocks,
 * safe user-scoped reconciliation, and notification dispatch.
 */

const achievementRepository = require('../repositories/achievementRepository');
const { calculateStreak } = require('../utils/streakEngine');
const { getAppTodayDateString } = require('../utils/date.util');

class AchievementService {
  /**
   * Reconcile/recalculate achievements for a user based on historical data
   * Ensures idempotency: never duplicates unlocks or changes original unlocked_at.
   *
   * @param {number} userId
   * @returns {Promise<{
   *   unlockedCount: number,
   *   totalCount: number,
   *   newlyUnlocked: Array<object>,
   *   streaks: object,
   *   metrics: object
   * }>}
   */
  async reconcileUserAchievements(userId) {
    const todayDateIST = getAppTodayDateString();

    // 1. Fetch definitions, current unlocks, metrics, and activity dates in parallel
    const [
      definitions,
      alreadyUnlocked,
      metrics,
      activityDates
    ] = await Promise.all([
      achievementRepository.getDefinitions(),
      achievementRepository.getUnlockedAchievements(userId),
      achievementRepository.getAggregatedUserMetrics(userId),
      achievementRepository.getUserActivityDates(userId)
    ]);

    // 2. Compute streaks deterministically
    const learningStreak = calculateStreak(activityDates.learningDates, todayDateIST, 'learning');
    const codingStreak = calculateStreak(activityDates.codingDates, todayDateIST, 'coding');
    const fitnessStreak = calculateStreak(activityDates.fitnessDates, todayDateIST, 'fitness');
    const nutritionStreak = calculateStreak(activityDates.nutritionDates, todayDateIST, 'nutrition');
    const generalStreak = calculateStreak(activityDates.generalDates, todayDateIST, 'general');

    // For habits: compute best habit streak across all individual habits
    let bestHabitCurrent = 0;
    let bestHabitLongest = 0;
    let bestHabitLastActive = null;
    let bestHabitActiveToday = false;

    for (const [, habitLogDates] of activityDates.habitLogsByHabit.entries()) {
      const hStreak = calculateStreak(habitLogDates, todayDateIST, 'habit');
      if (hStreak.current > bestHabitCurrent) bestHabitCurrent = hStreak.current;
      if (hStreak.longest > bestHabitLongest) bestHabitLongest = hStreak.longest;
      if (hStreak.activeToday) bestHabitActiveToday = true;
      if (!bestHabitLastActive || (hStreak.lastActiveDate && hStreak.lastActiveDate > bestHabitLastActive)) {
        bestHabitLastActive = hStreak.lastActiveDate;
      }
    }

    const habitsStreak = {
      type: 'habits',
      current: bestHabitCurrent,
      longest: bestHabitLongest,
      lastActiveDate: bestHabitLastActive,
      activeToday: bestHabitActiveToday,
      totalActiveDays: activityDates.habitDates.size
    };

    const streaks = {
      learning: learningStreak,
      coding: codingStreak,
      fitness: fitnessStreak,
      habits: habitsStreak,
      nutrition: nutritionStreak,
      general: generalStreak
    };

    // 3. Complete metric map for all 39 achievements
    const metricMap = {
      ...metrics,
      learning_streak_days: Math.max(learningStreak.longest, learningStreak.current),
      coding_streak_days: Math.max(codingStreak.longest, codingStreak.current),
      habit_streak_days: Math.max(habitsStreak.longest, habitsStreak.current),
      general_active_days: generalStreak.totalActiveDays
    };

    // 4. Map of already unlocked achievement IDs
    const unlockedMap = new Map();
    for (const u of alreadyUnlocked) {
      unlockedMap.set(u.achievementId, u);
    }

    // 5. Evaluate all definitions against current user metrics
    const newlyQualified = [];

    for (const def of definitions) {
      const metricValue = Number(metricMap[def.metric] || 0);
      const isQualified = metricValue >= def.threshold;

      if (isQualified && !unlockedMap.has(def.id)) {
        newlyQualified.push({
          achievementId: def.id,
          key: def.key,
          title: def.title,
          description: def.description,
          category: def.category,
          tier: def.tier,
          icon: def.icon,
          unlockedAt: new Date(),
          progressSnapshot: {
            metric: def.metric,
            value: metricValue,
            threshold: def.threshold
          }
        });
      }
    }

    // 6. Record newly qualified achievements in DB
    if (newlyQualified.length > 0) {
      await achievementRepository.recordUnlocks(userId, newlyQualified);

      // Trigger notifications for new unlocks
      if (newlyQualified.length === 1) {
        const u = newlyQualified[0];
        await achievementRepository.createUnlockNotification(
          userId,
          `🏆 Achievement Unlocked: ${u.title}`,
          u.description,
          u.achievementId
        );
      } else {
        const titleStr = `🏆 ${newlyQualified.length} Achievements Unlocked`;
        const listStr = `You unlocked: ${newlyQualified.map(u => u.title).join(', ')}`;
        await achievementRepository.createUnlockNotification(
          userId,
          titleStr,
          listStr,
          newlyQualified[0].achievementId
        );
      }
    }

    const totalUnlockedCount = alreadyUnlocked.length + newlyQualified.length;

    return {
      unlockedCount: totalUnlockedCount,
      totalCount: definitions.length,
      newlyUnlocked: newlyQualified,
      streaks,
      metrics: metricMap
    };
  }

  /**
   * Get all achievements with user unlock status and real progress
   * @param {number} userId
   * @param {string|null} category
   * @returns {Promise<Array<object>>}
   */
  async getAchievements(userId, category = null) {
    // 1. Reconcile so data is up to date
    const { streaks, metrics } = await this.reconcileUserAchievements(userId);

    // 2. Get definitions and unlocked records
    const [definitions, unlockedRows] = await Promise.all([
      achievementRepository.getDefinitions(category),
      achievementRepository.getUnlockedAchievements(userId)
    ]);

    const unlockedMap = new Map();
    for (const u of unlockedRows) {
      unlockedMap.set(u.achievementId, u);
    }

    // 3. Assemble complete achievement objects with progress
    return definitions.map(def => {
      const unlockRecord = unlockedMap.get(def.id);
      const isUnlocked = Boolean(unlockRecord);
      const metricVal = Number(metrics[def.metric] || 0);

      const progressCurrent = isUnlocked ? def.threshold : Math.min(metricVal, def.threshold);
      const percentage = def.threshold > 0
        ? Math.min(100, Math.round((progressCurrent / def.threshold) * 1000) / 10)
        : 100;

      return {
        id: def.id,
        key: def.key,
        title: def.title,
        description: def.description,
        category: def.category,
        tier: def.tier,
        icon: def.icon,
        threshold: def.threshold,
        metric: def.metric,
        isUnlocked,
        unlockedAt: isUnlocked ? unlockRecord.unlockedAt : null,
        progress: {
          current: progressCurrent,
          target: def.threshold,
          percentage
        }
      };
    });
  }

  /**
   * Get achievement summary dashboard metrics
   * @param {number} userId
   * @returns {Promise<object>}
   */
  async getSummary(userId) {
    // 1. Reconcile and get updated streaks & counts
    const { streaks, unlockedCount, totalCount } = await this.reconcileUserAchievements(userId);

    // 2. Fetch unlocked rows for recent unlocks list
    const unlockedRows = await achievementRepository.getUnlockedAchievements(userId);
    const recentUnlocks = unlockedRows.slice(0, 5);

    const completionPercentage = totalCount > 0
      ? Math.round((unlockedCount / totalCount) * 1000) / 10
      : 0;

    // 3. Identify top active streak for highlight
    let topStreak = null;
    let maxStreakVal = 0;

    const streakList = [
      { key: 'learning', label: 'Learning Streak', ...streaks.learning },
      { key: 'coding', label: 'Coding Streak', ...streaks.coding },
      { key: 'fitness', label: 'Fitness Streak', ...streaks.fitness },
      { key: 'habits', label: 'Habit Streak', ...streaks.habits },
      { key: 'nutrition', label: 'Nutrition Streak', ...streaks.nutrition },
      { key: 'general', label: 'Overall Streak', ...streaks.general }
    ];

    for (const s of streakList) {
      if (s.current > maxStreakVal) {
        maxStreakVal = s.current;
        topStreak = {
          type: s.key,
          label: s.label,
          current: s.current,
          longest: s.longest,
          activeToday: s.activeToday
        };
      }
    }

    return {
      unlockedCount,
      totalCount,
      completionPercentage,
      recentUnlocks,
      streaks,
      topStreak
    };
  }

  /**
   * Get all streaks for a user
   * @param {number} userId
   * @returns {Promise<object>}
   */
  async getStreaks(userId) {
    const todayDateIST = getAppTodayDateString();
    const activityDates = await achievementRepository.getUserActivityDates(userId);

    const learningStreak = calculateStreak(activityDates.learningDates, todayDateIST, 'learning');
    const codingStreak = calculateStreak(activityDates.codingDates, todayDateIST, 'coding');
    const fitnessStreak = calculateStreak(activityDates.fitnessDates, todayDateIST, 'fitness');
    const nutritionStreak = calculateStreak(activityDates.nutritionDates, todayDateIST, 'nutrition');
    const generalStreak = calculateStreak(activityDates.generalDates, todayDateIST, 'general');

    let bestHabitCurrent = 0;
    let bestHabitLongest = 0;
    let bestHabitLastActive = null;
    let bestHabitActiveToday = false;

    for (const [, habitLogDates] of activityDates.habitLogsByHabit.entries()) {
      const hStreak = calculateStreak(habitLogDates, todayDateIST, 'habit');
      if (hStreak.current > bestHabitCurrent) bestHabitCurrent = hStreak.current;
      if (hStreak.longest > bestHabitLongest) bestHabitLongest = hStreak.longest;
      if (hStreak.activeToday) bestHabitActiveToday = true;
      if (!bestHabitLastActive || (hStreak.lastActiveDate && hStreak.lastActiveDate > bestHabitLastActive)) {
        bestHabitLastActive = hStreak.lastActiveDate;
      }
    }

    const habitsStreak = {
      type: 'habits',
      current: bestHabitCurrent,
      longest: bestHabitLongest,
      lastActiveDate: bestHabitLastActive,
      activeToday: bestHabitActiveToday,
      totalActiveDays: activityDates.habitDates.size
    };

    return {
      learning: learningStreak,
      coding: codingStreak,
      fitness: fitnessStreak,
      habits: habitsStreak,
      nutrition: nutritionStreak,
      general: generalStreak
    };
  }
}

module.exports = new AchievementService();
