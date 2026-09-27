import { authService } from '../services/authService.js';
import { weightCaloriesService } from '../services/weightCaloriesService.js';
import { apiClient } from '../core/apiClient.js';

class WeightCaloriesView {
  constructor() {
    this.selectedCompareDate = this.getTodayString();
    this.trendPeriod = '30d';
    this.analyticsPeriod = '7d';
    this.showMovingAverage = true;
    this.weightRecords = [];
    this.targetsData = null;
    this.estimateData = null;
  }

  getTodayString() {
    const d = new Date();
    const pad = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  getOffsetDateString(daysOffset) {
    const d = new Date();
    d.setDate(d.getDate() + daysOffset);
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
    const userNameEl = document.getElementById('userDisplayName');
    const userAvatarEl = document.getElementById('userAvatarInitials');
    if (userNameEl && user) {
      userNameEl.textContent = user.full_name || user.email || 'Student';
    }
    if (userAvatarEl && user) {
      userAvatarEl.textContent = (user.full_name ? user.full_name[0] : (user.email ? user.email[0] : 'S')).toUpperCase();
    }

    const logoutBtn = document.getElementById('logoutBtn');
    if (logoutBtn) {
      logoutBtn.addEventListener('click', () => authService.logout());
    }

    // 3. Set default dates
    const today = this.getTodayString();
    const weightLogDate = document.getElementById('weightLogDate');
    const compareDateInput = document.getElementById('compareDateInput');

    if (weightLogDate) {
      weightLogDate.value = today;
      weightLogDate.max = today;
    }
    if (compareDateInput) {
      compareDateInput.value = today;
      compareDateInput.max = today;
    }

    // 4. Bind UI event listeners
    this.bindEvents();

    // 5. Load and render all data
    await this.loadAllData();
  }

  bindEvents() {
    // Quick date buttons
    const quickTodayBtn = document.getElementById('quickTodayBtn');
    const quickYesterdayBtn = document.getElementById('quickYesterdayBtn');
    const weightLogDate = document.getElementById('weightLogDate');

    if (quickTodayBtn && weightLogDate) {
      quickTodayBtn.addEventListener('click', () => {
        weightLogDate.value = this.getTodayString();
      });
    }
    if (quickYesterdayBtn && weightLogDate) {
      quickYesterdayBtn.addEventListener('click', () => {
        weightLogDate.value = this.getOffsetDateString(-1);
      });
    }

    // Weight Log Form submission
    const form = document.getElementById('weightLogForm');
    if (form) {
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        await this.handleLogWeight();
      });
    }

    // Trend Period Filter Buttons
    const trendButtons = document.querySelectorAll('[data-period]');
    trendButtons.forEach(btn => {
      btn.addEventListener('click', async (e) => {
        trendButtons.forEach(b => b.classList.remove('active'));
        e.currentTarget.classList.add('active');
        this.trendPeriod = e.currentTarget.getAttribute('data-period');
        await this.loadTrendData();
      });
    });

    // 7-day Moving Average Toggle
    const maToggle = document.getElementById('toggleMovingAverage');
    if (maToggle) {
      maToggle.addEventListener('change', (e) => {
        this.showMovingAverage = e.target.checked;
        this.renderSvgChart(this.weightRecords);
      });
    }

    // Target Option Cards
    const targetCards = document.querySelectorAll('.target-option-card');
    targetCards.forEach(card => {
      card.addEventListener('click', async () => {
        const mode = card.getAttribute('data-mode');
        if (mode === 'custom') {
          const customRow = document.getElementById('customTargetRow');
          if (customRow) customRow.style.display = 'block';
          this.highlightTargetCard('custom');
        } else {
          const customRow = document.getElementById('customTargetRow');
          if (customRow) customRow.style.display = 'none';
          await this.applyTargetMode(mode);
        }
      });
    });

