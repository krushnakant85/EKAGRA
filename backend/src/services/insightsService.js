const insightsRepository = require('../repositories/insightsRepository');
const { HTTP_STATUS } = require('../config/constants');
const { isValidDate } = require('../utils/validation.util');

class InsightsService {
  
  _throwError(message, statusCode = HTTP_STATUS.BAD_REQUEST) {
    const error = new Error(message);
    error.statusCode = statusCode;
    throw error;
  }

  _getISTDate(dateObj) {
    // Converts a JS Date to YYYY-MM-DD in IST
    // IST is UTC+5:30
    const istOffset = 5.5 * 60 * 60 * 1000;
    const istDate = new Date(dateObj.getTime() + istOffset);
    return istDate.toISOString().slice(0, 10);
  }

  _calculatePeriods(start, end) {
    const now = new Date();
    
    let currentStartStr = start;
    let currentEndStr = end;

    if (!currentStartStr || !currentEndStr) {
      // Default to last 7 days including today
      currentEndStr = this._getISTDate(now);
      const startDt = new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000);
      currentStartStr = this._getISTDate(startDt);
    }

    const startDt = new Date(`${currentStartStr}T00:00:00Z`);
    const endDt = new Date(`${currentEndStr}T00:00:00Z`);
    const durationDays = Math.round((endDt - startDt) / (1000 * 60 * 60 * 24)) + 1;

    if (durationDays > 365) {
      this._throwError('Date range exceeds maximum allowed limit (365 days)');
    }

    // Previous period
    const prevEndDt = new Date(startDt.getTime() - 24 * 60 * 60 * 1000);
    const prevStartDt = new Date(prevEndDt.getTime() - (durationDays - 1) * 24 * 60 * 60 * 1000);

    return {
      current: {
        start: currentStartStr,
        end: currentEndStr,
        days: durationDays
      },
      previous: {
        start: prevStartDt.toISOString().slice(0, 10),
        end: prevEndDt.toISOString().slice(0, 10),
        days: durationDays
      }
    };
  }

  _calculateDifference(current, previous) {
    const diff = current - previous;
    if (previous === 0) {
      return { absolute: diff, percentage: null };
    }
    const percentage = Math.round((diff / previous) * 100);
    return { absolute: diff, percentage };
  }

  _generateInsights(metrics, comparisons, periodLabel) {
    const insights = [];

    // Learning
    if (metrics.learning.totalMinutes > 0 && comparisons.learning.totalMinutes.percentage !== null) {
      const perc = comparisons.learning.totalMinutes.percentage;
      if (perc > 0) {
        insights.push({
          type: "trend",
          title: "Learning increased",
          message: `Study time increased by ${perc}% compared to the previous ${periodLabel}.`,
          metric: "study_minutes",
          period: periodLabel
        });
      } else if (perc < 0) {
        insights.push({
          type: "trend",
          title: "Learning decreased",
          message: `Study time decreased by ${Math.abs(perc)}% compared to the previous ${periodLabel}.`,
          metric: "study_minutes",
          period: periodLabel
        });
      }
    }

    // Consistency
    const activePerc = Math.round((metrics.general.activeDays / metrics.days) * 100);
    if (activePerc >= 70 && metrics.days >= 7) {
      insights.push({
        type: "consistency",
        title: "Highly Consistent",
        message: `You were active on ${metrics.general.activeDays} of the last ${metrics.days} days (${activePerc}%).`,
        metric: "active_days",
        period: periodLabel
      });
    }

    // Tasks
    if (metrics.tasks.completedCount > 0 && comparisons.tasks.completedCount.percentage !== null) {
      const perc = comparisons.tasks.completedCount.percentage;
      if (perc > 0) {
        insights.push({
          type: "trend",
          title: "Task Completion Improved",
          message: `You completed ${perc}% more tasks compared to the previous ${periodLabel}.`,
          metric: "tasks_completed",
          period: periodLabel
        });
      }
    }

    return insights;
  }

  _calculatePatterns(timeline, days) {
    if (!timeline || timeline.length === 0) return null;

    const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const dayCounts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0 };
    const typeCounts = {};

    timeline.forEach(t => {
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

    return {
      mostActiveDay: weekdays[bestDay - 1],
      mostFrequentActivity: bestType,
      totalActivities: timeline.length
    };
  }

  async getInsights(userId, start, end) {
    const periods = this._calculatePeriods(start, end);
    const periodLabel = periods.current.days === 1 ? 'day' : periods.current.days === 7 ? 'week' : periods.current.days >= 28 ? 'month' : 'period';

    // Parallel data fetching for current and previous period
    const [currentMetrics, prevMetrics, activeGoals, timeline] = await Promise.all([
      insightsRepository.getMetrics(userId, periods.current.start, periods.current.end),
      insightsRepository.getMetrics(userId, periods.previous.start, periods.previous.end),
      insightsRepository.getActiveGoals(userId),
      insightsRepository.getActivityTimelinePatterns(userId, periods.current.start, periods.current.end)
    ]);

    currentMetrics.days = periods.current.days;
    prevMetrics.days = periods.previous.days;

    const comparisons = {
      learning: {
        totalMinutes: this._calculateDifference(currentMetrics.learning.totalMinutes, prevMetrics.learning.totalMinutes)
      },
      coding: {
        totalMinutes: this._calculateDifference(currentMetrics.coding.totalMinutes, prevMetrics.coding.totalMinutes)
      },
      tasks: {
        completedCount: this._calculateDifference(currentMetrics.tasks.completedCount, prevMetrics.tasks.completedCount)
      },
      habits: {
        completedCount: this._calculateDifference(currentMetrics.habits.completedCount, prevMetrics.habits.completedCount)
      },
      fitness: {
        workoutCount: this._calculateDifference(currentMetrics.fitness.workoutCount, prevMetrics.fitness.workoutCount)
      },
      general: {
        activeDays: this._calculateDifference(currentMetrics.general.activeDays, prevMetrics.general.activeDays)
      }
    };

    const goals = activeGoals.map(g => {
      let perc = 0;
      if (g.target_value > 0) {
        perc = Math.min(100, Math.round((g.current_value / g.target_value) * 100));
      }
      return {
        id: g.id,
        title: g.title,
        percentage: perc
      };
    });

    const insights = this._generateInsights(currentMetrics, comparisons, periodLabel);
    const patterns = this._calculatePatterns(timeline, periods.current.days);

    return {
      period: {
        start: periods.current.start,
        end: periods.current.end,
        days: periods.current.days
      },
      overview: currentMetrics,
      comparisons,
      patterns: patterns || {},
      goals,
      insights
    };
  }
}

module.exports = new InsightsService();
