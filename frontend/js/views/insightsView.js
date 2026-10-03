import { initNavbar } from '../components/navbar.js';
import { API_BASE_URL } from '../core/config.js';
import { authService } from '../services/authService.js';

document.addEventListener('DOMContentLoaded', () => {
  initNavbar();
  
  const state = {
    period: 'week',
    data: null,
    loading: true,
    error: false
  };

  const els = {
    periodBtns: document.querySelectorAll('.period-selector .btn'),
    loading: document.getElementById('insights-loading'),
    error: document.getElementById('insights-error'),
    empty: document.getElementById('insights-empty'),
    content: document.getElementById('insights-content'),
    overviewGrid: document.getElementById('overview-grid'),
    insightsList: document.getElementById('insights-list'),
    retryBtn: document.getElementById('retry-btn'),
    patternMostActiveDay: document.getElementById('pattern-most-active-day'),
    patternMostFrequent: document.getElementById('pattern-most-frequent'),
    patternTotal: document.getElementById('pattern-total'),
    goalsList: document.getElementById('goals-list')
  };

  function bindEvents() {
    els.periodBtns.forEach(btn => {
      btn.addEventListener('click', (e) => {
        els.periodBtns.forEach(b => b.classList.remove('active'));
        e.target.classList.add('active');
        state.period = e.target.dataset.period;
        fetchInsights();
      });
    });

    els.retryBtn.addEventListener('click', fetchInsights);
  }

  function getISODate(daysOffset = 0) {
    const d = new Date();
    d.setDate(d.getDate() + daysOffset);
    return d.toISOString().slice(0, 10);
  }

  async function fetchInsights() {
    updateUIState('loading');
    
    try {
      let url = `${API_BASE_URL}/insights`;
      if (state.period === 'today') {
        const today = getISODate(0);
        url += `?start=${today}&end=${today}`;
      } else if (state.period === 'week') {
        const today = getISODate(0);
        const start = getISODate(-6); // 7 days inclusive
        url += `?start=${start}&end=${today}`;
      } else if (state.period === 'month') {
        const today = getISODate(0);
        const start = getISODate(-29); // 30 days inclusive
        url += `?start=${start}&end=${today}`;
      }

      const res = await fetch(url, {
        headers: {
          'Authorization': `Bearer ${authService.getToken()}`
        }
      });

      if (res.status === 401) {
        authService.logout();
        return;
      }

      const response = await res.json();
      state.data = response.data;
      
      if (isDataEmpty(state.data.overview)) {
        updateUIState('empty');
      } else {
        renderDashboard();
        updateUIState('content');
      }
    } catch (error) {
      console.error('Insights fetch error:', error);
      updateUIState('error');
    }
  }

  function isDataEmpty(overview) {
    return overview.general.activeDays === 0 &&
           overview.learning.totalMinutes === 0 &&
           overview.coding.totalMinutes === 0 &&
           overview.tasks.createdCount === 0 &&
           overview.fitness.workoutCount === 0;
  }

  function updateUIState(viewState) {
    els.loading.classList.add('hidden');
    els.error.classList.add('hidden');
    els.empty.classList.add('hidden');
    els.content.classList.add('hidden');
    
    if (viewState === 'loading') els.loading.classList.remove('hidden');
    else if (viewState === 'error') els.error.classList.remove('hidden');
    else if (viewState === 'empty') els.empty.classList.remove('hidden');
    else if (viewState === 'content') els.content.classList.remove('hidden');
  }

  function formatTrend(comparison, unit = '') {
    if (!comparison || comparison.percentage === null) {
      return '<span class="metric-trend neutral">-</span>';
    }
    const perc = comparison.percentage;
    if (perc > 0) {
      return `<span class="metric-trend positive"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="18 15 12 9 6 15"></polyline></svg> ${perc}% vs last period</span>`;
    } else if (perc < 0) {
      return `<span class="metric-trend negative"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 12 15 18 9"></polyline></svg> ${Math.abs(perc)}% vs last period</span>`;
    }
    return '<span class="metric-trend neutral">No change</span>';
  }
  
  function formatHours(minutes) {
    if (minutes < 60) return `${minutes}m`;
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return m > 0 ? `${h}h ${m}m` : `${h}h`;
  }

  function renderDashboard() {
    const d = state.data;
    
    // 1. Overview Cards
    let cardsHtml = '';
    
    if (d.overview.learning.totalMinutes > 0 || d.overview.coding.totalMinutes > 0) {
      cardsHtml += `
        <div class="metric-card">
          <div class="metric-title">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>
            Study & Code
          </div>
          <div class="metric-value">${formatHours(d.overview.learning.totalMinutes + d.overview.coding.totalMinutes)}</div>
          ${formatTrend({ percentage: (d.comparisons.learning.totalMinutes.percentage || 0) })}
        </div>
      `;
    }

    cardsHtml += `
      <div class="metric-card">
        <div class="metric-title">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 11 12 14 22 4"></polyline><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path></svg>
          Tasks Completed
        </div>
        <div class="metric-value">${d.overview.tasks.completedCount}</div>
        ${formatTrend(d.comparisons.tasks.completedCount)}
      </div>
      
      <div class="metric-card">
        <div class="metric-title">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
          Active Days
        </div>
        <div class="metric-value">${d.overview.general.activeDays} / ${d.period.days}</div>
        ${formatTrend(d.comparisons.general.activeDays)}
      </div>
    `;

    if (d.overview.fitness.workoutCount > 0) {
      cardsHtml += `
        <div class="metric-card">
          <div class="metric-title">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6.5 6.5h11"/><path d="M6 3v7"/><path d="M18 3v7"/><path d="M4 6.5h2"/><path d="M18 6.5h2"/><path d="M4 17.5h2"/><path d="M18 17.5h2"/><path d="M6 14v7"/><path d="M18 14v7"/><path d="M6.5 17.5h11"/></svg>
            Workouts
          </div>
          <div class="metric-value">${d.overview.fitness.workoutCount}</div>
          ${formatTrend(d.comparisons.fitness.workoutCount)}
        </div>
      `;
    }

    els.overviewGrid.innerHTML = cardsHtml;

    // 2. Key Insights
    let insightsHtml = '';
    if (d.insights.length === 0) {
      insightsHtml = '<p class="text-secondary">Keep tracking your activity to generate personal insights.</p>';
    } else {
      d.insights.forEach(insight => {
        const icon = insight.type === 'trend' ? 
          `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="22 7 13.5 15.5 8.5 10.5 2 17"></polyline><polyline points="16 7 22 7 22 13"></polyline></svg>` : 
          `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>`;
        
        insightsHtml += `
          <div class="insight-item ${insight.type}">
            <div class="insight-icon">${icon}</div>
            <div class="insight-content">
              <h4>${insight.title}</h4>
              <p>${insight.message}</p>
            </div>
          </div>
        `;
      });
    }
    els.insightsList.innerHTML = insightsHtml;

    // 3. Patterns
    els.patternMostActiveDay.textContent = d.patterns.mostActiveDay || '-';
    let activityName = d.patterns.mostFrequentActivity || '-';
    if (activityName !== '-') {
      activityName = activityName.charAt(0).toUpperCase() + activityName.slice(1);
    }
    els.patternMostFrequent.textContent = activityName;
    els.patternTotal.textContent = d.patterns.totalActivities || '0';

    // 4. Goals
    if (d.goals && d.goals.length > 0) {
      els.goalsList.innerHTML = d.goals.map(g => `
        <div class="goal-item">
          <div class="goal-header">
            <span class="goal-title">${g.title}</span>
            <span class="goal-perc">${g.percentage}%</span>
          </div>
          <div class="progress-bar-bg">
            <div class="progress-bar-fill" style="width: ${g.percentage}%"></div>
          </div>
        </div>
      `).join('');
    } else {
      els.goalsList.innerHTML = '<p class="text-secondary">No active goals to track.</p>';
    }
  }

  // Initialize
  bindEvents();
  fetchInsights();
});
