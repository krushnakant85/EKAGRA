const insightsRepository = require('../repositories/insightsRepository');
const goalProgressService = require('./goalProgressService');
const { HTTP_STATUS } = require('../config/constants');
const { isValidDateString, getAppTodayDateString } = require('../utils/date.util');

class InsightsService {
  _throwError(message, statusCode = HTTP_STATUS.BAD_REQUEST) {
    const error = new Error(message);
    error.statusCode = statusCode;
    throw error;
  }

  /**
   * Calculate current and previous comparison periods.
   * Supports range: 7, 30, 90 (default 7) or explicit start & end.
   */
  _calculatePeriods(rangeParam, startParam, endParam) {
    const todayStr = getAppTodayDateString();
    let currentStartStr;
    let currentEndStr;
    let durationDays;

    if (startParam || endParam) {
      if (!startParam || !isValidDateString(startParam)) {
        this._throwError('Invalid start date format. Expected YYYY-MM-DD.');
      }
      if (!endParam || !isValidDateString(endParam)) {
        this._throwError('Invalid end date format. Expected YYYY-MM-DD.');
      }
      if (startParam > endParam) {
        this._throwError('Start date cannot be after end date.');
      }

      currentStartStr = startParam;
      currentEndStr = endParam;
      const startDt = new Date(`${currentStartStr}T00:00:00Z`);
      const endDt = new Date(`${currentEndStr}T00:00:00Z`);
      durationDays = Math.round((endDt - startDt) / (1000 * 60 * 60 * 24)) + 1;

      if (durationDays > 365) {
        this._throwError('Date range exceeds maximum allowed limit (365 days)');
      }
    } else {
      let r = 7;
      if (rangeParam !== undefined && rangeParam !== null && String(rangeParam).trim() !== '') {
        const parsed = parseInt(String(rangeParam).trim(), 10);
        if (![7, 30, 90].includes(parsed)) {
          this._throwError('Invalid range parameter. Supported ranges are 7, 30, and 90 days.');
        }
        r = parsed;
      }

      durationDays = r;
      currentEndStr = todayStr;
      const endDateObj = new Date(`${currentEndStr}T00:00:00Z`);
      const startDateObj = new Date(endDateObj.getTime() - (durationDays - 1) * 24 * 60 * 60 * 1000);
      currentStartStr = startDateObj.toISOString().slice(0, 10);
    }

    // Previous comparison period of exact same duration immediately preceding
    const startDtObj = new Date(`${currentStartStr}T00:00:00Z`);
    const prevEndDtObj = new Date(startDtObj.getTime() - 24 * 60 * 60 * 1000);
    const prevStartDtObj = new Date(prevEndDtObj.getTime() - (durationDays - 1) * 24 * 60 * 60 * 1000);

    return {
      range: durationDays,
      current: {
        start: currentStartStr,
        end: currentEndStr,
        days: durationDays
      },
      previous: {
        start: prevStartDtObj.toISOString().slice(0, 10),
        end: prevEndDtObj.toISOString().slice(0, 10),
        days: durationDays
      }
    };
  }

  _calculateDiff(current, previous) {
    const c = Number(current || 0);
    const p = Number(previous || 0);
    const diff = c - p;
    if (p === 0) {
      return { current: c, previous: p, diff, percentage: null };
    }
    const percentage = Math.round((diff / p) * 100);
    return { current: c, previous: p, diff, percentage };
  }

