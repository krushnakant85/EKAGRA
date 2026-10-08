/**
 * Student Life OS - Achievements View
 *
 * Module 21: Achievements, Streaks & Milestones
 * Client-side state manager and dynamic renderer for accomplishments and streaks.
 */

import { initNavbar } from '../components/navbar.js';
import { API_BASE_URL } from '../core/config.js';
import { authService } from '../services/authService.js';

document.addEventListener('DOMContentLoaded', () => {
  initNavbar();

  const state = {
    category: 'all',
    achievements: [],
    summary: null,
    loading: false
  };

  const els = {
    reconcileBtn: document.getElementById('reconcileBtn'),
    retryBtn: document.getElementById('retry-btn'),
    loading: document.getElementById('achievements-loading'),
    error: document.getElementById('achievements-error'),
    errorMsg: document.getElementById('achievements-error-msg'),
    content: document.getElementById('achievements-content'),
    empty: document.getElementById('achievements-empty'),
    toastContainer: document.getElementById('unlockToastContainer'),
    // Summary
    unlockedCount: document.getElementById('unlockedCount'),
    totalCount: document.getElementById('totalCount'),
    summaryProgressBar: document.getElementById('summaryProgressBar'),
    summaryPercentageLabel: document.getElementById('summaryPercentageLabel'),
    summaryDetailLabel: document.getElementById('summaryDetailLabel'),
    // Recent unlocks
    recentUnlocksSection: document.getElementById('recent-unlocks-section'),
    recentUnlocksList: document.getElementById('recent-unlocks-list'),
    // Streaks
    streakLearningCurrent: document.getElementById('streak-learning-current'),
    streakLearningLongest: document.getElementById('streak-learning-longest'),
    badgeLearningStatus: document.getElementById('badge-learning-status'),
    cardLearning: document.getElementById('streak-card-learning'),

    streakCodingCurrent: document.getElementById('streak-coding-current'),
    streakCodingLongest: document.getElementById('streak-coding-longest'),
    badgeCodingStatus: document.getElementById('badge-coding-status'),
    cardCoding: document.getElementById('streak-card-coding'),

    streakFitnessCurrent: document.getElementById('streak-fitness-current'),
    streakFitnessLongest: document.getElementById('streak-fitness-longest'),
    badgeFitnessStatus: document.getElementById('badge-fitness-status'),
    cardFitness: document.getElementById('streak-card-fitness'),

    streakHabitsCurrent: document.getElementById('streak-habits-current'),
    streakHabitsLongest: document.getElementById('streak-habits-longest'),
    badgeHabitsStatus: document.getElementById('badge-habits-status'),
    cardHabits: document.getElementById('streak-card-habits'),

    streakNutritionCurrent: document.getElementById('streak-nutrition-current'),
    streakNutritionLongest: document.getElementById('streak-nutrition-longest'),
    badgeNutritionStatus: document.getElementById('badge-nutrition-status'),
    cardNutrition: document.getElementById('streak-card-nutrition'),

    streakGeneralCurrent: document.getElementById('streak-general-current'),
    streakGeneralLongest: document.getElementById('streak-general-longest'),
    badgeGeneralStatus: document.getElementById('badge-general-status'),
    cardGeneral: document.getElementById('streak-card-general'),

    // Catalog & Filters
    filterPills: document.querySelectorAll('.filter-pill'),
    achievementsGrid: document.getElementById('achievements-grid')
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

  function bindEvents() {
    if (els.filterPills) {
      els.filterPills.forEach(btn => {
        btn.addEventListener('click', (e) => {
          const category = e.currentTarget.dataset.category;
          if (state.category === category) return;

          els.filterPills.forEach(p => p.classList.remove('active'));
          e.currentTarget.classList.add('active');
          state.category = category;
          renderAchievementsList();
        });
      });
    }

    if (els.reconcileBtn) {
      els.reconcileBtn.addEventListener('click', () => reconcileAchievements());
    }

    if (els.retryBtn) {
      els.retryBtn.addEventListener('click', () => loadData());
    }
  }

  async function loadData() {
    setViewState('loading');

    try {
      const token = authService.getToken();
      if (!token) {
        authService.logout();
        return;
      }

      const headers = { 'Authorization': `Bearer ${token}` };

      const [achievementsRes, summaryRes] = await Promise.all([
        fetch(`${API_BASE_URL}/achievements`, { headers }),
        fetch(`${API_BASE_URL}/achievements/summary`, { headers })
      ]);

      if (achievementsRes.status === 401 || summaryRes.status === 401) {
        authService.logout();
        return;
      }

      const achBody = await achievementsRes.json();
      const sumBody = await summaryRes.json();

      if (!achievementsRes.ok || !achBody.success) {
        throw new Error(achBody.error?.message || 'Failed to load achievements');
      }

      state.achievements = achBody.data || [];
      state.summary = sumBody.data || {};

      renderSummary(state.summary);
      renderStreaks(state.summary.streaks);
      renderRecentUnlocks(state.summary.recentUnlocks);
      renderAchievementsList();

      setViewState('content');
    } catch (err) {
      setViewState('error', err.message);
    }
  }

  async function reconcileAchievements() {
    try {
      const token = authService.getToken();
      if (!token) {
        authService.logout();
        return;
      }

      if (els.reconcileBtn) {
        els.reconcileBtn.classList.add('loading');
        els.reconcileBtn.disabled = true;
      }

      const res = await fetch(`${API_BASE_URL}/achievements/reconcile`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        }
      });

      if (res.status === 401) {
        authService.logout();
        return;
      }

      const body = await res.json();
      if (res.ok && body.success) {
        if (body.data.newlyUnlocked && body.data.newlyUnlocked.length > 0) {
          showUnlockToast(body.data.newlyUnlocked);
        }
        await loadData();
      }
    } catch (err) {
      console.error('Reconciliation error:', err);
    } finally {
      if (els.reconcileBtn) {
        els.reconcileBtn.classList.remove('loading');
        els.reconcileBtn.disabled = false;
      }
    }
  }

  function renderSummary(summary) {
    if (!summary) return;

    const unlocked = summary.unlockedCount ?? 0;
    const total = summary.totalCount ?? 39;
    const pct = summary.completionPercentage ?? 0;

    if (els.unlockedCount) els.unlockedCount.textContent = unlocked;
    if (els.totalCount) els.totalCount.textContent = total;
    if (els.summaryProgressBar) els.summaryProgressBar.style.width = `${pct}%`;
    if (els.summaryPercentageLabel) els.summaryPercentageLabel.textContent = `${pct}%`;
    if (els.summaryDetailLabel) {
      els.summaryDetailLabel.textContent = `${unlocked} of ${total} milestones achieved`;
    }
  }

  function renderStreaks(streaks) {
    if (!streaks) return;

    updateStreakCard(els.cardLearning, els.streakLearningCurrent, els.streakLearningLongest, els.badgeLearningStatus, streaks.learning);
    updateStreakCard(els.cardCoding, els.streakCodingCurrent, els.streakCodingLongest, els.badgeCodingStatus, streaks.coding);
    updateStreakCard(els.cardFitness, els.streakFitnessCurrent, els.streakFitnessLongest, els.badgeFitnessStatus, streaks.fitness);
    updateStreakCard(els.cardHabits, els.streakHabitsCurrent, els.streakHabitsLongest, els.badgeHabitsStatus, streaks.habits);
    updateStreakCard(els.cardNutrition, els.streakNutritionCurrent, els.streakNutritionLongest, els.badgeNutritionStatus, streaks.nutrition);
    updateStreakCard(els.cardGeneral, els.streakGeneralCurrent, els.streakGeneralLongest, els.badgeGeneralStatus, streaks.general);
  }

  function updateStreakCard(cardEl, currentEl, longestEl, badgeEl, streak) {
    if (!streak) return;

    if (currentEl) currentEl.textContent = streak.current ?? 0;
    if (longestEl) longestEl.textContent = streak.longest ?? 0;

    const isActive = Boolean(streak.activeToday || (streak.current > 0));
    if (badgeEl) {
      if (streak.activeToday) {
        badgeEl.textContent = 'Active Today';
      } else if (streak.current > 0) {
        badgeEl.textContent = 'Streak Held';
      } else {
        badgeEl.textContent = 'Inactive';
      }
    }

    if (cardEl) {
      if (isActive) {
        cardEl.classList.add('is-active');
      } else {
        cardEl.classList.remove('is-active');
      }
    }
  }

  function renderRecentUnlocks(recentUnlocks) {
    if (!els.recentUnlocksSection || !els.recentUnlocksList) return;

    if (!recentUnlocks || recentUnlocks.length === 0) {
      els.recentUnlocksSection.classList.add('hidden');
      return;
    }

    els.recentUnlocksSection.classList.remove('hidden');
    els.recentUnlocksList.innerHTML = recentUnlocks.map(item => createAchievementCardHtml(item)).join('');
  }

  function renderAchievementsList() {
    if (!els.achievementsGrid) return;

    const filtered = state.category === 'all'
      ? state.achievements
      : state.achievements.filter(a => a.category === state.category);

    if (filtered.length === 0) {
      els.achievementsGrid.innerHTML = '';
      if (els.empty) els.empty.classList.remove('hidden');
      return;
    }

    if (els.empty) els.empty.classList.add('hidden');
    els.achievementsGrid.innerHTML = filtered.map(item => createAchievementCardHtml(item)).join('');
  }

  function createAchievementCardHtml(item) {
    const isUnlocked = Boolean(item.isUnlocked);
    const tier = item.tier || 'bronze';
    const icon = getCategoryIcon(item.category, item.icon);

    let footerHtml = '';
    if (isUnlocked) {
      const unlockDate = item.unlockedAt ? new Date(item.unlockedAt).toLocaleDateString() : 'Achieved';
      footerHtml = `
        <div class="ach-unlocked-status">
          <span>✓</span>
          <span>Unlocked on ${escapeHtml(unlockDate)}</span>
        </div>
      `;
    } else {
      const progress = item.progress || { current: 0, target: item.threshold, percentage: 0 };
      footerHtml = `
        <div class="ach-progress-row">
          <div class="ach-progress-labels">
            <span>Progress: ${progress.current} / ${progress.target}</span>
            <span>${progress.percentage}%</span>
          </div>
          <div class="ach-progress-track">
            <div class="ach-progress-fill" style="width: ${progress.percentage}%;"></div>
          </div>
        </div>
      `;
    }

    return `
      <div class="achievement-card tier-${tier} ${isUnlocked ? 'is-unlocked' : 'is-locked'}" data-key="${item.key}">
        <div class="achievement-card-top">
          <div class="ach-icon-circle">${icon}</div>
          <span class="tier-badge">${tier}</span>
        </div>
        <h3 class="ach-title">${escapeHtml(item.title)}</h3>
        <p class="ach-desc">${escapeHtml(item.description)}</p>
        <div class="ach-footer">
          ${footerHtml}
        </div>
      </div>
    `;
  }

  function getCategoryIcon(category, fallbackIcon) {
    switch (category) {
      case 'learning': return '📚';
      case 'coding': return '💻';
      case 'fitness': return '🏋️';
      case 'goals': return '🎯';
      case 'tasks_habits': return '✅';
      case 'productivity': return '📅';
      case 'nutrition': return '🥗';
      case 'weight': return '⚖️';
      default: return '🏆';
    }
  }

  function showUnlockToast(newUnlocks) {
    if (!els.toastContainer || !newUnlocks || newUnlocks.length === 0) return;

    els.toastContainer.classList.remove('hidden');
    const toast = document.createElement('div');
    toast.className = 'unlock-toast';

    if (newUnlocks.length === 1) {
      const u = newUnlocks[0];
      toast.innerHTML = `
        <div class="toast-trophy-icon">🏆</div>
        <div class="toast-content">
          <h4 class="toast-title">Achievement Unlocked!</h4>
          <p class="toast-desc"><strong>${escapeHtml(u.title)}</strong> &mdash; ${escapeHtml(u.description)}</p>
        </div>
      `;
    } else {
      toast.innerHTML = `
        <div class="toast-trophy-icon">🏆</div>
        <div class="toast-content">
          <h4 class="toast-title">${newUnlocks.length} Achievements Unlocked!</h4>
          <p class="toast-desc">${newUnlocks.map(u => escapeHtml(u.title)).join(', ')}</p>
        </div>
      `;
    }

    els.toastContainer.appendChild(toast);

    setTimeout(() => {
      toast.remove();
      if (els.toastContainer.children.length === 0) {
        els.toastContainer.classList.add('hidden');
      }
    }, 5000);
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
  loadData();
});
