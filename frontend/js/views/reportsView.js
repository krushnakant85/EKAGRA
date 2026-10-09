/**
 * Student Life OS - Progress Reports View Controller
 * Module 25: Progress Reports & Period Comparisons
 *
 * Manages user interactions:
 * - Period presets & custom date range filtering
 * - Period-over-period comparison calculations rendering
 * - Transparent scorecard highlights
 * - CSV export & print report triggers
 */

import { renderNavbar } from '../components/navbar.js';
import { reportsService } from '../services/reportsService.js';
import { authService } from '../services/authService.js';

// State management
const state = {
  activePeriod: 'this_week',
  startDate: '',
  endDate: '',
  reportData: null,
  isLoading: false,
  error: null
};

/**
 * Format minutes into "Xh Ym"
 */
function formatHoursMinutes(totalMinutes) {
  const mins = Math.max(0, Math.round(Number(totalMinutes || 0)));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

/**
 * Build badge HTML for metric delta
 */
function buildDeltaBadge(comp) {
  if (!comp) return '<span class="kpi-diff-badge badge-neutral">--</span>';

  if (comp.is_new) {
    return `<span class="kpi-diff-badge badge-new" title="First logged in this period">+${comp.current} (new)</span>`;
  }

  const sign = comp.absolute_change > 0 ? '+' : '';
  const pctText = comp.percentage_change !== null
    ? `${sign}${comp.percentage_change}%`
    : `${sign}${comp.absolute_change} ${comp.unit || ''}`.trim();

  let badgeClass = 'badge-neutral';
  let arrow = '•';

  if (comp.status === 'improved') {
    badgeClass = 'badge-improved';
    arrow = '↑';
  } else if (comp.status === 'declined') {
    badgeClass = 'badge-declined';
    arrow = '↓';
  }

  return `<span class="kpi-diff-badge ${badgeClass}" title="${sign}${comp.absolute_change} ${comp.unit || ''}">${arrow} ${pctText}</span>`;
}

/**
 * Show temporary toast message
 */
function showToast(message, type = 'info') {
  const container = document.getElementById('toastContainer');
  if (!container) return;

  const toast = document.createElement('div');
  toast.className = `alert alert-${type === 'error' ? 'danger' : type === 'success' ? 'success' : 'info'}`;
  toast.style.cssText = 'padding: 0.75rem 1.25rem; border-radius: 8px; margin-top: 0.5rem; box-shadow: 0 4px 12px rgba(0,0,0,0.3); font-size: 0.88rem;';
  toast.textContent = message;

  container.appendChild(toast);
  setTimeout(() => {
    toast.remove();
  }, 4000);
}

/**
 * Render period boundaries bar
 */
function renderBoundaries(report) {
  const curBadge = document.getElementById('curPeriodDateRange');
  const curDays = document.getElementById('curPeriodDaysCount');
  const prevBadge = document.getElementById('prevPeriodDateRange');
  const prevDays = document.getElementById('prevPeriodDaysCount');
  const curTag = document.getElementById('curPeriodTagLabel');
  const prevTag = document.getElementById('prevPeriodTagLabel');

  if (curBadge && curDays && report && report.period) {
    curBadge.textContent = `${report.period.start_date} to ${report.period.end_date}`;
    curDays.textContent = `(${report.period.days} day${report.period.days === 1 ? '' : 's'})`;
    if (curTag && report.period.label) {
      curTag.textContent = report.period.label;
    }
  }

  if (prevBadge && prevDays && report && report.previous_period) {
    prevBadge.textContent = `${report.previous_period.start_date} to ${report.previous_period.end_date}`;
    prevDays.textContent = `(${report.previous_period.days} day${report.previous_period.days === 1 ? '' : 's'})`;
    if (prevTag && report.previous_period.label) {
      prevTag.textContent = report.previous_period.label;
    }
  }
}

/**
 * Render transparent scorecard highlights
 */
function renderScorecard(scorecard) {
  if (!scorecard) return;

  // Confidence pill
  const confPill = document.getElementById('scorecardConfidencePill');
  if (confPill) {
    confPill.className = `confidence-pill confidence-${scorecard.confidence || 'high'}`;
    confPill.textContent = `${(scorecard.confidence || 'HIGH').toUpperCase()} CONFIDENCE`;
  }

  // Active domains text
  const domText = document.getElementById('activeDomainsCountText');
  if (domText) {
    domText.textContent = `Tracking ${scorecard.active_domains_tracked || 0}/${scorecard.total_domains_supported || 6} domains`;
  }

  // Improvements
  const impList = document.getElementById('scorecardImprovementsList');
  if (impList) {
    if (scorecard.improvements && scorecard.improvements.length > 0) {
      impList.innerHTML = scorecard.improvements.map(item => `
        <li class="scorecard-item">
          <span class="scorecard-icon">✅</span>
          <span><strong>${item.metric}:</strong> ${item.summary}</span>
        </li>
      `).join('');
    } else {
      impList.innerHTML = '<li class="scorecard-empty">No significant metric volume increases observed in this period.</li>';
    }
  }

  // Declines
  const decList = document.getElementById('scorecardDeclinesList');
  if (decList) {
    if (scorecard.declines && scorecard.declines.length > 0) {
      decList.innerHTML = scorecard.declines.map(item => `
        <li class="scorecard-item">
          <span class="scorecard-icon">🔻</span>
          <span><strong>${item.metric}:</strong> ${item.summary}</span>
        </li>
      `).join('');
    } else {
      decList.innerHTML = '<li class="scorecard-empty">No notable declines in tracked activity. Consistency is steady!</li>';
    }
  }

  // Targets
  const tarList = document.getElementById('scorecardTargetsList');
  if (tarList) {
    if (scorecard.targets && scorecard.targets.length > 0) {
      tarList.innerHTML = scorecard.targets.map(item => `
        <li class="scorecard-item">
          <span class="scorecard-icon">🎯</span>
          <span>${item.summary}</span>
        </li>
      `).join('');
    } else {
      tarList.innerHTML = '<li class="scorecard-empty">No completed targets in this window. Keep going!</li>';
    }
  }

  // Gaps
  const gapsList = document.getElementById('scorecardGapsList');
  if (gapsList) {
    if (scorecard.tracking_gaps && scorecard.tracking_gaps.length > 0) {
      gapsList.innerHTML = scorecard.tracking_gaps.map(item => `
        <li class="scorecard-item">
          <span class="scorecard-icon">⚠️</span>
          <span>${item.summary}</span>
        </li>
      `).join('');
    } else {
      gapsList.innerHTML = '<li class="scorecard-empty">Active tracking logged across all core domains. Great coverage!</li>';
    }
  }
}

/**
 * Render summary KPI cards
 */
function renderKpiCards(metrics) {
  if (!metrics) return;

  // 1. Learning
  const lHours = document.getElementById('kpiStudyHours');
  const lDiff = document.getElementById('kpiStudyDiff');
  const lSub = document.getElementById('kpiStudySubtext');
  if (lHours) lHours.textContent = formatHoursMinutes(metrics.learning.study_minutes.current);
  if (lDiff) lDiff.outerHTML = buildDeltaBadge(metrics.learning.study_hours);
  if (lSub) lSub.textContent = `${metrics.learning.sessions_count.current} sessions • ${formatHoursMinutes(metrics.learning.daily_average_minutes)} daily avg`;

  // 2. Coding
  const cHours = document.getElementById('kpiCodingHours');
  const cDiff = document.getElementById('kpiCodingDiff');
  const cSub = document.getElementById('kpiCodingSubtext');
  if (cHours) cHours.textContent = formatHoursMinutes(metrics.coding.coding_minutes.current);
  if (cDiff) cDiff.outerHTML = buildDeltaBadge(metrics.coding.problems_solved);
  if (cSub) cSub.textContent = `${metrics.coding.problems_solved.current} problems • ${metrics.coding.practice_days.current} practice days`;

  // 3. Tasks & Habits
  const tDone = document.getElementById('kpiTasksDone');
  const tDiff = document.getElementById('kpiTasksDiff');
  const tSub = document.getElementById('kpiTasksSubtext');
  if (tDone) tDone.textContent = `${metrics.tasks_habits.tasks_completed.current} tasks`;
  if (tDiff) tDiff.outerHTML = buildDeltaBadge(metrics.tasks_habits.tasks_completed);
  if (tSub) tSub.textContent = `${metrics.tasks_habits.habits_completed.current} habit logs • ${metrics.tasks_habits.habit_consistency_rate}% consistency`;

  // 4. Goals & Achievements
  const gAch = document.getElementById('kpiGoalsAchieved');
  const gDiff = document.getElementById('kpiGoalsDiff');
  const gSub = document.getElementById('kpiGoalsSubtext');
  if (gAch) gAch.textContent = `${metrics.goals_achievements.goals_completed.current} goals`;
  if (gDiff) gDiff.outerHTML = buildDeltaBadge(metrics.goals_achievements.achievements_unlocked);
  if (gSub) gSub.textContent = `${metrics.goals_achievements.achievements_unlocked.current} unlocks in period • ${metrics.goals_achievements.total_achievements_unlocked} total badges`;

  // 5. Fitness
  const fCount = document.getElementById('kpiWorkoutsCount');
  const fDiff = document.getElementById('kpiWorkoutsDiff');
  const fSub = document.getElementById('kpiWorkoutsSubtext');
  if (fCount) fCount.textContent = `${metrics.fitness.workouts.current} workouts`;
  if (fDiff) fDiff.outerHTML = buildDeltaBadge(metrics.fitness.workouts);
  if (fSub) fSub.textContent = `${metrics.fitness.duration_minutes.current} mins • ${metrics.fitness.calories_burned.current} kcal burned`;

  // 6. Nutrition & Body
  const nAvg = document.getElementById('kpiCaloriesAvg');
  const nDiff = document.getElementById('kpiCaloriesDiff');
  const nSub = document.getElementById('kpiWeightSubtext');
  if (nAvg) nAvg.textContent = `${metrics.nutrition.average_daily_calories.current || 0} kcal/day`;
  if (nDiff) nDiff.outerHTML = buildDeltaBadge(metrics.nutrition.calories_consumed);
  if (nSub) {
    const endW = metrics.weight.ending_weight_kg;
    const diffW = metrics.weight.total_change_kg;
    const weightStr = endW !== null ? `${endW} kg` : '-- kg';
    const changeStr = diffW !== null ? `${diffW > 0 ? '+' : ''}${diffW} kg change` : 'No logs';
    nSub.textContent = `Weight: ${weightStr} (${changeStr})`;
  }
}

/**
 * Render period comparison table
 */
function renderSummaryTable(metrics) {
  const tbody = document.getElementById('summaryComparisonTbody');
  if (!tbody || !metrics) return;

  const rows = [
    { domain: 'Learning', name: 'Study Time', cur: formatHoursMinutes(metrics.learning.study_minutes.current), prev: formatHoursMinutes(metrics.learning.study_minutes.previous), comp: metrics.learning.study_hours },
    { domain: 'Learning', name: 'Study Sessions', cur: metrics.learning.sessions_count.current, prev: metrics.learning.sessions_count.previous, comp: metrics.learning.sessions_count },
    { domain: 'Coding', name: 'Coding Time', cur: formatHoursMinutes(metrics.coding.coding_minutes.current), prev: formatHoursMinutes(metrics.coding.coding_minutes.previous), comp: metrics.coding.coding_hours },
    { domain: 'Coding', name: 'Problems Solved', cur: metrics.coding.problems_solved.current, prev: metrics.coding.problems_solved.previous, comp: metrics.coding.problems_solved },
    { domain: 'Coding', name: 'Practice Days', cur: metrics.coding.practice_days.current, prev: metrics.coding.practice_days.previous, comp: metrics.coding.practice_days },
    { domain: 'Tasks', name: 'Tasks Completed', cur: metrics.tasks_habits.tasks_completed.current, prev: metrics.tasks_habits.tasks_completed.previous, comp: metrics.tasks_habits.tasks_completed },
    { domain: 'Tasks', name: 'Tasks Pending', cur: metrics.tasks_habits.tasks_pending.current, prev: metrics.tasks_habits.tasks_pending.previous, comp: metrics.tasks_habits.tasks_pending },
    { domain: 'Habits', name: 'Habit Check-ins', cur: metrics.tasks_habits.habits_completed.current, prev: metrics.tasks_habits.habits_completed.previous, comp: metrics.tasks_habits.habits_completed },
    { domain: 'Goals', name: 'Goals Completed', cur: metrics.goals_achievements.goals_completed.current, prev: metrics.goals_achievements.goals_completed.previous, comp: metrics.goals_achievements.goals_completed },
    { domain: 'Achievements', name: 'Badges Unlocked', cur: metrics.goals_achievements.achievements_unlocked.current, prev: metrics.goals_achievements.achievements_unlocked.previous, comp: metrics.goals_achievements.achievements_unlocked },
    { domain: 'Fitness', name: 'Workouts', cur: metrics.fitness.workouts.current, prev: metrics.fitness.workouts.previous, comp: metrics.fitness.workouts },
    { domain: 'Fitness', name: 'Workout Minutes', cur: `${metrics.fitness.duration_minutes.current}m`, prev: `${metrics.fitness.duration_minutes.previous}m`, comp: metrics.fitness.duration_minutes },
    { domain: 'Nutrition', name: 'Total Calories', cur: `${metrics.nutrition.calories_consumed.current} kcal`, prev: `${metrics.nutrition.calories_consumed.previous} kcal`, comp: metrics.nutrition.calories_consumed },
    { domain: 'Nutrition', name: 'Daily Average', cur: `${metrics.nutrition.average_daily_calories.current} kcal`, prev: `${metrics.nutrition.average_daily_calories.previous} kcal`, comp: metrics.nutrition.average_daily_calories }
  ];

  tbody.innerHTML = rows.map(r => {
    const diffSign = r.comp.absolute_change > 0 ? '+' : '';
    const pctStr = r.comp.is_new ? '<span class="badge-new" style="padding: 0.15rem 0.4rem; border-radius: 4px; font-size: 0.75rem;">New</span>' : r.comp.percentage_change !== null ? `${diffSign}${r.comp.percentage_change}%` : 'N/A';
    return `
      <tr>
        <td style="font-weight: 600; color: var(--text-secondary);">${r.domain}</td>
        <td>${r.name}</td>
        <td style="font-weight: 600; font-family: monospace;">${r.cur}</td>
        <td style="color: var(--text-muted); font-family: monospace;">${r.prev}</td>
        <td style="font-family: monospace;">${diffSign}${r.comp.absolute_change} ${r.comp.unit || ''}</td>
        <td style="font-family: monospace;">${pctStr}</td>
        <td>${buildDeltaBadge(r.comp)}</td>
      </tr>
    `;
  }).join('');
}

/**
 * Render Goals Completed in Period section
 */
function renderGoalsBreakdown(goals) {
  const container = document.getElementById('goalsCompletedContainer');
  const badge = document.getElementById('goalsCompletedCountBadge');
  if (!container) return;

  if (badge) badge.textContent = `${goals ? goals.length : 0} completed`;

  if (!goals || goals.length === 0) {
    container.innerHTML = `
      <div class="report-empty-state">
        <div class="report-empty-icon">🎯</div>
        <div class="report-empty-title">No Goals Completed</div>
        <div class="report-empty-desc">No target goals were marked completed during this specific reporting period.</div>
      </div>
    `;
    return;
  }

  container.innerHTML = `
    <div class="table-responsive">
      <table class="reports-table">
        <thead>
          <tr>
            <th scope="col">Goal Title</th>
            <th scope="col">Category</th>
            <th scope="col">Target</th>
            <th scope="col">Completed Date</th>
          </tr>
        </thead>
        <tbody>
          ${goals.map(g => `
            <tr>
              <td style="font-weight: 600;">${g.title}</td>
              <td><span class="tag-label" style="background: rgba(255,255,255,0.06); text-transform: uppercase;">${g.category}</span></td>
              <td style="font-family: monospace;">${g.targetValue} ${g.unit || ''}</td>
              <td style="color: var(--text-muted); font-size: 0.82rem;">${g.completedAt ? g.completedAt.slice(0, 10) : g.endDate || '--'}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
}

/**
 * Render Achievements Unlocked in Period section
 */
function renderAchievementsBreakdown(achievements) {
  const container = document.getElementById('achievementsUnlockedContainer');
  const badge = document.getElementById('achieveUnlockedCountBadge');
  if (!container) return;

  if (badge) badge.textContent = `${achievements ? achievements.length : 0} unlocked`;

  if (!achievements || achievements.length === 0) {
    container.innerHTML = `
      <div class="report-empty-state">
        <div class="report-empty-icon">🏆</div>
        <div class="report-empty-title">No Achievements Earned</div>
        <div class="report-empty-desc">Keep tracking your study, coding, and fitness habits to unlock new milestones.</div>
      </div>
    `;
    return;
  }

  container.innerHTML = `
    <div class="table-responsive">
      <table class="reports-table">
        <thead>
          <tr>
            <th scope="col">Achievement</th>
            <th scope="col">Category</th>
            <th scope="col">Tier</th>
            <th scope="col">Unlocked (IST)</th>
          </tr>
        </thead>
        <tbody>
          ${achievements.map(a => `
            <tr>
              <td>
                <div style="display: flex; align-items: center; gap: 0.5rem;">
                  <span style="font-size: 1.15rem;">${a.icon || '🏆'}</span>
                  <div>
                    <div style="font-weight: 600;">${a.title}</div>
                    <div style="font-size: 0.78rem; color: var(--text-muted);">${a.description || ''}</div>
                  </div>
                </div>
              </td>
              <td><span class="tag-label" style="background: rgba(255,255,255,0.06);">${a.category}</span></td>
              <td><span class="tier-badge tier-${a.tier || 'bronze'}">${a.tier || 'bronze'}</span></td>
              <td style="color: var(--text-muted); font-size: 0.82rem;">${a.unlockedAt ? a.unlockedAt.slice(0, 10) : '--'}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
}

/**
 * Render subject and platform breakdowns
 */
function renderDomainBreakdowns(breakdowns) {
  const subjContainer = document.getElementById('subjectBreakdownContainer');
  const platContainer = document.getElementById('platformBreakdownContainer');

  if (subjContainer) {
    const subjects = breakdowns.learning_subjects || [];
    if (subjects.length > 0) {
      subjContainer.innerHTML = `
        <div class="table-responsive">
          <table class="reports-table">
            <thead>
              <tr>
                <th scope="col">Subject</th>
                <th scope="col">Study Time</th>
                <th scope="col">Sessions</th>
              </tr>
            </thead>
            <tbody>
              ${subjects.map(s => `
                <tr>
                  <td style="font-weight: 600;">${s.subject_name || 'General Study'}</td>
                  <td style="font-family: monospace;">${formatHoursMinutes(s.study_minutes)}</td>
                  <td style="color: var(--text-muted);">${s.sessions_count || 1}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `;
    } else {
      subjContainer.innerHTML = `
        <div class="report-empty-state">
          <div class="report-empty-icon">📖</div>
          <div class="report-empty-title">No Subject Sessions</div>
          <div class="report-empty-desc">No study sessions logged for specific subjects in this period.</div>
        </div>
      `;
    }
  }

  if (platContainer) {
    const platforms = breakdowns.coding_platforms || [];
    if (platforms.length > 0) {
      platContainer.innerHTML = `
        <div class="table-responsive">
          <table class="reports-table">
            <thead>
              <tr>
                <th scope="col">Platform</th>
                <th scope="col">Practice Time</th>
                <th scope="col">Problems</th>
              </tr>
            </thead>
            <tbody>
              ${platforms.map(p => `
                <tr>
                  <td style="font-weight: 600;">${p.platform || 'General'}</td>
                  <td style="font-family: monospace;">${formatHoursMinutes(p.coding_minutes)}</td>
                  <td style="font-family: monospace; color: var(--accent-primary, #6366f1); font-weight: 600;">${p.problems_solved || 0}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `;
    } else {
      platContainer.innerHTML = `
        <div class="report-empty-state">
          <div class="report-empty-icon">💻</div>
          <div class="report-empty-title">No Coding Sessions</div>
          <div class="report-empty-desc">No platform-specific coding practice logged in this period.</div>
        </div>
      `;
    }
  }
}

/**
 * Render daily activity logs table
 */
function renderDailyTrends(trends) {
  const tbody = document.getElementById('dailyTrendTbody');
  if (!tbody) return;

  if (!trends || trends.length === 0) {
    tbody.innerHTML = '<tr><td colspan="9" style="text-align: center; color: var(--text-muted); padding: 2rem;">No daily activity logged in this period.</td></tr>';
    return;
  }

  tbody.innerHTML = trends.map(d => `
    <tr>
      <td style="font-weight: 600; font-family: monospace;">${d.date}</td>
      <td style="font-family: monospace;">${d.study_minutes ? formatHoursMinutes(d.study_minutes) : '--'}</td>
      <td style="font-family: monospace;">${d.coding_minutes ? formatHoursMinutes(d.coding_minutes) : '--'}</td>
      <td style="font-family: monospace;">${d.coding_problems || '--'}</td>
      <td style="font-family: monospace;">${d.tasks_completed || '--'}</td>
      <td style="font-family: monospace;">${d.habits_completed || '--'}</td>
      <td style="font-family: monospace;">${d.workouts || '--'}</td>
      <td style="font-family: monospace;">${d.calories ? `${d.calories} kcal` : '--'}</td>
      <td style="font-family: monospace;">${d.weight_kg !== null ? `${d.weight_kg} kg` : '--'}</td>
    </tr>
  `).join('');
}

/**
 * Load and render progress report from backend
 */
async function loadReport() {
  const loadingOverlay = document.getElementById('reportLoadingOverlay');
  const contentWrapper = document.getElementById('reportContentWrapper');
  const errorCard = document.getElementById('reportErrorCard');
  const errorMsg = document.getElementById('reportErrorMessage');

  if (loadingOverlay) loadingOverlay.classList.remove('hidden');
  if (contentWrapper) contentWrapper.classList.add('hidden');
  if (errorCard) errorCard.classList.add('hidden');

  try {
    const params = {};
    if (state.activePeriod === 'custom') {
      params.start_date = state.startDate;
      params.end_date = state.endDate;
    } else {
      params.period = state.activePeriod;
    }

    const res = await reportsService.getProgressReport(params);
    const data = (res && res.data) ? res.data : res;
    state.reportData = data;

    // Render all components
    renderBoundaries(data);
    renderScorecard(data.scorecard);
    renderKpiCards(data.metrics);
    renderSummaryTable(data.metrics);
    renderGoalsBreakdown(data.breakdowns?.completed_goals);
    renderAchievementsBreakdown(data.breakdowns?.unlocked_achievements);
    renderDomainBreakdowns(data.breakdowns || {});
    renderDailyTrends(data.daily_trends);

    if (loadingOverlay) loadingOverlay.classList.add('hidden');
    if (contentWrapper) contentWrapper.classList.remove('hidden');
  } catch (err) {
    console.error('Failed to load progress report:', err);
    if (loadingOverlay) loadingOverlay.classList.add('hidden');
    if (errorCard) {
      errorCard.classList.remove('hidden');
      if (errorMsg) errorMsg.textContent = err.message || 'Failed to load progress report.';
    }
  }
}

/**
 * Bind UI event handlers
 */
function initEvents() {
  // 1. Period presets buttons
  const presetButtons = document.querySelectorAll('.preset-pill-btn');
  presetButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      presetButtons.forEach(b => {
        b.classList.remove('active');
        b.setAttribute('aria-selected', 'false');
      });
      btn.classList.add('active');
      btn.setAttribute('aria-selected', 'true');

      state.activePeriod = btn.dataset.period;
      loadReport();
    });
  });

  // 2. Custom date range form
  const customForm = document.getElementById('customRangeForm');
  if (customForm) {
    customForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const sInput = document.getElementById('reportStartDate');
      const eInput = document.getElementById('reportEndDate');

      if (!sInput.value || !eInput.value) {
        showToast('Please select both start and end dates', 'error');
        return;
      }

      if (sInput.value > eInput.value) {
        showToast('Start date cannot be after end date', 'error');
        return;
      }

      presetButtons.forEach(b => {
        b.classList.remove('active');
        b.setAttribute('aria-selected', 'false');
      });

      state.activePeriod = 'custom';
      state.startDate = sInput.value;
      state.endDate = eInput.value;
      loadReport();
    });
  }

  // 3. Export CSV button
  const exportBtn = document.getElementById('exportReportCsvBtn');
  if (exportBtn) {
    exportBtn.addEventListener('click', async () => {
      try {
        exportBtn.disabled = true;
        exportBtn.innerHTML = '<span class="btn-spinner" aria-hidden="true"></span> Exporting...';

        const params = {};
        if (state.activePeriod === 'custom') {
          params.start_date = state.startDate;
          params.end_date = state.endDate;
        } else {
          params.period = state.activePeriod;
        }

        await reportsService.downloadReportCsv(params);
        showToast('Progress report CSV downloaded successfully!', 'success');
      } catch (err) {
        showToast(`Export failed: ${err.message}`, 'error');
      } finally {
        exportBtn.disabled = false;
        exportBtn.innerHTML = `
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
            <polyline points="7 10 12 15 17 10"/>
            <line x1="12" y1="15" x2="12" y2="3"/>
          </svg>
          Export CSV
        `;
      }
    });
  }

  // 4. Print button
  const printBtn = document.getElementById('printReportBtn');
  if (printBtn) {
    printBtn.addEventListener('click', () => {
      window.print();
    });
  }

  // 5. Refresh button
  const refreshBtn = document.getElementById('refreshReportBtn');
  if (refreshBtn) {
    refreshBtn.addEventListener('click', () => {
      loadReport();
    });
  }

  // 6. Retry button
  const retryBtn = document.getElementById('retryReportBtn');
  if (retryBtn) {
    retryBtn.addEventListener('click', () => {
      loadReport();
    });
  }
}

// Initialize on DOM load
document.addEventListener('DOMContentLoaded', () => {
  if (!authService.isAuthenticated()) {
    window.location.href = '/login';
    return;
  }
  renderNavbar();
  initEvents();
  loadReport();
});
