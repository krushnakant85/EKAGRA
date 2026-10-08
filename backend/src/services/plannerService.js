/**
 * Planner Service
 * Deterministic Smart Daily Planner and Execution Engine
 * Evaluates priorities, calculates progress, and identifies the next best action.
 */

const plannerRepository = require('../repositories/plannerRepository');
const taskService = require('./taskService');
const habitService = require('./habitService');
const insightsService = require('./insightsService');
const { 
  getAppTodayDateString, 
  isValidDateString, 
  utcToIst 
} = require('../utils/date.util');

class PlannerService {
  /**
   * Get comprehensive Daily Plan for the target date
   * 
   * @param {number} userId 
   * @param {string|null} dateStr - Optional YYYY-MM-DD (defaults to IST today)
   * @returns {Promise<object>} Standardized daily plan payload
   */
  async getDailyPlan(userId, dateStr = null) {
    const todayStr = getAppTodayDateString();
    const targetDate = dateStr || todayStr;

    if (!isValidDateString(targetDate)) {
      const err = new Error('Invalid date format. Expected YYYY-MM-DD.');
      err.statusCode = 400;
      throw err;
    }

    const isToday = (targetDate === todayStr);
    const isPast = (targetDate < todayStr);
    const isFuture = (targetDate > todayStr);

    // Fetch data across domains in parallel
    const [
      taskRows,
      habitRows,
      reminderRows,
      studyRows,
      codingRows,
      workoutRows,
      workoutTemplates,
      goalRows
    ] = await Promise.all([
      plannerRepository.getTasks(userId, targetDate, isToday),
      plannerRepository.getHabits(userId, targetDate),
      plannerRepository.getReminders(userId, targetDate),
      plannerRepository.getStudySessions(userId, targetDate),
      plannerRepository.getCodingLogs(userId, targetDate),
      plannerRepository.getWorkouts(userId, targetDate),
      plannerRepository.getWorkoutTemplates(userId),
      plannerRepository.getGoals(userId, targetDate)
    ]);

    // Pull 1-3 recommendations from Insights without throwing on failure
    let insightsRecommendations = [];
    try {
      const insightsResult = await insightsService.getPersonalInsights(userId, { range: 7 });
      if (insightsResult && Array.isArray(insightsResult.recommendations)) {
        insightsRecommendations = insightsResult.recommendations.slice(0, 3);
      }
    } catch {
      insightsRecommendations = [];
    }

    const items = [];

    // 1. Process Tasks
    for (const t of taskRows) {
      const isCompleted = (t.status === 'completed');
      let isOverdue = false;
      let reason = 'Task due today';

      if (!isCompleted && t.due_date) {
        const istDue = t.ist_due_date 
          ? (t.ist_due_date instanceof Date ? t.ist_due_date.toISOString().slice(0, 10) : String(t.ist_due_date).slice(0, 10))
          : utcToIst(t.due_date)?.dateStr;
        if (istDue && istDue < todayStr) {
          isOverdue = true;
          const daysOverdue = Math.max(1, Math.round((new Date(todayStr) - new Date(istDue)) / 86400000));
          reason = `Overdue by ${daysOverdue} day${daysOverdue > 1 ? 's' : ''}`;
        }
      }

      // Preserve explicit user priority
      const userPriority = t.priority || 'medium';
      let plannerPriority = userPriority;
      if (isOverdue) {
        plannerPriority = 'high';
      }

      let dueTime = null;
      let dueDateTime = null;
      if (t.due_date) {
        const ist = utcToIst(t.due_date);
        dueTime = ist ? ist.timeStr.slice(0, 5) : null;
        dueDateTime = ist ? ist.isoString : null;
      }

      if (isCompleted) {
        reason = 'Completed task';
      } else if (!isOverdue && userPriority === 'high') {
        reason = 'High priority task due today';
      }

      items.push({
        id: `task-${t.id}`,
        type: 'task',
        sourceId: t.id,
        title: t.title,
        description: t.description || null,
        category: t.category || 'academic',
        priority: plannerPriority,
        userPriority,
        status: isCompleted ? 'completed' : (isOverdue ? 'overdue' : 'pending'),
        isCompleted,
        isOverdue,
        dueTime,
        dueDateTime,
        reason,
        metadata: {
          category: t.category,
          dueDate: t.due_date,
          completedAt: t.completed_at
        },
        action: {
          type: 'task',
          id: t.id,
          canComplete: true,
          isCompleted,
          openUrl: '/tasks-habits'
        }
      });
    }

    // 2. Process Habits
    for (const h of habitRows) {
      const isCompleted = (h.log_status === 'completed');
      const isSkipped = (h.log_status === 'skipped');

      items.push({
        id: `habit-${h.id}`,
        type: 'habit',
        sourceId: h.id,
        title: h.title,
        description: `Target: ${h.target_days_per_week || 7} days/week`,
        category: 'habit',
        priority: 'medium',
        userPriority: 'medium',
        status: isCompleted ? 'completed' : (isSkipped ? 'skipped' : 'pending'),
        isCompleted,
        isOverdue: false,
        dueTime: null,
        dueDateTime: null,
        reason: isCompleted ? 'Habit completed today' : 'Daily habit scheduled for today',
        metadata: {
          frequency: h.frequency,
          targetDaysPerWeek: h.target_days_per_week,
          icon: h.icon,
          colorHex: h.color_hex,
          logId: h.log_id,
          loggedAt: h.logged_at
        },
        action: {
          type: 'habit',
          id: h.id,
          canComplete: true,
          isCompleted,
          openUrl: '/tasks-habits'
        }
      });
    }

    // 3. Process Reminders
    for (const r of reminderRows) {
      let dueTime = null;
      let dueDateTime = null;
      if (r.scheduled_at) {
        const ist = utcToIst(r.scheduled_at);
        dueTime = ist ? ist.timeStr.slice(0, 5) : null;
        dueDateTime = ist ? ist.isoString : null;
      }

      items.push({
        id: `reminder-${r.id}`,
        type: 'reminder',
        sourceId: r.id,
        title: r.title,
        description: r.message || null,
        category: 'reminder',
        priority: 'high',
        userPriority: 'high',
        status: 'pending',
        isCompleted: false,
        isOverdue: false,
        dueTime,
        dueDateTime,
        reason: 'Active reminder scheduled for today',
        metadata: {
          reminderType: r.reminder_type,
          referenceType: r.reference_type,
          referenceId: r.reference_id,
          scheduledAt: r.scheduled_at
        },
        action: {
          type: 'reminder',
          id: r.id,
          canComplete: false,
          isCompleted: false,
          openUrl: '/calendar'
        }
      });
    }

    // 4. Process Goals
    for (const g of goalRows) {
      const gEndDate = g.end_date 
        ? (g.end_date instanceof Date ? g.end_date.toISOString().slice(0, 10) : String(g.end_date).slice(0, 10)) 
        : null;
      const isEndingToday = (gEndDate === targetDate);
      const isCompleted = (g.status === 'completed');

      if (isEndingToday) {
        items.push({
          id: `goal-${g.id}`,
          type: 'goal',
          sourceId: g.id,
          title: `Goal Deadline: ${g.title}`,
          description: `Target: ${g.target_value} ${g.unit || ''}`,
          category: g.category || 'general',
          priority: 'high',
          userPriority: 'high',
          status: isCompleted ? 'completed' : 'pending',
          isCompleted,
          isOverdue: false,
          dueTime: null,
          dueDateTime: `${targetDate}T23:59:59+05:30`,
          reason: 'Goal target deadline is today',
          metadata: {
            category: g.category,
            targetValue: g.target_value,
            cachedCurrentValue: g.cached_current_value,
            unit: g.unit,
            endDate: g.end_date
          },
          action: {
            type: 'goal',
            id: g.id,
            canComplete: false,
            isCompleted,
            openUrl: '/goals'
          }
        });
      }
    }

    // 5. Process Workouts & Templates
    for (const w of workoutRows) {
      let performedTime = null;
      if (w.performed_at) {
        const ist = utcToIst(w.performed_at);
        performedTime = ist ? ist.timeStr.slice(0, 5) : null;
      }

      items.push({
        id: `fitness-${w.id}`,
        type: 'fitness',
        sourceId: w.id,
        title: `Workout: ${w.title}`,
        description: `${w.duration_minutes || 0} min (${w.workout_type || 'strength'})`,
        category: 'fitness',
        priority: 'medium',
        userPriority: 'medium',
        status: 'completed',
        isCompleted: true,
        isOverdue: false,
        dueTime: performedTime,
        dueDateTime: w.performed_at,
        reason: 'Workout completed today',
        metadata: {
          workoutType: w.workout_type,
          durationMinutes: w.duration_minutes,
          caloriesBurned: w.calories_burned
        },
        action: {
          type: 'fitness',
          id: w.id,
          canComplete: false,
          isCompleted: true,
          openUrl: '/fitness'
        }
      });
    }

    // If no workouts completed today and templates exist, surface first workout template as planned
    if (workoutRows.length === 0 && workoutTemplates.length > 0 && !isPast) {
      const tpl = workoutTemplates[0];
      items.push({
        id: `template-${tpl.id}`,
        type: 'fitness',
        sourceId: tpl.id,
        title: `Planned Workout: ${tpl.title}`,
        description: tpl.description || `Suggested ${tpl.workout_type || 'strength'} routine`,
        category: 'fitness',
        priority: 'medium',
        userPriority: 'medium',
        status: 'pending',
        isCompleted: false,
        isOverdue: false,
        dueTime: null,
        dueDateTime: null,
        reason: 'Workout template available for training today',
        metadata: {
          isTemplate: true,
          workoutType: tpl.workout_type
        },
        action: {
          type: 'fitness',
          id: tpl.id,
          canComplete: false,
          isCompleted: false,
          openUrl: '/fitness'
        }
      });
    }

    // 6. Process Study Sessions
    for (const s of studyRows) {
      const isCompleted = (s.status === 'completed' || s.end_time !== null);
      let startTimeStr = null;
      if (s.start_time) {
        const ist = utcToIst(s.start_time);
        startTimeStr = ist ? ist.timeStr.slice(0, 5) : null;
      }

      items.push({
        id: `learning-${s.id}`,
        type: 'learning',
        sourceId: s.id,
        title: `Study: ${s.subject_name}`,
        description: `${s.duration_minutes || 0} min focused study`,
        category: 'academic',
        priority: 'medium',
        userPriority: 'medium',
        status: isCompleted ? 'completed' : 'in_progress',
        isCompleted,
        isOverdue: false,
        dueTime: startTimeStr,
        dueDateTime: s.start_time,
        reason: isCompleted ? 'Study session tracked today' : 'Study session in progress',
        metadata: {
          subjectId: s.subject_id,
          subjectName: s.subject_name,
          durationMinutes: s.duration_minutes
        },
        action: {
          type: 'learning',
          id: s.id,
          canComplete: false,
          isCompleted,
          openUrl: '/learning'
        }
      });
    }

    // 7. Process Coding Logs
    for (const c of codingRows) {
      items.push({
        id: `coding-${c.id}`,
        type: 'coding',
        sourceId: c.id,
        title: `Coding: ${c.platform}`,
        description: `Solved ${c.problems_solved || 0} problems in ${c.time_spent_minutes || 0} min`,
        category: 'coding',
        priority: 'medium',
        userPriority: 'medium',
        status: 'completed',
        isCompleted: true,
        isOverdue: false,
        dueTime: null,
        dueDateTime: null,
        reason: 'Coding activity logged today',
        metadata: {
          platform: c.platform,
          problemsSolved: c.problems_solved,
          timeSpentMinutes: c.time_spent_minutes
        },
        action: {
          type: 'coding',
          id: c.id,
          canComplete: false,
          isCompleted: true,
          openUrl: '/coding'
        }
      });
    }

    // Deduplicate items by ID
    const uniqueItemsMap = new Map();
    for (const item of items) {
      if (!uniqueItemsMap.has(item.id)) {
        uniqueItemsMap.set(item.id, item);
      }
    }
    const uniqueItems = Array.from(uniqueItemsMap.values());

    // Calculate Progress Metrics (Phase 5)
    // Planned actionable items include tasks, habits, reminders, planned fitness, and goal deadlines
    const actionable = uniqueItems.filter(i => 
      i.type === 'task' || 
      i.type === 'habit' || 
      i.type === 'reminder' || 
      (i.type === 'fitness' && i.metadata?.isTemplate) ||
      (i.type === 'goal' && i.isCompleted === false)
    );

    const total = actionable.length;
    const completed = actionable.filter(i => i.isCompleted).length;
    const remaining = total - completed;
    const overdue = actionable.filter(i => i.isOverdue).length;
    const completionPercentage = (total === 0) ? null : Math.round((completed / total) * 100);

    // Grouping into priority buckets
    const highPriority = uniqueItems.filter(i => !i.isCompleted && i.priority === 'high');
    const mediumPriority = uniqueItems.filter(i => !i.isCompleted && i.priority === 'medium');
    const lowPriority = uniqueItems.filter(i => !i.isCompleted && i.priority === 'low');
    const completedItems = uniqueItems.filter(i => i.isCompleted);

    // Identify Next Action (Phase 6)
    const nextAction = this._determineNextAction(uniqueItems, isToday);

    return {
      date: targetDate,
      isToday,
      isPast,
      isFuture,
      summary: {
        total,
        completed,
        remaining,
        overdue,
        completionPercentage
      },
      nextAction,
      sections: {
        highPriority,
        mediumPriority,
        lowPriority,
        completed: completedItems
      },
      items: uniqueItems,
      insights: insightsRecommendations
    };
  }