  /**
   * Calculate transparent, explainable consistency score (0 - 100).
   */
  _calculateConsistencyScore(currentData, days) {
    const d = Math.max(1, days);
    const learningDays = currentData.learning.activeDays || 0;
    const workoutDays = currentData.fitness.activeDays || 0;
    const codingDays = currentData.coding.activeDays || 0;
    const completionRate = currentData.tasksHabits.taskCompletionRate || 0;
    const generalDays = currentData.general.activeDays || 0;

    const hasAnyActivity = (
      currentData.learning.totalMinutes > 0 ||
      currentData.coding.totalMinutes > 0 ||
      currentData.fitness.workoutCount > 0 ||
      currentData.tasksHabits.tasksCompleted > 0 ||
      currentData.tasksHabits.habitsCompleted > 0
    );

    if (!hasAnyActivity) {
      return {
        score: null,
        rating: 'Not enough data yet.',
        formula: 'weighted_multi_domain_consistency',
        strong_points: [],
        needs_attention: ['No activities logged yet for this period. Start logging to build consistency.']
      };
    }

    // Weighted factors
    const ptsLearning = Math.min(learningDays / Math.max(1, d * 0.6), 1) * 25;
    const ptsFitness = Math.min(workoutDays / Math.max(1, d * 0.5), 1) * 20;
    const ptsCoding = Math.min(codingDays / Math.max(1, d * 0.5), 1) * 20;
    const ptsTasks = (completionRate / 100) * 20;
    const ptsGeneral = Math.min(generalDays / d, 1) * 15;

    const rawScore = Math.round(ptsLearning + ptsFitness + ptsCoding + ptsTasks + ptsGeneral);
    const score = Math.max(0, Math.min(100, rawScore));

    let rating = 'Needs attention';
    if (score >= 85) rating = 'Exceptional consistency';
    else if (score >= 70) rating = 'Good consistency';
    else if (score >= 50) rating = 'Moderate consistency';

    const strongPoints = [];
    const needsAttention = [];

    if (learningDays >= Math.ceil(d * 0.5)) {
      strongPoints.push(`Learning: ${learningDays} active days logged.`);
    } else if (currentData.learning.totalMinutes === 0) {
      needsAttention.push(`Learning: No study sessions tracked during this period.`);
    }

    if (workoutDays >= Math.ceil(d * 0.4)) {
      strongPoints.push(`Fitness: ${currentData.fitness.workoutCount} workouts across ${workoutDays} active days.`);
    } else if (currentData.fitness.workoutCount === 0) {
      needsAttention.push(`Fitness: No workouts logged in this period.`);
    }

    if (codingDays >= Math.ceil(d * 0.4)) {
      strongPoints.push(`Coding: Active on ${codingDays} days (${currentData.coding.problemsSolved} problems solved).`);
    } else if (currentData.coding.totalMinutes === 0) {
      needsAttention.push(`Coding: No coding sessions logged in this period.`);
    }

    if (completionRate >= 75 && currentData.tasksHabits.tasksCompleted > 0) {
      strongPoints.push(`Tasks: High completion rate of ${completionRate}%.`);
    } else if (currentData.tasksHabits.tasksOverdue > 0) {
      needsAttention.push(`Tasks: ${currentData.tasksHabits.tasksOverdue} overdue tasks requiring attention.`);
    }

    return {
      score,
      rating,
      formula: 'weighted_multi_domain_consistency',
      strong_points: strongPoints,
      needs_attention: needsAttention
    };
  }

  /**
   * Deterministic Weekly Report generation.
   */
  _generateWeeklyReport(current, previous, diffs) {
    let biggestWin = 'Consistent daily tracking maintained across the period.';
    let biggestImprovement = 'Activity maintained at steady baseline.';
    let areaNeedingAttention = 'No critical areas falling behind.';
    let importantTrend = 'Balanced distribution across active domains.';
    let recommendedFocus = 'Continue regular logging to maintain momentum.';

    // 1. Biggest Win
    if (current.fitness.workoutCount >= 4) {
      biggestWin = `Completed ${current.fitness.workoutCount} workouts with ${current.fitness.totalVolumeKg} kg total training volume.`;
    } else if (current.learning.totalHours >= 10) {
      biggestWin = `Logged ${current.learning.totalHours} hours of focused study time across ${current.learning.sessionCount} sessions.`;
    } else if (current.coding.problemsSolved >= 10) {
      biggestWin = `Solved ${current.coding.problemsSolved} coding problems across ${current.coding.activeDays} active days.`;
    } else if (current.tasksHabits.tasksCompleted >= 5) {
      biggestWin = `Completed ${current.tasksHabits.tasksCompleted} tasks with a ${current.tasksHabits.taskCompletionRate}% completion rate.`;
    } else if (current.general.activeDays > 0) {
      biggestWin = `Active on ${current.general.activeDays} days across tracked domains.`;
    }

    // 2. Biggest Improvement
    const improvements = [];
    if (diffs.learningMinutes.percentage > 0) {
      improvements.push({ text: `Study time increased by ${diffs.learningMinutes.percentage}% (${current.learning.totalHours}h vs ${previous.learning.totalHours}h).`, val: diffs.learningMinutes.percentage });
    }
    if (diffs.codingMinutes.percentage > 0) {
      improvements.push({ text: `Coding time increased by ${diffs.codingMinutes.percentage}% (${current.coding.totalHours}h vs ${previous.coding.totalHours}h).`, val: diffs.codingMinutes.percentage });
    }
    if (diffs.workoutCount.percentage > 0) {
      improvements.push({ text: `Workout sessions increased by ${diffs.workoutCount.percentage}% (${current.fitness.workoutCount} vs ${previous.fitness.workoutCount}).`, val: diffs.workoutCount.percentage });
    }
    if (diffs.tasksCompleted.percentage > 0) {
      improvements.push({ text: `Task completions increased by ${diffs.tasksCompleted.percentage}% (${current.tasksHabits.tasksCompleted} vs ${previous.tasksHabits.tasksCompleted}).`, val: diffs.tasksCompleted.percentage });
    }
    if (improvements.length > 0) {
      improvements.sort((a, b) => b.val - a.val);
      biggestImprovement = improvements[0].text;
    }

    // 3. Area Needing Attention
    const declines = [];
    if (current.tasksHabits.tasksOverdue > 0) {
      declines.push({ text: `You have ${current.tasksHabits.tasksOverdue} overdue tasks requiring attention.`, priority: 10 });
    }
    if (diffs.learningMinutes.percentage !== null && diffs.learningMinutes.percentage < -20) {
      declines.push({ text: `Study time dropped by ${Math.abs(diffs.learningMinutes.percentage)}% compared to the previous period.`, priority: 8 });
    }
    if (diffs.codingMinutes.percentage !== null && diffs.codingMinutes.percentage < -25) {
      declines.push({ text: `Coding activity declined by ${Math.abs(diffs.codingMinutes.percentage)}% compared to the previous period.`, priority: 7 });
    }
    if (diffs.workoutCount.percentage !== null && diffs.workoutCount.percentage < -30) {
      declines.push({ text: `Workout frequency dropped by ${Math.abs(diffs.workoutCount.percentage)}% (${current.fitness.workoutCount} vs ${previous.fitness.workoutCount}).`, priority: 6 });
    }
    if (declines.length > 0) {
      declines.sort((a, b) => b.priority - a.priority);
      areaNeedingAttention = declines[0].text;
    }

    // 4. Important Trend
    if (current.learning.mostStudiedSubject) {
      importantTrend = `Most of your study time was concentrated in "${current.learning.mostStudiedSubject.name}" (${current.learning.mostStudiedSubject.percentage}%).`;
    } else if (current.coding.primaryPlatform) {
      importantTrend = `${current.coding.primaryPlatform.platform} represents ${current.coding.primaryPlatform.percentage}% of your tracked coding activity.`;
    } else if (current.fitness.topMuscle) {
      importantTrend = `${current.fitness.topMuscle.muscle} received the highest training volume (${current.fitness.topMuscle.percentage}% of working sets).`;
    }

    // 5. Recommended Focus
    if (current.tasksHabits.tasksOverdue > 0) {
      recommendedFocus = 'Review and clear your overdue tasks to reset your daily schedule.';
    } else if (current.coding.totalMinutes === 0 && current.learning.totalMinutes > 0) {
      recommendedFocus = 'Schedule two dedicated coding blocks to keep your problem-solving skills active.';
    } else if (current.learning.leastStudiedSubject) {
      recommendedFocus = `Schedule at least two sessions for "${current.learning.leastStudiedSubject.name}" to balance your curriculum.`;
    } else if (current.fitness.workoutCount === 0) {
      recommendedFocus = 'Plan at least two physical workout sessions for the coming week.';
    } else {
      recommendedFocus = 'Maintain your established routines across learning and fitness.';
    }

    return {
      biggestWin,
      biggestImprovement,
      areaNeedingAttention,
      importantTrend,
      recommendedFocus
    };
  }

