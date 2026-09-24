import { authService } from '../services/authService.js';
import { goalsService } from '../services/goalsService.js';

document.addEventListener('DOMContentLoaded', () => {
  // 1. Auth Guard
  if (!authService.isAuthenticated()) {
    window.location.href = 'login.html';
    return;
  }

  // Setup user header display & logout
  setupUserHeader();

  // State
  const state = {
    statusFilter: 'all', // all, active, completed, expired, cancelled
    categoryFilter: '',
    goals: [],
    summary: null,
    editingGoalId: null,
    manualProgressGoal: null,
    subjects: [],
    habits: []
  };

  // DOM Elements - Metrics
  const totalActiveVal = document.getElementById('totalActiveVal');
  const totalCompletedVal = document.getElementById('totalCompletedVal');
  const totalExpiredVal = document.getElementById('totalExpiredVal');
  const avgProgressVal = document.getElementById('avgProgressVal');

  // DOM Elements - Filtering & Grid
  const goalsGrid = document.getElementById('goalsGrid');
  const filterTabs = document.querySelectorAll('.filter-tab');
  const categoryFilterSelect = document.getElementById('categoryFilterSelect');
  const openCreateGoalBtn = document.getElementById('openCreateGoalBtn');
  const heroCreateGoalBtn = document.getElementById('heroCreateGoalBtn');
  const viewAnalyticsBtn = document.getElementById('viewAnalyticsBtn');

  // Modals & Forms
  const goalModal = document.getElementById('goalModal');
  const goalModalTitle = document.getElementById('goalModalTitle');
  const goalForm = document.getElementById('goalForm');
  const goalTitleInput = document.getElementById('goalTitleInput');
  const goalCategoryInput = document.getElementById('goalCategoryInput');
  const goalMetricSourceInput = document.getElementById('goalMetricSourceInput');
  const goalTargetValueInput = document.getElementById('goalTargetValueInput');
  const goalInitialValueInput = document.getElementById('goalInitialValueInput');
  const goalUnitInput = document.getElementById('goalUnitInput');
  const goalStartDateInput = document.getElementById('goalStartDateInput');
  const goalEndDateInput = document.getElementById('goalEndDateInput');
  const goalDescInput = document.getElementById('goalDescInput');

  // Dynamic entity containers
  const subjectGroup = document.getElementById('subjectGroup');
  const goalSubjectSelect = document.getElementById('goalSubjectSelect');
  const habitGroup = document.getElementById('habitGroup');
  const goalHabitSelect = document.getElementById('goalHabitSelect');
  const initialValueGroup = document.getElementById('initialValueGroup');

  const closeGoalModalBtn = document.getElementById('closeGoalModalBtn');
  const cancelGoalBtn = document.getElementById('cancelGoalBtn');

  // Manual Progress Modal
  const progressModal = document.getElementById('progressModal');
  const progressModalTitle = document.getElementById('progressModalTitle');
  const progressForm = document.getElementById('progressForm');
  const progressCurrentValueInput = document.getElementById('progressCurrentValueInput');
  const progressUnitLabel = document.getElementById('progressUnitLabel');
  const progressTargetDisplay = document.getElementById('progressTargetDisplay');
  const closeProgressModalBtn = document.getElementById('closeProgressModalBtn');
  const cancelProgressBtn = document.getElementById('cancelProgressBtn');

  // Analytics Modal
  const analyticsModal = document.getElementById('analyticsModal');
  const analyticsPeriodSelect = document.getElementById('analyticsPeriodSelect');
  const analyticsContent = document.getElementById('analyticsContent');
  const closeAnalyticsModalBtn = document.getElementById('closeAnalyticsModalBtn');

  const toastContainer = document.getElementById('toastContainer');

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
    manual_checkpoint: 'units'
  };

  const SOURCE_LABELS = {
    study_hours_total: 'Total Study Time',
    study_hours_subject: 'Subject Study Time',
    dsa_problems_total: 'DSA Problems Solved',
    coding_hours_total: 'Total Coding Hours',
    workout_sessions_count: 'Workout Sessions',
    muscle_sets_count: 'Muscle Sets Completed',
    step_count_total: 'Total Daily Steps',
    habit_completion_count: 'Habit Consistency',
    weight_target: 'Target Weight',
    manual_checkpoint: 'Manual Checkpoint'
  };

  // Helper date functions
  const formatDateForInput = (d) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  function setupUserHeader() {
    const logoutBtn = document.getElementById('logoutBtn');
    if (logoutBtn) {
      logoutBtn.addEventListener('click', () => authService.logout());
    }

    const user = authService.getUser();
    const displayNameEl = document.getElementById('userDisplayName');
    const avatarBadgeEl = document.getElementById('userAvatarInitials');

    if (user && displayNameEl) {
      displayNameEl.textContent = user.full_name || user.email.split('@')[0];
    }
    if (user && avatarBadgeEl) {
      const name = user.full_name || user.email;
      const initials = name
        .split(' ')
        .map((n) => n[0])
        .join('')
        .toUpperCase()
        .slice(0, 2);
      avatarBadgeEl.textContent = initials || 'OS';
    }
  }

  function showToast(message, type = 'success') {
    if (!toastContainer) return;
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = `
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        ${type === 'success' 
          ? '<polyline points="20 6 9 17 4 12"/>' 
          : '<circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>'}
      </svg>
      <span>${escapeHtml(message)}</span>
    `;
    toastContainer.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateX(100%)';
      toast.style.transition = 'all 0.3s ease';
      setTimeout(() => toast.remove(), 300);
    }, 3500);
  }

  function escapeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  // ============================================================
  // LOAD DATA
  // ============================================================
  async function loadAuxiliaryData() {
    try {
      const [subjects, habits] = await Promise.all([
        goalsService.getSubjects(),
        goalsService.getHabits()
      ]);
      state.subjects = subjects || [];
      state.habits = habits || [];

      // Populate subject select
      if (goalSubjectSelect) {
        goalSubjectSelect.innerHTML = '<option value="">Select a Subject...</option>' +
          state.subjects.map(s => `<option value="${s.id}">${escapeHtml(s.name)} (${escapeHtml(s.code || 'No Code')})</option>`).join('');
      }

      // Populate habit select
      if (goalHabitSelect) {
        goalHabitSelect.innerHTML = '<option value="">Select a Habit...</option>' +
          state.habits.map(h => `<option value="${h.id}">${escapeHtml(h.title)} (${escapeHtml(h.frequency)})</option>`).join('');
      }
    } catch (err) {
      console.error('Error loading auxiliary goal data:', err);
    }
  }

  async function loadSummary() {
    try {
      const summary = await goalsService.getSummary();
      state.summary = summary;
      if (totalActiveVal) totalActiveVal.textContent = summary.active_goals || 0;
      if (totalCompletedVal) totalCompletedVal.textContent = summary.completed_goals || 0;
      if (totalExpiredVal) totalExpiredVal.textContent = summary.expired_goals || 0;
      if (avgProgressVal) avgProgressVal.textContent = `${summary.overall_active_progress || summary.average_progress || 0}%`;
    } catch (err) {
      console.error('Error loading goal summary:', err);
    }
  }

  async function loadGoals() {
    try {
      const filters = {};
      if (state.statusFilter !== 'all') {
        filters.status = state.statusFilter;
      }
      if (state.categoryFilter) {
        filters.category = state.categoryFilter;
      }

      const goals = await goalsService.getGoals(filters);
      state.goals = goals;
      renderGoals();
    } catch (err) {
      console.error('Error loading goals:', err);
      showToast(err.message || 'Failed to load goals', 'error');
    }
  }

  // ============================================================
  // RENDER GOALS
  // ============================================================
  function renderGoals() {
    if (!goalsGrid) return;

    if (!state.goals || state.goals.length === 0) {
      goalsGrid.innerHTML = `
        <div class="goals-empty-state">
          <div class="empty-icon">🎯</div>
          <h3 class="empty-title">No Goals Found</h3>
          <p class="empty-subtitle">Set clear, measurable targets connected to your daily study, coding, fitness, and habits.</p>
          <button id="emptyAddGoalBtn" class="btn btn-primary">
            <span>+ Create Your First Goal</span>
          </button>
        </div>
      `;
      const emptyBtn = document.getElementById('emptyAddGoalBtn');
      if (emptyBtn) emptyBtn.addEventListener('click', openCreateGoalModal);
      return;
    }

    goalsGrid.innerHTML = state.goals.map((g) => {
      const prog = g.progress || {};
      const percentage = prog.percentage || 0;
      const isCompleted = g.status === 'completed' || prog.completed;
      const isExpired = prog.expired;
      const isDueSoon = prog.due_soon;
      const displayStatus = prog.display_status || g.status;
      const isManual = g.tracking_type === 'manual' || g.metric_source === 'manual_checkpoint';

      let statusBadgeClass = 'active';
      let statusBadgeText = 'Active';
      if (displayStatus === 'completed') {
        statusBadgeClass = 'completed';
        statusBadgeText = 'Completed';
      } else if (displayStatus === 'expired') {
        statusBadgeClass = 'expired';
        statusBadgeText = 'Overdue';
      } else if (displayStatus === 'cancelled') {
        statusBadgeClass = 'cancelled';
        statusBadgeText = 'Cancelled';
      }

      let daysPillHtml = '';
      if (displayStatus === 'active') {
        if (isDueSoon) {
          daysPillHtml = `<span class="days-left-pill due-soon">⚠️ Due in ${prog.days_remaining}d</span>`;
        } else {
          daysPillHtml = `<span class="days-left-pill">${prog.days_remaining} days left</span>`;
        }
      } else if (displayStatus === 'expired') {
        daysPillHtml = `<span class="days-left-pill expired">Overdue</span>`;
      }

      const sourceLabel = SOURCE_LABELS[g.metric_source] || g.metric_source;

      return `
        <div class="goal-card status-${displayStatus}" data-id="${g.id}">
          <div>
            <div class="card-header-row">
              <div class="badge-group">
                <span class="category-tag ${g.category}">${escapeHtml(g.category)}</span>
                <span class="status-tag ${statusBadgeClass}">${statusBadgeText}</span>
              </div>
              <span class="source-tag">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/>
                </svg>
                ${escapeHtml(sourceLabel)}
              </span>
            </div>

            <h3 class="goal-title">${escapeHtml(g.title)}</h3>
            ${g.description ? `<p class="goal-desc">${escapeHtml(g.description)}</p>` : '<div style="margin-bottom:1rem;"></div>'}

            <div class="goal-progress-section">
              <div class="progress-header">
                <div class="progress-values">
                  <span>${prog.current_value !== undefined ? prog.current_value : g.cached_current_value}</span>
                  <span class="unit">/ ${g.target_value} ${escapeHtml(g.unit)}</span>
                </div>
                <div class="progress-percentage ${isCompleted ? 'completed' : ''}">${percentage}%</div>
              </div>

              <div class="progress-bar-track">
                <div class="progress-bar-fill ${isCompleted ? 'completed' : ''}" style="width: ${percentage}%;"></div>
              </div>

              <div class="progress-footer">
                <span>Remaining: ${prog.remaining !== undefined ? prog.remaining : (g.target_value - (g.cached_current_value || 0))} ${escapeHtml(g.unit)}</span>
                ${daysPillHtml}
              </div>
            </div>
          </div>

          <div class="card-actions-row">
            <div class="action-btn-group">
              ${isManual && displayStatus === 'active' ? `
                <button class="btn btn-secondary btn-sm update-progress-btn" data-id="${g.id}" title="Update Checkpoint Value">
                  <span>✏️ Progress</span>
                </button>
              ` : ''}

              ${displayStatus === 'active' ? `
                <button class="icon-btn success complete-goal-btn" data-id="${g.id}" title="Mark as Completed">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
                    <polyline points="20 6 9 17 4 12"/>
                  </svg>
                </button>
                <button class="icon-btn danger cancel-goal-btn" data-id="${g.id}" title="Cancel Goal">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
                    <circle cx="12" cy="12" r="10"/>
                    <line x1="15" y1="9" x2="9" y2="15"/>
                  </svg>
                </button>
              ` : `
                <button class="btn btn-secondary btn-sm reopen-goal-btn" data-id="${g.id}" title="Reopen Goal">
                  <span>↺ Reopen</span>
                </button>
              `}
            </div>

            <div class="action-btn-group">
              <button class="icon-btn edit-goal-btn" data-id="${g.id}" title="Edit Goal Details">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M12 20h9"/>
                  <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/>
                </svg>
              </button>
              <button class="icon-btn danger delete-goal-btn" data-id="${g.id}" title="Delete Goal">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <polyline points="3 6 5 6 21 6"/>
                  <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
                </svg>
              </button>
            </div>
          </div>
        </div>
      `;
    }).join('');

    attachGoalCardEvents();
  }

  function attachGoalCardEvents() {
    // Complete Goal
    document.querySelectorAll('.complete-goal-btn').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        const id = e.currentTarget.dataset.id;
        try {
          await goalsService.completeGoal(id);
          showToast('Goal marked as completed! 🎉');
          await loadSummary();
          await loadGoals();
        } catch (err) {
          showToast(err.message || 'Failed to complete goal', 'error');
        }
      });
    });

    // Cancel Goal
    document.querySelectorAll('.cancel-goal-btn').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        const id = e.currentTarget.dataset.id;
        if (!confirm('Are you sure you want to cancel this goal?')) return;
        try {
          await goalsService.cancelGoal(id);
          showToast('Goal cancelled');
          await loadSummary();
          await loadGoals();
        } catch (err) {
          showToast(err.message || 'Failed to cancel goal', 'error');
        }
      });
    });

    // Reopen Goal
    document.querySelectorAll('.reopen-goal-btn').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        const id = e.currentTarget.dataset.id;
        try {
          await goalsService.reopenGoal(id);
          showToast('Goal reopened to active');
          await loadSummary();
          await loadGoals();
        } catch (err) {
          showToast(err.message || 'Failed to reopen goal', 'error');
        }
      });
    });

    // Update Manual Progress
    document.querySelectorAll('.update-progress-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const id = e.currentTarget.dataset.id;
        const goal = state.goals.find((g) => String(g.id) === String(id));
        if (goal) openProgressModal(goal);
      });
    });

    // Edit Goal
    document.querySelectorAll('.edit-goal-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const id = e.currentTarget.dataset.id;
        const goal = state.goals.find((g) => String(g.id) === String(id));
        if (goal) openEditGoalModal(goal);
      });
    });

    // Delete Goal
    document.querySelectorAll('.delete-goal-btn').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        const id = e.currentTarget.dataset.id;
        if (!confirm('Are you sure you want to delete this goal permanently?')) return;
        try {
          await goalsService.deleteGoal(id);
          showToast('Goal deleted successfully');
          await loadSummary();
          await loadGoals();
        } catch (err) {
          showToast(err.message || 'Failed to delete goal', 'error');
        }
      });
    });
  }

  // ============================================================
  // MODAL LOGIC: CREATE / EDIT GOAL
  // ============================================================
  function updateDynamicSourceFields() {
    const source = goalMetricSourceInput.value;
    
    // Auto-fill sensible default unit
    if (!state.editingGoalId) {
      goalUnitInput.value = DEFAULT_UNITS[source] || 'units';
    }

    // Toggle Subject selector
    if (source === 'study_hours_subject') {
      subjectGroup.style.display = 'block';
    } else {
      subjectGroup.style.display = 'none';
    }

    // Toggle Habit selector
    if (source === 'habit_completion_count') {
      habitGroup.style.display = 'block';
    } else {
      habitGroup.style.display = 'none';
    }

    // Toggle Initial Value input (for weight goals or manual checkpoint)
    if (source === 'weight_target' || source === 'manual_checkpoint') {
      initialValueGroup.style.display = 'block';
    } else {
      initialValueGroup.style.display = 'none';
    }
  }

  goalMetricSourceInput.addEventListener('change', updateDynamicSourceFields);

  function openCreateGoalModal() {
    state.editingGoalId = null;
    goalModalTitle.textContent = 'Create New Goal';
    goalForm.reset();

    const today = new Date();
    const nextMonth = new Date();
    nextMonth.setDate(nextMonth.getDate() + 30);

    goalStartDateInput.value = formatDateForInput(today);
    goalEndDateInput.value = formatDateForInput(nextMonth);
    goalCategoryInput.value = 'academic';
    goalMetricSourceInput.value = 'study_hours_total';
    updateDynamicSourceFields();

    goalModal.classList.add('active');
  }

  function openEditGoalModal(goal) {
    state.editingGoalId = goal.id;
    goalModalTitle.textContent = 'Edit Goal Details';

    goalTitleInput.value = goal.title;
    goalCategoryInput.value = goal.category;
    goalMetricSourceInput.value = goal.metric_source;
    goalMetricSourceInput.disabled = true; // Prevent changing metric source on existing goal
    goalTargetValueInput.value = goal.target_value;
    goalInitialValueInput.value = goal.initial_value || 0;
    goalUnitInput.value = goal.unit;
    goalStartDateInput.value = goal.start_date;
    goalEndDateInput.value = goal.end_date;
    goalDescInput.value = goal.description || '';

    updateDynamicSourceFields();

    if (goal.metric_source === 'study_hours_subject' && goalSubjectSelect) {
      goalSubjectSelect.value = goal.filter_entity_id || '';
    } else if (goal.metric_source === 'habit_completion_count' && goalHabitSelect) {
      goalHabitSelect.value = goal.filter_entity_id || '';
    }

    goalModal.classList.add('active');
  }

  function closeGoalModal() {
    goalModal.classList.remove('active');
    goalMetricSourceInput.disabled = false;
    state.editingGoalId = null;
  }

  if (openCreateGoalBtn) openCreateGoalBtn.addEventListener('click', openCreateGoalModal);
  if (heroCreateGoalBtn) heroCreateGoalBtn.addEventListener('click', openCreateGoalModal);
  if (closeGoalModalBtn) closeGoalModalBtn.addEventListener('click', closeGoalModal);
  if (cancelGoalBtn) cancelGoalBtn.addEventListener('click', closeGoalModal);

  // Submit Goal Form
  goalForm.addEventListener('submit', async (e) => {
    e.preventDefault();

    const title = goalTitleInput.value.trim();
    if (!title) {
      showToast('Please enter a goal title', 'error');
      return;
    }

    const targetVal = Number(goalTargetValueInput.value);
    if (isNaN(targetVal) || targetVal <= 0) {
      showToast('Please enter a target value greater than 0', 'error');
      return;
    }

    const payload = {
      title,
      category: goalCategoryInput.value,
      metric_source: goalMetricSourceInput.value,
      target_value: targetVal,
      unit: goalUnitInput.value.trim() || DEFAULT_UNITS[goalMetricSourceInput.value] || 'units',
      start_date: goalStartDateInput.value,
      end_date: goalEndDateInput.value,
      description: goalDescInput.value.trim() || null
    };

    if (goalMetricSourceInput.value === 'study_hours_subject') {
      const subjectId = goalSubjectSelect.value;
      if (!subjectId) {
        showToast('Please select a subject for this goal', 'error');
        return;
      }
      payload.subject_id = Number(subjectId);
    } else if (goalMetricSourceInput.value === 'habit_completion_count') {
      const habitId = goalHabitSelect.value;
      if (!habitId) {
        showToast('Please select a habit for this goal', 'error');
        return;
      }
      payload.habit_id = Number(habitId);
    }

    if (goalInitialValueInput.value !== '') {
      payload.initial_value = Number(goalInitialValueInput.value);
    }

    try {
      if (state.editingGoalId) {
        await goalsService.updateGoal(state.editingGoalId, payload);
        showToast('Goal updated successfully');
      } else {
        await goalsService.createGoal(payload);
        showToast('Goal created successfully! 🎯');
      }

      closeGoalModal();
      await loadSummary();
      await loadGoals();
    } catch (err) {
      showToast(err.message || 'Failed to save goal', 'error');
    }
  });

  // ============================================================
  // MODAL LOGIC: MANUAL PROGRESS UPDATE
  // ============================================================
  function openProgressModal(goal) {
    state.manualProgressGoal = goal;
    progressModalTitle.textContent = `Update Progress: ${goal.title}`;
    progressTargetDisplay.textContent = `${goal.target_value} ${goal.unit}`;
    progressUnitLabel.textContent = goal.unit;
    progressCurrentValueInput.value = goal.progress?.current_value || goal.cached_current_value || 0;
    progressModal.classList.add('active');
  }

  function closeProgressModal() {
    progressModal.classList.remove('active');
    state.manualProgressGoal = null;
  }

  if (closeProgressModalBtn) closeProgressModalBtn.addEventListener('click', closeProgressModal);
  if (cancelProgressBtn) cancelProgressBtn.addEventListener('click', closeProgressModal);

  progressForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!state.manualProgressGoal) return;

    const val = Number(progressCurrentValueInput.value);
    if (isNaN(val) || val < 0) {
      showToast('Please enter a valid non-negative number', 'error');
      return;
    }

    try {
      await goalsService.updateManualProgress(state.manualProgressGoal.id, val);
      showToast('Progress updated successfully');
      closeProgressModal();
      await loadSummary();
      await loadGoals();
    } catch (err) {
      showToast(err.message || 'Failed to update progress', 'error');
    }
  });

  // ============================================================
  // MODAL LOGIC: ANALYTICS
  // ============================================================
  async function openAnalyticsModal() {
    analyticsModal.classList.add('active');
    await loadAnalytics();
  }

  async function loadAnalytics() {
    if (!analyticsContent) return;
    analyticsContent.innerHTML = '<div style="text-align:center; padding:2rem; color:var(--text-muted);">Loading factual analytics...</div>';
    
    try {
      const period = analyticsPeriodSelect ? analyticsPeriodSelect.value : '30d';
      const data = await goalsService.getAnalytics(period);
      
      const sb = data.statusBreakdown || {};
      const cb = data.categoryBreakdown || {};

      analyticsContent.innerHTML = `
        <div style="margin-bottom:1.5rem;">
          <h4 class="analytics-section-title">Status Breakdown</h4>
          <div class="analytics-stat-row"><span>Active Goals</span><span>${sb.active || 0}</span></div>
          <div class="analytics-stat-row"><span>Completed Goals</span><span style="color:#34d399;">${sb.completed || 0}</span></div>
          <div class="analytics-stat-row"><span>Overdue / Expired</span><span style="color:#f87171;">${sb.expired || 0}</span></div>
          <div class="analytics-stat-row"><span>Cancelled Goals</span><span style="color:#94a3b8;">${sb.cancelled || 0}</span></div>
        </div>

        <div style="margin-bottom:1.5rem;">
          <h4 class="analytics-section-title">Overall Performance</h4>
          <div class="analytics-stat-row"><span>Completion Rate</span><span>${data.completionRate || 0}%</span></div>
          <div class="analytics-stat-row"><span>Average Active Progress</span><span>${data.averageProgress || 0}%</span></div>
        </div>

        <div>
          <h4 class="analytics-section-title">Goals by Category</h4>
          <div class="analytics-stat-row"><span>Academic</span><span>${cb.academic || 0}</span></div>
          <div class="analytics-stat-row"><span>Coding</span><span>${cb.coding || 0}</span></div>
          <div class="analytics-stat-row"><span>Fitness</span><span>${cb.fitness || 0}</span></div>
          <div class="analytics-stat-row"><span>Nutrition</span><span>${cb.nutrition || 0}</span></div>
          <div class="analytics-stat-row"><span>Habit</span><span>${cb.habit || 0}</span></div>
          <div class="analytics-stat-row"><span>General</span><span>${cb.general || 0}</span></div>
        </div>
      `;
    } catch (err) {
      analyticsContent.innerHTML = `<div style="color:#ef4444; padding:1rem;">Failed to load analytics: ${escapeHtml(err.message)}</div>`;
    }
  }

  if (viewAnalyticsBtn) viewAnalyticsBtn.addEventListener('click', openAnalyticsModal);
  if (closeAnalyticsModalBtn) closeAnalyticsModalBtn.addEventListener('click', () => analyticsModal.classList.remove('active'));
  if (analyticsPeriodSelect) analyticsPeriodSelect.addEventListener('change', loadAnalytics);

  // ============================================================
  // FILTERS HANDLING
  // ============================================================
  filterTabs.forEach((tab) => {
    tab.addEventListener('click', (e) => {
      filterTabs.forEach((t) => t.classList.remove('active'));
      e.currentTarget.classList.add('active');
      state.statusFilter = e.currentTarget.dataset.status;
      loadGoals();
    });
  });

  if (categoryFilterSelect) {
    categoryFilterSelect.addEventListener('change', (e) => {
      state.categoryFilter = e.target.value;
      loadGoals();
    });
  }

  // Close modals on escape key or clicking backdrop
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeGoalModal();
      closeProgressModal();
      if (analyticsModal) analyticsModal.classList.remove('active');
    }
  });

  [goalModal, progressModal, analyticsModal].forEach((m) => {
    if (m) {
      m.addEventListener('click', (e) => {
        if (e.target === m) {
          m.classList.remove('active');
          if (m === goalModal) state.editingGoalId = null;
          if (m === progressModal) state.manualProgressGoal = null;
        }
      });
    }
  });

  // Initial Boot
  loadAuxiliaryData();
  loadSummary();
  loadGoals();
});