  /**
   * Deterministically identify the single highest-value unfinished actionable item
   * 
   * Precedence:
   * 1. Overdue high-priority item
   * 2. Overdue other items (oldest due date first)
   * 3. High-priority unfinished item due today (earliest due time first)
   * 4. Reminder approaching
   * 5. Scheduled activity currently relevant
   * 6. Medium-priority task due today
   * 7. Habit scheduled today
   * 8. Low-priority item
   * 
   * @param {Array<object>} items 
   * @param {boolean} isToday 
   * @returns {object|null}
   */
  _determineNextAction(items, isToday) {
    if (!isToday) return null;

    const unfinished = items.filter(i => !i.isCompleted);

    if (unfinished.length === 0) {
      return {
        completed: true,
        message: 'Everything planned for today is complete.'
      };
    }

    const candidates = [...unfinished];

    candidates.sort((a, b) => {
      const aOverdue = a.isOverdue ? 1 : 0;
      const bOverdue = b.isOverdue ? 1 : 0;
      const aHigh = a.priority === 'high' ? 1 : 0;
      const bHigh = b.priority === 'high' ? 1 : 0;

      // 1 & 2: Overdue items first
      if (aOverdue !== bOverdue) return bOverdue - aOverdue;
      if (aOverdue && bOverdue) {
        if (aHigh !== bHigh) return bHigh - aHigh;
        return (a.dueDateTime || '').localeCompare(b.dueDateTime || '');
      }

      // 3: High priority due today
      if (aHigh !== bHigh) return bHigh - aHigh;

      // 4: Reminders approaching
      const aRem = a.type === 'reminder' ? 1 : 0;
      const bRem = b.type === 'reminder' ? 1 : 0;
      if (aRem !== bRem) return bRem - aRem;

      // 5: Task before habit
      const aTask = a.type === 'task' ? 1 : 0;
      const bTask = b.type === 'task' ? 1 : 0;
      if (aTask !== bTask) return bTask - aTask;

      // 6: Medium before Low
      const aMed = a.priority === 'medium' ? 1 : 0;
      const bMed = b.priority === 'medium' ? 1 : 0;
      if (aMed !== bMed) return bMed - aMed;

      return (a.dueTime || '').localeCompare(b.dueTime || '');
    });

    const chosen = candidates[0];

    let actionReason = 'Next scheduled item for today';
    if (chosen.isOverdue) {
      actionReason = 'Overdue item requiring immediate attention';
    } else if (chosen.priority === 'high') {
      actionReason = 'Highest priority unfinished item due today';
    } else if (chosen.type === 'habit') {
      actionReason = 'Daily habit scheduled for completion';
    }

    return {
      id: chosen.id,
      type: chosen.type,
      sourceId: chosen.sourceId,
      title: chosen.title,
      priority: chosen.priority,
      dueTime: chosen.dueTime || null,
      reason: actionReason,
      action: chosen.action
    };
  }