    // Save Custom Target Button
    const saveCustomBtn = document.getElementById('saveCustomTargetBtn');
    if (saveCustomBtn) {
      saveCustomBtn.addEventListener('click', async () => {
        const input = document.getElementById('customCaloriesInput');
        const val = Number(input?.value);
        if (!val || val < 500 || val > 10000) {
          this.showToast('Please enter a valid target between 500 and 10,000 kcal', 'error');
          return;
        }
        await this.applyTargetMode('custom', val);
      });
    }

    // Daily Compare Date Selector
    const compareDateInput = document.getElementById('compareDateInput');
    if (compareDateInput) {
      compareDateInput.addEventListener('change', async (e) => {
        this.selectedCompareDate = e.target.value || this.getTodayString();
        await this.loadDailySummary();
      });
    }

    // Analytics Period Filter Buttons
    const analyticsButtons = document.querySelectorAll('[data-analytics-period]');
    analyticsButtons.forEach(btn => {
      btn.addEventListener('click', async (e) => {
        analyticsButtons.forEach(b => b.classList.remove('active'));
        e.currentTarget.classList.add('active');
        this.analyticsPeriod = e.currentTarget.getAttribute('data-analytics-period');
        await this.loadAnalyticsData();
      });
    });
  }

  async loadAllData() {
    try {
      await Promise.all([
        this.checkProfile(),
        this.loadSummary(),
        this.loadCalorieEstimates(),
        this.loadCalorieTargets(),
        this.loadDailySummary(),
        this.loadTrendData(),
        this.loadAnalyticsData(),
        this.loadActiveWeightGoal()
      ]);
    } catch (err) {
      console.error('Error loading weight & calorie data:', err);
      this.showToast('Failed to load some metrics. Please check network/connection.', 'error');
    }
  }

  // Check if profile is complete
  async checkProfile() {
    try {
      const res = await apiClient.get('/profile');
      const profile = res.data;
      const banner = document.getElementById('missingProfileBanner');
      if (!banner) return;

      const isComplete = profile && profile.age && profile.gender && profile.height_cm && profile.activity_level;
      banner.style.display = isComplete ? 'none' : 'flex';
    } catch (err) {
      console.warn('Could not inspect profile:', err);
    }
  }

  // Load factual summary (current, target, change, maintenance)
  async loadSummary() {
    try {
      const summary = await weightCaloriesService.getWeightSummary();
      if (!summary) return;

      const currentEl = document.getElementById('cardCurrentWeight');
      const currentSubEl = document.getElementById('cardCurrentWeightSub');
      const targetEl = document.getElementById('cardTargetWeight');
      const targetSubEl = document.getElementById('cardTargetWeightSub');
      const changeEl = document.getElementById('cardTotalChange');
      const changePill = document.getElementById('cardChangePill');

      if (currentEl) {
        currentEl.textContent = summary.current_weight !== null ? summary.current_weight.toFixed(1) : '--';
      }
      if (currentSubEl) {
        currentSubEl.textContent = summary.latest_record_date
          ? `Recorded: ${summary.latest_record_date}`
          : 'No logs recorded yet';
      }

      if (targetEl) {
        targetEl.textContent = summary.target_weight !== null ? summary.target_weight.toFixed(1) : '--';
      }
      if (targetSubEl && summary.current_weight !== null && summary.target_weight !== null) {
        const diff = (summary.current_weight - summary.target_weight).toFixed(1);
        targetSubEl.textContent = `${Math.abs(diff)} kg ${diff > 0 ? 'above' : 'below'} target`;
      }

      if (changeEl) {
        const changeVal = summary.total_change !== null ? summary.total_change : 0;
        changeEl.textContent = (changeVal > 0 ? `+${changeVal.toFixed(1)}` : changeVal.toFixed(1));
      }

      if (changePill) {
        if (summary.total_change === null || summary.total_change === 0) {
          changePill.className = 'wc-pill wc-pill-blue';
          changePill.textContent = '0.0 kg';
        } else if (summary.total_change < 0) {
          changePill.className = 'wc-pill wc-pill-green';
          changePill.textContent = `${summary.total_change.toFixed(1)} kg`;
        } else {
          changePill.className = 'wc-pill wc-pill-amber';
          changePill.textContent = `+${summary.total_change.toFixed(1)} kg`;
        }
      }
    } catch (err) {
      console.error('Failed to load weight summary:', err);
    }
  }

  // Load estimates from Java Engine via backend
  async loadCalorieEstimates() {
    try {
      const res = await weightCaloriesService.getCalorieEstimate();
      this.estimateData = res;
      const c = res?.calories;
      if (!c) return;

      const maintCardEl = document.getElementById('cardMaintenanceCalories');
      const bmrEl = document.getElementById('bmrVal');
      const tdeeEl = document.getElementById('tdeeVal');
      const deficitEl = document.getElementById('deficitVal');
      const surplusEl = document.getElementById('surplusVal');

      if (maintCardEl) maintCardEl.textContent = c.maintenance?.toLocaleString() || '--';
      if (bmrEl) bmrEl.textContent = c.bmr?.toLocaleString() || '--';
      if (tdeeEl) tdeeEl.textContent = c.tdee?.toLocaleString() || '--';
      if (deficitEl) deficitEl.textContent = c.moderate_deficit?.toLocaleString() || '--';
      if (surplusEl) surplusEl.textContent = c.moderate_surplus?.toLocaleString() || '--';
    } catch (err) {
      // Profile data not yet configured; calculation deferred until profile is completed
    }
  }

  // Load calorie targets
  async loadCalorieTargets() {
    try {
      const targets = await weightCaloriesService.getCalorieTargets();
      this.targetsData = targets;
      if (!targets) return;

      const maintEl = document.getElementById('targetCardMaintenance');
      const defEl = document.getElementById('targetCardDeficit');
      const surEl = document.getElementById('targetCardSurplus');
      const cusEl = document.getElementById('targetCardCustom');

      const maint = targets.maintenance ?? targets.targets?.maintenance;
      const def = targets.moderate_deficit ?? targets.targets?.moderate_deficit;
      const sur = targets.moderate_surplus ?? targets.targets?.moderate_surplus;
      const cus = targets.custom_target ?? targets.targets?.custom;
      const activeMode = targets.target_mode || (targets.selected_target ? String(targets.selected_target) : 'maintenance');

      if (maintEl) maintEl.textContent = `${maint ? maint.toLocaleString() : '--'} kcal`;
      if (defEl) defEl.textContent = `${def ? def.toLocaleString() : '--'} kcal`;
      if (surEl) surEl.textContent = `${sur ? sur.toLocaleString() : '--'} kcal`;
      if (cusEl) cusEl.textContent = `${cus ? cus.toLocaleString() : '--'} kcal`;

      this.highlightTargetCard(activeMode);
    } catch (err) {
      // Targets not yet calculated; deferred until profile is configured
    }
  }

  highlightTargetCard(mode) {
    document.querySelectorAll('.target-option-card').forEach(card => {
      card.classList.toggle('selected', card.getAttribute('data-mode') === mode);
    });
  }

  async applyTargetMode(mode, customCalories = null) {
    try {
      const res = await weightCaloriesService.setCalorieTarget(mode, customCalories);
      this.showToast(`Calorie target set to ${mode.toUpperCase()}`, 'success');
      await Promise.all([
        this.loadCalorieTargets(),
        this.loadDailySummary()
      ]);
    } catch (err) {
      this.showToast(err.message || 'Failed to update calorie target', 'error');
    }
  }

  // Load Daily Summary comparing Target vs Nutrition Tracker
  async loadDailySummary() {
    try {
      const data = await weightCaloriesService.getDailyCalorieSummary(this.selectedCompareDate);
      if (!data) return;

      const targetEl = document.getElementById('dailyTargetVal');
      const consumedEl = document.getElementById('dailyConsumedVal');
      const diffEl = document.getElementById('dailyDiffVal');
      const percentEl = document.getElementById('dailyPercentVal');
      const progressBar = document.getElementById('compareProgressBar');
      const labelEl = document.getElementById('compareProgressLabel');
      const statusText = document.getElementById('compareStatusText');

      const targetCalories = data.target_calories ?? data.estimated_target ?? 0;
      const consumedCalories = data.consumed_calories ?? data.actual_intake ?? 0;
      const percentage = data.percentage ?? data.consumed_percentage ?? 0;

      if (targetEl) targetEl.textContent = `${targetCalories?.toLocaleString()} kcal`;
      if (consumedEl) consumedEl.textContent = `${consumedCalories?.toLocaleString()} kcal`;

      if (diffEl) {
        const sign = data.difference > 0 ? '+' : '';
        diffEl.textContent = `${sign}${data.difference?.toLocaleString()} kcal`;
        diffEl.style.color = data.difference > 0 ? '#f59e0b' : '#38bdf8';
      }

      if (percentEl) percentEl.textContent = `${percentage}%`;

      if (progressBar) {
        const pctClamped = Math.min(percentage, 100);
        progressBar.style.width = `${pctClamped}%`;
        progressBar.classList.toggle('over', percentage > 100);
      }

      if (labelEl) {
        labelEl.textContent = `${consumedCalories} / ${targetCalories} kcal (${percentage}%)`;
      }

      if (statusText) {
        if (percentage > 105) {
          statusText.textContent = `Logged intake exceeds target by ${data.difference} kcal`;
        } else if (percentage >= 90) {
          statusText.textContent = 'Intake within estimated target range (90% - 105%)';
        } else {
          statusText.textContent = `${Math.abs(data.difference)} kcal remaining to estimated target`;
        }
      }
    } catch (err) {
      console.warn('Could not load daily summary:', err);
    }
  }

  // Load trend timeline & render SVG chart
  async loadTrendData() {
    try {
      const res = await weightCaloriesService.getWeightTrend(this.trendPeriod);
      this.weightRecords = res?.records || [];
      this.renderSvgChart(this.weightRecords);
      this.renderRecentLogs(this.weightRecords);
    } catch (err) {
      console.error('Failed to load weight trend:', err);
    }
  }

  // Render SVG Line Chart
  renderSvgChart(records) {
    const svg = document.getElementById('weightChartSvg');
    if (!svg) return;

    if (!records || records.length === 0) {
      svg.innerHTML = `
        <text x="400" y="140" text-anchor="middle" fill="#64748b" font-size="14" font-family="'Plus Jakarta Sans', sans-serif">
          No weight records logged for this period. Log your scale weight above to visualize trends.
        </text>
      `;
      return;
    }

    const width = 800;
    const height = 280;
    const padLeft = 55;
    const padRight = 35;
    const padTop = 30;
    const padBottom = 45;

    const plotW = width - padLeft - padRight;
    const plotH = height - padTop - padBottom;

    // Determine weight bounds
    const weights = records.map(r => r.weight_kg);
    if (this.showMovingAverage) {
      records.forEach(r => {
        if (r.moving_average_7d !== null) weights.push(r.moving_average_7d);
      });
    }

    let minW = Math.min(...weights);
    let maxW = Math.max(...weights);

    // Give visual margin
    minW = Math.floor(minW - 1);
    maxW = Math.ceil(maxW + 1);
    if (minW === maxW) {
      minW -= 2;
      maxW += 2;
    }

    const n = records.length;
    const getX = (idx) => n === 1 ? padLeft + plotW / 2 : padLeft + (idx / (n - 1)) * plotW;
    const getY = (val) => padTop + plotH - ((val - minW) / (maxW - minW)) * plotH;

    let svgHtml = '';

    // 1. Gridlines and Y-axis labels (4 horizontal lines)
    const steps = 4;
    for (let i = 0; i <= steps; i++) {
      const weightVal = minW + ((maxW - minW) / steps) * i;
      const yPos = getY(weightVal);
      svgHtml += `
        <line x1="${padLeft}" y1="${yPos}" x2="${width - padRight}" y2="${yPos}" class="chart-grid-line" />
        <text x="${padLeft - 8}" y="${yPos + 4}" text-anchor="end" class="chart-axis-label">${weightVal.toFixed(1)}</text>
      `;
    }

    // 2. X-axis date labels
    const maxLabels = Math.min(n, 6);
    const labelStep = Math.max(1, Math.floor(n / maxLabels));
    for (let i = 0; i < n; i += labelStep) {
      const r = records[i];
      const xPos = getX(i);
      const dateParts = r.date.split('-');
      const labelText = dateParts.length === 3 ? `${dateParts[1]}/${dateParts[2]}` : r.date;
      svgHtml += `
        <text x="${xPos}" y="${height - 15}" text-anchor="middle" class="chart-axis-label">${labelText}</text>
      `;
    }

    // 3. Raw Weight Line Path
    const rawPoints = records.map((r, i) => `${getX(i)},${getY(r.weight_kg)}`);
    const rawPathD = `M ${rawPoints.join(' L ')}`;
    svgHtml += `<path d="${rawPathD}" class="chart-raw-line" />`;

    // 4. Moving Average Line Path (if enabled)
    if (this.showMovingAverage) {
      const maPoints = [];
      records.forEach((r, i) => {
        if (r.moving_average_7d !== null) {
          maPoints.push(`${getX(i)},${getY(r.moving_average_7d)}`);
        }
      });
      if (maPoints.length > 1) {
        const maPathD = `M ${maPoints.join(' L ')}`;
        svgHtml += `<path d="${maPathD}" class="chart-ma-line" />`;
      }
    }

    // 5. Data Points & Tooltips
    records.forEach((r, i) => {
      const cx = getX(i);
      const cy = getY(r.weight_kg);
      const maText = r.moving_average_7d ? ` | 7d MA: ${r.moving_average_7d} kg` : '';
      svgHtml += `
        <circle cx="${cx}" cy="${cy}" r="4" class="chart-dot">
          <title>${r.date}: ${r.weight_kg} kg${maText}</title>
        </circle>
      `;
    });

    svg.innerHTML = svgHtml;
  }

  // Render Recent Logs Table
  renderRecentLogs(records) {
    const tbody = document.getElementById('recentLogsTbody');
    if (!tbody) return;

    if (!records || records.length === 0) {
      tbody.innerHTML = '<tr><td colspan="4" style="text-align: center; color: #64748b; padding: 2rem;">No scale logs recorded yet.</td></tr>';
      return;
    }

    // Sort newest to oldest for table display
    const sorted = [...records].reverse().slice(0, 10);
    let html = '';

    sorted.forEach((r, i) => {
      const nextR = sorted[i + 1];
      let diffHtml = '--';
      if (nextR) {
        const diff = (r.weight_kg - nextR.weight_kg).toFixed(1);
        if (diff > 0) {
          diffHtml = `<span style="color: #fbbf24;">+${diff} kg</span>`;
        } else if (diff < 0) {
          diffHtml = `<span style="color: #34d399;">${diff} kg</span>`;
        } else {
          diffHtml = '<span style="color: #94a3b8;">0.0 kg</span>';
        }
      }

      html += `
        <tr>
          <td><strong>${r.date}</strong></td>
          <td><span style="font-family: 'JetBrains Mono', monospace; font-weight: 600;">${r.weight_kg.toFixed(1)} kg</span></td>
          <td>${diffHtml}</td>
          <td style="text-align: right;">
            <button class="table-action-btn del delete-weight-btn" data-date="${r.date}" title="Delete record">
              Delete
            </button>
          </td>
        </tr>
      `;
    });

    tbody.innerHTML = html;

    // Attach delete listeners
    tbody.querySelectorAll('.delete-weight-btn').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        const date = e.currentTarget.getAttribute('data-date');
        if (confirm(`Delete weight record for ${date}?`)) {
          await this.handleDeleteWeight(date);
        }
      });
    });
  }

  // Load Factual Analytics
  async loadAnalyticsData() {
    try {
      const res = await weightCaloriesService.getAnalytics(this.analyticsPeriod);
      if (!res) return;

      const changeEl = document.getElementById('analyticsWeightChange');
      const daysEl = document.getElementById('analyticsDaysTracked');
      const intakeEl = document.getElementById('analyticsAvgCalories');
      const targetEl = document.getElementById('analyticsAvgTarget');
      const narrativeEl = document.getElementById('analyticsNarrative');

      if (changeEl) {
        const ch = res.weight_change !== null ? res.weight_change : 0;
        changeEl.textContent = `${ch > 0 ? '+' : ''}${ch.toFixed(1)} kg`;
      }
      if (daysEl) daysEl.textContent = res.days_tracked;
      if (intakeEl) intakeEl.textContent = `${res.average_calories?.toLocaleString()} kcal`;
      if (targetEl) targetEl.textContent = `${res.average_target?.toLocaleString()} kcal`;

      if (narrativeEl) {
        const narrative = res.narrative || res.factual_observation;
        if (narrative) narrativeEl.textContent = narrative;
      }
    } catch (err) {
      console.warn('Analytics note:', err);
    }
  }

  // Load Active Weight Goal from Goal Management
  async loadActiveWeightGoal() {
    try {
      const res = await apiClient.get('/goals?category=fitness&status=active');
      const goals = res.data || [];
      const weightGoal = goals.find(g => g.metric_source === 'weight_target');
      const container = document.getElementById('weightGoalContainer');

      if (!weightGoal || !container) {
        if (container) container.style.display = 'none';
        return;
      }

      container.style.display = 'block';
      const titleEl = document.getElementById('activeGoalTitle');
      const detailEl = document.getElementById('activeGoalDetail');
      const barEl = document.getElementById('activeGoalProgressBar');
      const pctEl = document.getElementById('activeGoalPercent');

      if (titleEl) titleEl.textContent = `Active Goal: ${weightGoal.title}`;
      if (detailEl && weightGoal.progress) {
        const p = weightGoal.progress;
        detailEl.textContent = `Target: ${p.target_value} kg | Start: ${p.start_value} kg | Current: ${p.current_value} kg (${p.direction === 'loss' ? 'Weight Loss' : 'Weight Gain'})`;
      }

      const percent = weightGoal.progress?.progress_percentage || 0;
      if (barEl) barEl.style.width = `${Math.min(percent, 100)}%`;
      if (pctEl) pctEl.textContent = `${percent}%`;
    } catch (err) {
      console.warn('Could not inspect goals:', err);
    }
  }

  // Handle Log Weight Form
  async handleLogWeight() {
    const dateInput = document.getElementById('weightLogDate');
    const weightInput = document.getElementById('weightLogInput');

    const date = dateInput?.value?.trim();
    const weight_kg = Number(weightInput?.value);

    if (!date) {
      this.showToast('Please select a date', 'error');
      return;
    }
    if (!weight_kg || weight_kg < 20 || weight_kg > 300) {
      this.showToast('Please enter a realistic scale weight (20 - 300 kg)', 'error');
      return;
    }

    try {
      try {
        await weightCaloriesService.logWeight(weight_kg, date);
        this.showToast(`Logged ${weight_kg.toFixed(1)} kg for ${date}`, 'success');
      } catch (err) {
        if (err.status === 409) {
          // Record already exists for this date -> update it
          await weightCaloriesService.updateWeight(date, weight_kg);
          this.showToast(`Updated weight record for ${date} to ${weight_kg.toFixed(1)} kg`, 'success');
        } else {
          throw err;
        }
      }

      weightInput.value = '';
      await this.loadAllData();
    } catch (err) {
      this.showToast(err.message || 'Failed to save weight record', 'error');
    }
  }

  // Handle Delete Weight Record
  async handleDeleteWeight(date) {
    try {
      await weightCaloriesService.deleteWeight(date);
      this.showToast(`Removed weight record for ${date}`, 'success');
      await this.loadAllData();
    } catch (err) {
      this.showToast(err.message || 'Failed to delete record', 'error');
    }
  }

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
  const view = new WeightCaloriesView();
  view.init();
});
