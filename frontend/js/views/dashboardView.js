import { authService } from '../services/authService.js';
import { dashboardService } from '../services/dashboardService.js';
import { analyticsService } from '../services/analyticsService.js';
import { timelineService } from '../services/timelineService.js';
import fitnessService from '../services/fitnessService.js';
import { formatDuration } from '../core/utils.js';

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
      const dateTextEl = document.getElementById('dashboardDateText');
      if (dateTextEl) {
        dateTextEl.textContent = formatFriendlyDate(data.date);
      } else if (dashboardDatePill) {
        dashboardDatePill.textContent = formatFriendlyDate(data.date);
      }

      // 3. Populate 8 Summary Metric Cards with Zero-State Intelligence
      const summary = data.summary;

      function setMetric(cardId, valEl, subId, rawVal, unit, zeroPrompt, activeSub, progressId, targetVal) {
        const card = document.getElementById(cardId);
        const sub = document.getElementById(subId);
        const progress = progressId ? document.getElementById(progressId) : null;
        const num = parseFloat(rawVal) || 0;

        if (num === 0) {
          if (card) card.classList.add('stat-empty');
          if (valEl) valEl.textContent = unit ? `0 ${unit}` : '0';
          if (sub) sub.textContent = zeroPrompt;
          if (progress) progress.style.width = '0%';
        } else {
          if (card) card.classList.remove('stat-empty');
          let formattedVal = String(rawVal);
          if (unit === 'steps') {
            formattedVal = Number(rawVal).toLocaleString();
          } else if (unit === 'hrs') {
            formattedVal = formatDuration(Number(rawVal) * 60);
          } else if (unit) {
            formattedVal = `${rawVal} ${unit}`;
          }
          if (valEl) valEl.textContent = formattedVal;
          if (sub) sub.textContent = activeSub;
          if (progress && targetVal && targetVal > 0) {
            const pct = Math.min(100, Math.round((num / targetVal) * 100));
            progress.style.width = `${pct}%`;
          }
        }
      }

      const studyTarget = parseFloat(user.target_study_hours_daily) || 4;
      const stepsTarget = parseInt(user.target_steps_daily, 10) || 8000;
      const calorieTarget = parseInt(summary.calorie_target || user.target_calories_daily, 10) || 2200;

      setMetric('cardStudyHours', studyHoursVal, 'studyHoursSub', summary.study_hours, 'hrs', 'Log your first session', 'Time studied today', 'studyHoursProgress', studyTarget);
      setMetric('cardCodingHours', codingHoursVal, 'codingHoursSub', summary.coding_hours, 'hrs', 'Log development time', 'Development time');
      setMetric('cardCodingProblems', codingProblemsVal, 'codingProblemsSub', summary.coding_problems, '', 'Solve your first problem', 'Problems solved');
      setMetric('cardCompletedTasks', completedTasksVal, 'completedTasksSub', summary.completed_tasks, '', 'Complete a task today', 'Tasks finished today', 'tasksProgress', 5);
      setMetric('cardCompletedHabits', completedHabitsVal, 'completedHabitsSub', summary.completed_habits, '', 'Check off daily habits', 'Habits checked off', 'habitsProgress', 4);
      setMetric('cardWorkouts', workoutsVal, 'workoutsSub', summary.workouts, '', 'Record a training session', 'Training sessions');
      setMetric('cardSteps', stepsVal, 'stepsSub', summary.steps, 'steps', 'Log steps to hit your goal', 'Pedometer step count', 'stepsProgress', stepsTarget);
      setMetric('cardCalories', caloriesVal, 'caloriesSub', summary.calories_consumed, 'kcal', 'Log meals for nutrition', 'Dietary calories logged', 'caloriesProgress', calorieTarget);

      // Show content, hide loading
      loadingContainer.classList.add('hidden');
      contentContainer.classList.remove('hidden');

      // Asynchronously populate Analytics & Trends preview cards (non-blocking)
      loadAnalyticsPreview();
      loadRecentActivities();
      loadRecentPRs();
      loadRecentAchievements();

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
        studyVal.textContent = formatDuration(data.learning.study_hours * 60);
        if (studySub) studySub.textContent = `${data.learning.sessions} sessions this week`;
      }

      const codingVal = document.getElementById('dashWeekCodingVal');
      const codingSub = document.getElementById('dashWeekCodingSub');
      if (codingVal && data.coding) {
        codingVal.textContent = `${data.coding.problems_solved} probs`;
        if (codingSub) codingSub.textContent = `${formatDuration(data.coding.coding_hours * 60)} across ${data.coding.days_active} days`;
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
      study: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"></path><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"></path></svg>',
      coding: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 18 22 12 16 6"></polyline><polyline points="8 6 2 12 8 18"></polyline></svg>',
      task: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><polyline points="9 11 12 14 22 4"></polyline></svg>',
      habit: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="17 1 21 5 17 9"></polyline><path d="M3 11V9a4 4 0 0 1 4-4h14"></path><polyline points="7 23 3 19 7 15"></polyline><path d="M21 13v2a4 4 0 0 1-4 4H3"></path></svg>',
      workout: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 4v16M18 4v16M2 8h4M2 16h4M18 8h4M18 16h4M6 12h12"></path></svg>',
      meal: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"></path></svg>',
      weight: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"></circle><path d="M12 7v5l3 3"></path></svg>',
      goal: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 14 14"></polyline></svg>',
      system: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"></circle></svg>'
    };
    return icons[type] || '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="4"></circle></svg>';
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
          <div class="empty-state">
            <div class="empty-state-icon" aria-hidden="true">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
            </div>
            <h3 class="empty-state-title">No Recent Activity</h3>
            <p class="empty-state-desc">Track your study, coding, workouts, or meals to see your chronological activity stream here.</p>
          </div>
        `;
        return;
      }

      container.innerHTML = items.map((item) => {
        const iconSvg = getActivityIcon(item.activity_type);
        const timeAgo = formatTimeAgo(item.occurred_at || item.timestamp);
        return `
          <div class="recent-activity-item">
            <div class="recent-activity-main">
              <div class="recent-activity-icon" aria-hidden="true">
                ${iconSvg}
              </div>
              <div class="recent-activity-details">
                <div class="recent-activity-title">${item.title}</div>
                <div class="recent-activity-summary">${item.summary || 'Completed'}</div>
              </div>
            </div>
            <div class="recent-activity-time tabular-mono">
              ${timeAgo}
            </div>
          </div>
        `;
      }).join('');
    } catch (err) {
      console.warn('Could not load recent activities for dashboard:', err);
      container.innerHTML = '<div class="text-secondary text-sm text-center" style="padding: 1.5rem;">Recent activity preview unavailable.</div>';
    }
  }

  // Initial load
  loadDashboardSummary();
});

async function loadRecentPRs() {
  const container = document.getElementById('dashboardRecentPrs');
  if (!container) return;

  try {
    const data = await fitnessService.getPersonalRecords();
    const records = data.records || [];

    if (records.length === 0) {
      container.innerHTML = '<div style="color:var(--text-muted); font-size:0.9rem;">No personal records recorded yet. Log some workouts to start tracking!</div>';
      return;
    }

    // Sort by recent? Wait, the API returns PRs, we can just show the first 3 or 4.
    const topRecords = records.slice(0, 4);

    container.innerHTML = topRecords.map(r => `
      <div class="stat-card" style="padding: 1rem;">
        <div style="font-weight:600; font-size:0.95rem; margin-bottom:0.25rem;">${r.exercise_name || 'Exercise'}</div>
        <div style="font-size:0.75rem; color:var(--text-muted); margin-bottom: 0.5rem;">${r.primary_muscle || 'Muscle Group'}</div>
        <div style="font-weight:700; font-size:1.1rem; color:#818cf8;">${r.highest_weight} kg</div>
        <div style="font-size:0.75rem; color:var(--text-muted);">Est. 1RM: ${r.estimated_1RM} kg</div>
      </div>
    `).join('');

  } catch (err) {
    container.innerHTML = '<div style="color:var(--error-color); font-size:0.9rem;">Failed to load PRs.</div>';
  }
}

async function loadRecentAchievements() {
  const container = document.getElementById('dashboardRecentAchievements');
  if (!container) return;

  try {
    const token = authService.getToken();
    if (!token) return;

    const res = await fetch('/api/achievements/summary', {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    if (!res.ok) return;

    const body = await res.json();
    const summary = body.data;
    if (!summary) return;

    const recent = summary.recentUnlocks || [];
    const topStreak = summary.topStreak;

    if (recent.length === 0 && (!topStreak || topStreak.current === 0)) {
      container.innerHTML = '<div style="color:var(--text-muted); font-size:0.9rem; grid-column:1/-1;">No achievements unlocked yet. Keep tracking your activities to earn milestones!</div>';
      return;
    }

    let cardsHtml = '';
    if (topStreak && topStreak.current > 0) {
      cardsHtml += `
        <div class="stat-card" style="padding: 1rem; border-color: rgba(245, 158, 11, 0.4); background: linear-gradient(135deg, rgba(245, 158, 11, 0.05) 0%, rgba(239, 68, 68, 0.05) 100%);">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.25rem;">
            <span style="font-size:0.75rem; font-weight:700; text-transform:uppercase; color:#fbbf24;">Top Streak</span>
            <span style="font-size:1.1rem;">🔥</span>
          </div>
          <div style="font-weight:700; font-size:1.2rem; color:var(--text-primary); margin-bottom:0.25rem;">${topStreak.current} Days</div>
          <div style="font-size:0.75rem; color:var(--text-muted);">${topStreak.label}</div>
        </div>
      `;
    }

    cardsHtml += recent.slice(0, 3).map(ach => `
      <div class="stat-card" style="padding: 1rem;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.25rem;">
          <span style="font-weight:600; font-size:0.9rem; color:var(--text-primary);">${ach.title}</span>
          <span style="font-size:0.7rem; font-weight:700; text-transform:uppercase; color:#818cf8;">${ach.tier}</span>
        </div>
        <div style="font-size:0.78rem; color:var(--text-muted); margin-bottom:0.4rem;">${ach.description}</div>
        <div style="font-size:0.72rem; color:#34d399; font-weight:600;">✓ Unlocked</div>
      </div>
    `).join('');

    container.innerHTML = cardsHtml;
  } catch (err) {
    container.innerHTML = '<div style="color:var(--text-muted); font-size:0.9rem; grid-column:1/-1;">Achievement summary preview unavailable.</div>';
  }
}