  /**
   * Mark a planner item as complete (reusing existing task/habit APIs)
   * 
   * @param {number} userId 
   * @param {string} itemId - e.g. "task-12" or "habit-5"
   * @returns {Promise<object>} Updated daily plan
   */
  async completeItem(userId, itemId) {
    if (!itemId || typeof itemId !== 'string') {
      const err = new Error('Invalid item identifier.');
      err.statusCode = 400;
      throw err;
    }

    const todayStr = getAppTodayDateString();

    if (itemId.startsWith('task-')) {
      const taskId = parseInt(itemId.replace('task-', ''), 10);
      if (isNaN(taskId)) {
        const err = new Error('Invalid task ID.');
        err.statusCode = 400;
        throw err;
      }
      await taskService.completeTask(taskId, userId);
    } else if (itemId.startsWith('habit-')) {
      const habitId = parseInt(itemId.replace('habit-', ''), 10);
      if (isNaN(habitId)) {
        const err = new Error('Invalid habit ID.');
        err.statusCode = 400;
        throw err;
      }
      await habitService.logHabit(habitId, userId, {
        date: todayStr,
        status: 'completed'
      });
    } else {
      const err = new Error(`Item type for "${itemId}" cannot be completed directly from planner.`);
      err.statusCode = 400;
      throw err;
    }

    return this.getDailyPlan(userId, todayStr);
  }