  /**
   * Deterministic Rule Engine for Insights & Recommendations
   */
  _generateInsightsAndRecommendations(current, previous, diffs, periodLabel, activeGoals) {
    const rawInsights = [];
    const rawRecommendations = [];

    // -------------------------------------------------------------------------
    // 1. LEARNING INSIGHTS
    // -------------------------------------------------------------------------
    if (current.learning.totalMinutes > 0) {
      rawInsights.push({
        id: 'ins-learning-consistency',
        category: 'learning',
        severity: current.learning.activeDays >= 4 ? 'positive' : 'neutral',
        title: 'Study Consistency',
        message: `You studied on ${current.learning.activeDays} of the last ${current.days} days for a total of ${current.learning.totalHours} hours.`,
        metric: { current: current.learning.activeDays, unit: 'days', total_hours: current.learning.totalHours },
        recommendation: current.learning.activeDays >= 4 ? 'Maintain this consistent study rhythm.' : 'Aim for shorter, more frequent daily study sessions.',
        priority: 'medium'
      });

      if (diffs.learningMinutes.percentage !== null) {
        const perc = diffs.learningMinutes.percentage;
        if (perc >= 15) {
          rawInsights.push({
            id: 'ins-learning-trend-up',
            category: 'learning',
            severity: 'positive',
            title: 'Study Time Increased',
            message: `Study time increased by ${perc}% compared to the previous ${periodLabel} (${current.learning.totalHours}h vs ${previous.learning.totalHours}h).`,
            metric: { current: current.learning.totalMinutes, previous: previous.learning.totalMinutes, unit: 'minutes', change_pct: perc },
            recommendation: 'Excellent progress. Keep reviewing notes periodically.',
            priority: 'medium'
          });
        } else if (perc <= -20) {
          rawInsights.push({
            id: 'ins-learning-trend-down',
            category: 'learning',
            severity: 'warning',
            title: 'Study Time Decreased',
            message: `Study time decreased by ${Math.abs(perc)}% compared to the previous ${periodLabel} (${current.learning.totalHours}h vs ${previous.learning.totalHours}h).`,
            metric: { current: current.learning.totalMinutes, previous: previous.learning.totalMinutes, unit: 'minutes', change_pct: perc },
            recommendation: 'Consider setting fixed study appointments in your daily schedule.',
            priority: 'high'
          });
          rawRecommendations.push({
            id: 'rec-learning-boost',
            category: 'learning',
            priority: 'high',
            title: 'Re-establish Study Habit',
            reason: `Study hours fell by ${Math.abs(perc)}% compared with the previous ${periodLabel}.`,
            action: 'Block two dedicated 45-minute study intervals in your calendar this week.',
            metric: { current: current.learning.totalHours, previous: previous.learning.totalHours, unit: 'hours' }
          });
        }
      }

      if (current.learning.mostStudiedSubject && current.learning.leastStudiedSubject && current.learning.subjects.length > 1) {
        rawInsights.push({
          id: 'ins-learning-topic-distribution',
          category: 'learning',
          severity: 'info',
          title: 'Topic Distribution',
          message: `"${current.learning.mostStudiedSubject.name}" was your most studied topic (${current.learning.mostStudiedSubject.percentage}%), while "${current.learning.leastStudiedSubject.name}" received ${current.learning.leastStudiedSubject.percentage}%.`,
          metric: { top_subject: current.learning.mostStudiedSubject.name, top_pct: current.learning.mostStudiedSubject.percentage },
          recommendation: `Consider scheduling a session for "${current.learning.leastStudiedSubject.name}" to maintain curriculum balance.`,
          priority: 'low'
        });
      }
    }

    // -------------------------------------------------------------------------
    // 2. CODING INSIGHTS
    // -------------------------------------------------------------------------
    if (current.coding.totalMinutes > 0 || current.coding.problemsSolved > 0) {
      rawInsights.push({
        id: 'ins-coding-activity',
        category: 'coding',
        severity: 'positive',
        title: 'Coding Activity',
        message: `You spent ${current.coding.totalHours}h coding and solved ${current.coding.problemsSolved} problems across ${current.coding.activeDays} days.`,
        metric: { problems: current.coding.problemsSolved, hours: current.coding.totalHours, days: current.coding.activeDays },
        recommendation: 'Keep practicing consistently to maintain technical momentum.',
        priority: 'medium'
      });

      if (diffs.codingProblems.percentage !== null && diffs.codingProblems.percentage <= -30 && previous.coding.problemsSolved >= 3) {
        rawRecommendations.push({
          id: 'rec-coding-problems',
          category: 'coding',
          priority: 'medium',
          title: 'Maintain Problem-Solving Momentum',
          reason: `Problem count decreased from ${previous.coding.problemsSolved} to ${current.coding.problemsSolved}.`,
          action: 'Aim to solve at least 1 problem every other day.',
          metric: { current: current.coding.problemsSolved, previous: previous.coding.problemsSolved, unit: 'problems' }
        });
      }

      if (current.coding.primaryPlatform) {
        rawInsights.push({
          id: 'ins-coding-platform',
          category: 'coding',
          severity: 'info',
          title: 'Coding Platform Focus',
          message: `${current.coding.primaryPlatform.platform} accounts for ${current.coding.primaryPlatform.percentage}% of your solved problems.`,
          metric: { platform: current.coding.primaryPlatform.platform, percentage: current.coding.primaryPlatform.percentage },
          recommendation: 'A focused platform helps build a consistent problem profile.',
          priority: 'low'
        });
      }
    }

    // -------------------------------------------------------------------------
    // 3. TASK & HABIT INSIGHTS
    // -------------------------------------------------------------------------
    if (current.tasksHabits.tasksCompleted > 0 || current.tasksHabits.tasksCreated > 0) {
      const rate = current.tasksHabits.taskCompletionRate;
      rawInsights.push({
        id: 'ins-tasks-completion-rate',
        category: 'tasksHabits',
        severity: rate >= 70 ? 'positive' : 'neutral',
        title: 'Task Execution Rate',
        message: `You completed ${current.tasksHabits.tasksCompleted} tasks with a ${rate}% completion rate.`,
        metric: { completed: current.tasksHabits.tasksCompleted, rate, unit: '%' },
        recommendation: rate >= 70 ? 'Strong execution pace.' : 'Focus on breaking tasks into smaller daily steps.',
        priority: 'medium'
      });
    }

    if (current.tasksHabits.tasksOverdue > 0) {
      rawInsights.push({
        id: 'ins-tasks-overdue-warning',
        category: 'tasksHabits',
        severity: 'warning',
        title: 'Overdue Tasks Detected',
        message: `You have ${current.tasksHabits.tasksOverdue} overdue task(s) that require rescheduling or completion.`,
        metric: { overdue: current.tasksHabits.tasksOverdue, unit: 'tasks' },
        recommendation: 'Reschedule or close overdue tasks to maintain an accurate daily roadmap.',
        priority: 'high'
      });
      rawRecommendations.push({
        id: 'rec-task-cleanup',
        category: 'tasksHabits',
        priority: 'high',
        title: 'Clear Overdue Backlog',
        reason: `${current.tasksHabits.tasksOverdue} task(s) are past their scheduled due dates.`,
        action: 'Review your task list, reschedule actionable items, and archive obsolete ones.',
        metric: { overdue: current.tasksHabits.tasksOverdue, unit: 'tasks' }
      });
    }

    if (current.tasksHabits.habitsCompleted > 0) {
      rawInsights.push({
        id: 'ins-habits-consistency',
        category: 'tasksHabits',
        severity: 'positive',
        title: 'Habit Routine',
        message: `You checked in on habits ${current.tasksHabits.habitsCompleted} times across ${current.tasksHabits.habitActiveDays} days.`,
        metric: { checkins: current.tasksHabits.habitsCompleted, days: current.tasksHabits.habitActiveDays },
        recommendation: 'Consistent habit triggers reinforce long-term behavioral change.',
        priority: 'low'
      });
    }

    // -------------------------------------------------------------------------
    // 4. GOAL INSIGHTS
    // -------------------------------------------------------------------------
    if (activeGoals && activeGoals.length > 0) {
      const approaching = activeGoals.find(g => g.progress && g.progress.percentage >= 80 && g.progress.percentage < 100);
      const fallingBehind = activeGoals.find(g => g.progress && !g.progress.is_completed && g.progress.percentage < 40 && g.progress.days_remaining <= 14);

      if (approaching) {
        rawInsights.push({
          id: `ins-goal-approaching-${approaching.id}`,
          category: 'goals',
          severity: 'positive',
          title: 'Goal Approaching Completion',
          message: `Your goal "${approaching.title}" has reached ${approaching.progress.percentage}% progress with ${approaching.progress.days_remaining || 'few'} days remaining.`,
          metric: { goal_id: approaching.id, percentage: approaching.progress.percentage, unit: '%' },
          recommendation: 'Maintain your current pace to complete this milestone on schedule.',
          priority: 'medium'
        });
      }

      if (fallingBehind) {
        rawInsights.push({
          id: `ins-goal-behind-${fallingBehind.id}`,
          category: 'goals',
          severity: 'warning',
          title: 'Goal Falling Behind',
          message: `Your goal "${fallingBehind.title}" is currently at ${fallingBehind.progress.percentage}% with ${fallingBehind.progress.days_remaining} days remaining.`,
          metric: { goal_id: fallingBehind.id, percentage: fallingBehind.progress.percentage, days_remaining: fallingBehind.progress.days_remaining },
          recommendation: 'Increase your weekly activity target or adjust the goal timeline.',
          priority: 'high'
        });
        rawRecommendations.push({
          id: `rec-goal-accelerate-${fallingBehind.id}`,
          category: 'goals',
          priority: 'high',
          title: `Accelerate Goal: ${fallingBehind.title}`,
          reason: `Progress is currently at ${fallingBehind.progress.percentage}% with only ${fallingBehind.progress.days_remaining} days remaining.`,
          action: 'Schedule extra sessions dedicated to this metric this week.',
          metric: { percentage: fallingBehind.progress.percentage, days_remaining: fallingBehind.progress.days_remaining }
        });
      }
    }

    // -------------------------------------------------------------------------
    // 5. FITNESS INSIGHTS
    // -------------------------------------------------------------------------
    if (current.fitness.workoutCount > 0) {
      rawInsights.push({
        id: 'ins-fitness-volume',
        category: 'fitness',
        severity: 'positive',
        title: 'Training Volume & Consistency',
        message: `You completed ${current.fitness.workoutCount} workouts with ${current.fitness.totalSets} working sets and ${current.fitness.totalVolumeKg} kg training volume.`,
        metric: { workouts: current.fitness.workoutCount, volume: current.fitness.totalVolumeKg, sets: current.fitness.totalSets },
        recommendation: 'Adequate rest between sessions supports recovery and progressive overload.',
        priority: 'medium'
      });

      if (diffs.workoutVolume.percentage !== null && diffs.workoutVolume.percentage >= 10) {
        rawInsights.push({
          id: 'ins-fitness-volume-up',
          category: 'fitness',
          severity: 'positive',
          title: 'Training Volume Progress',
          message: `Total training volume increased by ${diffs.workoutVolume.percentage}% compared to the previous ${periodLabel}.`,
          metric: { current: current.fitness.totalVolumeKg, previous: previous.fitness.totalVolumeKg, change_pct: diffs.workoutVolume.percentage },
          recommendation: 'Progressive volume increases drive hypertrophy and strength adaptation.',
          priority: 'medium'
        });
      }

      if (current.fitness.topMuscle) {
        rawInsights.push({
          id: 'ins-fitness-muscle-focus',
          category: 'fitness',
          severity: 'info',
          title: 'Primary Muscle Focus',
          message: `${current.fitness.topMuscle.muscle} received the highest volume (${current.fitness.topMuscle.percentage}% of all working sets).`,
          metric: { muscle: current.fitness.topMuscle.muscle, sets: current.fitness.topMuscle.sets },
          recommendation: 'Ensure opposing muscle groups receive balanced volume over the training cycle.',
          priority: 'low'
        });
      }

      if (current.fitness.stalledExercises && current.fitness.stalledExercises.length > 0) {
        const stalled = current.fitness.stalledExercises[0];
        rawInsights.push({
          id: `ins-fitness-stall-${stalled.id}`,
          category: 'fitness',
          severity: 'neutral',
          title: 'Progression Opportunity',
          message: `Your working weight on ${stalled.name} has remained at ${stalled.weightKg} kg across ${stalled.sessions} sessions.`,
          metric: { exercise: stalled.name, weight: stalled.weightKg, sessions: stalled.sessions },
          recommendation: 'Consider checking the progressive overload suggestion to add reps or weight next session.',
          priority: 'medium'
        });
        rawRecommendations.push({
          id: `rec-fitness-overload-${stalled.id}`,
          category: 'fitness',
          priority: 'medium',
          title: `Apply Progressive Overload: ${stalled.name}`,
          reason: `Working weight has remained at ${stalled.weightKg} kg across ${stalled.sessions} consecutive workouts.`,
          action: 'Attempt +1-2 reps or add 1-2.5 kg on your next working set.',
          metric: { weight_kg: stalled.weightKg, sessions: stalled.sessions }
        });
      }
    }

    // -------------------------------------------------------------------------
    // 6. NUTRITION INSIGHTS
    // -------------------------------------------------------------------------
    if (current.nutrition.loggedDays > 0) {
      rawInsights.push({
        id: 'ins-nutrition-logging',
        category: 'nutrition',
        severity: 'neutral',
        title: 'Nutritional Intake Tracking',
        message: `You tracked meals on ${current.nutrition.loggedDays} days with an average daily intake of ${current.nutrition.avgDailyCalories} kcal and ${current.nutrition.avgDailyProtein}g protein.`,
        metric: { calories: current.nutrition.avgDailyCalories, protein: current.nutrition.avgDailyProtein },
        recommendation: 'Consistent logging provides clearer insight into energy balance.',
        priority: 'low'
      });

      if (current.nutrition.targetCalories && current.nutrition.avgDailyCalories > 0) {
        const calDiff = current.nutrition.avgDailyCalories - current.nutrition.targetCalories;
        const calState = calDiff > 100 ? 'surplus' : calDiff < -100 ? 'deficit' : 'on target';
        rawInsights.push({
          id: 'ins-nutrition-target-comparison',
          category: 'nutrition',
          severity: 'info',
          title: 'Calorie Target Comparison',
          message: `Your average intake was ${Math.abs(calDiff)} kcal ${calDiff >= 0 ? 'above' : 'below'} your target of ${current.nutrition.targetCalories} kcal (${calState}).`,
          metric: { actual: current.nutrition.avgDailyCalories, target: current.nutrition.targetCalories, diff: calDiff },
          recommendation: 'Ensure your average intake aligns with your personal fitness and weight goals.',
          priority: 'low'
        });
      }
    }

    // -------------------------------------------------------------------------
    // 7. WEIGHT INSIGHTS
    // -------------------------------------------------------------------------
    if (current.weight.trackedDays > 0 && current.weight.weightDelta !== null) {
      rawInsights.push({
        id: 'ins-weight-trend',
        category: 'weight',
        severity: 'info',
        title: 'Weight Observation',
        message: `Your recorded weight shifted by ${current.weight.weightDelta > 0 ? '+' : ''}${current.weight.weightDelta} kg over the period (from ${current.weight.startWeight} kg to ${current.weight.endWeight} kg).`,
        metric: { delta: current.weight.weightDelta, start: current.weight.startWeight, end: current.weight.endWeight, unit: 'kg' },
        recommendation: 'Short-term scale fluctuations reflect hydration and glycogen variations alongside body composition.',
        priority: 'low'
      });
    }

    // -------------------------------------------------------------------------
    // 8. CROSS-DOMAIN INSIGHTS
    // -------------------------------------------------------------------------
    const crossDomainInsights = [];

    // Study vs Coding
    if (current.learning.totalMinutes > 0 && current.coding.totalMinutes > 0) {
      if (diffs.learningMinutes.percentage > 10 && diffs.codingMinutes.percentage < -10) {
        crossDomainInsights.push({
          id: 'cross-study-up-coding-down',
          domains: ['learning', 'coding'],
          title: 'Academic Focus Shift',
          message: `Increased study hours (+${diffs.learningMinutes.percentage}%) occurred alongside reduced coding practice (${diffs.codingMinutes.percentage}%).`,
          recommendation: 'Consider allocating a short daily coding block to maintain algorithmic sharpness.',
          priority: 'medium'
        });
      } else if (diffs.codingMinutes.percentage > 10 && diffs.learningMinutes.percentage < -10) {
        crossDomainInsights.push({
          id: 'cross-coding-up-study-down',
          domains: ['learning', 'coding'],
          title: 'Technical Practice Shift',
          message: `Higher coding activity (+${diffs.codingMinutes.percentage}%) coincided with decreased study session time (${diffs.learningMinutes.percentage}%).`,
          recommendation: 'Balance coding projects with required course reading.',
          priority: 'medium'
        });
      }
    }

    // Study vs Fitness
    if (current.learning.totalMinutes > 0 && current.fitness.workoutCount >= 3) {
      crossDomainInsights.push({
        id: 'cross-study-and-fitness-balanced',
        domains: ['learning', 'fitness'],
        title: 'Academic & Physical Synergy',
        message: `You maintained regular workouts (${current.fitness.workoutCount} sessions) alongside dedicated study time (${current.learning.totalHours} hours).`,
        recommendation: 'Physical activity supports cognitive stamina during intense study weeks.',
        priority: 'low'
      });
    }

    // Tasks vs Goals
    if (current.tasksHabits.taskCompletionRate >= 70 && activeGoals.some(g => g.progress && g.progress.percentage >= 60)) {
      crossDomainInsights.push({
        id: 'cross-tasks-and-goals',
        domains: ['tasksHabits', 'goals'],
        title: 'Task Execution Supporting Goals',
        message: `High task completion (${current.tasksHabits.taskCompletionRate}%) coincided with steady progress across active goals.`,
        recommendation: 'Keep aligning daily task priorities with overarching monthly milestones.',
        priority: 'low'
      });
    }

    // Deduplication & Priority sorting for recommendations (Cap at 5)
    const priorityWeight = { high: 3, medium: 2, low: 1 };
    rawRecommendations.sort((a, b) => (priorityWeight[b.priority] || 1) - (priorityWeight[a.priority] || 1));
    const finalRecommendations = rawRecommendations.slice(0, 5);

    return {
      insights: rawInsights,
      recommendations: finalRecommendations,
      crossDomain: crossDomainInsights
    };
  }

