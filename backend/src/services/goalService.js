const goalRepository = require('../repositories/goalRepository');
const goalProgressService = require('./goalProgressService');
const timelineService = require('./timelineService');
const { HTTP_STATUS } = require('../config/constants');
const { validateId } = require('../utils/validation.util');

const VALID_CATEGORIES = ['academic', 'coding', 'fitness', 'nutrition', 'habit', 'general'];
const VALID_TRACKING_TYPES = ['automatic', 'manual'];
const VALID_METRIC_SOURCES = [
  'study_hours_total',
  'study_hours_subject',
  'dsa_problems_total',
  'coding_hours_total',
  'workout_sessions_count',
  'muscle_sets_count',
  'step_count_total',
  'habit_completion_count',
  'weight_target',
  'manual_checkpoint',
  'exercise_weight_target'
];

const DEFAULT_UNITS = {
  study_hours_total: 'hours',
  study_hours_subject: 'hours',
  dsa_problems_total: 'problems',
  coding_hours_total: 'hours',
  workout_sessions_count: 'workouts',
  muscle_sets_count: 'sets',
  step_count_total: 'steps',
  habit_completion_count: 'completions',
  weight_target: 'kg',
  manual_checkpoint: 'units',
  exercise_weight_target: 'kg'
};

const formatDate = (date) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

