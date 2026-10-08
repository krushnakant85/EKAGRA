/**
 * Student Life OS - Smart Daily Planner & Execution System View
 * Handles date navigation, deterministic priorities, next best action,
 * activity breakdown, completion toggles, and recommendations.
 */

import { initNavbar } from '../components/navbar.js';
import { API_BASE_URL } from '../core/config.js';
import { authService } from '../services/authService.js';

document.addEventListener('DOMContentLoaded', () => {
  initNavbar();

  // Helper: Format Date to YYYY-MM-DD
  function toDateString(d) {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  const todayStr = toDateString(new Date());

  const state = {
    date: todayStr,
    data: null,
    loading: false
  };

  const els = {
    prevDayBtn: document.getElementById('prevDayBtn'),
    todayBtn: document.getElementById('todayBtn'),
    nextDayBtn: document.getElementById('nextDayBtn'),
    datePickerInput: document.getElementById('datePickerInput'),
    refreshBtn: document.getElementById('refreshBtn'),
    formattedDateDisplay: document.getElementById('formattedDateDisplay'),
    isTodayBadge: document.getElementById('isTodayBadge'),
    plannerStreakBadge: document.getElementById('plannerStreakBadge'),
    loading: document.getElementById('planner-loading'),
    error: document.getElementById('planner-error'),
    errorMsg: document.getElementById('planner-error-msg'),
    retryBtn: document.getElementById('retry-btn'),
    content: document.getElementById('planner-content'),
    empty: document.getElementById('planner-empty'),
    // Progress
    progressBarFill: document.getElementById('progress-bar-fill'),
    progressPercentageLabel: document.getElementById('progress-percentage-label'),
    progressDetailLabel: document.getElementById('progress-detail-label'),
    progressStatusBadge: document.getElementById('progress-status-badge'),
    statTotalItems: document.getElementById('stat-total-items'),
    statCompletedItems: document.getElementById('stat-completed-items'),
    statRemainingItems: document.getElementById('stat-remaining-items'),
    statOverdueItems: document.getElementById('stat-overdue-items'),
    // Next Action
    nextActionCard: document.getElementById('next-action-card'),
    nextActionTitle: document.getElementById('next-action-title'),
    nextActionReason: document.getElementById('next-action-reason'),
    nextActionPriority: document.getElementById('next-action-priority'),
    nextActionType: document.getElementById('next-action-type'),
    nextActionBtn: document.getElementById('next-action-btn'),
    nextActionBtnText: document.getElementById('next-action-btn-text'),
    // Recommendations
    plannerInsightsStrip: document.getElementById('planner-insights-strip'),
    recommendationsList: document.getElementById('recommendations-list'),
    // Priority Buckets
    countHigh: document.getElementById('count-high'),
    countMedium: document.getElementById('count-medium'),
    countLow: document.getElementById('count-low'),
    highPriorityList: document.getElementById('high-priority-list'),
    mediumPriorityList: document.getElementById('medium-priority-list'),
    lowPriorityList: document.getElementById('low-priority-list'),
    // Breakdown Counters & Lists
    breakdownTasksCount: document.getElementById('breakdown-tasks-count'),
    breakdownTasksList: document.getElementById('breakdown-tasks-list'),
    breakdownHabitsCount: document.getElementById('breakdown-habits-count'),
    breakdownHabitsList: document.getElementById('breakdown-habits-list'),
    breakdownRemindersCount: document.getElementById('breakdown-reminders-count'),
    breakdownRemindersList: document.getElementById('breakdown-reminders-list'),
    breakdownCalendarCount: document.getElementById('breakdown-calendar-count'),
    breakdownCalendarList: document.getElementById('breakdown-calendar-list'),
    breakdownLearningCount: document.getElementById('breakdown-learning-count'),
    breakdownLearningList: document.getElementById('breakdown-learning-list'),
    breakdownCodingCount: document.getElementById('breakdown-coding-count'),
    breakdownCodingList: document.getElementById('breakdown-coding-list'),
    breakdownFitnessCount: document.getElementById('breakdown-fitness-count'),
    breakdownWorkoutsList: document.getElementById('breakdown-workouts-list'),
    breakdownGoalsCount: document.getElementById('breakdown-goals-count'),
    breakdownGoalsList: document.getElementById('breakdown-goals-list'),
    // Completed Drawer
    completedToggleBtn: document.getElementById('completed-toggle-btn'),
    completedItemsWrapper: document.getElementById('completed-items-wrapper'),
    completedCountBadge: document.getElementById('completed-count-badge'),
    completedItemsList: document.getElementById('completed-items-list')
  };

  function setViewState(viewState, message = '') {
    els.loading.classList.add('hidden');
    els.error.classList.add('hidden');
    els.content.classList.add('hidden');

    if (viewState === 'loading') {
      els.loading.classList.remove('hidden');
    } else if (viewState === 'error') {
      if (els.errorMsg && message) els.errorMsg.textContent = message;
      els.error.classList.remove('hidden');
    } else if (viewState === 'content') {
      els.content.classList.remove('hidden');
    }
  }

  function changeDay(offsetDays) {
    const [y, m, d] = state.date.split('-').map(Number);
    const currentDate = new Date(y, m - 1, d);
    currentDate.setDate(currentDate.getDate() + offsetDays);
    state.date = toDateString(currentDate);
    fetchPlan();
  }

  function bindEvents() {
    if (els.prevDayBtn) {
      els.prevDayBtn.addEventListener('click', () => changeDay(-1));
    }

    if (els.todayBtn) {
      els.todayBtn.addEventListener('click', () => {
        state.date = todayStr;
        fetchPlan();
      });
    }

    if (els.nextDayBtn) {
      els.nextDayBtn.addEventListener('click', () => changeDay(1));
    }

    if (els.datePickerInput) {
      els.datePickerInput.value = state.date;
      els.datePickerInput.addEventListener('change', (e) => {
        if (e.target.value) {
          state.date = e.target.value;
          fetchPlan();
        }
      });
    }

    if (els.refreshBtn) {
      els.refreshBtn.addEventListener('click', () => fetchPlan());
    }

    if (els.retryBtn) {
      els.retryBtn.addEventListener('click', () => fetchPlan());
    }

    if (els.completedToggleBtn && els.completedItemsWrapper) {
      els.completedToggleBtn.addEventListener('click', () => {
        const isHidden = els.completedItemsWrapper.classList.contains('hidden');
        if (isHidden) {
          els.completedItemsWrapper.classList.remove('hidden');
          els.completedToggleBtn.setAttribute('aria-expanded', 'true');
          const toggleText = els.completedToggleBtn.querySelector('.toggle-text');
          if (toggleText) toggleText.textContent = 'Hide';
        } else {
          els.completedItemsWrapper.classList.add('hidden');
          els.completedToggleBtn.setAttribute('aria-expanded', 'false');
          const toggleText = els.completedToggleBtn.querySelector('.toggle-text');
          if (toggleText) toggleText.textContent = 'Show';
        }
      });
    }
  }

  async function fetchPlan() {
    setViewState('loading');

    try {
      const token = authService.getToken();
      if (!token) {
        authService.logout();
        return;
      }

      const url = `${API_BASE_URL}/planner?date=${encodeURIComponent(state.date)}`;
      const res = await fetch(url, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      if (res.status === 401) {
        authService.logout();
        return;
      }

      const body = await res.json();
      if (!res.ok || !body.success) {
        throw new Error(body.error?.message || 'Failed to retrieve daily plan');
      }

      state.data = body.data;
      renderPlan(body.data);
      setViewState('content');
    } catch (err) {
      setViewState('error', err.message);
    }
  }

  function renderPlan(plan) {
    renderDateHeader(plan);
    renderProgress(plan.progress);
    renderNextAction(plan.nextBestAction);
    renderRecommendations(plan.recommendations);
    renderPriorityBuckets(plan.priorityBuckets);
    renderBreakdown(plan.breakdown);
    renderCompletedItems(plan.completedItems);
    renderStreakBadge();

    const hasAnyItems = (plan.progress && plan.progress.total > 0) ||
      (plan.completedItems && plan.completedItems.length > 0);

    if (!hasAnyItems) {
      if (els.empty) els.empty.classList.remove('hidden');
      const bucketsSection = document.getElementById('priority-buckets-section');
      if (bucketsSection) bucketsSection.classList.add('hidden');
    } else {
      if (els.empty) els.empty.classList.add('hidden');
      const bucketsSection = document.getElementById('priority-buckets-section');
      if (bucketsSection) bucketsSection.classList.remove('hidden');
    }
  }

  async function renderStreakBadge() {
    if (!els.plannerStreakBadge) return;
    try {
      const token = authService.getToken();
      if (!token) return;
      const res = await fetch(`${API_BASE_URL}/achievements/summary`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (!res.ok) return;
      const body = await res.json();
      const topStreak = body.data?.topStreak;
      if (topStreak && topStreak.current > 0) {
        els.plannerStreakBadge.textContent = `🔥 ${topStreak.current}-day ${topStreak.type} streak`;
        els.plannerStreakBadge.classList.remove('hidden');
      } else {
        els.plannerStreakBadge.classList.add('hidden');
      }
    } catch {
      // Non-blocking
    }
  }

  function renderDateHeader(plan) {
    if (els.formattedDateDisplay) {
      els.formattedDateDisplay.textContent = plan.formattedDate || plan.date;
    }
    if (els.datePickerInput) {
      els.datePickerInput.value = plan.date;
    }
    if (els.isTodayBadge) {
      if (plan.isToday) {
        els.isTodayBadge.classList.remove('hidden');
      } else {
        els.isTodayBadge.classList.add('hidden');
      }
    }
    if (els.todayBtn) {
      if (plan.isToday) {
        els.todayBtn.classList.add('is-today');
      } else {
        els.todayBtn.classList.remove('is-today');
      }
    }
  }

  function renderProgress(progress) {
    if (!progress) return;

    if (els.statTotalItems) els.statTotalItems.textContent = progress.total ?? 0;
    if (els.statCompletedItems) els.statCompletedItems.textContent = progress.completed ?? 0;
    if (els.statRemainingItems) els.statRemainingItems.textContent = progress.remaining ?? 0;
    if (els.statOverdueItems) els.statOverdueItems.textContent = progress.overdue ?? 0;

    const pct = progress.completionPercentage !== null && progress.completionPercentage !== undefined
      ? progress.completionPercentage
      : 0;

    if (els.progressBarFill) {
      els.progressBarFill.style.width = `${pct}%`;
    }

    if (els.progressPercentageLabel) {
      els.progressPercentageLabel.textContent = `${pct}%`;
    }

    if (els.progressDetailLabel) {
      els.progressDetailLabel.textContent = `${progress.completed || 0} of ${progress.total || 0} completed`;
    }

    if (els.progressStatusBadge) {
      const badgeText = progress.statusBadge || 'Not Started';
      els.progressStatusBadge.textContent = badgeText;
      els.progressStatusBadge.className = 'progress-status-badge';

      if (badgeText === 'Completed' || badgeText === 'Day Completed') {
        els.progressStatusBadge.classList.add('badge-success');
      } else if (badgeText === 'Needs Attention') {
        els.progressStatusBadge.classList.add('badge-warning');
      } else if (badgeText === 'In Progress' || badgeText === 'On Track') {
        els.progressStatusBadge.classList.add('badge-progress');
      } else {
        els.progressStatusBadge.classList.add('badge-neutral');
      }
    }
  }

  function renderNextAction(action) {
    if (!els.nextActionCard) return;

    if (!action) {
      els.nextActionCard.classList.add('hidden');
      return;
    }

    els.nextActionCard.classList.remove('hidden');

    if (els.nextActionTitle) {
      els.nextActionTitle.textContent = action.title || 'Next Scheduled Activity';
    }

    if (els.nextActionReason) {
      els.nextActionReason.textContent = action.reason || 'Highest priority item scheduled for today.';
    }

    if (els.nextActionPriority) {
      const prio = (action.priority || 'medium').toLowerCase();
      els.nextActionPriority.textContent = prio.toUpperCase();
      els.nextActionPriority.className = `priority-pill priority-${prio}`;
    }

    if (els.nextActionType) {
      els.nextActionType.textContent = (action.type || 'Task').toUpperCase();
    }

    if (els.nextActionBtn && els.nextActionBtnText) {
      els.nextActionBtnText.textContent = action.actionLabel || 'Execute Now';
      els.nextActionBtn.onclick = () => {
        handleActionClick(action);
      };
    }
  }

  function renderRecommendations(recommendations) {
    if (!els.plannerInsightsStrip || !els.recommendationsList) return;

    if (!recommendations || recommendations.length === 0) {
      els.plannerInsightsStrip.classList.add('hidden');
      return;
    }

    els.plannerInsightsStrip.classList.remove('hidden');
    els.recommendationsList.innerHTML = recommendations.map(rec => {
      const msg = typeof rec === 'string' ? rec : (rec.text || rec.title || JSON.stringify(rec));
      return `
        <div class="planner-rec-item">
          <span class="rec-item-bullet">&bull;</span>
          <span>${escapeHtml(msg)}</span>
        </div>
      `;
    }).join('');
  }

  function renderPriorityBuckets(buckets) {
    if (!buckets) return;

    const high = buckets.high || [];
    const medium = buckets.medium || [];
    const low = buckets.low || [];

    if (els.countHigh) els.countHigh.textContent = high.length;
    if (els.countMedium) els.countMedium.textContent = medium.length;
    if (els.countLow) els.countLow.textContent = low.length;

    renderBucketList(els.highPriorityList, high, 'No high priority items pending.');
    renderBucketList(els.mediumPriorityList, medium, 'No medium priority items pending.');
    renderBucketList(els.lowPriorityList, low, 'No low priority items pending.');
  }

  function renderBucketList(container, items, emptyMessage) {
    if (!container) return;

    if (!items || items.length === 0) {
      container.innerHTML = `<div class="empty-bucket-hint">${escapeHtml(emptyMessage)}</div>`;
      return;
    }

    container.innerHTML = items.map(item => createItemCardHtml(item)).join('');
    attachItemListeners(container);
  }

  function createItemCardHtml(item) {
    const isCompleted = item.completed || item.status === 'completed';
    const isOverdue = item.isOverdue;
    const itemType = item.type || 'item';
    const canToggle = itemType === 'task' || itemType === 'habit';

    return `
      <div class="planner-item-card ${isCompleted ? 'is-completed' : ''}" data-id="${item.id}" data-type="${itemType}">
        <div class="planner-item-left">
          ${canToggle ? `
            <button type="button" class="planner-check-btn ${isCompleted ? 'checked' : ''}" aria-label="Toggle completion">
              ${isCompleted ? '✓' : ''}
            </button>
          ` : `
            <span class="item-type-badge">${escapeHtml(itemType)}</span>
          `}
          <div class="planner-item-content">
            <h4 class="planner-item-title" title="${escapeHtml(item.title)}">${escapeHtml(item.title)}</h4>
            <div class="planner-item-meta">
              ${item.time ? `<span class="item-time-badge">⏰ ${escapeHtml(item.time)}</span>` : ''}
              ${item.streak ? `<span>🔥 Streak: ${item.streak}</span>` : ''}
              ${item.category ? `<span>📁 ${escapeHtml(item.category)}</span>` : ''}
              ${isOverdue ? `<span class="overdue-tag">⚠️ Overdue</span>` : ''}
            </div>
          </div>
        </div>
        ${item.actionUrl ? `
          <a href="${item.actionUrl}" class="btn btn-sm btn-outline" style="padding: 0.2rem 0.5rem; font-size: 0.72rem;">Open</a>
        ` : ''}
      </div>
    `;
  }

  function attachItemListeners(container) {
    container.querySelectorAll('.planner-item-card').forEach(card => {
      const checkBtn = card.querySelector('.planner-check-btn');
      if (checkBtn) {
        checkBtn.addEventListener('click', async (e) => {
          e.stopPropagation();
          const id = card.dataset.id;
          const type = card.dataset.type;
          const isCompleted = checkBtn.classList.contains('checked');
          await toggleItemCompletion(id, type, !isCompleted);
        });
      }
    });
  }

  function renderBreakdown(breakdown) {
    if (!breakdown) return;

    renderBreakdownCategory(els.breakdownTasksList, els.breakdownTasksCount, breakdown.tasks || [], 'No tasks due today');
    renderBreakdownCategory(els.breakdownHabitsList, els.breakdownHabitsCount, breakdown.habits || [], 'No habits scheduled');
    renderBreakdownCategory(els.breakdownRemindersList, els.breakdownRemindersCount, breakdown.reminders || [], 'No reminders scheduled');
    renderBreakdownCategory(els.breakdownCalendarList, els.breakdownCalendarCount, breakdown.calendarEvents || [], 'No calendar events');
    renderBreakdownCategory(els.breakdownLearningList, els.breakdownLearningCount, breakdown.learningSessions || [], 'No study sessions');
    renderBreakdownCategory(els.breakdownCodingList, els.breakdownCodingCount, breakdown.codingSessions || [], 'No coding sessions');
    renderBreakdownCategory(els.breakdownWorkoutsList, els.breakdownFitnessCount, breakdown.workouts || [], 'No workouts planned');
    renderBreakdownCategory(els.breakdownGoalsList, els.breakdownGoalsCount, breakdown.goals || [], 'No goal deadlines');
  }

  function renderBreakdownCategory(container, counter, items, emptyText) {
    if (counter) counter.textContent = items.length;
    if (!container) return;

    if (!items || items.length === 0) {
      container.innerHTML = `<div class="breakdown-empty-text">${escapeHtml(emptyText)}</div>`;
      return;
    }

    container.innerHTML = items.map(item => createItemCardHtml(item)).join('');
    attachItemListeners(container);
  }

  function renderCompletedItems(completedItems) {
    if (!els.completedCountBadge || !els.completedItemsList) return;

    const items = completedItems || [];
    els.completedCountBadge.textContent = items.length;

    if (items.length === 0) {
      els.completedItemsList.innerHTML = `<div class="empty-bucket-hint">No items completed yet today. Let's get started!</div>`;
      return;
    }

    els.completedItemsList.innerHTML = items.map(item => {
      const itemWithCompleted = { ...item, completed: true };
      return createItemCardHtml(itemWithCompleted);
    }).join('');

    attachItemListeners(els.completedItemsList);
  }

  async function toggleItemCompletion(id, type, markAsCompleted) {
    try {
      const token = authService.getToken();
      if (!token) {
        authService.logout();
        return;
      }

      const endpoint = markAsCompleted ? 'complete' : 'reopen';
      const url = `${API_BASE_URL}/planner/items/${encodeURIComponent(id)}/${endpoint}`;

      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ type, date: state.date })
      });

      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error?.message || `Failed to update item state`);
      }

      // Re-fetch updated plan smoothly
      await fetchPlan();
    } catch (err) {
      alert(err.message);
    }
  }

  function handleActionClick(action) {
    if (!action) return;

    if (action.type === 'task' || action.type === 'habit') {
      toggleItemCompletion(action.id, action.type, true);
    } else if (action.actionUrl) {
      window.location.href = action.actionUrl;
    }
  }

  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  // Initialize
  bindEvents();
  fetchPlan();
});
