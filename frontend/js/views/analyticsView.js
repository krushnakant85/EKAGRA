import { authService } from '../services/authService.js';
import { analyticsService } from '../services/analyticsService.js';
import { formatDuration } from '../core/utils.js';

/**
 * Helper to escape HTML strings safely
 */
function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

class AnalyticsView {
  constructor() {
    this.currentPeriod = 'last_7_days';
    this.customStartDate = '';
    this.customEndDate = '';
    this.activeReportType = 'weekly';
  }

  getTodayString() {
    const d = new Date();
    const pad = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  async init() {
    // 1. Auth Guard
    if (!authService.isAuthenticated()) {
      window.location.href = 'login.html';
      return;
    }

    // 2. User Nav Pill
    const user = authService.getUser();
    const userAvatarEl = document.getElementById('userAvatarInitials');
    if (userAvatarEl && user) {
      userAvatarEl.textContent = (user.full_name ? user.full_name[0] : (user.email ? user.email[0] : 'S')).toUpperCase();
    }

    const logoutBtn = document.getElementById('logoutBtn') || document.getElementById('logout-btn');
    if (logoutBtn) {
      logoutBtn.addEventListener('click', () => authService.logout());
    }

    // 3. Set default dates for custom inputs
    const today = this.getTodayString();
    const startInput = document.getElementById('customStartDate');
    const endInput = document.getElementById('customEndDate');
    if (startInput && endInput) {
      startInput.max = today;
      endInput.max = today;
      endInput.value = today;
      const weekAgo = new Date();
      weekAgo.setDate(weekAgo.getDate() - 6);
      const pad = n => String(n).padStart(2, '0');
      startInput.value = `${weekAgo.getFullYear()}-${pad(weekAgo.getMonth() + 1)}-${pad(weekAgo.getDate())}`;
    }

    // 4. Bind event listeners
    this.bindEvents();

    // 5. Load and render all data
    await this.loadAllData();
  }

  bindEvents() {
    // Period selection buttons
    const periodButtonsGroup = document.getElementById('periodButtonsGroup');
    if (periodButtonsGroup) {
      periodButtonsGroup.addEventListener('click', (e) => {
        const btn = e.target.closest('.period-btn');
        if (!btn) return;
        periodButtonsGroup.querySelectorAll('.period-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.currentPeriod = btn.dataset.period;
        this.customStartDate = '';
        this.customEndDate = '';
        this.loadAllData();
      });
    }

    // Custom date apply button
    const applyCustomDateBtn = document.getElementById('applyCustomDateBtn');
    if (applyCustomDateBtn) {
      applyCustomDateBtn.addEventListener('click', () => {
        const s = document.getElementById('customStartDate')?.value;
        const e = document.getElementById('customEndDate')?.value;
        if (!s || !e) {
          this.showToast('Please select both start and end dates', 'error');
          return;
        }
        if (s > e) {
          this.showToast('Start date cannot be after end date', 'error');
          return;
        }
        document.querySelectorAll('#periodButtonsGroup .period-btn').forEach(b => b.classList.remove('active'));
        this.currentPeriod = 'custom';
        this.customStartDate = s;
        this.customEndDate = e;
        this.loadAllData();
      });
    }

    // Refresh Snapshot button
    const refreshSnapshotBtn = document.getElementById('refreshSnapshotBtn');
    if (refreshSnapshotBtn) {
      refreshSnapshotBtn.addEventListener('click', async () => {
        try {
          refreshSnapshotBtn.disabled = true;
          const today = this.getTodayString();
          await analyticsService.refreshSnapshot(today);
          this.showToast('Precomputed daily snapshot updated from live tables', 'success');
          await this.loadAllData();
        } catch (err) {
          this.showToast(err.message || 'Failed to refresh snapshot', 'error');
        } finally {
          refreshSnapshotBtn.disabled = false;
        }
      });
    }

    // Export CSV button
    const exportCsvBtn = document.getElementById('exportCsvBtn');
    if (exportCsvBtn) {
      exportCsvBtn.addEventListener('click', async () => {
        try {
          exportCsvBtn.disabled = true;
          let s = this.customStartDate;
          let e = this.customEndDate;
          if (this.currentPeriod !== 'custom') {
            const today = new Date();
            const pad = n => String(n).padStart(2, '0');
            e = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
            const past = new Date(today);
            if (this.currentPeriod === 'today') past.setDate(today.getDate());
            else if (this.currentPeriod === 'last_30_days') past.setDate(today.getDate() - 29);
            else if (this.currentPeriod === 'last_90_days') past.setDate(today.getDate() - 89);
            else past.setDate(today.getDate() - 6);
            s = `${past.getFullYear()}-${pad(past.getMonth() + 1)}-${pad(past.getDate())}`;
          }
          await analyticsService.exportCsv(s, e);
          this.showToast('CSV export downloaded successfully', 'success');
        } catch (err) {
          this.showToast(err.message || 'Export failed', 'error');
        } finally {
          exportCsvBtn.disabled = false;
        }
      });
    }

    // Report tabs
    const tabWeeklyReport = document.getElementById('tabWeeklyReport');
    const tabMonthlyReport = document.getElementById('tabMonthlyReport');
    if (tabWeeklyReport && tabMonthlyReport) {
      tabWeeklyReport.addEventListener('click', () => {
        tabWeeklyReport.classList.add('active');
        tabMonthlyReport.classList.remove('active');
        this.activeReportType = 'weekly';
        this.loadReport();
      });
      tabMonthlyReport.addEventListener('click', () => {
        tabMonthlyReport.classList.add('active');
        tabWeeklyReport.classList.remove('active');
        this.activeReportType = 'monthly';
        this.loadReport();
      });
    }
  }

  getQueryParams() {
    if (this.currentPeriod === 'custom') {
      return { start_date: this.customStartDate, end_date: this.customEndDate };
    }
    return { period: this.currentPeriod };
  }

  async loadAllData() {
    const params = this.getQueryParams();

    try {
      // Parallel fetch for speed
      const [
        summary,
        trends,
        timeDist,
        learning,
        coding,
        fitness,
        goals,
        comparison,
        insights
      ] = await Promise.all([
        analyticsService.getSummary(params),
        analyticsService.getTrends(params),
        analyticsService.getTimeDistribution(params),
        analyticsService.getLearningAnalytics(params),
        analyticsService.getCodingAnalytics(params),
        analyticsService.getFitnessAnalytics(params),
        analyticsService.getGoalAnalytics(),
        analyticsService.getWeeklyComparison(),
        analyticsService.getInsights(params)
      ]);

      this.renderSummary(summary);
      this.renderProductivityScore(summary.productivity_score);
      this.renderTrends(trends);
      this.renderTimeDistribution(timeDist);
      this.renderBreakdowns(learning, coding, fitness, goals);
      this.renderComparison(comparison);
      this.renderInsights(insights);
      this.loadReport();
    } catch (err) {
      console.error('Error loading analytics:', err);
      this.showToast(err.message || 'Failed to load analytics', 'error');
    }
  }

  // ==========================================================================
  // RENDER SUMMARY KPIS
  // ==========================================================================

  renderSummary(summary) {
    if (!summary) return;
    const { learning, coding, tasks, habits, fitness, activity, nutrition, weight } = summary;

    // Study
    const studyHoursEl = document.getElementById('kpiStudyHours');
    const studySubEl = document.getElementById('kpiStudySub');
    if (studyHoursEl) {
      studyHoursEl.textContent = learning.study_minutes ? formatDuration(learning.study_minutes) : formatDuration(learning.study_hours * 60);
    }
    if (studySubEl) {
      studySubEl.textContent = `${learning.sessions} sessions • avg ${learning.average_session_minutes}m`;
    }

    // Coding
    const codingProblemsEl = document.getElementById('kpiCodingProblems');
    const codingSubEl = document.getElementById('kpiCodingSub');
    if (codingProblemsEl) {
      codingProblemsEl.textContent = `${coding.problems_solved}`;
    }
    if (codingSubEl) {
      codingSubEl.textContent = `${coding.coding_hours}h coded across ${coding.days_active} active days`;
    }

    // Tasks
    const tasksCompletedEl = document.getElementById('kpiTasksCompleted');
    const tasksSubEl = document.getElementById('kpiTasksSub');
    if (tasksCompletedEl) {
      tasksCompletedEl.textContent = `${tasks.completed}`;
    }
    if (tasksSubEl) {
      tasksSubEl.textContent = `${tasks.completion_rate}% rate • ${tasks.pending} pending`;
    }

    // Habits
    const habitsCompletedEl = document.getElementById('kpiHabitsCompleted');
    const habitsSubEl = document.getElementById('kpiHabitsSub');
    if (habitsCompletedEl) {
      habitsCompletedEl.textContent = `${habits.completed}`;
    }
    if (habitsSubEl) {
      habitsSubEl.textContent = `${habits.completion_rate}% rate • ${habits.current_streak_best} streak best`;
    }

    // Fitness
    const fitnessWorkoutsEl = document.getElementById('kpiFitnessWorkouts');
    const fitnessSubEl = document.getElementById('kpiFitnessSub');
    if (fitnessWorkoutsEl) {
      fitnessWorkoutsEl.textContent = `${fitness.workouts}`;
    }
    if (fitnessSubEl) {
      fitnessSubEl.textContent = `${fitness.sets} sets • ${fitness.volume_kg.toLocaleString()} kg volume`;
    }

    // Activity
    const stepsEl = document.getElementById('kpiSteps');
    const stepsSubEl = document.getElementById('kpiStepsSub');
    if (stepsEl) {
      stepsEl.textContent = Number(activity.steps || 0).toLocaleString();
    }
    if (stepsSubEl) {
      stepsSubEl.textContent = `${activity.active_days} active days tracked`;
    }

    // Nutrition
    const caloriesEl = document.getElementById('kpiCalories');
    const caloriesSubEl = document.getElementById('kpiCaloriesSub');
    if (caloriesEl) {
      caloriesEl.textContent = `${Math.round(nutrition.calories_consumed || 0).toLocaleString()} kcal`;
    }
    if (caloriesSubEl) {
      caloriesSubEl.textContent = `${nutrition.protein_g}g P • ${nutrition.carbs_g}g C • ${nutrition.fat_g}g F`;
    }

    // Weight
    const weightEl = document.getElementById('kpiWeight');
    const weightSubEl = document.getElementById('kpiWeightSub');
    if (weightEl) {
      weightEl.textContent = weight.ending_weight_kg !== null ? `${weight.ending_weight_kg} kg` : '-- kg';
    }
    if (weightSubEl) {
      if (weight.change_kg !== null) {
        const sign = weight.change_kg > 0 ? '+' : '';
        weightSubEl.textContent = `${sign}${weight.change_kg} kg net change`;
      } else {
        weightSubEl.textContent = 'No records in period';
      }
    }
  }

  // ==========================================================================
  // RENDER PRODUCTIVITY SCORE (OPTIONAL & TRANSPARENT)
  // ==========================================================================

  renderProductivityScore(scoreData) {
    const section = document.getElementById('productivityScoreSection');
    if (!section) return;

    if (!scoreData || !scoreData.is_enabled) {
      section.style.display = 'none';
      return;
    }

    section.style.display = 'flex';
    const scoreNum = document.getElementById('scoreNumber');
    if (scoreNum) scoreNum.textContent = scoreData.score;

    const grid = document.getElementById('scoreComponentsGrid');
    if (grid) {
      const comps = [
        { label: 'Study', val: scoreData.components?.study_progress ?? 0, weight: scoreData.weights?.study || 0.35 },
        { label: 'Coding', val: scoreData.components?.coding_progress ?? 0, weight: scoreData.weights?.coding || 0.25 },
        { label: 'Habits', val: scoreData.components?.habit_progress ?? 0, weight: scoreData.weights?.habits || 0.20 },
        { label: 'Tasks', val: scoreData.components?.task_progress ?? 0, weight: scoreData.weights?.tasks || 0.10 },
        { label: 'Fitness', val: scoreData.components?.fitness_progress ?? 0, weight: scoreData.weights?.fitness || 0.10 }
      ];

      grid.innerHTML = comps.map(c => `
        <div class="score-component-item">
          <div class="score-comp-label">
            <span>${c.label} (${Math.round(c.weight * 100)}%)</span>
            <span>${c.val}%</span>
          </div>
          <div class="score-comp-bar-bg">
            <div class="score-comp-bar-fill" style="width: ${c.val}%;"></div>
          </div>
        </div>
      `).join('');
    }
  }

  // ==========================================================================
  // RENDER TREND CHARTS
  // ==========================================================================

  renderTrends(trends) {
    if (!Array.isArray(trends) || trends.length === 0) return;

    // 1. Study vs Coding Hours
    this.renderStudyCodingChart(trends);

    // 2. Task & Habit Consistency
    this.renderTaskHabitChart(trends);

    // 3. Daily Calorie Intake
    this.renderCalorieChart(trends);

    // 4. Weight Progression
    this.renderWeightChart(trends);
  }

  renderStudyCodingChart(trends) {
    const wrapper = document.getElementById('studyCodingChartWrapper');
    if (!wrapper) return;

    const data = trends.map(t => ({
      date: t.date,
      studyHours: Math.round((Number(t.study_minutes || 0) / 60) * 10) / 10,
      codingHours: Math.round((Number(t.coding_minutes || 0) / 60) * 10) / 10
    }));

    const maxVal = Math.max(1, ...data.map(d => Math.max(d.studyHours, d.codingHours)));
    wrapper.innerHTML = this.buildDualBarSvg(data, 'studyHours', 'codingHours', maxVal, '#38bdf8', '#818cf8', 'h');
  }

  renderTaskHabitChart(trends) {
    const wrapper = document.getElementById('taskHabitChartWrapper');
    if (!wrapper) return;

    const data = trends.map(t => ({
      date: t.date,
      tasks: Number(t.tasks_completed || 0),
      habits: Number(t.habits_completed || 0)
    }));

    const maxVal = Math.max(1, ...data.map(d => Math.max(d.tasks, d.habits)));
    wrapper.innerHTML = this.buildDualBarSvg(data, 'tasks', 'habits', maxVal, '#10b981', '#f59e0b', '');
  }

  buildDualBarSvg(data, key1, key2, maxVal, color1, color2, unit) {
    const width = 500;
    const height = 220;
    const padding = { top: 20, right: 20, bottom: 35, left: 35 };
    const chartW = width - padding.left - padding.right;
    const chartH = height - padding.top - padding.bottom;

    const n = data.length;
    const groupW = chartW / n;
    const barW = Math.max(3, Math.min(14, (groupW - 6) / 2));

    // Gridlines (4 levels)
    let gridLinesSvg = '';
    for (let i = 0; i <= 4; i++) {
      const y = padding.top + chartH - (i / 4) * chartH;
      const labelVal = Math.round((i / 4) * maxVal * 10) / 10;
      gridLinesSvg += `
        <line x1="${padding.left}" y1="${y}" x2="${width - padding.right}" y2="${y}" stroke="rgba(255,255,255,0.06)" stroke-dasharray="3,3"/>
        <text x="${padding.left - 6}" y="${y + 3}" fill="#64748b" font-size="9" text-anchor="end">${labelVal}</text>
      `;
    }

    // Bars
    let barsSvg = '';
    data.forEach((d, idx) => {
      const groupX = padding.left + idx * groupW + (groupW / 2);
      const v1 = d[key1] || 0;
      const v2 = d[key2] || 0;
      const h1 = (v1 / maxVal) * chartH;
      const h2 = (v2 / maxVal) * chartH;

      const x1 = groupX - barW - 1;
      const y1 = padding.top + chartH - h1;
      const x2 = groupX + 1;
      const y2 = padding.top + chartH - h2;

      barsSvg += `
        <rect x="${x1}" y="${y1}" width="${barW}" height="${Math.max(1, h1)}" fill="${color1}" rx="2">
          <title>${d.date}: ${v1}${unit}</title>
        </rect>
        <rect x="${x2}" y="${y2}" width="${barW}" height="${Math.max(1, h2)}" fill="${color2}" rx="2">
          <title>${d.date}: ${v2}${unit}</title>
        </rect>
      `;

      // Label x-axis sparingly
      const step = Math.ceil(n / 7);
      if (idx % step === 0 || idx === n - 1) {
        const shortDate = d.date.slice(5);
        barsSvg += `
          <text x="${groupX}" y="${height - 10}" fill="#94a3b8" font-size="9" text-anchor="middle">${shortDate}</text>
        `;
      }
    });

    return `
      <svg viewBox="0 0 ${width} ${height}" preserveAspectRatio="none">
        ${gridLinesSvg}
        ${barsSvg}
      </svg>
    `;
  }

  renderCalorieChart(trends) {
    const wrapper = document.getElementById('calorieChartWrapper');
    if (!wrapper) return;

    const data = trends.map(t => ({
      date: t.date,
      calories: Number(t.calories || 0)
    }));

    const maxVal = Math.max(2500, ...data.map(d => d.calories));
    const width = 500;
    const height = 220;
    const padding = { top: 20, right: 20, bottom: 35, left: 45 };
    const chartW = width - padding.left - padding.right;
    const chartH = height - padding.top - padding.bottom;

    const n = data.length;
    const stepX = chartW / Math.max(1, n - 1);

    // Target reference line at 2200
    const targetY = padding.top + chartH - (2200 / maxVal) * chartH;
    const targetLineSvg = `
      <line x1="${padding.left}" y1="${targetY}" x2="${width - padding.right}" y2="${targetY}" stroke="rgba(255,255,255,0.3)" stroke-dasharray="4,4"/>
      <text x="${width - padding.right}" y="${targetY - 4}" fill="#94a3b8" font-size="8" text-anchor="end">Target (2200 kcal)</text>
    `;

    // Line path
    const points = data.map((d, i) => {
      const x = padding.left + i * stepX;
      const y = padding.top + chartH - (d.calories / maxVal) * chartH;
      return { x, y, cal: d.calories, date: d.date };
    });

    const pathD = points.reduce((acc, p, i) => `${acc} ${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`, '');
    const areaD = `${pathD} L ${points[points.length - 1].x} ${padding.top + chartH} L ${points[0].x} ${padding.top + chartH} Z`;

    const dotsSvg = points.map(p => `
      <circle cx="${p.x}" cy="${p.y}" r="${n > 30 ? 2 : 3.5}" fill="#f97316" stroke="#0f172a" stroke-width="1.5">
        <title>${p.date}: ${p.cal} kcal</title>
      </circle>
    `).join('');

    const labelsSvg = points.filter((_, i) => i % Math.ceil(n / 7) === 0 || i === n - 1).map(p => `
      <text x="${p.x}" y="${height - 10}" fill="#94a3b8" font-size="9" text-anchor="middle">${p.date.slice(5)}</text>
    `).join('');

    wrapper.innerHTML = `
      <svg viewBox="0 0 ${width} ${height}" preserveAspectRatio="none">
        <defs>
          <linearGradient id="calGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#f97316" stop-opacity="0.3"/>
            <stop offset="100%" stop-color="#f97316" stop-opacity="0.0"/>
          </linearGradient>
        </defs>
        ${targetLineSvg}
        <path d="${areaD}" fill="url(#calGrad)"/>
        <path d="${pathD}" fill="none" stroke="#f97316" stroke-width="2.5" stroke-linecap="round"/>
        ${dotsSvg}
        ${labelsSvg}
      </svg>
    `;
  }

  renderWeightChart(trends) {
    const wrapper = document.getElementById('weightChartWrapper');
    if (!wrapper) return;

    const data = trends.map(t => ({
      date: t.date,
      weight: t.weight_kg !== null && t.weight_kg !== undefined ? Number(t.weight_kg) : null
    }));

    const validWeights = data.filter(d => d.weight !== null).map(d => d.weight);
    if (validWeights.length === 0) {
      wrapper.innerHTML = '<div class="chart-empty-msg">No scale weight recorded in this period</div>';
      return;
    }

    const minWeight = Math.floor(Math.min(...validWeights) - 1);
    const maxWeight = Math.ceil(Math.max(...validWeights) + 1);
    const range = Math.max(1, maxWeight - minWeight);

    const width = 500;
    const height = 220;
    const padding = { top: 20, right: 20, bottom: 35, left: 40 };
    const chartW = width - padding.left - padding.right;
    const chartH = height - padding.top - padding.bottom;

    const n = data.length;
    const stepX = chartW / Math.max(1, n - 1);

    // Points with actual weight only
    const validPoints = [];
    data.forEach((d, i) => {
      if (d.weight !== null) {
        const x = padding.left + i * stepX;
        const y = padding.top + chartH - ((d.weight - minWeight) / range) * chartH;
        validPoints.push({ x, y, weight: d.weight, date: d.date });
      }
    });

    const pathD = validPoints.reduce((acc, p, i) => `${acc} ${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`, '');
    const dotsSvg = validPoints.map(p => `
      <circle cx="${p.x}" cy="${p.y}" r="4" fill="#a855f7" stroke="#0f172a" stroke-width="2">
        <title>${p.date}: ${p.weight} kg</title>
      </circle>
    `).join('');

    const labelsSvg = data.filter((_, i) => i % Math.ceil(n / 7) === 0 || i === n - 1).map((d, i) => {
      const x = padding.left + data.indexOf(d) * stepX;
      return `<text x="${x}" y="${height - 10}" fill="#94a3b8" font-size="9" text-anchor="middle">${d.date.slice(5)}</text>`;
    }).join('');

    wrapper.innerHTML = `
      <svg viewBox="0 0 ${width} ${height}" preserveAspectRatio="none">
        <path d="${pathD}" fill="none" stroke="#a855f7" stroke-width="2.5" stroke-linecap="round"/>
        ${dotsSvg}
        ${labelsSvg}
      </svg>
    `;
  }

  // ==========================================================================
  // RENDER TIME DISTRIBUTION
  // ==========================================================================

  renderTimeDistribution(dist) {
    const donutWrapper = document.getElementById('timeDistDonutWrapper');
    const barsWrapper = document.getElementById('timeDistBarsWrapper');
    const legend = document.getElementById('timeDistLegend');
    if (!dist || !donutWrapper || !barsWrapper) return;

    const s = dist.study_percentage || 0;
    const c = dist.coding_percentage || 0;
    const f = dist.fitness_percentage || 0;
    const tot = dist.total_tracked_hours || 0;
    const studyHours = Math.round(((dist.study_minutes || 0) / 60) * 10) / 10;
    const codingHours = Math.round(((dist.coding_minutes || 0) / 60) * 10) / 10;
    const fitnessHours = Math.round(((dist.fitness_minutes || 0) / 60) * 10) / 10;

    if (tot === 0) {
      donutWrapper.innerHTML = '<div class="chart-empty-msg">No tracked time</div>';
      barsWrapper.innerHTML = '<div style="color: var(--text-muted); font-size: 0.85rem;">Log study sessions, coding logs, or workouts to view time distribution.</div>';
      return;
    }

    // Donut chart via SVG stroke-dasharray
    const radius = 70;
    const circ = 2 * Math.PI * radius;
    const studyLen = (s / 100) * circ;
    const codingLen = (c / 100) * circ;
    const fitnessLen = (f / 100) * circ;

    donutWrapper.innerHTML = `
      <svg viewBox="0 0 200 200" width="200" height="200">
        <circle cx="100" cy="100" r="${radius}" fill="none" stroke="rgba(255,255,255,0.06)" stroke-width="24"/>
        <circle cx="100" cy="100" r="${radius}" fill="none" stroke="#38bdf8" stroke-width="24"
          stroke-dasharray="${studyLen} ${circ - studyLen}" stroke-dashoffset="0" transform="rotate(-90 100 100)"/>
        <circle cx="100" cy="100" r="${radius}" fill="none" stroke="#818cf8" stroke-width="24"
          stroke-dasharray="${codingLen} ${circ - codingLen}" stroke-dashoffset="${-studyLen}" transform="rotate(-90 100 100)"/>
        <circle cx="100" cy="100" r="${radius}" fill="none" stroke="#ec4899" stroke-width="24"
          stroke-dasharray="${fitnessLen} ${circ - fitnessLen}" stroke-dashoffset="${-(studyLen + codingLen)}" transform="rotate(-90 100 100)"/>
        <text x="100" y="96" fill="#f8fafc" font-size="20" font-weight="700" text-anchor="middle">${tot}h</text>
        <text x="100" y="114" fill="#94a3b8" font-size="10" text-anchor="middle">Total Tracked</text>
      </svg>
    `;

    barsWrapper.innerHTML = `
      <div class="breakdown-row">
        <div class="breakdown-row-header">
          <span class="breakdown-name" style="color: #38bdf8;">Study (${studyHours}h)</span>
          <span class="breakdown-val">${s}%</span>
        </div>
        <div class="breakdown-progress-bar">
          <div class="breakdown-progress-fill" style="width: ${s}%; background: #38bdf8;"></div>
        </div>
      </div>
      <div class="breakdown-row">
        <div class="breakdown-row-header">
          <span class="breakdown-name" style="color: #818cf8;">Coding (${codingHours}h)</span>
          <span class="breakdown-val">${c}%</span>
        </div>
        <div class="breakdown-progress-bar">
          <div class="breakdown-progress-fill" style="width: ${c}%; background: #818cf8;"></div>
        </div>
      </div>
      <div class="breakdown-row">
        <div class="breakdown-row-header">
          <span class="breakdown-name" style="color: #ec4899;">Fitness (${fitnessHours}h)</span>
          <span class="breakdown-val">${f}%</span>
        </div>
        <div class="breakdown-progress-bar">
          <div class="breakdown-progress-fill" style="width: ${f}%; background: #ec4899;"></div>
        </div>
      </div>
    `;

    if (legend) {
      legend.innerHTML = `
        <span class="legend-item"><span class="legend-color" style="background: #38bdf8;"></span> Study: ${s}%</span>
        <span class="legend-item"><span class="legend-color" style="background: #818cf8;"></span> Coding: ${c}%</span>
        <span class="legend-item"><span class="legend-color" style="background: #ec4899;"></span> Fitness: ${f}%</span>
      `;
    }
  }

  // ==========================================================================
  // RENDER DOMAIN BREAKDOWNS
  // ==========================================================================

  renderBreakdowns(learning, coding, fitness, goals) {
    // 1. Subjects
    const subjectList = document.getElementById('subjectBreakdownList');
    if (subjectList) {
      const subs = learning?.subject_breakdown || [];
      if (subs.length === 0) {
        subjectList.innerHTML = '<div class="chart-empty-msg">No subject sessions logged</div>';
      } else {
        subjectList.innerHTML = subs.slice(0, 5).map(s => `
          <div class="breakdown-row">
            <div class="breakdown-row-header">
              <span class="breakdown-name">${escapeHtml(s.subject_name)}</span>
              <span class="breakdown-val">${Math.round(s.study_minutes / 60 * 10) / 10}h (${s.percentage}%)</span>
            </div>
            <div class="breakdown-progress-bar">
              <div class="breakdown-progress-fill" style="width: ${s.percentage}%; background: #38bdf8;"></div>
            </div>
          </div>
        `).join('');
      }
    }

    // 2. Coding Platform & Topic
    const codingList = document.getElementById('codingBreakdownList');
    if (codingList) {
      const plats = coding?.platform_breakdown || [];
      const topics = coding?.topic_breakdown || [];
      if (plats.length === 0 && topics.length === 0) {
        codingList.innerHTML = '<div class="chart-empty-msg">No coding logs in this period</div>';
      } else {
        const topPlats = plats.slice(0, 3).map(p => `
          <div class="breakdown-row">
            <div class="breakdown-row-header">
              <span class="breakdown-name">${escapeHtml(p.platform)}</span>
              <span class="breakdown-val">${p.problems_solved} solved (${p.percentage}%)</span>
            </div>
            <div class="breakdown-progress-bar">
              <div class="breakdown-progress-fill" style="width: ${p.percentage}%; background: #818cf8;"></div>
            </div>
          </div>
        `).join('');

        const topTopics = topics.slice(0, 2).map(t => `
          <div class="breakdown-row">
            <div class="breakdown-row-header">
              <span class="breakdown-name">Topic: ${escapeHtml(t.topic)}</span>
              <span class="breakdown-val">${t.problems_solved} solved</span>
            </div>
            <div class="breakdown-progress-bar">
              <div class="breakdown-progress-fill" style="width: ${t.percentage}%; background: #6366f1;"></div>
            </div>
          </div>
        `).join('');

        codingList.innerHTML = topPlats + topTopics;
      }
    }

    // 3. Fitness Muscle Groups
    const muscleList = document.getElementById('muscleBreakdownList');
    if (muscleList) {
      const muscles = fitness?.muscle_group_distribution || [];
      if (muscles.length === 0) {
        muscleList.innerHTML = '<div class="chart-empty-msg">No workout sets logged</div>';
      } else {
        muscleList.innerHTML = muscles.slice(0, 5).map(m => `
          <div class="breakdown-row">
            <div class="breakdown-row-header">
              <span class="breakdown-name">${escapeHtml(m.muscle_group)}</span>
              <span class="breakdown-val">${m.sets} sets (${m.percentage}%)</span>
            </div>
            <div class="breakdown-progress-bar">
              <div class="breakdown-progress-fill" style="width: ${m.percentage}%; background: #ec4899;"></div>
            </div>
          </div>
        `).join('');
      }
    }

    // 4. Goals Progress
    const goalsList = document.getElementById('goalsBreakdownList');
    if (goalsList) {
      const cats = goals?.category_breakdown || [];
      if (cats.length === 0) {
        goalsList.innerHTML = '<div class="chart-empty-msg">No goals configured</div>';
      } else {
        goalsList.innerHTML = cats.map(c => `
          <div class="breakdown-row">
            <div class="breakdown-row-header">
              <span class="breakdown-name" style="text-transform: capitalize;">${escapeHtml(c.category)} (${c.count} goals)</span>
              <span class="breakdown-val">${c.average_progress}% avg</span>
            </div>
            <div class="breakdown-progress-bar">
              <div class="breakdown-progress-fill" style="width: ${c.average_progress}%; background: #10b981;"></div>
            </div>
          </div>
        `).join('');
      }
    }
  }

  // ==========================================================================
  // RENDER WEEKLY COMPARISON
  // ==========================================================================

  renderComparison(comparison) {
    if (!comparison) return;
    const label = document.getElementById('comparisonPeriodLabel');
    const tbody = document.getElementById('comparisonTbody');
    if (!tbody) return;

    const currentP = comparison.current_period || comparison.current_week;
    const prevP = comparison.previous_period || comparison.previous_week;
    if (label && currentP && prevP) {
      label.textContent = `${currentP.start_date} to ${currentP.end_date} vs ${prevP.start_date} to ${prevP.end_date}`;
    }

    const rows = [
      { name: 'Study Hours', key: 'study_hours', unit: 'h' },
      { name: 'Coding Problems', key: 'coding_problems', unit: '' },
      { name: 'Completed Tasks', key: 'tasks_completed', unit: '' },
      { name: 'Completed Habits', key: 'habits_completed', unit: '' },
      { name: 'Workouts', key: 'workouts', unit: '' },
      { name: 'Step Count', key: 'steps', unit: '' },
      { name: 'Calories Consumed', key: 'calories_consumed', unit: ' kcal' }
    ];

    tbody.innerHTML = rows.map(r => {
      const item = comparison[r.key] || { current: 0, previous: 0, change: 0, change_percentage: null };
      const cur = item.current !== null && item.current !== undefined ? item.current : '--';
      const prev = item.previous !== null && item.previous !== undefined ? item.previous : '--';
      const diff = item.change !== null && item.change !== undefined ? item.change : 0;
      const pct = item.change_percentage;

      let badgeClass = 'delta-neutral';
      let sign = '';
      if (diff > 0) {
        badgeClass = 'delta-positive';
        sign = '+';
      } else if (diff < 0) {
        badgeClass = 'delta-negative';
      }

      const pctDisplay = pct !== null && pct !== undefined ? `${sign}${pct}%` : 'N/A';

      return `
        <tr>
          <td style="font-weight: 500;">${r.name}</td>
          <td>${cur}${cur !== '--' ? r.unit : ''}</td>
          <td>${prev}${prev !== '--' ? r.unit : ''}</td>
          <td>
            <span class="delta-badge ${badgeClass}">${sign}${diff}${r.unit}</span>
          </td>
          <td>
            <span class="delta-badge ${badgeClass}">${pctDisplay}</span>
          </td>
        </tr>
      `;
    }).join('');
  }

  // ==========================================================================
  // RENDER INSIGHTS
  // ==========================================================================

  renderInsights(insightsData) {
    const list = document.getElementById('insightsList');
    if (!list) return;

    const insights = insightsData?.insights || [];
    if (insights.length === 0) {
      list.innerHTML = `
        <li class="insight-item">
          <span class="insight-item-icon">ℹ️</span>
          <span>Insufficient activity data recorded during this period for statistical observations.</span>
        </li>
      `;
      return;
    }

    list.innerHTML = insights.map(item => `
      <li class="insight-item">
        <span class="insight-item-icon">📈</span>
        <span>${escapeHtml(item)}</span>
      </li>
    `).join('');
  }

  // ==========================================================================
  // RENDER STRUCTURED REPORTS
  // ==========================================================================

  async loadReport() {
    const container = document.getElementById('reportViewerContent');
    if (!container) return;

    try {
      container.innerHTML = '<div style="color: var(--text-muted); padding: 1rem;">Loading structured report...</div>';

      if (this.activeReportType === 'weekly') {
        const report = await analyticsService.getWeeklyReport();
        this.renderWeeklyReport(report, container);
      } else {
        const now = new Date();
        const report = await analyticsService.getMonthlyReport(now.getFullYear(), now.getMonth() + 1);
        this.renderMonthlyReport(report, container);
      }
    } catch (err) {
      container.innerHTML = `<div style="color: #ef4444; padding: 1rem;">Failed to load report: ${escapeHtml(err.message)}</div>`;
    }
  }

  renderWeeklyReport(report, container) {
    if (!report || !report.summary) return;
    const period = report.period || report.week || {};
    const summary = report.summary;
    const { learning, coding, tasks, habits, fitness, activity, nutrition, weight } = summary;

    container.innerHTML = `
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1.25rem; border-bottom: 1px solid rgba(255,255,255,0.06); padding-bottom: 0.75rem;">
        <div>
          <h4 style="margin: 0; font-size: 1.1rem; color: #fff;">Weekly Rollup Report</h4>
          <span style="font-size: 0.8rem; color: var(--text-secondary);">${period.start_date || ''} to ${period.end_date || ''}</span>
        </div>
      </div>

      <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 1rem;">
        <div style="background: rgba(255,255,255,0.02); padding: 0.85rem; border-radius: 8px;">
          <div style="font-size: 0.75rem; color: var(--text-secondary); text-transform: uppercase;">Study</div>
          <div style="font-size: 1.2rem; font-weight: 700; color: #38bdf8;">${formatDuration(learning.study_hours * 60)}</div>
          <div style="font-size: 0.75rem; color: var(--text-muted);">${learning.sessions} sessions</div>
        </div>

        <div style="background: rgba(255,255,255,0.02); padding: 0.85rem; border-radius: 8px;">
          <div style="font-size: 0.75rem; color: var(--text-secondary); text-transform: uppercase;">Coding</div>
          <div style="font-size: 1.2rem; font-weight: 700; color: #818cf8;">${coding.problems_solved} problems</div>
          <div style="font-size: 0.75rem; color: var(--text-muted);">${formatDuration(coding.coding_hours * 60)} across ${coding.days_active} days</div>
        </div>

        <div style="background: rgba(255,255,255,0.02); padding: 0.85rem; border-radius: 8px;">
          <div style="font-size: 0.75rem; color: var(--text-secondary); text-transform: uppercase;">Tasks & Habits</div>
          <div style="font-size: 1.2rem; font-weight: 700; color: #10b981;">${tasks.completed} tasks / ${habits.completed} habits</div>
          <div style="font-size: 0.75rem; color: var(--text-muted);">${tasks.completion_rate}% task rate</div>
        </div>

        <div style="background: rgba(255,255,255,0.02); padding: 0.85rem; border-radius: 8px;">
          <div style="font-size: 0.75rem; color: var(--text-secondary); text-transform: uppercase;">Fitness & Activity</div>
          <div style="font-size: 1.2rem; font-weight: 700; color: #ec4899;">${fitness.workouts} workouts</div>
          <div style="font-size: 0.75rem; color: var(--text-muted);">${Number(activity.steps || 0).toLocaleString()} steps</div>
        </div>

        <div style="background: rgba(255,255,255,0.02); padding: 0.85rem; border-radius: 8px;">
          <div style="font-size: 0.75rem; color: var(--text-secondary); text-transform: uppercase;">Nutrition & Weight</div>
          <div style="font-size: 1.2rem; font-weight: 700; color: #f97316;">${Math.round(nutrition.calories_consumed || 0)} kcal</div>
          <div style="font-size: 0.75rem; color: var(--text-muted);">${weight.ending_weight_kg ? weight.ending_weight_kg + ' kg' : 'No weight logged'}</div>
        </div>
      </div>
    `;
  }

  renderMonthlyReport(report, container) {
    if (!report) return;
    const { period, summary, weekly_breakdown } = report;

    const weeksHtml = (weekly_breakdown || []).map((w, idx) => `
      <tr style="border-bottom: 1px solid rgba(255,255,255,0.04);">
        <td style="padding: 0.6rem 0.85rem; font-weight: 600;">Week ${idx + 1} (${w.start_date.slice(5)} to ${w.end_date.slice(5)})</td>
        <td style="padding: 0.6rem 0.85rem;">${formatDuration(w.study_hours * 60)}</td>
        <td style="padding: 0.6rem 0.85rem;">${w.coding_problems}</td>
        <td style="padding: 0.6rem 0.85rem;">${w.tasks_completed}</td>
        <td style="padding: 0.6rem 0.85rem;">${w.workouts}</td>
        <td style="padding: 0.6rem 0.85rem;">${Number(w.steps || 0).toLocaleString()}</td>
      </tr>
    `).join('');

    container.innerHTML = `
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1.25rem; border-bottom: 1px solid rgba(255,255,255,0.06); padding-bottom: 0.75rem;">
        <div>
          <h4 style="margin: 0; font-size: 1.1rem; color: #fff;">Monthly Rollup Report</h4>
          <span style="font-size: 0.8rem; color: var(--text-secondary);">${period.start_date} to ${period.end_date}</span>
        </div>
      </div>

      <div style="overflow-x: auto; margin-top: 1rem;">
        <table style="width: 100%; border-collapse: collapse; font-size: 0.85rem; text-align: left;">
          <thead>
            <tr style="border-bottom: 1px solid rgba(255,255,255,0.08); color: var(--text-secondary);">
              <th style="padding: 0.5rem 0.85rem;">Week</th>
              <th style="padding: 0.5rem 0.85rem;">Study</th>
              <th style="padding: 0.5rem 0.85rem;">Coding</th>
              <th style="padding: 0.5rem 0.85rem;">Tasks</th>
              <th style="padding: 0.5rem 0.85rem;">Workouts</th>
              <th style="padding: 0.5rem 0.85rem;">Steps</th>
            </tr>
          </thead>
          <tbody>
            ${weeksHtml}
          </tbody>
        </table>
      </div>
    `;
  }

  // ==========================================================================
  // TOAST NOTIFICATIONS
  // ==========================================================================

  showToast(message, type = 'info') {
    const container = document.getElementById('toastContainer');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;
    container.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(12px)';
      toast.style.transition = 'all 0.25s ease-out';
      setTimeout(() => toast.remove(), 250);
    }, 3500);
  }
}

// Auto-instantiate on load
document.addEventListener('DOMContentLoaded', () => {
  const view = new AnalyticsView();
  view.init();
});
