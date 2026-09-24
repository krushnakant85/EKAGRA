import { authService } from '../services/authService.js';
import { tasksService } from '../services/tasksService.js';
import { habitsService } from '../services/habitsService.js';

document.addEventListener('DOMContentLoaded', () => {
  // 1. Auth Guard
  if (!authService.isAuthenticated()) {
    window.location.href = 'login.html';
    return;
  }

  // Setup user header display & logout
  setupUserHeader();

  // State Management
  const state = {
    taskFilter: 'all', // all, pending, completed, high, overdue
    taskCategory: '',
    habitTab: 'active', // active, archived
    tasks: [],
    habits: [],
    taskSummary: null,
    habitSummary: null,
    editingTaskId: null,
    editingHabitId: null
  };

  // DOM Elements - Top Summary
  const taskTotalVal = document.getElementById('taskTotalVal');
  const taskCompletedVal = document.getElementById('taskCompletedVal');
  const taskPendingVal = document.getElementById('taskPendingVal');
  const overdueVal = document.getElementById('overdueVal');
  const habitsTodayVal = document.getElementById('habitsTodayVal');
  const habitsRateVal = document.getElementById('habitsRateVal');
  const bestStreakVal = document.getElementById('bestStreakVal');
  const totalStreaksVal = document.getElementById('totalStreaksVal');

  // DOM Elements - Today View
  const todayDateBadge = document.getElementById('todayDateBadge');
  const todayTasksList = document.getElementById('todayTasksList');
  const todayHabitsList = document.getElementById('todayHabitsList');

  // DOM Elements - Tasks Section
  const tasksListContainer = document.getElementById('tasksListContainer');
  const taskFilterPills = document.querySelectorAll('.task-filter-pill');
  const taskCategoryFilter = document.getElementById('taskCategoryFilter');
  const openAddTaskModalBtn = document.getElementById('openAddTaskModalBtn');
  const heroAddTaskBtn = document.getElementById('heroAddTaskBtn');

  // DOM Elements - Habits Section
  const habitsGridContainer = document.getElementById('habitsGridContainer');
  const habitTabPills = document.querySelectorAll('.habit-tab-pill');
  const openAddHabitModalBtn = document.getElementById('openAddHabitModalBtn');
  const heroAddHabitBtn = document.getElementById('heroAddHabitBtn');

  // Modals & Forms
  const taskModal = document.getElementById('taskModal');
  const taskModalTitle = document.getElementById('taskModalTitle');
  const taskForm = document.getElementById('taskForm');
  const taskTitleInput = document.getElementById('taskTitleInput');
  const taskDescriptionInput = document.getElementById('taskDescriptionInput');
  const taskCategoryInput = document.getElementById('taskCategoryInput');
  const taskPriorityInput = document.getElementById('taskPriorityInput');
  const taskDueDateInput = document.getElementById('taskDueDateInput');
  const closeTaskModalBtn = document.getElementById('closeTaskModalBtn');
  const cancelTaskBtn = document.getElementById('cancelTaskBtn');

  const habitModal = document.getElementById('habitModal');
  const habitModalTitle = document.getElementById('habitModalTitle');
  const habitForm = document.getElementById('habitForm');
  const habitTitleInput = document.getElementById('habitTitleInput');
  const habitFrequencyInput = document.getElementById('habitFrequencyInput');
  const habitTargetDaysInput = document.getElementById('habitTargetDaysInput');
  const habitIconInput = document.getElementById('habitIconInput');
  const habitColorInput = document.getElementById('habitColorInput');
  const closeHabitModalBtn = document.getElementById('closeHabitModalBtn');
  const cancelHabitBtn = document.getElementById('cancelHabitBtn');

  const toastContainer = document.getElementById('toastContainer');

  // Format today's date badge
  if (todayDateBadge) {
    const today = new Date();
    todayDateBadge.textContent = today.toLocaleDateString(undefined, {
      weekday: 'short',
      month: 'short',
      day: 'numeric'
    });
  }

  // ============================================================
  // USER HEADER SETUP
  // ============================================================
  function setupUserHeader() {
    const logoutBtn = document.getElementById('logoutBtn');
    if (logoutBtn) {
      logoutBtn.addEventListener('click', () => authService.logout());
    }

    const user = authService.getUser();
    if (user) {
      const userDisplayName = document.getElementById('userDisplayName');
      const userAvatarInitials = document.getElementById('userAvatarInitials');

      if (userDisplayName) userDisplayName.textContent = user.full_name || 'Student';
      if (userAvatarInitials && user.full_name) {
        const parts = user.full_name.trim().split(/\s+/);
        const initials = parts.length > 1
          ? (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
          : parts[0].substring(0, 2).toUpperCase();
        userAvatarInitials.textContent = initials;
      }
    }
  }

  // ============================================================
  // TOAST NOTIFICATIONS
  // ============================================================
  function showToast(message, type = 'success') {
    if (!toastContainer) return;
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.innerHTML = `<span>${type === 'success' ? '✓' : '⚠️'}</span> <span>${escapeHtml(message)}</span>`;
    toastContainer.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transition = 'opacity 0.3s ease';
      setTimeout(() => toast.remove(), 300);
    }, 3500);
  }

  // ============================================================
  // DATA FETCHING & RENDERING
  // ============================================================
  async function refreshAll() {
    await Promise.all([
      loadSummaries(),
      loadTasks(),
      loadHabits()
    ]);
    renderTodayAgenda();
  }

  async function loadSummaries() {
    try {
      const [tSummary, hSummary] = await Promise.all([
        tasksService.getSummary(),
        habitsService.getSummary()
      ]);
      state.taskSummary = tSummary;
      state.habitSummary = hSummary;
      renderSummaries();
    } catch (err) {
      console.error('Error fetching summaries:', err);
    }
  }

  function renderSummaries() {
    if (state.taskSummary) {
      const s = state.taskSummary;
      if (taskTotalVal) taskTotalVal.textContent = s.today_total;
      if (taskCompletedVal) taskCompletedVal.textContent = s.today_completed;
      if (taskPendingVal) taskPendingVal.textContent = s.today_pending;
      if (overdueVal) overdueVal.textContent = s.overdue;
    }
    if (state.habitSummary) {
      const h = state.habitSummary;
      if (habitsTodayVal) habitsTodayVal.textContent = `${h.completed_today}/${h.total_today}`;
      if (habitsRateVal) habitsRateVal.textContent = `${h.completion_rate_today}%`;
      if (bestStreakVal) bestStreakVal.textContent = `${h.best_current_streak}d`;
      if (totalStreaksVal) totalStreaksVal.textContent = `${h.total_current_streaks}d`;
    }
  }

  async function loadTasks() {
    try {
      const filters = {};
      if (state.taskFilter === 'pending') filters.status = 'pending';
      else if (state.taskFilter === 'completed') filters.status = 'completed';
      else if (state.taskFilter === 'high') filters.priority = 'high';

      if (state.taskCategory) {
        filters.category = state.taskCategory;
      }

      let tasks = await tasksService.getTasks(filters);

      // Client-side overdue filtering if selected
      if (state.taskFilter === 'overdue') {
        const todayStr = getTodayString();
        tasks = tasks.filter((t) => t.status !== 'completed' && t.status !== 'cancelled' && t.due_date && t.due_date.substring(0, 10) < todayStr);
      }

      state.tasks = tasks;
      renderTasksList();
    } catch (err) {
      console.error('Error fetching tasks:', err);
      showToast('Failed to load tasks', 'error');
    }
  }

  function renderTasksList() {
    if (!tasksListContainer) return;

    if (state.tasks.length === 0) {
      tasksListContainer.innerHTML = `
        <div class="empty-state-box">
          <div class="empty-state-icon">📋</div>
          <div class="empty-state-title">No tasks found</div>
          <p class="empty-state-desc">You have no tasks matching this filter. Add one above to stay organized!</p>
        </div>
      `;
      return;
    }

    const todayStr = getTodayString();

    tasksListContainer.innerHTML = state.tasks.map((task) => {
      const isCompleted = task.status === 'completed';
      const isOverdue = !isCompleted && task.due_date && task.due_date.substring(0, 10) < todayStr;
      const formattedDue = formatDueDate(task.due_date);

      return `
        <div class="task-item-card ${isCompleted ? 'completed' : ''} ${isOverdue ? 'overdue-card' : ''}" data-task-id="${task.id}">
          <div class="task-left-section">
            <button class="task-checkbox-btn" aria-label="${isCompleted ? 'Reopen task' : 'Complete task'}" data-action="toggle-complete" data-task-id="${task.id}">
              ${isCompleted ? '✓' : ''}
            </button>
            <div class="task-details-col">
              <div class="task-title-row">
                <span class="task-title-text">${escapeHtml(task.title)}</span>
                <span class="badge-pill badge-cat-${task.category}">${task.category}</span>
                <span class="badge-pill badge-prio-${task.priority}">${task.priority}</span>
              </div>
              ${task.description ? `<div class="task-description-snippet">${escapeHtml(task.description)}</div>` : ''}
              <div class="task-tags-row">
                ${formattedDue ? `
                  <span class="task-due-tag ${isOverdue ? 'overdue' : ''}">
                    📅 ${formattedDue} ${isOverdue ? '(Overdue)' : ''}
                  </span>
                ` : ''}
              </div>
            </div>
          </div>
          <div class="task-actions-group">
            <button class="icon-action-btn" title="Edit Task" data-action="edit-task" data-task-id="${task.id}">
              ✏️
            </button>
            <button class="icon-action-btn delete-btn" title="Delete Task" data-action="delete-task" data-task-id="${task.id}">
              🗑️
            </button>
          </div>
        </div>
      `;
    }).join('');
  }

  async function loadHabits() {
    try {
      const isArchived = state.habitTab === 'archived';
      const habits = await habitsService.getHabits(isArchived);
      state.habits = habits;
      renderHabitsGrid();
    } catch (err) {
      console.error('Error fetching habits:', err);
      showToast('Failed to load habits', 'error');
    }
  }

  function renderHabitsGrid() {
    if (!habitsGridContainer) return;

    if (state.habits.length === 0) {
      habitsGridContainer.innerHTML = `
        <div class="empty-state-box" style="grid-column: 1 / -1;">
          <div class="empty-state-icon">🌱</div>
          <div class="empty-state-title">No habits found</div>
          <p class="empty-state-desc">${state.habitTab === 'archived' ? 'You have no archived habits.' : 'Start building daily consistency by adding your first habit!'}</p>
        </div>
      `;
      return;
    }

    habitsGridContainer.innerHTML = state.habits.map((habit) => {
      const isArchived = habit.archived || habit.is_archived;
      const isCompletedToday = habit.completed_today;
      const weeklyProgress = habit.weekly_progress || [];

      // Render 7-day matrix
      const matrixHtml = weeklyProgress.map((day) => `
        <div class="matrix-day-column" title="${day.date}">
          <span class="matrix-day-name">${day.day_name}</span>
          <div class="matrix-dot ${day.completed ? 'completed' : ''} ${day.is_today ? 'is-today' : ''}">
            ${day.completed ? '✓' : ''}
          </div>
        </div>
      `).join('');

      return `
        <div class="habit-card ${isArchived ? 'archived-card' : ''}" data-habit-id="${habit.id}">
          <div class="habit-top-row">
            <div class="habit-info-group">
              <div class="habit-icon-pill" style="border-color: ${habit.color || 'var(--accent-primary)'}; color: ${habit.color || 'var(--accent-primary)'}">
                ${getHabitIcon(habit.icon)}
              </div>
              <div>
                <h3 class="habit-title-text">${escapeHtml(habit.title)}</h3>
                <span class="habit-meta-text">${capitalize(habit.frequency)} • Target: ${habit.target_days_per_week}d/wk</span>
              </div>
            </div>
            <div class="task-actions-group">
              <button class="icon-action-btn" title="Edit Habit" data-action="edit-habit" data-habit-id="${habit.id}">
                ✏️
              </button>
              <button class="icon-action-btn" title="${isArchived ? 'Unarchive' : 'Archive'}" data-action="${isArchived ? 'unarchive-habit' : 'archive-habit'}" data-habit-id="${habit.id}">
                ${isArchived ? '📂' : '📦'}
              </button>
              <button class="icon-action-btn delete-btn" title="Delete Habit" data-action="delete-habit" data-habit-id="${habit.id}">
                🗑️
              </button>
            </div>
          </div>

          <div class="habit-stats-bar">
            <div class="stat-metric-unit">
              <span class="stat-metric-label">Streak</span>
              <span class="stat-metric-value">🔥 ${habit.current_streak}d</span>
            </div>
            <div class="stat-metric-unit">
              <span class="stat-metric-label">Best</span>
              <span class="stat-metric-value">🏆 ${habit.longest_streak}d</span>
            </div>
            <div class="stat-metric-unit">
              <span class="stat-metric-label">Rate</span>
              <span class="stat-metric-value">${habit.completion_rate}%</span>
            </div>
          </div>

          <div class="weekly-matrix-wrapper">
            <div class="weekly-matrix-label">
              <span>Last 7 Days</span>
              <span>${habit.completion_count} Total Completed</span>
            </div>
            <div class="weekly-matrix-dots">
              ${matrixHtml}
            </div>
          </div>

          <div class="habit-card-footer">
            <button class="habit-log-toggle-btn ${isCompletedToday ? 'completed' : ''}" data-action="toggle-habit-log" data-habit-id="${habit.id}" data-is-completed="${isCompletedToday}">
              ${isCompletedToday ? '✓ Completed Today (Click to Undo)' : '✓ Complete Today'}
            </button>
          </div>
        </div>
      `;
    }).join('');
  }

  function renderTodayAgenda() {
    const todayStr = getTodayString();

    // Render Today's Pending Tasks
    if (todayTasksList) {
      const todayPendingTasks = state.tasks.filter((t) => {
        return (t.status === 'pending' || t.status === 'todo') && (!t.due_date || t.due_date.substring(0, 10) <= todayStr);
      });

      if (todayPendingTasks.length === 0) {
        todayTasksList.innerHTML = `<p class="text-secondary text-sm" style="padding: 0.5rem 0;">🎉 All caught up for today!</p>`;
      } else {
        todayTasksList.innerHTML = todayPendingTasks.slice(0, 5).map((t) => `
          <div class="agenda-mini-item">
            <div class="agenda-item-left">
              <button class="task-checkbox-btn" style="width: 18px; height: 18px;" data-action="toggle-complete" data-task-id="${t.id}" title="Complete task"></button>
              <span class="agenda-item-text">${escapeHtml(t.title)}</span>
            </div>
            <span class="badge-pill badge-prio-${t.priority}">${t.priority}</span>
          </div>
        `).join('');
      }
    }

    // Render Today's Habits
    if (todayHabitsList) {
      const activeHabits = state.habits.filter((h) => !h.archived && !h.is_archived);

      if (activeHabits.length === 0) {
        todayHabitsList.innerHTML = `<p class="text-secondary text-sm" style="padding: 0.5rem 0;">No active habits yet.</p>`;
      } else {
        todayHabitsList.innerHTML = activeHabits.slice(0, 5).map((h) => `
          <div class="agenda-mini-item">
            <div class="agenda-item-left">
              <span>${getHabitIcon(h.icon)}</span>
              <span class="agenda-item-text">${escapeHtml(h.title)}</span>
            </div>
            <button class="btn btn-sm ${h.completed_today ? 'btn-secondary' : 'btn-primary'}" style="padding: 0.2rem 0.6rem; font-size: 0.75rem;" data-action="toggle-habit-log" data-habit-id="${h.id}" data-is-completed="${h.completed_today}">
              ${h.completed_today ? '✓ Done' : 'Complete'}
            </button>
          </div>
        `).join('');
      }
    }
  }

  // ============================================================
  // EVENT LISTENERS & DELEGATION
  // ============================================================

  // Tasks Filter Tabs
  taskFilterPills.forEach((pill) => {
    pill.addEventListener('click', () => {
      taskFilterPills.forEach((p) => p.classList.remove('active'));
      pill.classList.add('active');
      state.taskFilter = pill.dataset.filter;
      loadTasks();
    });
  });

  // Task Category Filter Dropdown
  if (taskCategoryFilter) {
    taskCategoryFilter.addEventListener('change', (e) => {
      state.taskCategory = e.target.value;
      loadTasks();
    });
  }

  // Habit Tabs (Active vs Archived)
  habitTabPills.forEach((pill) => {
    pill.addEventListener('click', () => {
      habitTabPills.forEach((p) => p.classList.remove('active'));
      pill.classList.add('active');
      state.habitTab = pill.dataset.tab;
      loadHabits();
    });
  });

  // Task Section Delegation (Complete, Reopen, Edit, Delete)
  document.addEventListener('click', async (e) => {
    const target = e.target.closest('[data-action]');
    if (!target) return;

    const action = target.dataset.action;
    const taskId = target.dataset.taskId;
    const habitId = target.dataset.habitId;

    if (action === 'toggle-complete') {
      const task = state.tasks.find((t) => String(t.id) === String(taskId));
      if (!task) return;

      try {
        if (task.status === 'completed') {
          await tasksService.reopenTask(taskId);
          showToast('Task reopened');
        } else {
          await tasksService.completeTask(taskId);
          showToast('Task completed!');
        }
        await Promise.all([loadTasks(), loadSummaries()]);
        renderTodayAgenda();
      } catch (err) {
        console.error('Error toggling task status:', err);
        showToast(err.message || 'Action failed', 'error');
      }
    }

    if (action === 'edit-task') {
      const task = state.tasks.find((t) => String(t.id) === String(taskId));
      if (!task) return;
      openEditTaskModal(task);
    }

    if (action === 'delete-task') {
      if (confirm('Are you sure you want to delete this task?')) {
        try {
          await tasksService.deleteTask(taskId);
          showToast('Task deleted');
          await Promise.all([loadTasks(), loadSummaries()]);
          renderTodayAgenda();
        } catch (err) {
          console.error('Error deleting task:', err);
          showToast('Failed to delete task', 'error');
        }
      }
    }

    if (action === 'toggle-habit-log') {
      const isCompleted = target.dataset.isCompleted === 'true';
      try {
        if (isCompleted) {
          await habitsService.unlogHabit(habitId);
          showToast('Habit marked as incomplete');
        } else {
          await habitsService.logHabit(habitId);
          showToast('Habit completed for today! Keep the streak alive! 🔥');
        }
        await Promise.all([loadHabits(), loadSummaries()]);
        renderTodayAgenda();
      } catch (err) {
        console.error('Error toggling habit log:', err);
        showToast(err.message || 'Action failed', 'error');
      }
    }

    if (action === 'archive-habit') {
      try {
        await habitsService.archiveHabit(habitId);
        showToast('Habit archived');
        await Promise.all([loadHabits(), loadSummaries()]);
        renderTodayAgenda();
      } catch (err) {
        console.error('Error archiving habit:', err);
        showToast('Failed to archive habit', 'error');
      }
    }

    if (action === 'unarchive-habit') {
      try {
        await habitsService.unarchiveHabit(habitId);
        showToast('Habit unarchived');
        await Promise.all([loadHabits(), loadSummaries()]);
        renderTodayAgenda();
      } catch (err) {
        console.error('Error unarchiving habit:', err);
        showToast('Failed to unarchive habit', 'error');
      }
    }

    if (action === 'edit-habit') {
      const habit = state.habits.find((h) => String(h.id) === String(habitId));
      if (!habit) return;
      openEditHabitModal(habit);
    }

    if (action === 'delete-habit') {
      if (confirm('Are you sure you want to permanently delete this habit and all its logs?')) {
        try {
          await habitsService.deleteHabit(habitId);
          showToast('Habit deleted');
          await Promise.all([loadHabits(), loadSummaries()]);
          renderTodayAgenda();
        } catch (err) {
          console.error('Error deleting habit:', err);
          showToast('Failed to delete habit', 'error');
        }
      }
    }
  });

  // ============================================================
  // TASK MODAL & FORM
  // ============================================================
  function openAddTaskModal() {
    state.editingTaskId = null;
    taskModalTitle.textContent = 'Add New Task';
    taskForm.reset();
    taskDueDateInput.value = '';
    taskModal.classList.add('open');
  }

  function openEditTaskModal(task) {
    state.editingTaskId = task.id;
    taskModalTitle.textContent = 'Edit Task';
    taskTitleInput.value = task.title || '';
    taskDescriptionInput.value = task.description || '';
    taskCategoryInput.value = task.category || 'academic';
    taskPriorityInput.value = task.priority || 'medium';

    if (task.due_date) {
      // Format datetime-local if exists
      const d = new Date(task.due_date);
      const iso = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
      taskDueDateInput.value = iso;
    } else {
      taskDueDateInput.value = '';
    }

    taskModal.classList.add('open');
  }

  function closeTaskModal() {
    taskModal.classList.remove('open');
  }

  if (openAddTaskModalBtn) openAddTaskModalBtn.addEventListener('click', openAddTaskModal);
  if (heroAddTaskBtn) heroAddTaskBtn.addEventListener('click', openAddTaskModal);
  if (closeTaskModalBtn) closeTaskModalBtn.addEventListener('click', closeTaskModal);
  if (cancelTaskBtn) cancelTaskBtn.addEventListener('click', closeTaskModal);

  taskForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const title = taskTitleInput.value.trim();
    if (!title) {
      showToast('Please enter a task title', 'error');
      return;
    }

    const payload = {
      title,
      description: taskDescriptionInput.value.trim() || null,
      category: taskCategoryInput.value,
      priority: taskPriorityInput.value,
      due_date: taskDueDateInput.value ? taskDueDateInput.value : null
    };

    try {
      if (state.editingTaskId) {
        await tasksService.updateTask(state.editingTaskId, payload);
        showToast('Task updated successfully');
      } else {
        await tasksService.createTask(payload);
        showToast('Task created successfully');
      }
      closeTaskModal();
      await Promise.all([loadTasks(), loadSummaries()]);
      renderTodayAgenda();
    } catch (err) {
      console.error('Error saving task:', err);
      showToast(err.message || 'Failed to save task', 'error');
    }
  });

  // ============================================================
  // HABIT MODAL & FORM
  // ============================================================
  function openAddHabitModal() {
    state.editingHabitId = null;
    habitModalTitle.textContent = 'Add New Habit';
    habitForm.reset();
    habitFrequencyInput.value = 'daily';
    habitTargetDaysInput.value = '7';
    habitColorInput.value = '#6366f1';
    habitModal.classList.add('open');
  }

  function openEditHabitModal(habit) {
    state.editingHabitId = habit.id;
    habitModalTitle.textContent = 'Edit Habit';
    habitTitleInput.value = habit.title || '';
    habitFrequencyInput.value = habit.frequency || 'daily';
    habitTargetDaysInput.value = habit.target_days_per_week || 7;
    habitIconInput.value = habit.icon || 'check-circle';
    habitColorInput.value = habit.color || '#6366f1';
    habitModal.classList.add('open');
  }

  function closeHabitModal() {
    habitModal.classList.remove('open');
  }

  if (openAddHabitModalBtn) openAddHabitModalBtn.addEventListener('click', openAddHabitModal);
  if (heroAddHabitBtn) heroAddHabitBtn.addEventListener('click', openAddHabitModal);
  if (closeHabitModalBtn) closeHabitModalBtn.addEventListener('click', closeHabitModal);
  if (cancelHabitBtn) cancelHabitBtn.addEventListener('click', closeHabitModal);

  // Auto-adjust target days when frequency changes in habit form
  if (habitFrequencyInput) {
    habitFrequencyInput.addEventListener('change', (e) => {
      if (e.target.value === 'daily') habitTargetDaysInput.value = '7';
      else if (e.target.value === 'weekdays') habitTargetDaysInput.value = '5';
      else if (e.target.value === 'weekly') habitTargetDaysInput.value = '1';
    });
  }

  habitForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const title = habitTitleInput.value.trim();
    if (!title) {
      showToast('Please enter a habit title', 'error');
      return;
    }

    const targetDays = parseInt(habitTargetDaysInput.value, 10);
    if (isNaN(targetDays) || targetDays < 1 || targetDays > 7) {
      showToast('Target days must be between 1 and 7', 'error');
      return;
    }

    const payload = {
      title,
      frequency: habitFrequencyInput.value,
      target_days_per_week: targetDays,
      icon: habitIconInput.value.trim() || 'check-circle',
      color: habitColorInput.value.trim() || '#6366f1'
    };

    try {
      if (state.editingHabitId) {
        await habitsService.updateHabit(state.editingHabitId, payload);
        showToast('Habit updated successfully');
      } else {
        await habitsService.createHabit(payload);
        showToast('Habit created successfully! Start building consistency!');
      }
      closeHabitModal();
      await Promise.all([loadHabits(), loadSummaries()]);
      renderTodayAgenda();
    } catch (err) {
      console.error('Error saving habit:', err);
      showToast(err.message || 'Failed to save habit', 'error');
    }
  });

  // Close modals on overlay background click
  window.addEventListener('click', (e) => {
    if (e.target === taskModal) closeTaskModal();
    if (e.target === habitModal) closeHabitModal();
  });

  // ============================================================
  // UTILITY HELPERS
  // ============================================================
  function escapeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function capitalize(str) {
    if (!str) return '';
    return str.charAt(0).toUpperCase() + str.slice(1);
  }

  function getTodayString() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function formatDueDate(dateStr) {
    if (!dateStr) return null;
    try {
      const d = new Date(dateStr);
      return d.toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return dateStr;
    }
  }

  function getHabitIcon(iconName) {
    switch (iconName) {
      case 'code': return '💻';
      case 'book': return '📚';
      case 'dumbbell': return '🏋️';
      case 'water': return '💧';
      case 'moon': return '🌙';
      case 'heart': return '❤️';
      case 'target': return '🎯';
      case 'pencil': return '✏️';
      case 'coffee': return '☕';
      default: return '✅';
    }
  }

  // Initial Load
  refreshAll();
});
