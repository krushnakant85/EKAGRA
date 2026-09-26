import { authService } from '../services/authService.js';
import { dashboardService } from '../services/dashboardService.js';
import { analyticsService } from '../services/analyticsService.js';
import { timelineService } from '../services/timelineService.js';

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
      loadRecentActivities();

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

  /**
   * Helper: format relative time
   */
  function formatTimeAgo(timestamp) {
    if (!timestamp) return '';
    const now = Date.now();
    const time = new Date(timestamp).getTime();
    const diffSec = Math.max(0, Math.floor((now - time) / 1000));

    if (diffSec < 60) return 'Just now';
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin} min ago`;
    const diffHours = Math.floor(diffMin / 60);
    if (diffHours < 24) return `${diffHours} hr${diffHours === 1 ? '' : 's'} ago`;
    const diffDays = Math.floor(diffHours / 24);
    if (diffDays === 1) return 'Yesterday';
    if (diffDays < 7) return `${diffDays} days ago`;
    return new Date(timestamp).toLocaleDateString([], { month: 'short', day: 'numeric' });
  }

  function getActivityIcon(type) {
    const icons = {
      study: '📚',
      coding: '💻',
      task: '✅',
      habit: '🔥',
      workout: '💪',
      meal: '🥗',
      weight: '⚖️',
      goal: '🎯',
      system: '⚙️'
    };
    return icons[type] || '📌';
  }

  /**
   * Fetch and display compact 5 recent activity events
   */
  async function loadRecentActivities() {
    const container = document.getElementById('dashboardRecentActivityList');
    if (!container) return;

    try {
      const data = await timelineService.getTimeline({ limit: 5 });
      const items = data?.items || [];

      if (items.length === 0) {
        container.innerHTML = `
          <div style="background: rgba(18, 22, 37, 0.5); border: 1px dashed rgba(255, 255, 255, 0.1); border-radius: 12px; padding: 1.5rem; text-align: center; color: var(--text-muted);">
            No recent activities found. Track your study, coding, workouts, or meals to see them here!
          </div>
        `;
        return;
      }

      container.innerHTML = items.map((item) => {
        const icon = getActivityIcon(item.activity_type);
        const timeAgo = formatTimeAgo(item.occurred_at || item.timestamp);
        return `
          <div style="display: flex; align-items: center; justify-content: space-between; background: rgba(18, 22, 37, 0.65); border: 1px solid rgba(255, 255, 255, 0.06); border-radius: 12px; padding: 0.875rem 1.25rem; backdrop-filter: blur(10px); transition: transform 0.15s ease;">
            <div style="display: flex; align-items: center; gap: 0.875rem;">
              <span style="font-size: 1.25rem;">${icon}</span>
              <div>
                <div style="font-size: 0.9375rem; font-weight: 600; color: #f8fafc;">${item.title}</div>
                <div style="font-size: 0.8125rem; color: #94a3b8;">${item.summary || 'Completed'}</div>
              </div>
            </div>
            <div style="font-size: 0.8125rem; color: #64748b; font-family: 'JetBrains Mono', monospace; white-space: nowrap;">
              ${timeAgo}
            </div>
          </div>
        `;
      }).join('');
    } catch (err) {
      console.warn('Could not load recent activities for dashboard:', err);
      container.innerHTML = '<div style="color: #64748b; font-size: 0.875rem; padding: 1rem; text-align: center;">Recent activity preview unavailable.</div>';
    }
  }

  // Initial load
  loadDashboardSummary();
});
