import { authService } from '../services/authService.js';
import { dashboardService } from '../services/dashboardService.js';
import { analyticsService } from '../services/analyticsService.js';

document.addEventListener('DOMContentLoaded', () => {
  // 1. Authentication Guard: Redirect to login if unauthenticated
  if (!authService.isAuthenticated()) {
    window.location.href = 'login.html';
    return;
  }

  // DOM Elements - Containers
  const loadingContainer = document.getElementById('dashboardLoading');
  const errorContainer = document.getElementById('dashboardError');
  const contentContainer = document.getElementById('dashboardContent');
  const errorMessageEl = document.getElementById('dashboardErrorMessage');
  const retryBtn = document.getElementById('retryBtn');
  const logoutBtn = document.getElementById('logoutBtn');

  // DOM Elements - User & Header Info
  const userDisplayName = document.getElementById('userDisplayName');
  const welcomeUserName = document.getElementById('welcomeUserName');
  const userEmail = document.getElementById('userEmail');
  const userAvatarInitials = document.getElementById('userAvatarInitials');
  const dashboardDatePill = document.getElementById('dashboardDate');

  // DOM Elements - 8 Summary Metric Cards
  const studyHoursVal = document.getElementById('studyHoursVal');
  const codingHoursVal = document.getElementById('codingHoursVal');
  const codingProblemsVal = document.getElementById('codingProblemsVal');
  const completedTasksVal = document.getElementById('completedTasksVal');
  const completedHabitsVal = document.getElementById('completedHabitsVal');
  const workoutsVal = document.getElementById('workoutsVal');
  const stepsVal = document.getElementById('stepsVal');
  const caloriesVal = document.getElementById('caloriesVal');

  // Handle Logout
  if (logoutBtn) {
    logoutBtn.addEventListener('click', () => {
      authService.logout();
    });
  }

  // Handle Retry
  if (retryBtn) {
    retryBtn.addEventListener('click', () => {
      loadDashboardSummary();
    });
  }

  /**
   * Format YYYY-MM-DD date into friendly readable format
   * e.g. "Thursday, Sep 17, 2026"
   */
  function formatFriendlyDate(dateStr) {
    if (!dateStr) return 'Today';
    try {
      const [year, month, day] = dateStr.split('-').map(Number);
      const date = new Date(year, month - 1, day);
      return date.toLocaleDateString(undefined, {
        weekday: 'long',
        month: 'short',
        day: 'numeric',
        year: 'numeric'
      });
    } catch {
      return dateStr;
    }
  }

  /**
   * Fetch and display summary data from GET /api/dashboard/summary
   */
  async function loadDashboardSummary() {
    // Show loading state, hide error & content
    loadingContainer.classList.remove('hidden');
    errorContainer.classList.add('hidden');
    contentContainer.classList.add('hidden');

    try {
      const data = await dashboardService.getSummary();

      if (!data || !data.user || !data.summary) {
        throw new Error('Received incomplete summary data from server.');
      }

      // 1. Populate User Information
      const user = data.user;
      if (userDisplayName) userDisplayName.textContent = user.full_name || 'Student';
      if (welcomeUserName) welcomeUserName.textContent = user.full_name || 'Student';
      if (userEmail) userEmail.textContent = user.email || '';

      // Set initials for avatar
      if (userAvatarInitials && user.full_name) {
        const parts = user.full_name.trim().split(/\s+/);
        const initials = parts.length > 1
          ? (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
          : parts[0].substring(0, 2).toUpperCase();
        userAvatarInitials.textContent = initials;
      }

      // 2. Populate Date
      if (dashboardDatePill) {
        dashboardDatePill.textContent = `📅 ${formatFriendlyDate(data.date)}`;
      }

      // 3. Populate 8 Summary Metric Cards
      const summary = data.summary;

      studyHoursVal.textContent = `${summary.study_hours} hrs`;
      codingHoursVal.textContent = `${summary.coding_hours} hrs`;
      codingProblemsVal.textContent = String(summary.coding_problems);
      completedTasksVal.textContent = String(summary.completed_tasks);
      completedHabitsVal.textContent = String(summary.completed_habits);
      workoutsVal.textContent = String(summary.workouts);
      stepsVal.textContent = Number(summary.steps).toLocaleString();
      caloriesVal.textContent = `${Number(summary.calories_consumed).toLocaleString()} kcal`;

      // Show content, hide loading
      loadingContainer.classList.add('hidden');
      contentContainer.classList.remove('hidden');

      // Asynchronously populate Analytics & Trends preview cards (non-blocking)
      loadAnalyticsPreview();

    } catch (error) {
      console.error('Error loading dashboard summary:', error);
      loadingContainer.classList.add('hidden');
      errorContainer.classList.remove('hidden');

      if (errorMessageEl) {
        errorMessageEl.textContent = error.message && error.status !== 0
          ? error.message
          : 'Unable to load today\'s summary. Please verify that the backend server is running.';
      }
    }
  }

  /**
   * Fetch and display compact 7-day Analytics overview cards
   */
  async function loadAnalyticsPreview() {
    try {
      const data = await analyticsService.getSummary({ period: 'last_7_days' });
      if (!data) return;

      const studyVal = document.getElementById('dashWeekStudyVal');
      const studySub = document.getElementById('dashWeekStudySub');
      if (studyVal && data.learning) {
        studyVal.textContent = `${data.learning.study_hours} hrs`;
        if (studySub) studySub.textContent = `${data.learning.sessions} sessions this week`;
      }

      const codingVal = document.getElementById('dashWeekCodingVal');
      const codingSub = document.getElementById('dashWeekCodingSub');
      if (codingVal && data.coding) {
        codingVal.textContent = `${data.coding.problems_solved} probs`;
        if (codingSub) codingSub.textContent = `${data.coding.coding_hours} hrs across ${data.coding.days_active} days`;
      }

      const prodVal = document.getElementById('dashWeekProductivityVal');
      const prodSub = document.getElementById('dashWeekProductivitySub');
      if (prodVal && data.tasks && data.habits) {
        prodVal.textContent = `${data.tasks.completion_rate}%`;
        if (prodSub) prodSub.textContent = `${data.tasks.completed} tasks • ${data.habits.completed} habits`;
      }

      const weightVal = document.getElementById('dashWeekWeightVal');
      const weightSub = document.getElementById('dashWeekWeightSub');
      if (weightVal && data.weight && data.nutrition) {
        weightVal.textContent = data.weight.ending_weight_kg ? `${data.weight.ending_weight_kg} kg` : `${Math.round(data.nutrition.calories_consumed || 0)} kcal`;
        if (weightSub) {
          weightSub.textContent = data.weight.change_kg !== null
            ? `${data.weight.change_kg > 0 ? '+' : ''}${data.weight.change_kg} kg • ${Math.round(data.nutrition.calories_consumed || 0)} kcal`
            : `${Math.round(data.nutrition.calories_consumed || 0)} kcal logged`;
        }
      }
    } catch (err) {
      console.warn('Could not load analytics preview:', err);
    }
  }

  // Initial load
  loadDashboardSummary();
});
