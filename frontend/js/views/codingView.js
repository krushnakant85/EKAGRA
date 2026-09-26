import { authService } from '../services/authService.js';
import { codingService } from '../services/codingService.js';

document.addEventListener('DOMContentLoaded', () => {
  // 1. Authentication Guard
  if (!authService.isAuthenticated()) {
    window.location.href = 'login.html';
    return;
  }

  // Application State
  const state = {
    user: null,
    stats: null,
    trends: [],
    trendPeriod: '7d',
    topics: [],
    platforms: [],
    streak: null,
    logs: [],
    filters: {
      platform: '',
      topic: '',
      start_date: '',
      end_date: ''
    },
    selectedLogDate: null,
    activeDeleteId: null
  };

  // DOM Elements - Header & User
  const userDisplayName = document.getElementById('userDisplayName');
  const userAvatarInitials = document.getElementById('userAvatarInitials');
  const logoutBtn = document.getElementById('logoutBtn') || document.getElementById('logout-btn');

  // DOM Elements - Streak & Hero
  const currentStreakDisplay = document.getElementById('currentStreakDisplay');
  const longestStreakDisplay = document.getElementById('longestStreakDisplay');

  // DOM Elements - 4 Summary Cards
  const todayMinutes = document.getElementById('todayMinutes');
  const todayProblems = document.getElementById('todayProblems');
  const todayBreakdown = document.getElementById('todayBreakdown');
  const weekMinutes = document.getElementById('weekMinutes');
  const weekProblems = document.getElementById('weekProblems');
  const monthMinutes = document.getElementById('monthMinutes');
  const monthProblems = document.getElementById('monthProblems');
  const allTimeProblems = document.getElementById('allTimeProblems');
  const allTimeHours = document.getElementById('allTimeHours');
  const allTimeEasyPill = document.getElementById('allTimeEasyPill');
  const allTimeMedPill = document.getElementById('allTimeMedPill');
  const allTimeHardPill = document.getElementById('allTimeHardPill');

  // DOM Elements - Trends & Breakdowns
  const trendSvg = document.getElementById('trendSvg');
  const chartTooltip = document.getElementById('chartTooltip');
  const chartPeriodButtons = document.querySelectorAll('.btn-toggle');
  const platformBreakdownList = document.getElementById('platformBreakdownList');
  const topicBreakdownList = document.getElementById('topicBreakdownList');

  // DOM Elements - Quick Entry Form
  const createLogForm = document.getElementById('createLogForm');
  const logPlatform = document.getElementById('logPlatform');
  const customPlatformGroup = document.getElementById('customPlatformGroup');
  const logCustomPlatform = document.getElementById('logCustomPlatform');
  const logTopic = document.getElementById('logTopic');
  const logTotalProblems = document.getElementById('logTotalProblems');
  const logEasyCount = document.getElementById('logEasyCount');
  const logMedCount = document.getElementById('logMedCount');
  const logHardCount = document.getElementById('logHardCount');
  const difficultyHelperBox = document.getElementById('difficultyHelperBox');
  const diffSumFormula = document.getElementById('diffSumFormula');
  const diffSumStatus = document.getElementById('diffSumStatus');
  const logMinutes = document.getElementById('logMinutes');
  const logDate = document.getElementById('logDate');
  const logNotes = document.getElementById('logNotes');

  // DOM Elements - History & Filters
  const historyCountBadge = document.getElementById('historyCountBadge');
  const filterPlatform = document.getElementById('filterPlatform');
  const filterTopic = document.getElementById('filterTopic');
  const filterStartDate = document.getElementById('filterStartDate');
  const filterEndDate = document.getElementById('filterEndDate');
  const resetFiltersBtn = document.getElementById('resetFiltersBtn');
  const codingLogsTableBody = document.getElementById('codingLogsTableBody');
  const emptyHistoryState = document.getElementById('emptyHistoryState');

  // DOM Elements - Edit Modal
  const editLogModal = document.getElementById('editLogModal');
  const closeEditModalBtn = document.getElementById('closeEditModalBtn');
  const cancelEditModalBtn = document.getElementById('cancelEditModalBtn');
  const editLogForm = document.getElementById('editLogForm');
  const editLogId = document.getElementById('editLogId');
  const editPlatform = document.getElementById('editPlatform');
  const editTopic = document.getElementById('editTopic');
  const editTotalProblems = document.getElementById('editTotalProblems');
  const editEasyCount = document.getElementById('editEasyCount');
  const editMedCount = document.getElementById('editMedCount');
  const editHardCount = document.getElementById('editHardCount');
  const editDifficultyHelperBox = document.getElementById('editDifficultyHelperBox');
  const editDiffSumFormula = document.getElementById('editDiffSumFormula');
  const editDiffSumStatus = document.getElementById('editDiffSumStatus');
  const editMinutes = document.getElementById('editMinutes');
  const editDate = document.getElementById('editDate');
  const editNotes = document.getElementById('editNotes');

  // DOM Elements - Delete Modal
  const deleteLogModal = document.getElementById('deleteLogModal');
  const closeDeleteModalBtn = document.getElementById('closeDeleteModalBtn');
  const cancelDeleteBtn = document.getElementById('cancelDeleteBtn');
  const confirmDeleteBtn = document.getElementById('confirmDeleteBtn');

  // Utilities
  function getLocalDateString(date = new Date()) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  const getTodayString = getLocalDateString;

  function escapeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function formatMinutes(totalMinutes) {
    if (totalMinutes === null || totalMinutes === undefined || isNaN(totalMinutes) || totalMinutes < 0) {
      return '0m';
    }
    const mins = Math.round(totalMinutes);
    const hours = Math.floor(mins / 60);
    const remainingMins = mins % 60;
    if (hours > 0 && remainingMins > 0) {
      return `${hours}h ${remainingMins}m`;
    }
    if (hours > 0) {
      return `${hours}h`;
    }
    return `${remainingMins}m`;
  }

  function formatDisplayDate(dateInput) {
    if (!dateInput) return '--';
    const parts = String(dateInput).slice(0, 10).split('-');
    if (parts.length === 3) {
      const year = parseInt(parts[0], 10);
      const month = parseInt(parts[1], 10) - 1;
      const day = parseInt(parts[2], 10);
      const d = new Date(year, month, day);
      return d.toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric'
      });
    }
    return dateInput;
  }

  function showToast(message, type = 'info') {
    const container = document.getElementById('toastContainer');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = `alert alert-${type === 'error' ? 'danger' : type} alert-dismissible`;
    toast.style.boxShadow = '0 8px 24px rgba(0,0,0,0.5)';
    toast.style.marginTop = '0.5rem';
    toast.innerHTML = `
      <span>${escapeHtml(message)}</span>
      <button type="button" class="alert-close" aria-label="Close">&times;</button>
    `;

    toast.querySelector('.alert-close').addEventListener('click', () => toast.remove());
    container.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(10px)';
      toast.style.transition = 'all 0.3s ease';
      setTimeout(() => toast.remove(), 300);
    }, 4000);
  }

  // Live Difficulty Auto-Sum Calculator
  function updateCreateDifficultyHelper(syncTotal = true) {
    const easy = Math.max(0, parseInt(logEasyCount.value, 10) || 0);
    const med = Math.max(0, parseInt(logMedCount.value, 10) || 0);
    const hard = Math.max(0, parseInt(logHardCount.value, 10) || 0);
    const sum = easy + med + hard;

    if (syncTotal) {
      logTotalProblems.value = sum;
    }

    const total = parseInt(logTotalProblems.value, 10) || 0;
    diffSumFormula.textContent = `Easy (${easy}) + Med (${med}) + Hard (${hard}) = ${sum}`;

    if (sum === total) {
      difficultyHelperBox.className = 'difficulty-helper-box status-valid';
      diffSumStatus.className = 'diff-sum-text valid';
      diffSumStatus.textContent = 'Matches Total';
    } else {
      difficultyHelperBox.className = 'difficulty-helper-box status-invalid';
      diffSumStatus.className = 'diff-sum-text invalid';
      diffSumStatus.textContent = `Mismatch! Sum is ${sum}, but Total is ${total}`;
    }
  }

  function updateEditDifficultyHelper(syncTotal = false) {
    const easy = Math.max(0, parseInt(editEasyCount.value, 10) || 0);
    const med = Math.max(0, parseInt(editMedCount.value, 10) || 0);
    const hard = Math.max(0, parseInt(editHardCount.value, 10) || 0);
    const sum = easy + med + hard;

    if (syncTotal) {
      editTotalProblems.value = sum;
    }

    const total = parseInt(editTotalProblems.value, 10) || 0;
    editDiffSumFormula.textContent = `Easy (${easy}) + Med (${med}) + Hard (${hard}) = ${sum}`;

    if (sum === total) {
      editDifficultyHelperBox.className = 'difficulty-helper-box status-valid';
      editDiffSumStatus.className = 'diff-sum-text valid';
      editDiffSumStatus.textContent = 'Matches Total';
    } else {
      editDifficultyHelperBox.className = 'difficulty-helper-box status-invalid';
      editDiffSumStatus.className = 'diff-sum-text invalid';
      editDiffSumStatus.textContent = `Mismatch! Sum is ${sum}, but Total is ${total}`;
    }
  }

  // Setup User info
  function setupUserUI() {
    state.user = authService.getUser();
    if (state.user) {
      const name = state.user.full_name || state.user.name || 'Student';
      userDisplayName.textContent = name;
      const initials = name
        .split(' ')
        .map((p) => p[0])
        .slice(0, 2)
        .join('')
        .toUpperCase();
      userAvatarInitials.textContent = initials || 'ST';
    }

    if (logoutBtn) {
      logoutBtn.addEventListener('click', () => {
        authService.logout();
      });
    }

    // Initialize form date to today only once when initially opened
    if (logDate && !state.selectedLogDate) {
      state.selectedLogDate = getLocalDateString();
      logDate.value = state.selectedLogDate;
      logDate.defaultValue = state.selectedLogDate;
    }
  }

  // Render Streak
  function renderStreak(streak) {
    if (!streak) return;
    const curr = streak.current_streak || 0;
    const best = streak.longest_streak || 0;

    currentStreakDisplay.textContent = `${curr} Day Streak`;
    longestStreakDisplay.textContent = `Best: ${best} Days`;
  }

  // Render 4 Summary Cards
  function renderStats(stats) {
    if (!stats) return;

    // 1. Today
    const t = stats.today || { coding_minutes: 0, problems_solved: 0, easy: 0, medium: 0, hard: 0 };
    const todayEasy = t.easy !== undefined ? t.easy : (t.easy_count !== undefined ? t.easy_count : 0);
    const todayMed = t.medium !== undefined ? t.medium : (t.medium_count !== undefined ? t.medium_count : 0);
    const todayHard = t.hard !== undefined ? t.hard : (t.hard_count !== undefined ? t.hard_count : 0);

    todayMinutes.textContent = formatMinutes(t.coding_minutes || 0);
    const todayProbCount = t.problems_solved || 0;
    todayProblems.textContent = `${todayProbCount} problem${todayProbCount === 1 ? '' : 's'}`;
    todayBreakdown.innerHTML = `
      <span class="diff-pill diff-easy">${todayEasy} Easy</span>
      <span class="diff-pill diff-med">${todayMed} Med</span>
      <span class="diff-pill diff-hard">${todayHard} Hard</span>
    `;

    // 2. This Week
    const w = stats.week || { coding_minutes: 0, problems_solved: 0 };
    weekMinutes.textContent = formatMinutes(w.coding_minutes || 0);
    const weekProbCount = w.problems_solved || 0;
    weekProblems.textContent = `${weekProbCount} problem${weekProbCount === 1 ? '' : 's'}`;

    // 3. This Month
    const m = stats.month || { coding_minutes: 0, problems_solved: 0 };
    monthMinutes.textContent = formatMinutes(m.coding_minutes || 0);
    const monthProbCount = m.problems_solved || 0;
    monthProblems.textContent = `${monthProbCount} problem${monthProbCount === 1 ? '' : 's'}`;

    // 4. All-Time
    const a = stats.all_time || { coding_minutes: 0, problems_solved: 0, easy: 0, medium: 0, hard: 0 };
    allTimeProblems.textContent = a.problems_solved || 0;
    const hoursNum = ((a.coding_minutes || 0) / 60).toFixed(1);
    allTimeHours.textContent = `${hoursNum}h practice`;

    const allEasy = a.easy !== undefined ? a.easy : (a.easy_count !== undefined ? a.easy_count : 0);
    const allMed = a.medium !== undefined ? a.medium : (a.medium_count !== undefined ? a.medium_count : 0);
    const allHard = a.hard !== undefined ? a.hard : (a.hard_count !== undefined ? a.hard_count : 0);

    allTimeEasyPill.textContent = `${allEasy} E`;
    allTimeMedPill.textContent = `${allMed} M`;
    allTimeHardPill.textContent = `${allHard} H`;
  }

  // Render SVG Trend Chart
  function renderTrendChart(timeline) {
    if (!trendSvg) return;

    if (!timeline || timeline.length === 0) {
      trendSvg.innerHTML = `
        <text x="300" y="120" fill="var(--text-muted)" text-anchor="middle" font-size="14">
          No practice activity in this period
        </text>
      `;
      return;
    }

    const width = 600;
    const height = 240;
    const padding = { top: 25, right: 30, bottom: 40, left: 45 };
    const chartW = width - padding.left - padding.right;
    const chartH = height - padding.top - padding.bottom;

    const maxVal = Math.max(...timeline.map((d) => d.problems_solved || 0), 4);
    const n = timeline.length;
    const stepX = chartW / Math.max(n - 1, 1);

    // Compute coordinate points
    const points = timeline.map((d, i) => {
      const x = padding.left + i * stepX;
      const y = padding.top + chartH - ((d.problems_solved || 0) / maxVal) * chartH;
      return { x, y, data: d };
    });

    // Build SVG Path
    let linePathD = `M ${points[0].x} ${points[0].y}`;
    for (let i = 1; i < points.length; i++) {
      linePathD += ` L ${points[i].x} ${points[i].y}`;
    }

    const areaPathD = `${linePathD} L ${points[points.length - 1].x} ${padding.top + chartH} L ${points[0].x} ${padding.top + chartH} Z`;

    // Horizontal grid lines and Y-axis labels
    let gridElements = '';
    const yTicks = 4;
    for (let i = 0; i <= yTicks; i++) {
      const yVal = Math.round((maxVal / yTicks) * i);
      const yPos = padding.top + chartH - (i / yTicks) * chartH;
      gridElements += `
        <line x1="${padding.left}" y1="${yPos}" x2="${width - padding.right}" y2="${yPos}" class="chart-grid-line" />
        <text x="${padding.left - 8}" y="${yPos + 4}" class="chart-axis-label" text-anchor="end">${yVal}</text>
      `;
    }

    // X-axis labels
    let xLabels = '';
    const labelStep = n <= 7 ? 1 : n <= 30 ? 5 : 15;
    points.forEach((pt, i) => {
      if (i % labelStep === 0 || i === n - 1) {
        const parts = pt.data.date.split('-');
        const label = parts.length === 3 ? `${parts[1]}/${parts[2]}` : pt.data.date;
        xLabels += `
          <text x="${pt.x}" y="${height - padding.bottom + 20}" class="chart-axis-label" text-anchor="middle">
            ${label}
          </text>
        `;
      }
    });

    // Interactive circle points
    let pointsElements = '';
    points.forEach((pt, idx) => {
      pointsElements += `
        <circle cx="${pt.x}" cy="${pt.y}" r="4" class="chart-point" data-idx="${idx}" />
      `;
    });

    trendSvg.innerHTML = `
      <defs>
        <linearGradient id="chartGradient" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#6366f1" stop-opacity="0.35"/>
          <stop offset="100%" stop-color="#6366f1" stop-opacity="0.0"/>
        </linearGradient>
      </defs>
      ${gridElements}
      ${xLabels}
      <path d="${areaPathD}" class="chart-area" />
      <path d="${linePathD}" class="chart-line" />
      ${pointsElements}
    `;

    // Tooltip event handlers
    const circles = trendSvg.querySelectorAll('.chart-point');
    circles.forEach((circle) => {
      circle.addEventListener('mouseenter', (e) => {
        const idx = parseInt(e.target.getAttribute('data-idx'), 10);
        const item = timeline[idx];
        if (!item) return;

        const rect = trendSvg.getBoundingClientRect();
        const pt = points[idx];
        const screenX = (pt.x / width) * rect.width;
        const screenY = (pt.y / height) * rect.height;

        chartTooltip.style.left = `${screenX}px`;
        chartTooltip.style.top = `${screenY}px`;
        chartTooltip.style.opacity = '1';
        chartTooltip.innerHTML = `
          <strong>${formatDisplayDate(item.date)}</strong><br>
          Problems: <strong>${item.problems_solved}</strong><br>
          Time: <strong>${formatMinutes(item.coding_minutes)}</strong>
        `;
      });

      circle.addEventListener('mouseleave', () => {
        chartTooltip.style.opacity = '0';
      });
    });
  }

  // Render Platforms Breakdown
  function renderPlatforms(platforms) {
    if (!platformBreakdownList) return;

    if (!platforms || platforms.length === 0) {
      platformBreakdownList.innerHTML = `<div style="font-size: 0.8rem; color: var(--text-muted);">No platform logs yet</div>`;
      return;
    }

    const maxProb = Math.max(...platforms.map((p) => p.problems_solved || 0), 1);
    platformBreakdownList.innerHTML = platforms.slice(0, 5).map((p) => {
      const pct = Math.min(100, Math.round(((p.problems_solved || 0) / maxProb) * 100));
      return `
        <div class="breakdown-item">
          <div class="breakdown-meta">
            <span class="breakdown-name">${escapeHtml(p.platform)}</span>
            <span class="breakdown-count">${p.problems_solved} solved (${formatMinutes(p.coding_minutes)})</span>
          </div>
          <div class="progress-bar-bg">
            <div class="progress-bar-fill fill-platform" style="width: ${pct}%;"></div>
          </div>
        </div>
      `;
    }).join('');
  }

  // Render Topics Breakdown
  function renderTopics(topics) {
    if (!topicBreakdownList) return;

    if (!topics || topics.length === 0) {
      topicBreakdownList.innerHTML = `<div style="font-size: 0.8rem; color: var(--text-muted);">No topic tags recorded yet</div>`;
      return;
    }

    const maxProb = Math.max(...topics.map((t) => t.problems_solved || 0), 1);
    topicBreakdownList.innerHTML = topics.slice(0, 5).map((t) => {
      const topicName = t.topic || t.topic_tag || 'General';
      const pct = Math.min(100, Math.round(((t.problems_solved || 0) / maxProb) * 100));
      return `
        <div class="breakdown-item">
          <div class="breakdown-meta">
            <span class="breakdown-name">${escapeHtml(topicName)}</span>
            <span class="breakdown-count">${t.problems_solved} solved (${formatMinutes(t.coding_minutes)})</span>
          </div>
          <div class="progress-bar-bg">
            <div class="progress-bar-fill fill-topic" style="width: ${pct}%;"></div>
          </div>
        </div>
      `;
    }).join('');
  }

  // Render Coding Logs History Table
  function renderLogs(logs) {
    if (!codingLogsTableBody) return;

    historyCountBadge.textContent = `${logs.length} session${logs.length === 1 ? '' : 's'}`;

    if (logs.length === 0) {
      codingLogsTableBody.innerHTML = '';
      emptyHistoryState.style.display = 'block';
      return;
    }

    emptyHistoryState.style.display = 'none';
    codingLogsTableBody.innerHTML = logs.map((log) => {
      const platformClass = `platform-${log.platform.toLowerCase().replace(/[^a-z0-9]/g, '')}`;
      return `
        <tr data-id="${log.id}">
          <td style="font-weight: 500; color: var(--text-primary);">
            ${formatDisplayDate(log.logged_date)}
          </td>
          <td>
            <span class="platform-badge ${platformClass}">${escapeHtml(log.platform)}</span>
          </td>
          <td>
            ${log.topic_tag ? `<span class="topic-tag">${escapeHtml(log.topic_tag)}</span>` : '<span style="color: var(--text-muted);">--</span>'}
          </td>
          <td>
            <div style="display: flex; align-items: center; gap: 0.4rem; flex-wrap: wrap;">
              <strong>${log.problems_solved}</strong>
              <span class="diff-pill diff-easy">${log.easy_count} E</span>
              <span class="diff-pill diff-med">${log.medium_count} M</span>
              <span class="diff-pill diff-hard">${log.hard_count} H</span>
            </div>
          </td>
          <td>
            ${formatMinutes(log.coding_minutes)}
          </td>
          <td style="max-width: 220px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="${escapeHtml(log.notes || '')}">
            ${log.notes ? escapeHtml(log.notes) : '<span style="color: var(--text-muted);">--</span>'}
          </td>
          <td style="text-align: right;">
            <div class="table-actions" style="justify-content: flex-end;">
              <button type="button" class="action-btn edit-btn" data-id="${log.id}" title="Edit log" aria-label="Edit log">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
                  <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
                </svg>
              </button>
              <button type="button" class="action-btn delete-btn" data-id="${log.id}" title="Delete log" aria-label="Delete log">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <polyline points="3 6 5 6 21 6"/>
                  <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
                </svg>
              </button>
            </div>
          </td>
        </tr>
      `;
    }).join('');

    // Attach row action listeners
    codingLogsTableBody.querySelectorAll('.edit-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-id');
        openEditModal(id);
      });
    });

    codingLogsTableBody.querySelectorAll('.delete-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-id');
        openDeleteModal(id);
      });
    });
  }

  // Load all Data
  async function loadAllData() {
    try {
      const [statsData, streakData, trendsData, topicsData, platformsData, logsData] = await Promise.all([
        codingService.getStats().catch(() => null),
        codingService.getStreak().catch(() => null),
        codingService.getTrends(state.trendPeriod).catch(() => []),
        codingService.getTopics().catch(() => []),
        codingService.getPlatforms().catch(() => []),
        codingService.getLogs(state.filters).catch(() => [])
      ]);

      state.stats = statsData;
      state.streak = streakData;
      state.trends = trendsData;
      state.topics = topicsData;
      state.platforms = platformsData;
      state.logs = logsData;

      renderStats(state.stats);
      renderStreak(state.streak);
      renderTrendChart(state.trends);
      renderTopics(state.topics);
      renderPlatforms(state.platforms);
      renderLogs(state.logs);
    } catch (err) {
      console.error('Failed to load coding data:', err);
      showToast('Could not load coding tracker data. Please check connection.', 'error');
    }
  }

  // Reload logs with current filters
  async function refreshLogs() {
    try {
      state.logs = await codingService.getLogs(state.filters);
      renderLogs(state.logs);
    } catch (err) {
      console.error('Failed to filter coding logs:', err);
      showToast('Failed to apply filters', 'error');
    }
  }

  // Event Listeners for Live Auto-Sum in Quick Entry
  [logEasyCount, logMedCount, logHardCount].forEach((input) => {
    input.addEventListener('input', () => updateCreateDifficultyHelper(true));
  });

  logTotalProblems.addEventListener('input', () => {
    updateCreateDifficultyHelper(false);
  });

  // Track and preserve user date selection
  if (logDate) {
    logDate.addEventListener('input', (e) => {
      if (e.target.value) {
        state.selectedLogDate = e.target.value;
      }
    });

    logDate.addEventListener('change', (e) => {
      if (e.target.value) {
        state.selectedLogDate = e.target.value;
      }
    });

    // Prevent accidental form submission when pressing Enter inside the date input
    logDate.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (logDate.value) {
          state.selectedLogDate = logDate.value;
        }
        logDate.blur();
      }
    });
  }

  // Custom Platform toggle
  logPlatform.addEventListener('change', () => {
    if (logPlatform.value === 'Other') {
      customPlatformGroup.style.display = 'block';
      logCustomPlatform.focus();
    } else {
      customPlatformGroup.style.display = 'none';
    }
  });

  // Handle Quick Entry Submit
  createLogForm.addEventListener('submit', async (e) => {
    e.preventDefault();

    const easy = parseInt(logEasyCount.value, 10) || 0;
    const med = parseInt(logMedCount.value, 10) || 0;
    const hard = parseInt(logHardCount.value, 10) || 0;
    const total = parseInt(logTotalProblems.value, 10) || 0;

    if (easy + med + hard !== total) {
      showToast(`Difficulty count mismatch: Easy (${easy}) + Medium (${med}) + Hard (${hard}) = ${easy + med + hard}, but Total Problems is ${total}.`, 'error');
      return;
    }

    const targetDate = state.selectedLogDate || (logDate ? logDate.value : null);
    if (!targetDate) {
      showToast('Please select a valid date for this coding log', 'error');
      return;
    }

    let platform = logPlatform.value;
    if (platform === 'Other') {
      platform = logCustomPlatform.value.trim() || 'Other';
    }

    const payload = {
      platform,
      topic_tag: logTopic.value.trim() || null,
      problems_solved: total,
      easy_count: easy,
      medium_count: med,
      hard_count: hard,
      coding_minutes: parseInt(logMinutes.value, 10) || 0,
      logged_date: targetDate,
      notes: logNotes.value.trim() || null
    };

    try {
      await codingService.createLog(payload);
      showToast('Coding session logged successfully!', 'success');

      // Reset form ONLY on successful submission
      createLogForm.reset();
      logPlatform.value = 'LeetCode';
      customPlatformGroup.style.display = 'none';
      const todayStr = getLocalDateString();
      state.selectedLogDate = todayStr;
      if (logDate) {
        logDate.value = todayStr;
        logDate.defaultValue = todayStr;
      }
      logTotalProblems.value = 1;
      logEasyCount.value = 1;
      logMedCount.value = 0;
      logHardCount.value = 0;
      logMinutes.value = 45;
      updateCreateDifficultyHelper(false);

      // Refresh all analytics
      await loadAllData();
    } catch (err) {
      console.error('Failed to create coding log:', err);
      showToast(err.message || 'Failed to save coding log', 'error');
    }
  });

  // Trend Chart Period Buttons
  chartPeriodButtons.forEach((btn) => {
    btn.addEventListener('click', async () => {
      chartPeriodButtons.forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      const period = btn.getAttribute('data-period');
      state.trendPeriod = period;

      try {
        state.trends = await codingService.getTrends(period);
        renderTrendChart(state.trends);
      } catch (err) {
        console.error('Failed to fetch trend data:', err);
      }
    });
  });

  // Filter Listeners
  filterPlatform.addEventListener('change', () => {
    state.filters.platform = filterPlatform.value;
    refreshLogs();
  });

  let filterDebounce = null;
  filterTopic.addEventListener('input', () => {
    clearTimeout(filterDebounce);
    filterDebounce = setTimeout(() => {
      state.filters.topic = filterTopic.value.trim();
      refreshLogs();
    }, 300);
  });

  filterStartDate.addEventListener('change', () => {
    state.filters.start_date = filterStartDate.value;
    refreshLogs();
  });

  filterEndDate.addEventListener('change', () => {
    state.filters.end_date = filterEndDate.value;
    refreshLogs();
  });

  resetFiltersBtn.addEventListener('click', () => {
    filterPlatform.value = '';
    filterTopic.value = '';
    filterStartDate.value = '';
    filterEndDate.value = '';
    state.filters = { platform: '', topic: '', start_date: '', end_date: '' };
    refreshLogs();
  });

  // Edit Modal Handling
  async function openEditModal(logId) {
    try {
      const log = await codingService.getLog(logId);
      if (!log) return;

      editLogId.value = log.id;
      editPlatform.value = log.platform;
      editTopic.value = log.topic_tag || '';
      editTotalProblems.value = log.problems_solved;
      editEasyCount.value = log.easy_count;
      editMedCount.value = log.medium_count;
      editHardCount.value = log.hard_count;
      editMinutes.value = log.coding_minutes;
      editDate.value = log.logged_date;
      editNotes.value = log.notes || '';

      updateEditDifficultyHelper(false);
      editLogModal.style.display = 'flex';
    } catch (err) {
      console.error('Failed to fetch log details:', err);
      showToast('Could not open log for editing', 'error');
    }
  }

  function closeEditModal() {
    editLogModal.style.display = 'none';
  }

  closeEditModalBtn.addEventListener('click', closeEditModal);
  cancelEditModalBtn.addEventListener('click', closeEditModal);

  [editEasyCount, editMedCount, editHardCount].forEach((input) => {
    input.addEventListener('input', () => updateEditDifficultyHelper(true));
  });

  editTotalProblems.addEventListener('input', () => {
    updateEditDifficultyHelper(false);
  });

  editLogForm.addEventListener('submit', async (e) => {
    e.preventDefault();

    const easy = parseInt(editEasyCount.value, 10) || 0;
    const med = parseInt(editMedCount.value, 10) || 0;
    const hard = parseInt(editHardCount.value, 10) || 0;
    const total = parseInt(editTotalProblems.value, 10) || 0;

    if (easy + med + hard !== total) {
      showToast(`Difficulty count mismatch: Easy (${easy}) + Medium (${med}) + Hard (${hard}) = ${easy + med + hard}, but Total Problems is ${total}.`, 'error');
      return;
    }

    const id = editLogId.value;
    const payload = {
      platform: editPlatform.value.trim(),
      topic_tag: editTopic.value.trim() || null,
      problems_solved: total,
      easy_count: easy,
      medium_count: med,
      hard_count: hard,
      coding_minutes: parseInt(editMinutes.value, 10) || 0,
      logged_date: editDate.value,
      notes: editNotes.value.trim() || null
    };

    try {
      await codingService.updateLog(id, payload);
      closeEditModal();
      showToast('Log updated successfully!', 'success');
      await loadAllData();
    } catch (err) {
      console.error('Failed to update coding log:', err);
      showToast(err.message || 'Failed to update log', 'error');
    }
  });

  // Delete Modal Handling
  function openDeleteModal(id) {
    state.activeDeleteId = id;
    deleteLogModal.style.display = 'flex';
  }

  function closeDeleteModal() {
    state.activeDeleteId = null;
    deleteLogModal.style.display = 'none';
  }

  closeDeleteModalBtn.addEventListener('click', closeDeleteModal);
  cancelDeleteBtn.addEventListener('click', closeDeleteModal);

  confirmDeleteBtn.addEventListener('click', async () => {
    if (!state.activeDeleteId) return;

    try {
      await codingService.deleteLog(state.activeDeleteId);
      closeDeleteModal();
      showToast('Coding log deleted', 'info');
      await loadAllData();
    } catch (err) {
      console.error('Failed to delete coding log:', err);
      showToast(err.message || 'Failed to delete log', 'error');
    }
  });

  // Close modals on clicking background overlay
  [editLogModal, deleteLogModal].forEach((modal) => {
    modal.addEventListener('click', (e) => {
      if (e.target === modal) {
        modal.style.display = 'none';
      }
    });
  });

  // Initial Boot
  setupUserUI();
  updateCreateDifficultyHelper(false);
  loadAllData();
});
