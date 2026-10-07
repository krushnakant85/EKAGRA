/**
 * Student Life OS - Personal Insights & Recommendations View
 * Handles data fetching, deterministic rule rendering, and interactive UI states.
 */

import { initNavbar } from '../components/navbar.js';
import { API_BASE_URL } from '../core/config.js';
import { authService } from '../services/authService.js';

document.addEventListener('DOMContentLoaded', () => {
  initNavbar();

  const state = {
    range: 7,
    data: null,
    loading: false
  };

  const els = {
    range7Btn: document.getElementById('range7Btn'),
    range30Btn: document.getElementById('range30Btn'),
    range90Btn: document.getElementById('range90Btn'),
    periodBtns: document.querySelectorAll('.period-selector .btn'),
    loading: document.getElementById('insights-loading'),
    error: document.getElementById('insights-error'),
    errorMsg: document.getElementById('insights-error-msg'),
    retryBtn: document.getElementById('retry-btn'),
    empty: document.getElementById('insights-empty'),
    content: document.getElementById('insights-content'),
    // Consistency
    consistencyRatingBadge: document.getElementById('consistency-rating-badge'),
    consistencyScoreVal: document.getElementById('consistency-score-val'),
    strongPointsList: document.getElementById('strong-points-list'),
    needsAttentionList: document.getElementById('needs-attention-list'),
    // Weekly Report
    periodDatesLabel: document.getElementById('period-dates-label'),
    reportBiggestWin: document.getElementById('report-biggest-win'),
    reportBiggestImprovement: document.getElementById('report-biggest-improvement'),
    reportNeedsAttention: document.getElementById('report-needs-attention'),
    reportImportantTrend: document.getElementById('report-important-trend'),
    reportRecommendedFocus: document.getElementById('report-recommended-focus'),
    // Recommendations
    recommendationsList: document.getElementById('recommendations-list'),
    // Cross-Domain
    crossDomainContainer: document.getElementById('cross-domain-container'),
    crossDomainList: document.getElementById('cross-domain-list'),
    // Domains
    domainsContainer: document.getElementById('domains-container'),
    domainCardsGrid: document.getElementById('domain-cards-grid')
  };

  function bindEvents() {
    els.periodBtns.forEach(btn => {
      btn.addEventListener('click', (e) => {
        const selectedRange = parseInt(e.currentTarget.dataset.range, 10);
        if (state.range === selectedRange) return;

        els.periodBtns.forEach(b => b.classList.remove('active'));
        e.currentTarget.classList.add('active');
        state.range = selectedRange;
        fetchInsights();
      });
    });

    if (els.retryBtn) {
      els.retryBtn.addEventListener('click', () => fetchInsights());
    }
  }

  function setViewState(viewState, message = '') {
    els.loading.classList.add('hidden');
    els.error.classList.add('hidden');
    els.empty.classList.add('hidden');
    els.content.classList.add('hidden');

    if (viewState === 'loading') {
      els.loading.classList.remove('hidden');
    } else if (viewState === 'error') {
      if (els.errorMsg && message) els.errorMsg.textContent = message;
      els.error.classList.remove('hidden');
    } else if (viewState === 'empty') {
      els.empty.classList.remove('hidden');
    } else if (viewState === 'content') {
      els.content.classList.remove('hidden');
    }
  }

  async function fetchInsights() {
    setViewState('loading');

    try {
      const token = authService.getToken();
      if (!token) {
        authService.logout();
        return;
      }

      const url = `${API_BASE_URL}/insights?range=${state.range}`;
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
        throw new Error(body.message || 'Failed to fetch personal insights');
      }

      state.data = body.data;

      // Determine if there is sufficient data across any domain
      const d = state.data;
      const hasAnyActivity = (
        (d.domains.learning && d.domains.learning.sessionCount > 0) ||
        (d.domains.coding && d.domains.coding.problemsSolved > 0) ||
        (d.domains.tasksHabits && (d.domains.tasksHabits.tasksCompleted > 0 || d.domains.tasksHabits.habitLogs > 0)) ||
        (d.domains.fitness && d.domains.fitness.workoutCount > 0) ||
        (d.domains.nutrition && d.domains.nutrition.loggedDays > 0) ||
        (d.domains.weight && d.domains.weight.trackedDays > 0) ||
        (d.domains.goals && d.domains.goals.length > 0)
      );

      if (!hasAnyActivity && d.consistency.score === null) {
        setViewState('empty');
      } else {
        renderDashboard(d);
        setViewState('content');
      }
    } catch (err) {
      console.error('Personal Insights Error:', err);
      setViewState('error', err.message || 'Unable to connect to service.');
    }
  }

  function renderDashboard(d) {
    renderConsistency(d.consistency);
    renderWeeklyReport(d.weeklyReport, d.period);
    renderRecommendations(d.recommendations || []);
    renderCrossDomain(d.crossDomain || []);
    renderDomainCards(d.domains || {}, d.insights || []);
  }

  function renderConsistency(consistency) {
    if (!consistency) return;

    if (consistency.score !== null) {
      els.consistencyScoreVal.textContent = consistency.score;
    } else {
      els.consistencyScoreVal.textContent = '--';
    }

    const rating = consistency.rating || 'Not enough data yet.';
    els.consistencyRatingBadge.textContent = rating;

    els.consistencyRatingBadge.className = 'rating-badge';
    if (rating.toLowerCase().includes('exceptional')) {
      els.consistencyRatingBadge.classList.add('rating-exceptional');
    } else if (rating.toLowerCase().includes('good')) {
      els.consistencyRatingBadge.classList.add('rating-good');
    } else if (rating.toLowerCase().includes('moderate')) {
      els.consistencyRatingBadge.classList.add('rating-moderate');
    } else if (rating.toLowerCase().includes('attention')) {
      els.consistencyRatingBadge.classList.add('rating-attention');
    } else {
      els.consistencyRatingBadge.classList.add('rating-none');
    }

    // Strong points
    if (consistency.strong_points && consistency.strong_points.length > 0) {
      els.strongPointsList.className = 'breakdown-list strong-list';
      els.strongPointsList.innerHTML = consistency.strong_points
        .map(pt => `<li>${escapeHtml(pt)}</li>`)
        .join('');
    } else {
      els.strongPointsList.className = 'breakdown-list';
      els.strongPointsList.innerHTML = `<li>Consistent baseline established. Keep tracking to reveal strong areas.</li>`;
    }

    // Needs attention
    if (consistency.needs_attention && consistency.needs_attention.length > 0) {
      els.needsAttentionList.className = 'breakdown-list attention-list';
      els.needsAttentionList.innerHTML = consistency.needs_attention
        .map(pt => `<li>${escapeHtml(pt)}</li>`)
        .join('');
    } else {
      els.needsAttentionList.className = 'breakdown-list';
      els.needsAttentionList.innerHTML = `<li>No critical concerns identified for this period.</li>`;
    }
  }

  function renderWeeklyReport(report, period) {
    if (period && period.start && period.end) {
      els.periodDatesLabel.textContent = `${period.start} to ${period.end}`;
    }

    if (!report) return;
    els.reportBiggestWin.textContent = report.biggestWin || 'Consistent tracking maintained.';
    els.reportBiggestImprovement.textContent = report.biggestImprovement || 'Steady baseline maintained.';
    els.reportNeedsAttention.textContent = report.areaNeedingAttention || 'No critical drop-offs.';
    els.reportImportantTrend.textContent = report.importantTrend || 'Tracking data accumulating.';
    els.reportRecommendedFocus.textContent = report.recommendedFocus || 'Maintain your current routine next week.';
  }

  function renderRecommendations(recs) {
    if (!recs || recs.length === 0) {
      els.recommendationsList.innerHTML = `
        <div class="empty-recs-notice" style="grid-column: 1 / -1; padding: 1.5rem; text-align: center; color: var(--text-secondary); background: var(--bg-card-hover); border-radius: var(--radius-md);">
          No urgent recommendations. You are meeting your active targets across tracked domains.
        </div>
      `;
      return;
    }

    els.recommendationsList.innerHTML = recs.map(rec => {
      const priorityClass = `priority-${rec.priority || 'low'}`;
      let metricHtml = '';
      if (rec.metric) {
        const cur = rec.metric.current !== undefined ? rec.metric.current : '-';
        const prev = rec.metric.previous !== undefined ? rec.metric.previous : (rec.metric.target !== undefined ? rec.metric.target : '-');
        const unit = rec.metric.unit || '';
        metricHtml = `
          <div class="rec-metric-box">
            <span>Supporting Metric</span>
            <span class="rec-metric-val">${cur} vs ${prev} ${unit}</span>
          </div>
        `;
      }

      return `
        <div class="recommendation-card ${priorityClass}">
          <div class="rec-header">
            <span class="rec-priority-badge ${priorityClass}">${escapeHtml(rec.priority || 'normal')}</span>
            <span class="rec-category-badge">${escapeHtml(rec.category || 'general')}</span>
          </div>
          <h3 class="rec-title">${escapeHtml(rec.title)}</h3>
          <p class="rec-reason">${escapeHtml(rec.reason)}</p>
          ${metricHtml}
          <div class="rec-action-box">
            <div class="rec-action-label">Recommended Action</div>
            <p class="rec-action-text">${escapeHtml(rec.action)}</p>
          </div>
        </div>
      `;
    }).join('');
  }

  function renderCrossDomain(crossDomain) {
    if (!crossDomain || crossDomain.length === 0) {
      els.crossDomainContainer.classList.add('hidden');
      return;
    }

    els.crossDomainContainer.classList.remove('hidden');
    els.crossDomainList.innerHTML = crossDomain.map(cd => `
      <div class="cross-domain-card">
        <span class="cross-domains-pill">${escapeHtml(cd.domains.join(' & '))}</span>
        <h4 class="cross-title">${escapeHtml(cd.title)}</h4>
        <p class="cross-message">${escapeHtml(cd.message)}</p>
      </div>
    `).join('');
  }

  function renderDomainCards(domains, insights) {
    const cards = [];

    // 1. Learning Domain
    if (domains.learning && (domains.learning.sessionCount > 0 || domains.learning.totalMinutes > 0)) {
      const l = domains.learning;
      const lInsights = (insights || []).filter(i => i.category === 'learning');
      cards.push(`
        <div class="domain-card" id="domain-card-learning">
          <div class="domain-header">
            <div class="domain-title-wrap">
              <span class="domain-icon">📚</span>
              <h3 class="domain-title">Learning</h3>
            </div>
            <span class="domain-active-pill">${l.activeDays} Active Days</span>
          </div>
          <div class="domain-stats-row">
            <div class="stat-tile">
              <div class="stat-tile-label">Study Time</div>
              <div class="stat-tile-val">${l.totalHours}h</div>
            </div>
            <div class="stat-tile">
              <div class="stat-tile-label">Sessions</div>
              <div class="stat-tile-val">${l.sessionCount}</div>
            </div>
            <div class="stat-tile">
              <div class="stat-tile-label">Avg Session</div>
              <div class="stat-tile-val">${l.avgSessionMinutes}m</div>
            </div>
          </div>
          ${renderDomainInsightsList(lInsights)}
        </div>
      `);
    }

    // 2. Coding Domain
    if (domains.coding && (domains.coding.problemsSolved > 0 || domains.coding.totalMinutes > 0)) {
      const c = domains.coding;
      const cInsights = (insights || []).filter(i => i.category === 'coding');
      cards.push(`
        <div class="domain-card" id="domain-card-coding">
          <div class="domain-header">
            <div class="domain-title-wrap">
              <span class="domain-icon">💻</span>
              <h3 class="domain-title">Coding</h3>
            </div>
            <span class="domain-active-pill">${c.activeDays} Active Days</span>
          </div>
          <div class="domain-stats-row">
            <div class="stat-tile">
              <div class="stat-tile-label">Problems</div>
              <div class="stat-tile-val">${c.problemsSolved}</div>
            </div>
            <div class="stat-tile">
              <div class="stat-tile-label">Time Spent</div>
              <div class="stat-tile-val">${c.totalHours}h</div>
            </div>
            <div class="stat-tile">
              <div class="stat-tile-label">Platform</div>
              <div class="stat-tile-val" style="font-size: 0.95rem;">${c.primaryPlatform?.platform || 'Direct'}</div>
            </div>
          </div>
          ${renderDomainInsightsList(cInsights)}
        </div>
      `);
    }

    // 3. Tasks & Habits Domain
    if (domains.tasksHabits && (domains.tasksHabits.tasksCreated > 0 || domains.tasksHabits.tasksCompleted > 0 || domains.tasksHabits.habitLogs > 0)) {
      const th = domains.tasksHabits;
      const thInsights = (insights || []).filter(i => i.category === 'tasksHabits');
      cards.push(`
        <div class="domain-card" id="domain-card-tasks">
          <div class="domain-header">
            <div class="domain-title-wrap">
              <span class="domain-icon">✅</span>
              <h3 class="domain-title">Tasks & Habits</h3>
            </div>
            <span class="domain-active-pill">${th.taskCompletionRate}% Completed</span>
          </div>
          <div class="domain-stats-row">
            <div class="stat-tile">
              <div class="stat-tile-label">Done Tasks</div>
              <div class="stat-tile-val">${th.tasksCompleted}</div>
            </div>
            <div class="stat-tile">
              <div class="stat-tile-label">Overdue</div>
              <div class="stat-tile-val" style="color: ${th.tasksOverdue > 0 ? '#ef4444' : 'inherit'}">${th.tasksOverdue}</div>
            </div>
            <div class="stat-tile">
              <div class="stat-tile-label">Habits Done</div>
              <div class="stat-tile-val">${th.habitsCompleted}</div>
            </div>
          </div>
          ${renderDomainInsightsList(thInsights)}
        </div>
      `);
    }

    // 4. Goals Domain
    if (domains.goals && domains.goals.length > 0) {
      const goalsListHtml = domains.goals.map(g => {
        const perc = g.progress?.percentage || 0;
        const target = g.target_value;
        const cur = g.progress?.currentValue || g.cached_current_value || 0;
        const unit = g.unit || '';
        return `
          <div class="goal-item-card">
            <div class="goal-card-top">
              <span>${escapeHtml(g.title)}</span>
              <span>${perc}%</span>
            </div>
            <div class="goal-progress-track">
              <div class="goal-progress-fill" style="width: ${Math.min(100, perc)}%"></div>
            </div>
            <div class="goal-card-meta">
              <span>${cur} / ${target} ${unit}</span>
              <span>${g.daysRemaining || 0} days remaining</span>
            </div>
          </div>
        `;
      }).join('');

      cards.push(`
        <div class="domain-card" id="domain-card-goals">
          <div class="domain-header">
            <div class="domain-title-wrap">
              <span class="domain-icon">🎯</span>
              <h3 class="domain-title">Active Goals</h3>
            </div>
            <span class="domain-active-pill">${domains.goals.length} Goals</span>
          </div>
          <div style="display: flex; flex-direction: column; gap: 0.75rem;">
            ${goalsListHtml}
          </div>
        </div>
      `);
    }

    // 5. Fitness Domain
    if (domains.fitness && domains.fitness.workoutCount > 0) {
      const f = domains.fitness;
      const fInsights = (insights || []).filter(i => i.category === 'fitness');
      cards.push(`
        <div class="domain-card" id="domain-card-fitness">
          <div class="domain-header">
            <div class="domain-title-wrap">
              <span class="domain-icon">💪</span>
              <h3 class="domain-title">Fitness</h3>
            </div>
            <span class="domain-active-pill">${f.activeDays} Active Days</span>
          </div>
          <div class="domain-stats-row">
            <div class="stat-tile">
              <div class="stat-tile-label">Workouts</div>
              <div class="stat-tile-val">${f.workoutCount}</div>
            </div>
            <div class="stat-tile">
              <div class="stat-tile-label">Volume</div>
              <div class="stat-tile-val">${f.totalVolumeKg.toLocaleString()} kg</div>
            </div>
            <div class="stat-tile">
              <div class="stat-tile-label">Working Sets</div>
              <div class="stat-tile-val">${f.totalWorkingSets}</div>
            </div>
          </div>
          ${renderDomainInsightsList(fInsights)}
        </div>
      `);
    }

    // 6. Nutrition Domain
    if (domains.nutrition && domains.nutrition.loggedDays > 0) {
      const n = domains.nutrition;
      const nInsights = (insights || []).filter(i => i.category === 'nutrition');
      cards.push(`
        <div class="domain-card" id="domain-card-nutrition">
          <div class="domain-header">
            <div class="domain-title-wrap">
              <span class="domain-icon">🥗</span>
              <h3 class="domain-title">Nutrition</h3>
            </div>
            <span class="domain-active-pill">${n.loggedDays} Tracked Days</span>
          </div>
          <div class="domain-stats-row">
            <div class="stat-tile">
              <div class="stat-tile-label">Avg Calories</div>
              <div class="stat-tile-val">${n.avgDailyCalories}</div>
            </div>
            <div class="stat-tile">
              <div class="stat-tile-label">Avg Protein</div>
              <div class="stat-tile-val">${n.avgDailyProtein}g</div>
            </div>
            <div class="stat-tile">
              <div class="stat-tile-label">Daily Target</div>
              <div class="stat-tile-val">${n.targetCaloriesDaily || 2000}</div>
            </div>
          </div>
          ${renderDomainInsightsList(nInsights)}
        </div>
      `);
    }

    // 7. Weight Domain
    if (domains.weight && domains.weight.trackedDays > 0) {
      const w = domains.weight;
      const wInsights = (insights || []).filter(i => i.category === 'weight');
      const changeSign = w.netChangeKg > 0 ? '+' : '';
      cards.push(`
        <div class="domain-card" id="domain-card-weight">
          <div class="domain-header">
            <div class="domain-title-wrap">
              <span class="domain-icon">⚖️</span>
              <h3 class="domain-title">Weight & Calorie Trend</h3>
            </div>
            <span class="domain-active-pill">${w.trackedDays} Weigh-ins</span>
          </div>
          <div class="domain-stats-row">
            <div class="stat-tile">
              <div class="stat-tile-label">Initial Weight</div>
              <div class="stat-tile-val">${w.startWeight} kg</div>
            </div>
            <div class="stat-tile">
              <div class="stat-tile-label">Latest Weight</div>
              <div class="stat-tile-val">${w.endWeight} kg</div>
            </div>
            <div class="stat-tile">
              <div class="stat-tile-label">Net Delta</div>
              <div class="stat-tile-val">${changeSign}${w.netChangeKg} kg</div>
            </div>
          </div>
          ${renderDomainInsightsList(wInsights)}
        </div>
      `);
    }

    if (cards.length === 0) {
      els.domainsContainer.classList.add('hidden');
    } else {
      els.domainsContainer.classList.remove('hidden');
      els.domainCardsGrid.innerHTML = cards.join('');
    }
  }

  function renderDomainInsightsList(insightsList) {
    if (!insightsList || insightsList.length === 0) return '';
    const items = insightsList.map(item => `
      <div class="domain-subinsight ${item.severity || 'observation'}">
        <strong>${escapeHtml(item.title)}:</strong> ${escapeHtml(item.message)}
      </div>
    `).join('');

    return `<div class="domain-insights-sublist">${items}</div>`;
  }

  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  bindEvents();
  fetchInsights();
});