  /**
   * Reopen an already completed planner item (reusing existing task/habit APIs)
   * 
   * @param {number} userId 
   * @param {string} itemId - e.g. "task-12" or "habit-5"
   * @returns {Promise<object>} Updated daily plan
   */
  async reopenItem(userId, itemId) {
    if (!itemId || typeof itemId !== 'string') {
      const err = new Error('Invalid item identifier.');
      err.statusCode = 400;
      throw err;
    }

    const todayStr = getAppTodayDateString();

    if (itemId.startsWith('task-')) {
      const taskId = parseInt(itemId.replace('task-', ''), 10);
      if (isNaN(taskId)) {
        const err = new Error('Invalid task ID.');
        err.statusCode = 400;
        throw err;
      }
      await taskService.reopenTask(taskId, userId);
    } else if (itemId.startsWith('habit-')) {
      const habitId = parseInt(itemId.replace('habit-', ''), 10);
      if (isNaN(habitId)) {
        const err = new Error('Invalid habit ID.');
        err.statusCode = 400;
        throw err;
      }
      await habitService.unlogHabit(habitId, userId, {
        date: todayStr
      });
    } else {
      const err = new Error(`Item type for "${itemId}" cannot be reopened directly from planner.`);
      err.statusCode = 400;
      throw err;
    }

    return this.getDailyPlan(userId, todayStr);
  }
}

module.exports = new PlannerService();