  /**
   * Main entry point: Get structured insights for authenticated user.
   */
  async getInsights(userId, rangeParam = null, startParam = null, endParam = null) {
    const periods = this._calculatePeriods(rangeParam, startParam, endParam);
    const periodLabel = periods.current.days === 1 ? 'day' : periods.current.days === 7 ? 'week' : periods.current.days >= 28 ? 'month' : 'period';
    const todayStr = getAppTodayDateString();

    // Fetch all domain data in parallel
    const [
      learningCurrent, learningPrev,
      codingCurrent, codingPrev,
      tasksCurrent, tasksPrev,
      fitnessCurrent, fitnessPrev,
      nutritionCurrent, nutritionPrev,
      weightCurrent, weightPrev,
      rawGoals,
      metricsCurrent, metricsPrev,
      timelinePatterns
    ] = await Promise.all([
      insightsRepository.getLearningDetails(userId, periods.current.start, periods.current.end),
      insightsRepository.getLearningDetails(userId, periods.previous.start, periods.previous.end),

      insightsRepository.getCodingDetails(userId, periods.current.start, periods.current.end),
      insightsRepository.getCodingDetails(userId, periods.previous.start, periods.previous.end),

      insightsRepository.getTaskHabitDetails(userId, periods.current.start, periods.current.end, todayStr),
      insightsRepository.getTaskHabitDetails(userId, periods.previous.start, periods.previous.end, todayStr),

      insightsRepository.getFitnessDetails(userId, periods.current.start, periods.current.end),
      insightsRepository.getFitnessDetails(userId, periods.previous.start, periods.previous.end),

      insightsRepository.getNutritionDetails(userId, periods.current.start, periods.current.end),
      insightsRepository.getNutritionDetails(userId, periods.previous.start, periods.previous.end),

      insightsRepository.getWeightDetails(userId, periods.current.start, periods.current.end),
      insightsRepository.getWeightDetails(userId, periods.previous.start, periods.previous.end),

      insightsRepository.getActiveGoals(userId),

      insightsRepository.getMetrics(userId, periods.current.start, periods.current.end),
      insightsRepository.getMetrics(userId, periods.previous.start, periods.previous.end),

      insightsRepository.getActivityTimelinePatterns(userId, periods.current.start, periods.current.end)
    ]);

    metricsCurrent.days = periods.current.days;
    metricsPrev.days = periods.previous.days;

    // Evaluate live dynamic progress for active goals using existing GoalProgressService
    const evaluatedGoals = await Promise.all(
      rawGoals.map(async (goal) => {
        try {
          const prog = await goalProgressService.calculateProgress(goal, userId);
          return {
            id: goal.id,
            title: goal.title,
            category: goal.category,
            metric_source: goal.metric_source,
            target_value: Number(goal.target_value),
            progress: prog
          };
        } catch {
          let perc = 0;
          if (goal.target_value > 0) {
            perc = Math.min(100, Math.round((Number(goal.cached_current_value || 0) / Number(goal.target_value)) * 100));
          }
          return {
            id: goal.id,
            title: goal.title,
            category: goal.category,
            metric_source: goal.metric_source,
            target_value: Number(goal.target_value),
            progress: { percentage: perc, is_completed: perc >= 100 }
          };
        }
      })
    );

    // Compute period deltas
    const diffs = {
      learningMinutes: this._calculateDiff(learningCurrent.totalMinutes, learningPrev.totalMinutes),
      codingMinutes: this._calculateDiff(codingCurrent.totalMinutes, codingPrev.totalMinutes),
      codingProblems: this._calculateDiff(codingCurrent.problemsSolved, codingPrev.problemsSolved),
      tasksCompleted: this._calculateDiff(tasksCurrent.tasksCompleted, tasksPrev.tasksCompleted),
      habitsCompleted: this._calculateDiff(tasksCurrent.habitsCompleted, tasksPrev.habitsCompleted),
      workoutCount: this._calculateDiff(fitnessCurrent.workoutCount, fitnessPrev.workoutCount),
      workoutVolume: this._calculateDiff(fitnessCurrent.totalVolumeKg, fitnessPrev.totalVolumeKg),
      activeDays: this._calculateDiff(metricsCurrent.general.activeDays, metricsPrev.general.activeDays)
    };

    const currentAggregate = {
      days: periods.current.days,
      learning: learningCurrent,
      coding: codingCurrent,
      tasksHabits: tasksCurrent,
      fitness: fitnessCurrent,
      nutrition: nutritionCurrent,
      weight: weightCurrent,
      general: metricsCurrent.general
    };

    const prevAggregate = {
      days: periods.previous.days,
      learning: learningPrev,
      coding: codingPrev,
      tasksHabits: tasksPrev,
      fitness: fitnessPrev,
      nutrition: nutritionPrev,
      weight: weightPrev,
      general: metricsPrev.general
    };

    // Calculate Consistency Score
    const consistency = this._calculateConsistencyScore(currentAggregate, periods.current.days);

    // Generate Weekly Personal Report
    const weeklyReport = this._generateWeeklyReport(currentAggregate, prevAggregate, diffs);

    // Generate Insights, Recommendations & Cross-Domain correlations
    const { insights, recommendations, crossDomain } = this._generateInsightsAndRecommendations(
      currentAggregate,
      prevAggregate,
      diffs,
      periodLabel,
      evaluatedGoals
    );

    // Patterns
    const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const dayCounts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0 };
    const typeCounts = {};

