const goalRepository = require('../repositories/goalRepository');

/**
 * Format Date to YYYY-MM-DD
 * @param {Date} date
 * @returns {string}
 */
const formatDate = (date) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const getTodayString = () => formatDate(new Date());

class GoalProgressService {
  /**
   * Calculate live progress for a given goal
   * @param {object} goal
   * @param {number} userId
   * @returns {Promise<object>}
   */
  async calculateProgress(goal, userId) {
    const today = getTodayString();
    const startDate = formatDate(new Date(goal.start_date));
    const endDate = formatDate(new Date(goal.end_date));
    const targetValue = Number(goal.target_value);

    let currentValue = 0;
    let initialValue = Number(goal.initial_value || 0);
    let percentage = 0;
    let remaining = 0;
    let isCompleted = goal.status === 'completed';

    switch (goal.metric_source) {
      case 'study_hours_total': {
        currentValue = await goalRepository.getStudyHours(userId, startDate, endDate);
        percentage = targetValue > 0 ? Math.min(100, Math.max(0, Math.round((currentValue / targetValue) * 100))) : 0;
        remaining = Math.max(0, Math.round((targetValue - currentValue) * 100) / 100);
        if (currentValue >= targetValue && targetValue > 0) isCompleted = true;
        break;
      }

      case 'study_hours_subject': {
        currentValue = await goalRepository.getStudyHours(userId, startDate, endDate, goal.filter_entity_id);
        percentage = targetValue > 0 ? Math.min(100, Math.max(0, Math.round((currentValue / targetValue) * 100))) : 0;
        remaining = Math.max(0, Math.round((targetValue - currentValue) * 100) / 100);
        if (currentValue >= targetValue && targetValue > 0) isCompleted = true;
        break;
      }

      case 'dsa_problems_total': {
        const stats = await goalRepository.getCodingStats(userId, startDate, endDate);
        currentValue = stats.problems;
        percentage = targetValue > 0 ? Math.min(100, Math.max(0, Math.round((currentValue / targetValue) * 100))) : 0;
        remaining = Math.max(0, targetValue - currentValue);
        if (currentValue >= targetValue && targetValue > 0) isCompleted = true;
        break;
      }

      case 'coding_hours_total': {
        const stats = await goalRepository.getCodingStats(userId, startDate, endDate);
        currentValue = stats.hours;
        percentage = targetValue > 0 ? Math.min(100, Math.max(0, Math.round((currentValue / targetValue) * 100))) : 0;
        remaining = Math.max(0, Math.round((targetValue - currentValue) * 100) / 100);
        if (currentValue >= targetValue && targetValue > 0) isCompleted = true;
        break;
      }

      case 'workout_sessions_count': {
        currentValue = await goalRepository.getWorkoutSessionsCount(userId, startDate, endDate);
        percentage = targetValue > 0 ? Math.min(100, Math.max(0, Math.round((currentValue / targetValue) * 100))) : 0;
        remaining = Math.max(0, targetValue - currentValue);
        if (currentValue >= targetValue && targetValue > 0) isCompleted = true;
        break;
      }

      case 'muscle_sets_count': {
        currentValue = await goalRepository.getMuscleSetsCount(userId, startDate, endDate);
        percentage = targetValue > 0 ? Math.min(100, Math.max(0, Math.round((currentValue / targetValue) * 100))) : 0;
        remaining = Math.max(0, targetValue - currentValue);
        if (currentValue >= targetValue && targetValue > 0) isCompleted = true;
        break;
      }

      case 'step_count_total': {
        currentValue = await goalRepository.getStepCountTotal(userId, startDate, endDate);
        percentage = targetValue > 0 ? Math.min(100, Math.max(0, Math.round((currentValue / targetValue) * 100))) : 0;
        remaining = Math.max(0, targetValue - currentValue);
        if (currentValue >= targetValue && targetValue > 0) isCompleted = true;
        break;
      }

      case 'habit_completion_count': {
        currentValue = await goalRepository.getHabitCompletions(userId, startDate, endDate, goal.filter_entity_id);
        percentage = targetValue > 0 ? Math.min(100, Math.max(0, Math.round((currentValue / targetValue) * 100))) : 0;
        remaining = Math.max(0, targetValue - currentValue);
        if (currentValue >= targetValue && targetValue > 0) isCompleted = true;
        break;
      }

      case 'exercise_weight_target': {
        currentValue = await goalRepository.getMaxExerciseWeight(userId, startDate, endDate, goal.filter_entity_id);
        if (!initialValue || initialValue === 0) {
           initialValue = 0;
        }
        if (targetValue === initialValue) {
           percentage = currentValue >= targetValue ? 100 : 0;
           remaining = currentValue >= targetValue ? 0 : targetValue - currentValue;
        } else if (targetValue > initialValue) { // Increasing weight goal
           const totalDiff = targetValue - initialValue;
           const currentDiff = currentValue - initialValue;
           percentage = Math.min(100, Math.max(0, Math.round((currentDiff / totalDiff) * 100)));
           remaining = Math.max(0, Math.round((targetValue - currentValue) * 100) / 100);
           if (currentValue >= targetValue) isCompleted = true;
        } else { // Maintain or don't know
           percentage = targetValue > 0 ? Math.min(100, Math.max(0, Math.round((currentValue / targetValue) * 100))) : 0;
           remaining = Math.max(0, Math.round((targetValue - currentValue) * 100) / 100);
           if (currentValue >= targetValue && targetValue > 0) isCompleted = true;
        }
        break;
      }

      case 'weight_target': {
        // Retrieve latest weight in goal window
        const latestWeight = await goalRepository.getLatestWeight(userId, startDate, endDate);

        // If initialValue not set or 0, fallback to baseline before startDate
        if (!initialValue || initialValue === 0) {
          const baseline = await goalRepository.getBaselineWeight(userId, startDate);
          initialValue = baseline !== null ? baseline : (latestWeight !== null ? latestWeight : targetValue);
        }

        currentValue = latestWeight !== null ? latestWeight : initialValue;

        if (targetValue === initialValue) {
          percentage = currentValue === targetValue ? 100 : 0;
          remaining = 0;
          if (currentValue === targetValue) isCompleted = true;
        } else if (targetValue > initialValue) {
          // Weight gain goal
          const deltaNeeded = targetValue - initialValue;
          const deltaAchieved = currentValue - initialValue;
          percentage = Math.min(100, Math.max(0, Math.round((deltaAchieved / deltaNeeded) * 100)));
          remaining = Math.max(0, Math.round((targetValue - currentValue) * 100) / 100);
          if (currentValue >= targetValue) isCompleted = true;
        } else {
          // Weight loss goal
          const deltaNeeded = initialValue - targetValue;
          const deltaAchieved = initialValue - currentValue;
          percentage = Math.min(100, Math.max(0, Math.round((deltaAchieved / deltaNeeded) * 100)));
          remaining = Math.max(0, Math.round((currentValue - targetValue) * 100) / 100);
          if (currentValue <= targetValue) isCompleted = true;
        }
        break;
      }

      case 'manual_checkpoint':
      default: {
        currentValue = Number(goal.cached_current_value || 0);
        percentage = targetValue > 0 ? Math.min(100, Math.max(0, Math.round((currentValue / targetValue) * 100))) : 0;
        remaining = Math.max(0, Math.round((targetValue - currentValue) * 100) / 100);
        if (currentValue >= targetValue && targetValue > 0) isCompleted = true;
        break;
      }
    }

    // Days remaining & deadline calculations
    const todayDateObj = new Date(today + 'T00:00:00');
    const endDateObj = new Date(endDate + 'T00:00:00');
    const diffTime = endDateObj.getTime() - todayDateObj.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    const daysRemaining = Math.max(0, diffDays);

    const isExpired = today > endDate && !isCompleted && goal.status !== 'cancelled' && goal.status !== 'completed';
    const isDueSoon = daysRemaining <= 7 && daysRemaining >= 0 && !isCompleted && goal.status === 'active';

    // Synchronize cache in background without blocking
    if (goal.tracking_type === 'automatic' && Number(goal.cached_current_value) !== currentValue) {
      goalRepository.updateCachedValue(goal.id, currentValue).catch(() => {});
    }

    // Effective display status
    let displayStatus = goal.status;
    if (goal.status === 'active') {
      if (isCompleted) displayStatus = 'completed';
      else if (isExpired) displayStatus = 'expired';
    }

    return {
      goal_id: goal.id,
      current_value: currentValue,
      initial_value: initialValue,
      target_value: targetValue,
      unit: goal.unit,
      percentage,
      remaining,
      completed: isCompleted,
      is_completed: isCompleted,
      expired: isExpired,
      is_expired: isExpired,
      overdue: isExpired,
      is_overdue: isExpired,
      due_soon: isDueSoon,
      is_due_soon: isDueSoon,
      days_remaining: daysRemaining,
      display_status: displayStatus,
      start_date: startDate,
      end_date: endDate
    };
  }
}

module.exports = new GoalProgressService();