class GoalService {
  /**
   * Create a new goal
   * @param {number} userId
   * @param {object} goalData
   * @returns {Promise<object>}
   */
  async createGoal(userId, data) {
    const {
      title,
      category,
      tracking_type,
      metric_source,
      filter_entity_id,
      subject_id,
      habit_id,
      exercise_id,
      target_value,
      initial_value,
      unit,
      start_date,
      end_date,
      target_date,
      current_value
    } = data;

    // 1. Title validation
    if (!title || typeof title !== 'string' || !title.trim()) {
      const error = new Error('Goal title is required and cannot be empty');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }
    const trimmedTitle = title.trim();
    if (trimmedTitle.length > 200) {
      const error = new Error('Goal title exceeds maximum length of 200 characters');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    // 2. Category validation
    const goalCategory = category ? category.toLowerCase().trim() : 'general';
    if (!VALID_CATEGORIES.includes(goalCategory)) {
      const error = new Error(`Invalid category. Allowed: ${VALID_CATEGORIES.join(', ')}`);
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    // 3. Metric Source validation
    if (!metric_source || !VALID_METRIC_SOURCES.includes(metric_source)) {
      const error = new Error(`Invalid metric_source. Allowed: ${VALID_METRIC_SOURCES.join(', ')}`);
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    // 4. Tracking Type
    let goalTrackingType = tracking_type ? tracking_type.toLowerCase().trim() : 'automatic';
    if (metric_source === 'manual_checkpoint') {
      goalTrackingType = 'manual';
    }
    if (!VALID_TRACKING_TYPES.includes(goalTrackingType)) {
      const error = new Error(`Invalid tracking_type. Allowed: ${VALID_TRACKING_TYPES.join(', ')}`);
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    // 5. Target Value validation
    if (target_value === undefined || target_value === null || isNaN(Number(target_value))) {
      const error = new Error('target_value is required and must be a valid number');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }
    const targetVal = Number(target_value);
    if (targetVal <= 0) {
      const error = new Error('target_value must be greater than 0');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    // 6. Dates validation
    if (!start_date) {
      const error = new Error('start_date is required');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }
    const startDateObj = new Date(start_date);
    if (isNaN(startDateObj.getTime())) {
      const error = new Error('Invalid start_date format');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    const effectiveEndDate = end_date || target_date;
    if (!effectiveEndDate) {
      const error = new Error('end_date is required');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }
    const endDateObj = new Date(effectiveEndDate);
    if (isNaN(endDateObj.getTime())) {
      const error = new Error('Invalid end_date format');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    const startDateStr = formatDate(startDateObj);
    const endDateStr = formatDate(endDateObj);

    if (endDateStr < startDateStr) {
      const error = new Error('end_date cannot be before start_date');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    // 7. Filter Entity Ownership Validation
    let filterId = null;
    if (filter_entity_id !== undefined && filter_entity_id !== null && filter_entity_id !== '') {
      filterId = Number(filter_entity_id);
    } else if (subject_id !== undefined && subject_id !== null && subject_id !== '') {
      filterId = Number(subject_id);
    } else if (habit_id !== undefined && habit_id !== null && habit_id !== '') {
      filterId = Number(habit_id);
    } else if (exercise_id !== undefined && exercise_id !== null && exercise_id !== '') {
      filterId = Number(exercise_id);
    }

    if (metric_source === 'study_hours_subject') {
      if (!filterId) {
        const error = new Error('Subject is required for study_hours_subject goal');
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
      const isOwner = await goalRepository.checkSubjectOwnership(filterId, userId);
      if (!isOwner) {
        const error = new Error('Subject not found or does not belong to you');
        error.statusCode = HTTP_STATUS.NOT_FOUND;
        throw error;
      }
    } else if (metric_source === 'habit_completion_count') {
      if (!filterId) {
        const error = new Error('Habit is required for habit_completion_count goal');
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
      const isOwner = await goalRepository.checkHabitOwnership(filterId, userId);
      if (!isOwner) {
        const error = new Error('Habit not found or does not belong to you');
        error.statusCode = HTTP_STATUS.NOT_FOUND;
        throw error;
      }
    } else if (metric_source === 'exercise_weight_target') {
      if (!filterId) {
        const error = new Error('Exercise is required for exercise_weight_target goal');
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
    }

    // 8. Unit
    const goalUnit = unit && typeof unit === 'string' && unit.trim()
      ? unit.trim()
      : (DEFAULT_UNITS[metric_source] || 'units');

    // 9. Initial / Cached value
    const initialVal = initial_value !== undefined && !isNaN(Number(initial_value))
      ? Number(initial_value)
      : 0;

    let cachedVal = 0;
    if (metric_source === 'manual_checkpoint' && current_value !== undefined) {
      cachedVal = Math.max(0, Number(current_value) || 0);
    }

    const created = await goalRepository.create(userId, {
      title: trimmedTitle,
      category: goalCategory,
      trackingType: goalTrackingType,
      metricSource: metric_source,
      filterEntityId: filterId,
      targetValue: targetVal,
      initialValue: initialVal,
      cachedCurrentValue: cachedVal,
      unit: goalUnit,
      startDate: startDateStr,
      endDate: endDateStr,
      status: 'active'
    });

    const enriched = await this.enrichGoalWithProgress(created, userId);

    if (created) {
      const cat = goalCategory.charAt(0).toUpperCase() + goalCategory.slice(1);
      await timelineService.logActivityEvent({
        userId,
        activityType: 'goal',
        referenceId: created.id,
        eventAction: 'created',
        title: `Goal Created — ${created.title}`,
        summary: `Target: ${created.target_value} ${goalUnit} (${cat})`,
        timestamp: created.created_at || new Date()
      });
    }

    return enriched;
  }

  /**
   * Get all goals for user with filters
   * @param {number} userId
   * @param {object} filters
   * @returns {Promise<Array<object>>}
   */
  async getGoals(userId, filters = {}) {
    const rawGoals = await goalRepository.findAll(userId, filters);
    const enriched = await Promise.all(
      rawGoals.map((goal) => this.enrichGoalWithProgress(goal, userId))
    );
    return enriched;
  }

  /**
   * Get goal by ID with strict ownership check
   * @param {number} id
   * @param {number} userId
   * @returns {Promise<object>}
   */
  async getGoalById(id, userId) {
    const goalId = validateId(id, 'goal ID');
    const rawGoal = await goalRepository.findRawById(goalId);
    if (!rawGoal) {
      const error = new Error('Goal not found');
      error.statusCode = HTTP_STATUS.NOT_FOUND;
      throw error;
    }

    if (Number(rawGoal.user_id) !== Number(userId)) {
      const error = new Error('Access denied: You do not own this goal');
      error.statusCode = HTTP_STATUS.FORBIDDEN;
      throw error;
    }

    return this.enrichGoalWithProgress(rawGoal, userId);
  }

  /**
   * Update an existing goal
   * @param {number} id
   * @param {number} userId
   * @param {object} updates
   * @returns {Promise<object>}
   */
  async updateGoal(id, userId, updates) {
    const currentGoal = await this.getGoalById(id, userId);

    const dataToUpdate = {};

    if (updates.title !== undefined) {
      if (!updates.title || typeof updates.title !== 'string' || !updates.title.trim()) {
        const error = new Error('Goal title cannot be empty');
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
      dataToUpdate.title = updates.title.trim();
    }

    if (updates.category !== undefined) {
      const cat = updates.category.toLowerCase().trim();
      if (!VALID_CATEGORIES.includes(cat)) {
        const error = new Error(`Invalid category. Allowed: ${VALID_CATEGORIES.join(', ')}`);
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
      dataToUpdate.category = cat;
    }

    if (updates.target_value !== undefined) {
      const val = Number(updates.target_value);
      if (isNaN(val) || val <= 0) {
        const error = new Error('target_value must be greater than 0');
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
      dataToUpdate.target_value = val;
    }

    if (updates.initial_value !== undefined) {
      const val = Number(updates.initial_value);
      if (!isNaN(val)) {
        dataToUpdate.initial_value = val;
      }
    }

    if (updates.unit !== undefined && updates.unit.trim()) {
      dataToUpdate.unit = updates.unit.trim();
    }

    let newStart = currentGoal.start_date;
    if (updates.start_date !== undefined) {
      const d = new Date(updates.start_date);
      if (isNaN(d.getTime())) {
        const error = new Error('Invalid start_date format');
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
      newStart = formatDate(d);
      dataToUpdate.start_date = newStart;
    }

    let newEnd = currentGoal.end_date;
    const updateEndDate = updates.end_date || updates.target_date;
    if (updateEndDate !== undefined) {
      const d = new Date(updateEndDate);
      if (isNaN(d.getTime())) {
        const error = new Error('Invalid end_date format');
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
      newEnd = formatDate(d);
      dataToUpdate.end_date = newEnd;
    }

    if (newEnd < newStart) {
      const error = new Error('end_date cannot be before start_date');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    // Manual checkpoint progress update
    if (currentGoal.metric_source === 'manual_checkpoint' && updates.current_value !== undefined) {
      const cv = Number(updates.current_value);
      if (!isNaN(cv) && cv >= 0) {
        dataToUpdate.cached_current_value = cv;
      }
    }

    const updated = await goalRepository.update(id, userId, dataToUpdate);
    return this.enrichGoalWithProgress(updated, userId);
  }

  /**
   * Delete goal
   * @param {number} id
   * @param {number} userId
   * @returns {Promise<boolean>}
   */
  async deleteGoal(id, userId) {
    await this.getGoalById(id, userId);
    const deleted = await goalRepository.delete(id, userId);
    if (deleted) {
      await timelineService.deleteTimelineByReference(userId, 'goal', id);
    }
    return deleted;
  }

  /**
   * Mark goal completed
   * @param {number} id
   * @param {number} userId
   * @returns {Promise<object>}
   */
  async completeGoal(id, userId) {
    await this.getGoalById(id, userId);
    const updated = await goalRepository.setStatus(id, userId, 'completed');

    if (updated) {
      await timelineService.logActivityEvent({
        userId,
        activityType: 'goal',
        referenceId: updated.id,
        eventAction: 'completed',
        title: `Goal Completed — ${updated.title}`,
        summary: `Successfully reached target of ${updated.target_value} ${updated.unit || ''}`.trim(),
        timestamp: new Date()
      });
    }

    return this.enrichGoalWithProgress(updated, userId);
  }

  /**
   * Mark goal cancelled
   * @param {number} id
   * @param {number} userId
   * @returns {Promise<object>}
   */
  async cancelGoal(id, userId) {
    await this.getGoalById(id, userId);
    const updated = await goalRepository.setStatus(id, userId, 'cancelled');

    if (updated) {
      await timelineService.logActivityEvent({
        userId,
        activityType: 'goal',
        referenceId: updated.id,
        eventAction: 'cancelled',
        title: `Goal Cancelled — ${updated.title}`,
        summary: `Goal was abandoned or cancelled`,
        timestamp: new Date()
      });
    }

    return this.enrichGoalWithProgress(updated, userId);
  }

  /**
   * Reopen goal to active
   * @param {number} id
   * @param {number} userId
   * @returns {Promise<object>}
   */
  async reopenGoal(id, userId) {
    await this.getGoalById(id, userId);
    const updated = await goalRepository.setStatus(id, userId, 'active');

    if (updated) {
      await timelineService.logActivityEvent({
        userId,
        activityType: 'goal',
        referenceId: updated.id,
        eventAction: 'reopened',
        title: `Goal Reopened — ${updated.title}`,
        summary: `Goal reopened to active tracking`,
        timestamp: new Date()
      });
    }

    return this.enrichGoalWithProgress(updated, userId);
  }

  /**
   * Update progress for a manual_checkpoint goal
   * @param {number} id
   * @param {number} userId
   * @param {number} currentValue
   * @returns {Promise<object>}
   */
  async updateManualProgress(id, userId, currentValue) {
    const goal = await this.getGoalById(id, userId);
    if (goal.metric_source !== 'manual_checkpoint') {
      const error = new Error('Manual progress can only be updated for manual_checkpoint goals');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    const val = Number(currentValue);
    if (isNaN(val) || val < 0) {
      const error = new Error('current_value must be a valid non-negative number');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    const updated = await goalRepository.update(id, userId, { cached_current_value: val });
    return this.enrichGoalWithProgress(updated, userId);
  }

  /**
   * Get goal summary metrics
   * @param {number} userId
   * @returns {Promise<object>}
   */
  async getSummary(userId) {
    const goals = await this.getGoals(userId);

    let activeCount = 0;
    let completedCount = 0;
    let cancelledCount = 0;
    let expiredCount = 0;
    let dueSoonCount = 0;
    let totalProgressSum = 0;
    let completedThisPeriod = 0;

    const today = formatDate(new Date());
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    const thirtyDaysAgoStr = formatDate(thirtyDaysAgo);

    for (const g of goals) {
      if (g.status === 'completed' || g.progress?.completed) {
        completedCount++;
        if (g.end_date >= thirtyDaysAgoStr && g.end_date <= today) {
          completedThisPeriod++;
        }
      } else if (g.status === 'cancelled') {
        cancelledCount++;
      } else if (g.progress?.expired) {
        expiredCount++;
      } else if (g.status === 'active') {
        activeCount++;
        totalProgressSum += g.progress?.percentage || 0;
        if (g.progress?.due_soon) {
          dueSoonCount++;
        }
      }
    }

    const overallActiveProgress = activeCount > 0 ? Math.round(totalProgressSum / activeCount) : 0;

    return {
      total_goals: goals.length,
      active_goals: activeCount,
      completed_goals: completedCount,
      cancelled_goals: cancelledCount,
      expired_goals: expiredCount,
      goals_due_soon: dueSoonCount,
      goals_completed_this_period: completedThisPeriod,
      overall_active_progress: overallActiveProgress,
      average_progress: overallActiveProgress
    };
  }

  /**
   * Get factual goal analytics
   * @param {number} userId
   * @param {string} period - '7d', '30d', '90d', 'all'
   * @returns {Promise<object>}
   */
  async getAnalytics(userId, period = '30d') {
    const goals = await this.getGoals(userId);

    const statusBreakdown = {
      active: 0,
      completed: 0,
      cancelled: 0,
      expired: 0
    };

    const categoryBreakdown = {};
    for (const cat of VALID_CATEGORIES) {
      categoryBreakdown[cat] = 0;
    }

    let completedCount = 0;
    let activeProgressSum = 0;
    let activeCount = 0;

    const goalBreakdowns = goals.map((g) => {
      const displayStatus = g.progress?.display_status || g.status;
      if (statusBreakdown[displayStatus] !== undefined) {
        statusBreakdown[displayStatus]++;
      } else {
        statusBreakdown[displayStatus] = 1;
      }

      if (categoryBreakdown[g.category] !== undefined) {
        categoryBreakdown[g.category]++;
      } else {
        categoryBreakdown[g.category] = 1;
      }

      if (displayStatus === 'completed') {
        completedCount++;
      } else if (displayStatus === 'active') {
        activeCount++;
        activeProgressSum += g.progress?.percentage || 0;
      }

      return {
        id: g.id,
        title: g.title,
        category: g.category,
        metric_source: g.metric_source,
        target_value: g.target_value,
        current_value: g.progress?.current_value || 0,
        remaining: g.progress?.remaining || 0,
        percentage: g.progress?.percentage || 0,
        unit: g.unit,
        status: displayStatus,
        days_remaining: g.progress?.days_remaining || 0,
        start_date: g.start_date,
        end_date: g.end_date
      };
    });

    const completionRate = goals.length > 0 ? Math.round((completedCount / goals.length) * 100) : 0;
    const averageProgress = activeCount > 0 ? Math.round(activeProgressSum / activeCount) : 0;

    const recentCompletions = goalBreakdowns
      .filter((g) => g.status === 'completed')
      .slice(0, 5);

    return {
      period,
      goals_count: goals.length,
      statusBreakdown,
      categoryBreakdown,
      completionRate,
      averageProgress,
      recentCompletions,
      goals: goalBreakdowns
    };
  }

  /**
   * Helper: Enrich goal object with live calculated progress
   * @param {object} goal
   * @param {number} userId
   * @returns {Promise<object>}
   */
  async enrichGoalWithProgress(goal, userId) {
    const progress = await goalProgressService.calculateProgress(goal, userId);
    const startDate = formatDate(new Date(goal.start_date));
    const endDate = formatDate(new Date(goal.end_date));

    return {
      id: goal.id,
      user_id: goal.user_id,
      title: goal.title,
      category: goal.category,
      tracking_type: goal.tracking_type,
      metric_source: goal.metric_source,
      filter_entity_id: goal.filter_entity_id,
      target_value: Number(goal.target_value),
      initial_value: Number(goal.initial_value || 0),
      cached_current_value: Number(goal.cached_current_value || 0),
      unit: goal.unit,
      start_date: startDate,
      end_date: endDate,
      target_date: endDate, // Backwards-compatible alias
      status: goal.status,
      progress,
      created_at: goal.created_at,
      updated_at: goal.updated_at
    };
  }
}

module.exports = new GoalService();