    timelinePatterns.forEach(t => {
      dayCounts[t.weekday]++;
      typeCounts[t.activity_type] = (typeCounts[t.activity_type] || 0) + 1;
    });

    let bestDay = 1;
    let maxDayCount = -1;
    for (const [day, count] of Object.entries(dayCounts)) {
      if (count > maxDayCount) {
        maxDayCount = count;
        bestDay = day;
      }
    }

    let bestType = null;
    let maxTypeCount = -1;
    for (const [type, count] of Object.entries(typeCounts)) {
      if (count > maxTypeCount) {
        maxTypeCount = count;
        bestType = type;
      }
    }

    const patterns = timelinePatterns.length > 0 ? {
      mostActiveDay: weekdays[bestDay - 1],
      mostFrequentActivity: bestType,
      totalActivities: timelinePatterns.length
    } : {};

    // Backward compatibility formatting for goals in overview
    const legacyGoals = evaluatedGoals.map(g => ({
      id: g.id,
      title: g.title,
      percentage: g.progress?.percentage || 0
    }));

    return {
      range: periods.range,
      period: {
        start: periods.current.start,
        end: periods.current.end,
        previous_start: periods.previous.start,
        previous_end: periods.previous.end,
        days: periods.current.days
      },
      // Both summary & overview provided for complete backward compatibility
      summary: metricsCurrent,
      overview: metricsCurrent,
      comparisons: {
        learning: { totalMinutes: diffs.learningMinutes },
        coding: { totalMinutes: diffs.codingMinutes },
        tasks: { completedCount: diffs.tasksCompleted },
        habits: { completedCount: diffs.habitsCompleted },
        fitness: { workoutCount: diffs.workoutCount },
        general: { activeDays: diffs.activeDays }
      },
      consistency,
      weeklyReport,
      recommendations,
      insights,
      domains: {
        learning: learningCurrent,
        coding: codingCurrent,
        tasksHabits: tasksCurrent,
        goals: evaluatedGoals,
        fitness: fitnessCurrent,
        nutrition: nutritionCurrent,
        weight: weightCurrent
      },
      crossDomain,
      patterns,
      goals: legacyGoals
    };
  }
}

module.exports = new InsightsService();
