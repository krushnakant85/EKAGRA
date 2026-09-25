const dashboardRepository = require('../repositories/dashboardRepository');
const { HTTP_STATUS } = require('../config/constants');

/**
 * Format local date as YYYY-MM-DD string
 * @returns {string}
 */
const getTodayDateString = () => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

/**
 * Get dashboard summary metrics for the authenticated user
 * @param {number} userId - Authenticated user ID
 * @returns {Promise<object>}
 */
const getDashboardSummary = async (userId) => {
  const todayDate = getTodayDateString();

  const data = await dashboardRepository.getDashboardSummaryData(userId, todayDate);

  if (!data.user) {
    const error = new Error('User not found');
    error.statusCode = HTTP_STATUS.NOT_FOUND;
    throw error;
  }

  // Convert minutes to hours with 2 decimal precision, defaulting to 0
  const studyHours = data.studyMinutes > 0
    ? Math.round((data.studyMinutes / 60) * 100) / 100
    : 0;

  const codingHours = data.codingMinutes > 0
    ? Math.round((data.codingMinutes / 60) * 100) / 100
    : 0;

  return {
    date: todayDate,
    user: {
      id: data.user.id,
      full_name: data.user.full_name,
      email: data.user.email
    },
    summary: {
      study_hours: studyHours,
      coding_hours: codingHours,
      coding_problems: data.codingProblems,
      completed_tasks: data.completedTasks,
      completed_habits: data.completedHabits,
      workouts: data.workouts,
      steps: data.steps,
      calories_consumed: Math.round(data.caloriesConsumed),
      current_weight: data.currentWeight,
      calorie_target: data.user.target_calories_daily !== null ? Number(data.user.target_calories_daily) : null
    }
  };
};

module.exports = {
  getDashboardSummary
};
