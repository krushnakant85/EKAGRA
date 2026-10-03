import { authService } from '../services/authService.js';
import { learningService } from '../services/learningService.js';
import { formatDuration as formatMinutes } from '../core/utils.js';

document.addEventListener('DOMContentLoaded', () => {
  // 1. Authentication Guard
  if (!authService.isAuthenticated()) {
    window.location.href = 'login.html';
    return;
  }

  const CIRCUMFERENCE = 2 * Math.PI * 115; // ~722.566

  // Application State
  const state = {
    user: null,
    subjects: [],
    sessions: [], // filtered sessions for history
    allSessions: [], // all sessions for stats and active session detection
    activeSession: null,
    timerInterval: null,
    heartbeatInterval: null,
    lastTickTimestamp: null,
    selectedTargetMinutes: 0, // 0 = no target
    recoveredBannerDismissed: false,
    filters: {
      subject_id: '',
      date: '',
      start_date: '',
      end_date: ''
    },
    deleteAction: null // callback for confirm modal
  };

  // DOM Elements - Header & User
  const userDisplayName = document.getElementById('userDisplayName');
  const userAvatarInitials = document.getElementById('userAvatarInitials');
  const logoutBtn = document.getElementById('logoutBtn');
  const currentDateLabel = document.getElementById('currentDateLabel');

  // DOM Elements - Recovered Session Banner
  const recoveredSessionBanner = document.getElementById('recoveredSessionBanner');
  const recoveredSessionMsg = document.getElementById('recoveredSessionMsg');

  // DOM Elements - Today Summary Cards
  const summaryTodayHours = document.getElementById('summaryTodayHours');
  const summaryTodaySessions = document.getElementById('summaryTodaySessions');
  const summaryTodaySubjects = document.getElementById('summaryTodaySubjects');
  const summaryWeeklyHours = document.getElementById('summaryWeeklyHours');

  // DOM Elements - Focus Mode Active Centerpiece Panel
  const focusActivePanel = document.getElementById('focusActivePanel');
  const focusSubjectDot = document.getElementById('focusSubjectDot');
  const focusSubjectName = document.getElementById('focusSubjectName');
  const focusGoalPill = document.getElementById('focusGoalPill');
  const focusGoalText = document.getElementById('focusGoalText');
  const focusCircleProgress = document.getElementById('focusCircleProgress');
  const focusStatusBadge = document.getElementById('focusStatusBadge');
  const focusStatusDot = document.getElementById('focusStatusDot');
  const focusStatusLabel = document.getElementById('focusStatusLabel');
  const focusDigitalTime = document.getElementById('focusDigitalTime');
  const focusTargetRatio = document.getElementById('focusTargetRatio');
  const focusCurrentTarget = document.getElementById('focusCurrentTarget');
  const focusTotalTarget = document.getElementById('focusTotalTarget');
  const targetReachedBanner = document.getElementById('targetReachedBanner');
  const systemInterruptionBanner = document.getElementById('systemInterruptionBanner');
  const focusStartedTime = document.getElementById('focusStartedTime');
  const focusCurrentDate = document.getElementById('focusCurrentDate');
  const focusSessionTypeBadge = document.getElementById('focusSessionTypeBadge');
  const pauseActiveSessionBtn = document.getElementById('pauseActiveSessionBtn');
  const resumeActiveSessionBtn = document.getElementById('resumeActiveSessionBtn');
  const finishActiveSessionBtn = document.getElementById('finishActiveSessionBtn');
  const cancelActiveSessionBtn = document.getElementById('cancelActiveSessionBtn');

  // DOM Elements - Setup Control Panel & Tabs
  const sessionControlPanel = document.getElementById('sessionControlPanel');
  const tabTimerBtn = document.getElementById('tabTimerBtn');
  const tabQuickBtn = document.getElementById('tabQuickBtn');
  const timerTabContent = document.getElementById('timerTabContent');
  const quickTabContent = document.getElementById('quickTabContent');
  const startTimerForm = document.getElementById('startTimerForm');
  const timerSubjectSelect = document.getElementById('timerSubjectSelect');
  const timerTypeSelect = document.getElementById('timerTypeSelect');
  const durationPillsGroup = document.getElementById('durationPillsGroup');
  const customDurationWrapper = document.getElementById('customDurationWrapper');
  const customTargetInput = document.getElementById('customTargetInput');
  const timerNotesInput = document.getElementById('timerNotesInput');
  const startTimerBtn = document.getElementById('startTimerBtn');

  // DOM Elements - Quick Entry Form
  const quickEntryForm = document.getElementById('quickEntryForm');
  const quickSubjectSelect = document.getElementById('quickSubjectSelect');
  const quickTypeSelect = document.getElementById('quickTypeSelect');
  const quickStartTime = document.getElementById('quickStartTime');
  const quickEndTime = document.getElementById('quickEndTime');
  const quickNotesInput = document.getElementById('quickNotesInput');
  const quickRatingGroup = document.getElementById('quickRatingGroup');
  let selectedQuickRating = null;

  // DOM Elements - Subjects
  const subjectsGrid = document.getElementById('subjectsGrid');
  const emptySubjectsState = document.getElementById('emptySubjectsState');
  const openAddSubjectBtn = document.getElementById('openAddSubjectBtn');

  // DOM Elements - Filters & History
  const filterSubject = document.getElementById('filterSubject');
  const filterExactDate = document.getElementById('filterExactDate');
  const filterStartDate = document.getElementById('filterStartDate');
  const filterEndDate = document.getElementById('filterEndDate');
  const applyFiltersBtn = document.getElementById('applyFiltersBtn');
  const resetFiltersBtn = document.getElementById('resetFiltersBtn');
  const historyTableBody = document.getElementById('historyTableBody');
  const emptyHistoryState = document.getElementById('emptyHistoryState');

  // DOM Elements - Analytics
  const analyticsTodayHours = document.getElementById('analyticsTodayHours');
  const analyticsWeekHours = document.getElementById('analyticsWeekHours');
  const analyticsMonthHours = document.getElementById('analyticsMonthHours');
  const analyticsTotalSessions = document.getElementById('analyticsTotalSessions');
  const analyticsAvgDuration = document.getElementById('analyticsAvgDuration');
  const analyticsTopSubject = document.getElementById('analyticsTopSubject');
  const weeklySubjectBreakdownList = document.getElementById('weeklySubjectBreakdownList');

  // DOM Elements - Modals
  // 1. Subject Modal
  const subjectModal = document.getElementById('subjectModal');
  const subjectModalTitle = document.getElementById('subjectModalTitle');
  const subjectForm = document.getElementById('subjectForm');
  const modalSubjectId = document.getElementById('modalSubjectId');
  const modalSubjectName = document.getElementById('modalSubjectName');
  const modalSubjectCode = document.getElementById('modalSubjectCode');
  const modalSubjectTarget = document.getElementById('modalSubjectTarget');
  const modalSubjectColor = document.getElementById('modalSubjectColor');
  const colorSwatchesContainer = document.getElementById('colorSwatchesContainer');
  const closeSubjectModalBtn = document.getElementById('closeSubjectModalBtn');
  const cancelSubjectModalBtn = document.getElementById('cancelSubjectModalBtn');

  // 2. Session Edit Modal
  const sessionEditModal = document.getElementById('sessionEditModal');
  const sessionEditForm = document.getElementById('sessionEditForm');
  const editSessionId = document.getElementById('editSessionId');
  const editSessionSubject = document.getElementById('editSessionSubject');
  const editSessionType = document.getElementById('editSessionType');
  const editSessionStart = document.getElementById('editSessionStart');
  const editSessionEnd = document.getElementById('editSessionEnd');
  const editSessionNotes = document.getElementById('editSessionNotes');
  const editSessionRatingGroup = document.getElementById('editSessionRatingGroup');
  const closeSessionEditModalBtn = document.getElementById('closeSessionEditModalBtn');
  const cancelSessionEditBtn = document.getElementById('cancelSessionEditBtn');
  let selectedEditRating = null;

  // 3. Completion Experience Modal
  const completionModal = document.getElementById('completionModal');
  const completionForm = document.getElementById('completionForm');
  const completionSubjectName = document.getElementById('completionSubjectName');
  const completionSessionTypeBadge = document.getElementById('completionSessionTypeBadge');
  const completionDurationVal = document.getElementById('completionDurationVal');
  const completionTimeRange = document.getElementById('completionTimeRange');
  const completionRatingGroup = document.getElementById('completionRatingGroup');
  const completionNotesInput = document.getElementById('completionNotesInput');
  const closeCompletionModalBtn = document.getElementById('closeCompletionModalBtn');
  const cancelCompletionBtn = document.getElementById('cancelCompletionBtn');
  const saveCompletionBtn = document.getElementById('saveCompletionBtn');
  let selectedCompletionRating = 5;

  // 4. Delete Confirmation Modal
  const deleteConfirmModal = document.getElementById('deleteConfirmModal');
  const deleteConfirmTitle = document.getElementById('deleteConfirmTitle');
  const deleteConfirmMessage = document.getElementById('deleteConfirmMessage');
  const executeDeleteBtn = document.getElementById('executeDeleteBtn');
  const cancelDeleteModalBtn = document.getElementById('cancelDeleteModalBtn');
  const closeDeleteConfirmBtn = document.getElementById('closeDeleteConfirmBtn');

  // Toast Container
  const toastContainer = document.getElementById('toastContainer');

  // ==========================================
  // HELPERS & FORMATTERS
  // ==========================================

  function showToast(message, type = 'success') {
    if (!toastContainer) return;
    const toast = document.createElement('div');
    toast.className = `toast ${type === 'error' ? 'toast-error' : (type === 'warning' ? 'toast-warning' : 'toast-success')}`;
    toast.innerHTML = `
      <span>${type === 'error' ? '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>' : (type === 'warning' ? '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>' : '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>')}</span>
      <span>${escapeHtml(message)}</span>
    `;
    toastContainer.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(10px)';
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



  function formatDisplayDate(dateInput) {
    if (!dateInput) return '--';
    const d = new Date(dateInput);
    if (isNaN(d.getTime())) return '--';
    return d.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    });
  }

  function formatDisplayTime(dateInput) {
    if (!dateInput) return '--:--';
    const d = new Date(dateInput);
    if (isNaN(d.getTime())) return '--:--';
    return d.toLocaleTimeString(undefined, {
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  function formatSecondsToHms(seconds) {
    const s = Math.max(0, Math.floor(seconds));
    const hours = Math.floor(s / 3600);
    const mins = Math.floor((s % 3600) / 60);
    const secs = s % 60;
    return [hours, mins, secs].map(v => String(v).padStart(2, '0')).join(':');
  }

  function formatSecondsToMmSs(seconds) {
    const s = Math.max(0, Math.floor(seconds));
    const mins = Math.floor(s / 60);
    const secs = s % 60;
    return `${mins}:${String(secs).padStart(2, '0')}`;
  }

  function toDatetimeLocalString(date) {
    if (!date) return '';
    const d = new Date(date);
    if (isNaN(d.getTime())) return '';
    const pad = num => String(num).padStart(2, '0');
    const year = d.getFullYear();
    const month = pad(d.getMonth() + 1);
    const day = pad(d.getDate());
    const hours = pad(d.getHours());
    const minutes = pad(d.getMinutes());
    return `${year}-${month}-${day}T${hours}:${minutes}`;
  }

  function getStartOfWeek(date = new Date()) {
    const d = new Date(date);
    const day = d.getDay();
    const diff = d.getDate() - day + (day === 0 ? -6 : 1); // Monday
    d.setDate(diff);
    d.setHours(0, 0, 0, 0);
    return d;
  }

  function getStartOfMonth(date = new Date()) {
    const d = new Date(date.getFullYear(), date.getMonth(), 1);
    d.setHours(0, 0, 0, 0);
    return d;
  }

  function isSameCalendarDay(d1, d2) {
    return (
      d1.getFullYear() === d2.getFullYear() &&
      d1.getMonth() === d2.getMonth() &&
      d1.getDate() === d2.getDate()
    );
  }

  // ==========================================
  // INITIALIZATION & USER HEADER
  // ==========================================

  async function init() {
    // Set Header Date
    const today = new Date();
    if (currentDateLabel) {
      currentDateLabel.textContent = today.toLocaleDateString(undefined, {
        weekday: 'short',
        month: 'short',
        day: 'numeric'
      });
    }

    // Set SVG Circle circumference
    if (focusCircleProgress) {
      focusCircleProgress.style.strokeDasharray = `${CIRCUMFERENCE} ${CIRCUMFERENCE}`;
      focusCircleProgress.style.strokeDashoffset = `${CIRCUMFERENCE}`;
    }

    // Populate user profile
    const cachedUser = authService.getUser();
    if (cachedUser) {
      applyUserProfile(cachedUser);
    }
    authService.getCurrentUser().then(user => {
      if (user) applyUserProfile(user);
    }).catch(() => {});

    // Set default datetime values for Quick Entry
    setDefaultQuickEntryTimes();

    // Setup Target Duration Pills
    setupDurationPills();

    // Fetch Settings
    try {
      const res = await fetch('/api/settings', {
        headers: { 'Authorization': `Bearer ${authService.getToken()}` }
      });
      if (res.ok) {
        const settingsRes = await res.json();
        const settings = settingsRes.data;
        if (settings && settings.learning_default_session_minutes) {
          const pill = document.querySelector(`.duration-pill-btn[data-minutes="${settings.learning_default_session_minutes}"]`);
          if (pill) {
            pill.click();
          } else {
            const customPill = document.querySelector(`.duration-pill-btn[data-minutes="custom"]`);
            if (customPill) customPill.click();
            const customInput = document.getElementById('customTargetInput');
            if (customInput) {
              customInput.value = settings.learning_default_session_minutes;
              state.selectedTargetMinutes = settings.learning_default_session_minutes;
            }
          }
        }
      }
    } catch (e) {
      console.error('Failed to load settings', e);
    }

    // Load Data
    await loadAllData();
  }

  function applyUserProfile(user) {
    state.user = user;
    if (userDisplayName) {
      userDisplayName.textContent = user.full_name || user.email.split('@')[0];
    }
    if (userAvatarInitials) {
      const name = user.full_name || user.email || 'S';
      const parts = name.trim().split(' ');
      const initials = parts.length > 1 ? (parts[0][0] + parts[1][0]) : parts[0].slice(0, 2);
      userAvatarInitials.textContent = initials.toUpperCase();
    }
  }

  function setDefaultQuickEntryTimes() {
    if (!quickStartTime || !quickEndTime) return;
    const now = new Date();
    const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);
    quickStartTime.value = toDatetimeLocalString(oneHourAgo);
    quickEndTime.value = toDatetimeLocalString(now);
  }

  if (logoutBtn) {
    logoutBtn.addEventListener('click', () => {
      stopTimer();
      stopHeartbeat();
      authService.logout();
    });
  }

  // ==========================================
  // TARGET DURATION PILLS SETUP
  // ==========================================

  function setupDurationPills() {
    if (!durationPillsGroup) return;
    const pills = durationPillsGroup.querySelectorAll('.duration-pill-btn');
    pills.forEach(pill => {
      pill.addEventListener('click', () => {
        pills.forEach(p => p.classList.remove('active'));
        pill.classList.add('active');

        const minAttr = pill.dataset.minutes;
        if (minAttr === 'custom') {
          if (customDurationWrapper) customDurationWrapper.classList.add('active');
          if (customTargetInput) {
            customTargetInput.focus();
            const parsed = parseInt(customTargetInput.value, 10);
            state.selectedTargetMinutes = !isNaN(parsed) && parsed > 0 ? parsed : 0;
          }
        } else {
          if (customDurationWrapper) customDurationWrapper.classList.remove('active');
          state.selectedTargetMinutes = parseInt(minAttr, 10) || 0;
        }
      });
    });

    if (customTargetInput) {
      customTargetInput.addEventListener('input', (e) => {
        const val = parseInt(e.target.value, 10);
        state.selectedTargetMinutes = !isNaN(val) && val > 0 ? Math.min(val, 480) : 0;
      });
    }
  }

  // ==========================================
  // DATA FETCHING & SYNCHRONIZATION
  // ==========================================

  async function loadAllData() {
    try {
      // 1. Fetch Subjects
      const subjects = await learningService.getSubjects();
      state.subjects = Array.isArray(subjects) ? subjects : [];

      // 2. Fetch All Sessions (unfiltered, for stats & active timer check)
      const allSessions = await learningService.getStudySessions({});
      state.allSessions = Array.isArray(allSessions) ? allSessions : [];

      // 3. Fetch Filtered Sessions (for history list)
      const filteredSessions = await learningService.getStudySessions(state.filters);
      state.sessions = Array.isArray(filteredSessions) ? filteredSessions : [];

      // Check for active study session from server
      detectAndRestoreActiveSession();

      // Render UI components
      renderSubjectDropdowns();
      renderSubjectsGrid();
      renderSummaryCards();
      renderHistoryTable();
      renderAnalytics();
    } catch (error) {
      console.error('Error loading learning tracker data:', error);
      showToast(error.message || 'Failed to load study data', 'error');
    }
  }

  // ==========================================
  // ACTIVE FOCUS TIMER ENGINE (V2)
  // ==========================================

  function calculateActiveSeconds(session, atTimeMs = Date.now()) {
    if (!session || !session.started_at) return 0;
    const startTimestamp = new Date(session.started_at).getTime();

    // Sum of all closed (resumed) pauses in seconds
    let closedPausesSeconds = 0;
    if (Array.isArray(session.pauses) && session.pauses.length > 0) {
      for (const pause of session.pauses) {
        if (pause.resumed_at) {
          const pStart = new Date(pause.paused_at).getTime();
          const pEnd = new Date(pause.resumed_at).getTime();
          closedPausesSeconds += Math.max(0, Math.floor((pEnd - pStart) / 1000));
        }
      }
    } else if (session.paused_duration_minutes) {
      closedPausesSeconds = session.paused_duration_minutes * 60;
    }

    if (session.status === 'paused') {
      // If currently paused, active duration is frozen at the moment pause began
      let pauseStartMs = atTimeMs;
      if (session.current_pause?.paused_at) {
        pauseStartMs = new Date(session.current_pause.paused_at).getTime();
      } else if (Array.isArray(session.pauses)) {
        const openPause = session.pauses.find(p => !p.resumed_at);
        if (openPause) {
          pauseStartMs = new Date(openPause.paused_at).getTime();
        } else if (session.last_heartbeat_at) {
          pauseStartMs = new Date(session.last_heartbeat_at).getTime();
        }
      } else if (session.last_heartbeat_at) {
        pauseStartMs = new Date(session.last_heartbeat_at).getTime();
      }

      const wallClockAtPause = Math.max(0, Math.floor((pauseStartMs - startTimestamp) / 1000));
      return Math.max(0, wallClockAtPause - closedPausesSeconds);
    } else {
      // Running: current active duration
      const wallClockNow = Math.max(0, Math.floor((atTimeMs - startTimestamp) / 1000));
      return Math.max(0, wallClockNow - closedPausesSeconds);
    }
  }

  function updateDisplayForSession(session, isPaused = false) {
    const elapsedSeconds = calculateActiveSeconds(session, Date.now());
    const targetMinutes = Number(session.target_duration_minutes) || 0;
    const targetSeconds = targetMinutes * 60;

    if (focusDigitalTime) {
      focusDigitalTime.textContent = formatSecondsToHms(elapsedSeconds);
    }

    if (focusCircleProgress) {
      if (targetMinutes > 0 && targetSeconds > 0) {
        const progressRatio = Math.min(1, elapsedSeconds / targetSeconds);
        const offset = CIRCUMFERENCE * (1 - progressRatio);
        focusCircleProgress.style.strokeDashoffset = `${offset}`;

        if (focusTargetRatio) {
          focusTargetRatio.style.display = 'block';
          if (focusCurrentTarget) focusCurrentTarget.textContent = formatSecondsToMmSs(elapsedSeconds);
          if (focusTotalTarget) focusTotalTarget.textContent = `${targetMinutes}:00`;
        }

        if (elapsedSeconds >= targetSeconds) {
          if (focusActivePanel) focusActivePanel.classList.add('target-reached');
          if (targetReachedBanner) targetReachedBanner.classList.add('visible');
          if (!isPaused && focusStatusLabel) focusStatusLabel.textContent = 'TARGET ACHIEVED';
        } else {
          if (focusActivePanel) focusActivePanel.classList.remove('target-reached');
          if (targetReachedBanner) targetReachedBanner.classList.remove('visible');
          if (!isPaused && focusStatusLabel) focusStatusLabel.textContent = 'FOCUS ACTIVE';
        }
      } else {
        focusCircleProgress.style.strokeDashoffset = '0';
        if (focusTargetRatio) focusTargetRatio.style.display = 'none';
        if (focusActivePanel) focusActivePanel.classList.remove('target-reached');
        if (targetReachedBanner) targetReachedBanner.classList.remove('visible');
        if (!isPaused && focusStatusLabel) focusStatusLabel.textContent = 'FOCUS ACTIVE';
      }
    }
  }

  function renderPausedState() {
    if (!state.activeSession) return;
    const session = state.activeSession;

    // 1. Controls
    if (pauseActiveSessionBtn) pauseActiveSessionBtn.style.display = 'none';
    if (resumeActiveSessionBtn) resumeActiveSessionBtn.style.display = 'inline-flex';
    if (finishActiveSessionBtn) finishActiveSessionBtn.style.display = 'inline-flex';
    if (cancelActiveSessionBtn) cancelActiveSessionBtn.style.display = 'inline-flex';

    // 2. Status Badge & Panel Classes
    if (focusActivePanel) {
      focusActivePanel.classList.add('is-paused');
    }
    if (focusStatusBadge) {
      focusStatusBadge.classList.add('paused');
    }
    if (focusStatusDot) {
      focusStatusDot.classList.add('paused');
    }
    if (focusStatusLabel) {
      focusStatusLabel.textContent = 'SESSION PAUSED';
    }

    // 3. System Interruption Banner check
    const isInterrupted = session.current_pause?.pause_type === 'system_interruption' ||
      (Array.isArray(session.pauses) && session.pauses.some(p => !p.resumed_at && p.pause_type === 'system_interruption'));
    if (systemInterruptionBanner) {
      systemInterruptionBanner.style.display = isInterrupted ? 'block' : 'none';
    }

    // 4. Freeze and update digital clock & ring
    updateDisplayForSession(session, true);
  }

  function renderRunningState() {
    if (!state.activeSession) return;
    const session = state.activeSession;

    // 1. Controls
    if (pauseActiveSessionBtn) pauseActiveSessionBtn.style.display = 'inline-flex';
    if (resumeActiveSessionBtn) resumeActiveSessionBtn.style.display = 'none';
    if (finishActiveSessionBtn) finishActiveSessionBtn.style.display = 'inline-flex';
    if (cancelActiveSessionBtn) cancelActiveSessionBtn.style.display = 'inline-flex';

    // 2. Status Badge & Panel Classes
    if (focusActivePanel) {
      focusActivePanel.classList.remove('is-paused');
    }
    if (focusStatusBadge) {
      focusStatusBadge.classList.remove('paused');
    }
    if (focusStatusDot) {
      focusStatusDot.classList.remove('paused');
    }
    if (focusStatusLabel) {
      const targetMinutes = Number(session.target_duration_minutes) || 0;
      const targetSeconds = targetMinutes * 60;
      const currentSeconds = calculateActiveSeconds(session, Date.now());
      if (targetSeconds > 0 && currentSeconds >= targetSeconds) {
        focusStatusLabel.textContent = 'TARGET ACHIEVED';
        if (targetReachedBanner) targetReachedBanner.classList.add('visible');
      } else {
        focusStatusLabel.textContent = 'FOCUS ACTIVE';
        if (targetReachedBanner) targetReachedBanner.classList.remove('visible');
      }
    }

    if (systemInterruptionBanner) {
      systemInterruptionBanner.style.display = 'none';
    }
  }

  async function handleSystemInterruption() {
    if (!state.activeSession || state.activeSession.status !== 'active') return;

    stopTimer();
    stopHeartbeat();

    try {
      const updated = await learningService.pauseStudySession(state.activeSession.id, 'system_interruption');
      state.activeSession = updated;
    } catch (err) {
      console.warn('System interruption auto-pause call:', err);
      try {
        const refreshed = await learningService.getStudySession(state.activeSession.id);
        state.activeSession = refreshed;
      } catch (e) {
        state.activeSession.status = 'paused';
      }
    }

    renderPausedState();
    showToast('Session paused because activity was interrupted ⏸️', 'warning');
  }

  async function detectAndRestoreActiveSession() {
    // Look for active or paused session:
    const active = state.allSessions.find(s => 
      s.status === 'active' || 
      s.status === 'paused' || 
      (!s.ended_at && s.status !== 'cancelled' && s.status !== 'completed' && s.status !== 'interrupted')
    );

    checkRecoveredSessions();

    if (active) {
      try {
        const detailedSession = await learningService.getStudySession(active.id);
        state.activeSession = detailedSession;
      } catch (err) {
        state.activeSession = active;
      }

      renderFocusActivePanel();

      if (state.activeSession.status === 'paused') {
        stopTimer();
        stopHeartbeat();
        renderPausedState();
      } else {
        renderRunningState();
        startTimer(state.activeSession);
        startHeartbeat(state.activeSession.id);
      }
    } else {
      stopTimer();
      stopHeartbeat();
      state.activeSession = null;
      if (focusActivePanel) {
        focusActivePanel.style.display = 'none';
      }
      if (targetReachedBanner) {
        targetReachedBanner.classList.remove('visible');
      }
      if (systemInterruptionBanner) {
        systemInterruptionBanner.style.display = 'none';
      }
      if (startTimerBtn) {
        startTimerBtn.disabled = false;
        startTimerBtn.title = '';
      }
    }
  }

  function checkRecoveredSessions() {
    if (state.recoveredBannerDismissed || !recoveredSessionBanner) return;

    const interruptedSessions = state.allSessions.filter(s => s.status === 'interrupted');
    if (interruptedSessions.length > 0) {
      const mostRecent = interruptedSessions[0];
      const sessDate = new Date(mostRecent.started_at);
      const diffHours = (Date.now() - sessDate.getTime()) / (1000 * 60 * 60);

      if (diffHours < 24) {
        recoveredSessionBanner.style.display = 'block';
        if (recoveredSessionMsg) {
          const subject = state.subjects.find(s => s.id === mostRecent.subject_id);
          const name = subject ? subject.name : 'General Focus';
          recoveredSessionMsg.innerHTML = `
            <strong>Session Auto-Recovered:</strong> A previous <em>${escapeHtml(name)}</em> session was interrupted (e.g. computer sleep or shutdown) and was automatically preserved with ${formatMinutes(mostRecent.duration_minutes)} of focus time up to your last active heartbeat.
          `;
        }
      } else {
        recoveredSessionBanner.style.display = 'none';
      }
    } else {
      recoveredSessionBanner.style.display = 'none';
    }
  }

  function renderFocusActivePanel() {
    if (!state.activeSession || !focusActivePanel) return;
    const session = state.activeSession;
    focusActivePanel.style.display = 'block';

    const subject = state.subjects.find(s => s.id === session.subject_id);
    const subjectName = subject ? subject.name : 'General Focus';
    const subjectColor = subject ? (subject.color_hex || '#6366f1') : '#6366f1';

    if (focusSubjectName) {
      focusSubjectName.textContent = subjectName;
    }
    if (focusSubjectDot) {
      focusSubjectDot.style.backgroundColor = subjectColor;
    }

    if (session.notes && focusGoalPill && focusGoalText) {
      focusGoalPill.style.display = 'inline-flex';
      focusGoalText.textContent = session.notes;
    } else if (focusGoalPill) {
      focusGoalPill.style.display = 'none';
    }

    if (focusStartedTime) {
      focusStartedTime.textContent = `Started at ${formatDisplayTime(session.started_at)}`;
    }
    if (focusCurrentDate) {
      focusCurrentDate.textContent = formatDisplayDate(session.started_at);
    }
    if (focusSessionTypeBadge) {
      const typeText = (session.session_type || 'manual_timer').replace('_', ' ');
      focusSessionTypeBadge.textContent = typeText.charAt(0).toUpperCase() + typeText.slice(1);
    }

    if (startTimerBtn) {
      startTimerBtn.disabled = true;
      startTimerBtn.title = 'A study session is already in progress';
    }
  }

  function startTimer(session) {
    stopTimer();

    state.lastTickTimestamp = Date.now();

    function updateTicks() {
      if (!state.activeSession) {
        stopTimer();
        return;
      }

      state.lastTickTimestamp = Date.now();

      if (state.activeSession.status === 'paused') {
        renderPausedState();
        return;
      }

      // Normal inactivity or throttled intervals must never trigger auto-pause.
      // Elapsed study time is accurately derived from session.started_at minus pause durations.
      updateDisplayForSession(state.activeSession, false);
    }

    updateTicks();
    state.timerInterval = setInterval(updateTicks, 1000);
  }

  function stopTimer() {
    if (state.timerInterval) {
      clearInterval(state.timerInterval);
      state.timerInterval = null;
    }
  }

  // ==========================================
  // HEARTBEAT & LIFECYCLE SYNC
  // ==========================================

  function startHeartbeat(sessionId) {
    stopHeartbeat();

    // Trigger initial heartbeat
    learningService.heartbeatStudySession(sessionId).catch(() => {});

    // Periodic heartbeat every 10 seconds (only while RUNNING)
    state.heartbeatInterval = setInterval(async () => {
      if (!state.activeSession || state.activeSession.id !== sessionId || state.activeSession.status !== 'active') {
        stopHeartbeat();
        return;
      }
      try {
        await learningService.heartbeatStudySession(sessionId);
      } catch (err) {
        console.warn('Study session heartbeat ping failed:', err);
        if (err.message && err.message.toLowerCase().includes('paused')) {
          stopHeartbeat();
          stopTimer();
          const refreshed = await learningService.getStudySession(sessionId);
          state.activeSession = refreshed;
          renderPausedState();
        }
      }
    }, 10000);
  }

  function stopHeartbeat() {
    if (state.heartbeatInterval) {
      clearInterval(state.heartbeatInterval);
      state.heartbeatInterval = null;
    }
  }

  async function sendImmediateHeartbeat() {
    if (state.activeSession && state.activeSession.id && state.activeSession.status === 'active') {
      try {
        await learningService.heartbeatStudySession(state.activeSession.id);
      } catch (e) {
        // silent
      }
    }
  }

  // Page lifecycle events: refresh display and sync heartbeat when tab becomes visible or focused
  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState === 'visible' && state.activeSession) {
      state.lastTickTimestamp = Date.now();
      if (state.activeSession.status === 'active') {
        updateDisplayForSession(state.activeSession, false);
        sendImmediateHeartbeat();
      } else if (state.activeSession.status === 'paused') {
        renderPausedState();
      }
    }
  });

  window.addEventListener('focus', async () => {
    if (state.activeSession) {
      state.lastTickTimestamp = Date.now();
      if (state.activeSession.status === 'active') {
        updateDisplayForSession(state.activeSession, false);
        sendImmediateHeartbeat();
      } else if (state.activeSession.status === 'paused') {
        renderPausedState();
      }
    }
  });

  // ==========================================
  // RENDER UI: SUMMARY CARDS
  // ==========================================

  function renderSummaryCards() {
    const today = new Date();
    const startOfWeek = getStartOfWeek(today);

    let todayMinutes = 0;
    let todaySessionsCount = 0;
    const todaySubjectIds = new Set();
    let weeklyMinutes = 0;

    state.allSessions.forEach(session => {
      if (!session.started_at) return;
      const sessionDate = new Date(session.started_at);

      // Today
      if (isSameCalendarDay(sessionDate, today) && session.duration_minutes !== null) {
        todayMinutes += Number(session.duration_minutes) || 0;
        todaySessionsCount++;
        if (session.subject_id) {
          todaySubjectIds.add(session.subject_id);
        }
      }

      // This Week
      if (sessionDate >= startOfWeek && session.duration_minutes !== null) {
        weeklyMinutes += Number(session.duration_minutes) || 0;
      }
    });

    if (summaryTodayHours) summaryTodayHours.textContent = formatMinutes(todayMinutes);
    if (summaryTodaySessions) summaryTodaySessions.textContent = String(todaySessionsCount);
    if (summaryTodaySubjects) summaryTodaySubjects.textContent = String(todaySubjectIds.size);
    if (summaryWeeklyHours) summaryWeeklyHours.textContent = formatMinutes(weeklyMinutes);
  }

  // ==========================================
  // RENDER UI: SUBJECTS & DROPDOWNS
  // ==========================================

  function renderSubjectDropdowns() {
    const subjectOptionsHtml = [
      '<option value="">-- General Focus (No Subject) --</option>',
      ...state.subjects.map(s => `<option value="${s.id}">${escapeHtml(s.name)}${s.code ? ` (${escapeHtml(s.code)})` : ''}</option>`)
    ].join('');

    if (timerSubjectSelect) timerSubjectSelect.innerHTML = subjectOptionsHtml;
    if (quickSubjectSelect) quickSubjectSelect.innerHTML = subjectOptionsHtml;
    if (editSessionSubject) editSessionSubject.innerHTML = subjectOptionsHtml;

    // Filter dropdown includes "All Subjects"
    if (filterSubject) {
      filterSubject.innerHTML = [
        '<option value="">All Subjects</option>',
        ...state.subjects.map(s => `<option value="${s.id}">${escapeHtml(s.name)}${s.code ? ` (${escapeHtml(s.code)})` : ''}</option>`)
      ].join('');

      if (state.filters.subject_id) {
        filterSubject.value = state.filters.subject_id;
      }
    }
  }

  function renderSubjectsGrid() {
    if (!subjectsGrid) return;
    subjectsGrid.innerHTML = '';

    if (state.subjects.length === 0) {
      if (emptySubjectsState) emptySubjectsState.style.display = 'block';
      return;
    }
    if (emptySubjectsState) emptySubjectsState.style.display = 'none';

    const startOfWeek = getStartOfWeek(new Date());

    state.subjects.forEach(subject => {
      // Calculate this week's study time for this subject
      let weekMins = 0;
      state.allSessions.forEach(sess => {
        if (sess.subject_id === subject.id && sess.duration_minutes !== null) {
          const sessDate = new Date(sess.started_at);
          if (sessDate >= startOfWeek) {
            weekMins += Number(sess.duration_minutes) || 0;
          }
        }
      });

      const completedFormatted = formatMinutes(weekMins);
      const targetHours = Number(subject.weekly_target_hours) || 0;
      const completedHours = (weekMins / 60);
      const progressPercent = targetHours > 0 ? Math.min(100, Math.round((completedHours / targetHours) * 100)) : 100;
      const color = subject.color_hex || '#6366f1';

      const card = document.createElement('article');
      card.className = 'subject-card';
      card.innerHTML = `
        <div class="subject-color-strip" style="background-color: ${color};"></div>
        <div class="subject-card-top">
          <div class="subject-name-group">
            <h3 class="subject-name">${escapeHtml(subject.name)}</h3>
            ${subject.code ? `<span class="subject-code-pill">${escapeHtml(subject.code)}</span>` : ''}
          </div>
          <div class="subject-card-actions">
            <button class="btn-icon-sm edit-subject-btn" data-id="${subject.id}" title="Edit Subject" aria-label="Edit Subject">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
                <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
              </svg>
            </button>
            <button class="btn-icon-sm delete delete-subject-btn" data-id="${subject.id}" data-name="${escapeHtml(subject.name)}" title="Delete Subject" aria-label="Delete Subject">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <polyline points="3 6 5 6 21 6"/>
                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
              </svg>
            </button>
          </div>
        </div>

        <div class="subject-progress-section">
          <div class="progress-header">
            <span><strong>${completedFormatted}</strong> completed</span>
            <span>Target: ${targetHours}h/week</span>
          </div>
          <div class="progress-bar-bg">
            <div class="progress-bar-fill" style="width: ${progressPercent}%; background-color: ${color};"></div>
          </div>
        </div>
      `;

      // Event handlers
      card.querySelector('.edit-subject-btn').addEventListener('click', () => openEditSubjectModal(subject));
      card.querySelector('.delete-subject-btn').addEventListener('click', () => openDeleteSubjectDialog(subject));

      subjectsGrid.appendChild(card);
    });
  }

  // ==========================================
  // RENDER UI: STUDY HISTORY TABLE
  // ==========================================

  function renderHistoryTable() {
    if (!historyTableBody) return;
    historyTableBody.innerHTML = '';

    if (state.sessions.length === 0) {
      if (emptyHistoryState) emptyHistoryState.style.display = 'block';
      return;
    }
    if (emptyHistoryState) emptyHistoryState.style.display = 'none';

    state.sessions.forEach(session => {
      const subject = state.subjects.find(s => s.id === session.subject_id);
      const subjectName = subject ? subject.name : (session.subject_name || 'General Focus');
      const subjectColor = subject ? (subject.color_hex || '#6366f1') : (session.subject_color || '#64748b');
      const isOngoing = session.status === 'active' || session.status === 'paused' || (!session.ended_at && session.status !== 'cancelled' && session.status !== 'completed' && session.status !== 'interrupted');

      // Status Badge
      let statusBadgeHtml = '';
      if (session.status === 'interrupted') {
        statusBadgeHtml = '<span class="session-status-badge status-interrupted" title="Auto-recovered from unexpected sleep or shutdown">Recovered</span>';
      } else if (session.status === 'cancelled') {
        statusBadgeHtml = '<span class="session-status-badge status-cancelled">Cancelled</span>';
      } else if (session.status === 'paused') {
        statusBadgeHtml = '<span class="session-status-badge status-paused">Paused</span>';
      } else if (isOngoing) {
        statusBadgeHtml = '<span class="session-status-badge status-active">Active</span>';
      } else {
        statusBadgeHtml = '<span class="session-status-badge status-completed">Completed</span>';
      }

      const row = document.createElement('tr');
      row.innerHTML = `
        <td>${formatDisplayDate(session.started_at)}</td>
        <td>
          <span class="subject-badge" style="background: rgba(255, 255, 255, 0.05); border-left: 3px solid ${subjectColor};">
            <span class="subject-dot" style="background-color: ${subjectColor};"></span>
            <span>${escapeHtml(subjectName)}</span>
          </span>
        </td>
        <td>${statusBadgeHtml}</td>
        <td>
          <span class="session-type-pill">${escapeHtml(session.session_type ? session.session_type.replace('_', ' ') : 'manual timer')}</span>
        </td>
        <td>${formatDisplayTime(session.started_at)}</td>
        <td>${isOngoing ? `<span style="color: ${session.status === 'paused' ? '#fbbf24' : '#818cf8'}; font-weight: 600;">${session.status === 'paused' ? 'Paused' : 'Active...'}</span>` : formatDisplayTime(session.ended_at)}</td>
        <td>
          ${isOngoing ? `<span style="color: ${session.status === 'paused' ? '#fbbf24' : '#818cf8'};">${session.status === 'paused' ? 'Paused' : 'In Progress'}</span>` : `<span class="duration-highlight">${formatMinutes(session.duration_minutes)}</span>`}
        </td>
        <td>
          ${renderRatingStars(session.rating)}
        </td>
        <td style="max-width: 200px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="${escapeHtml(session.notes || '')}">
          ${session.notes ? escapeHtml(session.notes) : '<span style="color: var(--text-muted);">-</span>'}
        </td>
        <td style="text-align: right;">
          <div class="table-actions" style="justify-content: flex-end;">
            <button class="btn-icon-sm edit-session-btn" data-id="${session.id}" title="Edit Session" aria-label="Edit Session">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
                <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
              </svg>
            </button>
            <button class="btn-icon-sm delete delete-session-btn" data-id="${session.id}" title="Delete Session" aria-label="Delete Session">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <polyline points="3 6 5 6 21 6"/>
                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
              </svg>
            </button>
          </div>
        </td>
      `;

      row.querySelector('.edit-session-btn').addEventListener('click', () => openEditSessionModal(session));
      row.querySelector('.delete-session-btn').addEventListener('click', () => openDeleteSessionDialog(session));

      historyTableBody.appendChild(row);
    });
  }

  function renderRatingStars(rating) {
    if (!rating) return '<span style="color: var(--text-muted); font-size: 0.8rem;">None</span>';
    const stars = '★'.repeat(rating) + '☆'.repeat(5 - rating);
    return `<span style="color: #fbbf24; font-size: 0.95rem; letter-spacing: 0.1em;" title="${rating}/5">${stars}</span>`;
  }

  // ==========================================
  // RENDER UI: BASIC LEARNING ANALYTICS
  // ==========================================

  function renderAnalytics() {
    const today = new Date();
    const startOfWeek = getStartOfWeek(today);
    const startOfMonth = getStartOfMonth(today);

    let todayMins = 0;
    let weekMins = 0;
    let monthMins = 0;
    let totalCompletedSessions = 0;
    let totalDurationAll = 0;
    const subjectDurationMap = {}; // subjectId -> total minutes

    state.allSessions.forEach(session => {
      if (!session.started_at || session.duration_minutes === null) return;
      const d = new Date(session.started_at);
      const mins = Number(session.duration_minutes) || 0;

      totalCompletedSessions++;
      totalDurationAll += mins;

      // Group by subject
      const subId = session.subject_id || 'general';
      subjectDurationMap[subId] = (subjectDurationMap[subId] || 0) + mins;

      if (isSameCalendarDay(d, today)) {
        todayMins += mins;
      }
      if (d >= startOfWeek) {
        weekMins += mins;
      }
      if (d >= startOfMonth) {
        monthMins += mins;
      }
    });

    if (analyticsTodayHours) analyticsTodayHours.textContent = formatMinutes(todayMins);
    if (analyticsWeekHours) analyticsWeekHours.textContent = formatMinutes(weekMins);
    if (analyticsMonthHours) analyticsMonthHours.textContent = formatMinutes(monthMins);
    if (analyticsTotalSessions) analyticsTotalSessions.textContent = String(totalCompletedSessions);

    const avgMins = totalCompletedSessions > 0 ? Math.round(totalDurationAll / totalCompletedSessions) : 0;
    if (analyticsAvgDuration) analyticsAvgDuration.textContent = `${avgMins} mins`;

    // Most studied subject
    let topSubjectName = '--';
    let maxSubjectMins = 0;

    for (const [subId, mins] of Object.entries(subjectDurationMap)) {
      if (mins > maxSubjectMins) {
        maxSubjectMins = mins;
        if (subId === 'general') {
          topSubjectName = `General (${formatMinutes(mins)})`;
        } else {
          const sub = state.subjects.find(s => s.id === Number(subId));
          topSubjectName = sub ? `${sub.name} (${formatMinutes(mins)})` : `Subject #${subId}`;
        }
      }
    }
    if (analyticsTopSubject) analyticsTopSubject.textContent = topSubjectName;

    // Render weekly subject breakdown list
    renderWeeklyBreakdown(startOfWeek);
  }

  function renderWeeklyBreakdown(startOfWeek) {
    if (!weeklySubjectBreakdownList) return;
    weeklySubjectBreakdownList.innerHTML = '';

    if (state.subjects.length === 0) {
      weeklySubjectBreakdownList.innerHTML = '<p style="color: var(--text-muted); font-size: 0.875rem;">Add subjects above to see weekly target progress.</p>';
      return;
    }

    state.subjects.forEach(subject => {
      let subWeekMins = 0;
      state.allSessions.forEach(sess => {
        if (sess.subject_id === subject.id && sess.duration_minutes !== null) {
          const d = new Date(sess.started_at);
          if (d >= startOfWeek) {
            subWeekMins += Number(sess.duration_minutes) || 0;
          }
        }
      });

      const completedFormatted = formatMinutes(subWeekMins);
      const targetHours = Number(subject.weekly_target_hours) || 0;
      const completedHours = (subWeekMins / 60);
      const progressPercent = targetHours > 0 ? Math.min(100, Math.round((completedHours / targetHours) * 100)) : 100;
      const color = subject.color_hex || '#6366f1';

      const row = document.createElement('div');
      row.className = 'breakdown-row';
      row.innerHTML = `
        <div class="breakdown-row-header">
          <span><strong>${escapeHtml(subject.name)}</strong>${subject.code ? ` (${escapeHtml(subject.code)})` : ''}</span>
          <span><strong>${completedFormatted}</strong> / ${targetHours}h target (${progressPercent}%)</span>
        </div>
        <div class="progress-bar-bg">
          <div class="progress-bar-fill" style="width: ${progressPercent}%; background-color: ${color};"></div>
        </div>
      `;
      weeklySubjectBreakdownList.appendChild(row);
    });
  }

  // ==========================================
  // EVENT HANDLERS: TABS & CONTROL PANEL
  // ==========================================

  // Tab switching
  if (tabTimerBtn && tabQuickBtn) {
    tabTimerBtn.addEventListener('click', () => {
      tabTimerBtn.classList.add('active');
      tabTimerBtn.setAttribute('aria-selected', 'true');
      tabQuickBtn.classList.remove('active');
      tabQuickBtn.setAttribute('aria-selected', 'false');
      if (timerTabContent) timerTabContent.classList.add('active');
      if (quickTabContent) quickTabContent.classList.remove('active');
    });

    tabQuickBtn.addEventListener('click', () => {
      tabQuickBtn.classList.add('active');
      tabQuickBtn.setAttribute('aria-selected', 'true');
      tabTimerBtn.classList.remove('active');
      tabTimerBtn.setAttribute('aria-selected', 'false');
      if (quickTabContent) quickTabContent.classList.add('active');
      if (timerTabContent) timerTabContent.classList.remove('active');
    });
  }

  // Start Focus Session Form Submit
  if (startTimerForm) {
    startTimerForm.addEventListener('submit', async (e) => {
      e.preventDefault();

      if (state.activeSession) {
        showToast('A study session is already active. Please finish or cancel it before starting a new one.', 'error');
        return;
      }

      startTimerBtn.disabled = true;
      startTimerBtn.innerHTML = '<span class="btn-spinner"></span> Starting...';

      try {
        const subjectId = timerSubjectSelect.value ? Number(timerSubjectSelect.value) : null;
        const sessionType = timerTypeSelect.value || 'manual_timer';
        const notes = timerNotesInput.value.trim() || null;
        const targetDuration = state.selectedTargetMinutes > 0 ? state.selectedTargetMinutes : null;

        const payload = {
          subject_id: subjectId,
          session_type: sessionType,
          target_duration_minutes: targetDuration,
          started_at: new Date().toISOString(),
          notes
        };

        const newSession = await learningService.createStudySession(payload);
        state.activeSession = newSession;

        showToast('Focus session started! Deep work begins now');
        timerNotesInput.value = '';

        renderFocusActivePanel();
        renderRunningState();
        startTimer(newSession);
        startHeartbeat(newSession.id);

        // Refresh all data
        await loadAllData();
      } catch (error) {
        console.error('Failed to start study session:', error);
        showToast(error.message || 'Failed to start study session', 'error');
      } finally {
        startTimerBtn.disabled = false;
        startTimerBtn.innerHTML = `
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <polygon points="5 3 19 12 5 21 5 3"/>
          </svg>
          <span>Start Focus Session</span>
        `;
      }
    });
  }

  // ==========================================
  // ACTIVE TIMER CONTROLS: PAUSE / RESUME / FINISH / CANCEL
  // ==========================================

  // 1. Pause Active Session Button
  if (pauseActiveSessionBtn) {
    pauseActiveSessionBtn.addEventListener('click', async () => {
      if (!state.activeSession || state.activeSession.status !== 'active') return;
      if (pauseActiveSessionBtn.disabled) return;

      pauseActiveSessionBtn.disabled = true;
      const origHtml = pauseActiveSessionBtn.innerHTML;
      pauseActiveSessionBtn.innerHTML = `
        <span class="btn-spinner"></span>
        <span>Pausing...</span>
      `;

      // Stop incrementing visible timer & heartbeat immediately
      stopTimer();
      stopHeartbeat();

      try {
        const updated = await learningService.pauseStudySession(state.activeSession.id, 'manual');
        state.activeSession = updated;
        renderPausedState();
        showToast('Study session paused ⏸️', 'info');
      } catch (error) {
        console.error('Failed to pause study session:', error);
        showToast(error.message || 'Failed to pause session', 'error');
        // Restore running state if failed
        startTimer(state.activeSession);
        startHeartbeat(state.activeSession.id);
      } finally {
        pauseActiveSessionBtn.disabled = false;
        pauseActiveSessionBtn.innerHTML = origHtml;
      }
    });
  }

  // 2. Resume Active Session Button
  if (resumeActiveSessionBtn) {
    resumeActiveSessionBtn.addEventListener('click', async () => {
      if (!state.activeSession || state.activeSession.status !== 'paused') return;
      if (resumeActiveSessionBtn.disabled) return;

      resumeActiveSessionBtn.disabled = true;
      const origHtml = resumeActiveSessionBtn.innerHTML;
      resumeActiveSessionBtn.innerHTML = `
        <span class="btn-spinner"></span>
        <span>Resuming...</span>
      `;

      try {
        const updated = await learningService.resumeStudySession(state.activeSession.id);
        state.activeSession = updated;

        if (systemInterruptionBanner) {
          systemInterruptionBanner.style.display = 'none';
        }

        renderRunningState();
        startTimer(state.activeSession);
        startHeartbeat(state.activeSession.id);

        showToast('Study session resumed! Keep focusing', 'success');
      } catch (error) {
        console.error('Failed to resume study session:', error);
        showToast(error.message || 'Failed to resume session', 'error');
      } finally {
        resumeActiveSessionBtn.disabled = false;
        resumeActiveSessionBtn.innerHTML = origHtml;
      }
    });
  }

  // 3. Finish & Save Active Session Button
  if (finishActiveSessionBtn) {
    finishActiveSessionBtn.addEventListener('click', async () => {
      if (!state.activeSession) return;
      if (finishActiveSessionBtn.disabled) return;

      const session = state.activeSession;
      const sessionId = session.id;

      // 1. Stop frontend timer immediately
      stopTimer();

      // 6. Stop heartbeat immediately
      stopHeartbeat();

      // Prevent double-clicks & disable button
      finishActiveSessionBtn.disabled = true;
      const origHtml = finishActiveSessionBtn.innerHTML;
      finishActiveSessionBtn.innerHTML = `
        <span class="btn-spinner"></span>
        <span>Finishing & Saving...</span>
      `;

      try {
        // 2. Call backend finish endpoint
        await learningService.finishStudySession(sessionId, {
          ended_at: new Date().toISOString()
        });

        // 7. Remove active-session state from frontend
        state.activeSession = null;

        // 10. Return UI to Start Focus Session state
        if (focusActivePanel) focusActivePanel.style.display = 'none';
        if (targetReachedBanner) targetReachedBanner.classList.remove('visible');
        if (systemInterruptionBanner) systemInterruptionBanner.style.display = 'none';
        if (startTimerBtn) {
          startTimerBtn.disabled = false;
          startTimerBtn.title = '';
        }

        // 9. Show success message
        showToast('Study session completed and saved! 🎉', 'success');

        // 8. Refresh learning statistics and history
        await loadAllData();
      } catch (error) {
        console.error('Failed to finish study session:', error);
        showToast(error.message || 'Failed to finish study session', 'error');
        finishActiveSessionBtn.disabled = false;
        finishActiveSessionBtn.innerHTML = origHtml;
        await loadAllData();
      } finally {
        finishActiveSessionBtn.disabled = false;
        finishActiveSessionBtn.innerHTML = origHtml;
      }
    });
  }

  // 4. Cancel Active Session Button
  if (cancelActiveSessionBtn) {
    cancelActiveSessionBtn.addEventListener('click', () => {
      if (!state.activeSession) return;
      deleteConfirmTitle.textContent = 'Cancel Study Session';
      deleteConfirmMessage.textContent = 'Are you sure you want to cancel this active study session? It will be marked as cancelled and will not count toward your study hours.';
      state.deleteAction = async () => {
        const sessionId = state.activeSession.id;
        stopTimer();
        stopHeartbeat();

        try {
          await learningService.cancelStudySession(sessionId);
          state.activeSession = null;

          if (focusActivePanel) focusActivePanel.style.display = 'none';
          if (targetReachedBanner) targetReachedBanner.classList.remove('visible');
          if (systemInterruptionBanner) systemInterruptionBanner.style.display = 'none';
          if (startTimerBtn) {
            startTimerBtn.disabled = false;
            startTimerBtn.title = '';
          }

          showToast('Active study session cancelled.');
          await loadAllData();
        } catch (error) {
          console.error('Failed to cancel session:', error);
          showToast(error.message || 'Failed to cancel session', 'error');
        }
      };
      deleteConfirmModal.style.display = 'flex';
    });
  }

  // ==========================================
  // EVENT HANDLERS: QUICK ENTRY
  // ==========================================

  // Quick Rating buttons
  if (quickRatingGroup) {
    quickRatingGroup.querySelectorAll('.rating-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const r = Number(btn.dataset.rating);
        if (selectedQuickRating === r) {
          selectedQuickRating = null;
          btn.classList.remove('selected');
        } else {
          quickRatingGroup.querySelectorAll('.rating-btn').forEach(b => b.classList.remove('selected'));
          btn.classList.add('selected');
          selectedQuickRating = r;
        }
      });
    });
  }

  // Quick Entry Submit
  if (quickEntryForm) {
    quickEntryForm.addEventListener('submit', async (e) => {
      e.preventDefault();

      const startVal = quickStartTime.value;
      const endVal = quickEndTime.value;

      if (!startVal || !endVal) {
        showToast('Please provide both Start and End times.', 'error');
        return;
      }

      const startDate = new Date(startVal);
      const endDate = new Date(endVal);

      if (endDate.getTime() < startDate.getTime()) {
        showToast('End time cannot be earlier than start time.', 'error');
        return;
      }

      const saveBtn = document.getElementById('saveQuickBtn');
      if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.innerHTML = '<span class="btn-spinner"></span> Logging...';
      }

      try {
        const payload = {
          subject_id: quickSubjectSelect.value ? Number(quickSubjectSelect.value) : null,
          session_type: quickTypeSelect.value || 'quick_entry',
          started_at: startDate.toISOString(),
          ended_at: endDate.toISOString(),
          rating: selectedQuickRating,
          notes: quickNotesInput.value.trim() || null
        };

        await learningService.createStudySession(payload);
        showToast('Study session logged successfully!');

        quickNotesInput.value = '';
        selectedQuickRating = null;
        quickRatingGroup.querySelectorAll('.rating-btn').forEach(b => b.classList.remove('selected'));
        setDefaultQuickEntryTimes();

        await loadAllData();
      } catch (error) {
        console.error('Failed to log quick session:', error);
        showToast(error.message || 'Failed to log study session', 'error');
      } finally {
        if (saveBtn) {
          saveBtn.disabled = false;
          saveBtn.innerHTML = `
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/>
              <polyline points="17 21 17 13 7 13 7 21"/>
              <polyline points="7 3 7 8 15 8"/>
            </svg>
            <span>Log Study Session</span>
          `;
        }
      }
    });
  }

  // ==========================================
  // EVENT HANDLERS: SUBJECTS CRUD
  // ==========================================

  if (openAddSubjectBtn) {
    openAddSubjectBtn.addEventListener('click', () => {
      subjectModalTitle.textContent = 'Add Subject';
      modalSubjectId.value = '';
      modalSubjectName.value = '';
      modalSubjectCode.value = '';
      modalSubjectTarget.value = '5';
      modalSubjectColor.value = '#6366f1';
      selectColorSwatch('#6366f1');
      subjectModal.style.display = 'flex';
    });
  }

  function openEditSubjectModal(subject) {
    subjectModalTitle.textContent = 'Edit Subject';
    modalSubjectId.value = subject.id;
    modalSubjectName.value = subject.name || '';
    modalSubjectCode.value = subject.code || '';
    modalSubjectTarget.value = subject.weekly_target_hours || 0;
    const color = subject.color_hex || '#6366f1';
    modalSubjectColor.value = color;
    selectColorSwatch(color);
    subjectModal.style.display = 'flex';
  }

  function selectColorSwatch(color) {
    if (!colorSwatchesContainer) return;
    colorSwatchesContainer.querySelectorAll('.color-swatch').forEach(swatch => {
      if (swatch.dataset.color.toLowerCase() === color.toLowerCase()) {
        swatch.classList.add('selected');
      } else {
        swatch.classList.remove('selected');
      }
    });
  }

  if (colorSwatchesContainer) {
    colorSwatchesContainer.querySelectorAll('.color-swatch').forEach(swatch => {
      swatch.addEventListener('click', () => {
        const color = swatch.dataset.color;
        modalSubjectColor.value = color;
        selectColorSwatch(color);
      });
    });
  }

  if (modalSubjectColor) {
    modalSubjectColor.addEventListener('input', (e) => {
      selectColorSwatch(e.target.value);
    });
  }

  if (closeSubjectModalBtn) {
    closeSubjectModalBtn.addEventListener('click', () => {
      subjectModal.style.display = 'none';
    });
  }

  if (cancelSubjectModalBtn) {
    cancelSubjectModalBtn.addEventListener('click', () => {
      subjectModal.style.display = 'none';
    });
  }

  // Submit Subject Form (Add or Edit)
  if (subjectForm) {
    subjectForm.addEventListener('submit', async (e) => {
      e.preventDefault();

      const name = modalSubjectName.value.trim();
      if (!name) {
        showToast('Subject name is required', 'error');
        return;
      }

      const targetHours = parseFloat(modalSubjectTarget.value);
      if (isNaN(targetHours) || targetHours < 0) {
        showToast('Weekly target hours must be 0 or greater', 'error');
        return;
      }

      const payload = {
        name,
        code: modalSubjectCode.value.trim() || null,
        color: modalSubjectColor.value || '#6366f1',
        weekly_target_hours: targetHours
      };

      const saveBtn = document.getElementById('saveSubjectModalBtn');
      if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.innerHTML = '<span class="btn-spinner"></span> Saving...';
      }

      try {
        const id = modalSubjectId.value;
        if (id) {
          await learningService.updateSubject(id, payload);
          showToast('Subject updated successfully!');
        } else {
          await learningService.createSubject(payload);
          showToast('Subject created successfully!');
        }

        subjectModal.style.display = 'none';
        await loadAllData();
      } catch (error) {
        console.error('Failed to save subject:', error);
        showToast(error.message || 'Failed to save subject', 'error');
      } finally {
        if (saveBtn) {
          saveBtn.disabled = false;
          saveBtn.textContent = 'Save Subject';
        }
      }
    });
  }

  function openDeleteSubjectDialog(subject) {
    deleteConfirmTitle.textContent = 'Delete Subject';
    deleteConfirmMessage.textContent = `Are you sure you want to delete "${subject.name}"? Existing study session logs will remain, but the subject relationship will be unlinked.`;
    state.deleteAction = async () => {
      await learningService.deleteSubject(subject.id);
      showToast(`Subject "${subject.name}" deleted.`);
    };
    deleteConfirmModal.style.display = 'flex';
  }

  // ==========================================
  // EVENT HANDLERS: SESSION EDIT & DELETE
  // ==========================================

  function openEditSessionModal(session) {
    editSessionId.value = session.id;
    editSessionSubject.value = session.subject_id || '';
    editSessionType.value = session.session_type || 'quick_entry';
    editSessionStart.value = toDatetimeLocalString(session.started_at);
    editSessionEnd.value = session.ended_at ? toDatetimeLocalString(session.ended_at) : '';
    editSessionNotes.value = session.notes || '';

    selectedEditRating = session.rating || null;
    if (editSessionRatingGroup) {
      editSessionRatingGroup.querySelectorAll('.rating-btn').forEach(btn => {
        if (Number(btn.dataset.rating) === selectedEditRating) {
          btn.classList.add('selected');
        } else {
          btn.classList.remove('selected');
        }
      });
    }

    sessionEditModal.style.display = 'flex';
  }

  if (editSessionRatingGroup) {
    editSessionRatingGroup.querySelectorAll('.rating-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const r = Number(btn.dataset.rating);
        if (selectedEditRating === r) {
          selectedEditRating = null;
          btn.classList.remove('selected');
        } else {
          editSessionRatingGroup.querySelectorAll('.rating-btn').forEach(b => b.classList.remove('selected'));
          btn.classList.add('selected');
          selectedEditRating = r;
        }
      });
    });
  }

  if (closeSessionEditModalBtn) {
    closeSessionEditModalBtn.addEventListener('click', () => {
      sessionEditModal.style.display = 'none';
    });
  }

  if (cancelSessionEditBtn) {
    cancelSessionEditBtn.addEventListener('click', () => {
      sessionEditModal.style.display = 'none';
    });
  }

  if (sessionEditForm) {
    sessionEditForm.addEventListener('submit', async (e) => {
      e.preventDefault();

      const startVal = editSessionStart.value;
      const endVal = editSessionEnd.value;

      if (!startVal) {
        showToast('Started at timestamp is required', 'error');
        return;
      }

      const startDate = new Date(startVal);
      let endDate = null;

      if (endVal) {
        endDate = new Date(endVal);
        if (endDate.getTime() < startDate.getTime()) {
          showToast('Ended at cannot be earlier than started at', 'error');
          return;
        }
      }

      const saveBtn = document.getElementById('saveSessionEditBtn');
      if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.innerHTML = '<span class="btn-spinner"></span> Updating...';
      }

      try {
        const id = editSessionId.value;
        const payload = {
          subject_id: editSessionSubject.value ? Number(editSessionSubject.value) : null,
          session_type: editSessionType.value,
          started_at: startDate.toISOString(),
          ended_at: endDate ? endDate.toISOString() : null,
          rating: selectedEditRating,
          notes: editSessionNotes.value.trim() || null
        };

        await learningService.updateStudySession(id, payload);
        showToast('Study session updated successfully!');

        sessionEditModal.style.display = 'none';
        await loadAllData();
      } catch (error) {
        console.error('Failed to update study session:', error);
        showToast(error.message || 'Failed to update study session', 'error');
      } finally {
        if (saveBtn) {
          saveBtn.disabled = false;
          saveBtn.textContent = 'Update Session';
        }
      }
    });
  }

  function openDeleteSessionDialog(session) {
    deleteConfirmTitle.textContent = 'Delete Study Session';
    deleteConfirmMessage.textContent = 'Are you sure you want to delete this study session record? This action cannot be undone.';
    state.deleteAction = async () => {
      await learningService.deleteStudySession(session.id);
      showToast('Study session deleted.');
    };
    deleteConfirmModal.style.display = 'flex';
  }

  // Delete Confirm Modal Buttons
  if (executeDeleteBtn) {
    executeDeleteBtn.addEventListener('click', async () => {
      if (state.deleteAction) {
        executeDeleteBtn.disabled = true;
        executeDeleteBtn.innerHTML = '<span class="btn-spinner"></span> Deleting...';
        try {
          await state.deleteAction();
          deleteConfirmModal.style.display = 'none';
          state.deleteAction = null;
          await loadAllData();
        } catch (error) {
          console.error('Delete failed:', error);
          showToast(error.message || 'Failed to delete item', 'error');
        } finally {
          executeDeleteBtn.disabled = false;
          executeDeleteBtn.textContent = 'Delete';
        }
      }
    });
  }

  if (cancelDeleteModalBtn) {
    cancelDeleteModalBtn.addEventListener('click', () => {
      deleteConfirmModal.style.display = 'none';
      state.deleteAction = null;
    });
  }

  if (closeDeleteConfirmBtn) {
    closeDeleteConfirmBtn.addEventListener('click', () => {
      deleteConfirmModal.style.display = 'none';
      state.deleteAction = null;
    });
  }

  // ==========================================
  // EVENT HANDLERS: FILTERS
  // ==========================================

  if (applyFiltersBtn) {
    applyFiltersBtn.addEventListener('click', async () => {
      state.filters.subject_id = filterSubject.value;
      state.filters.date = filterExactDate.value;
      state.filters.start_date = filterStartDate.value;
      state.filters.end_date = filterEndDate.value;

      applyFiltersBtn.disabled = true;
      applyFiltersBtn.innerHTML = '<span class="btn-spinner"></span> Filtering...';

      try {
        const filteredSessions = await learningService.getStudySessions(state.filters);
        state.sessions = Array.isArray(filteredSessions) ? filteredSessions : [];
        renderHistoryTable();
        showToast(`Showing ${state.sessions.length} sessions matching filters.`);
      } catch (error) {
        console.error('Filter error:', error);
        showToast(error.message || 'Failed to filter sessions', 'error');
      } finally {
        applyFiltersBtn.disabled = false;
        applyFiltersBtn.textContent = 'Filter';
      }
    });
  }

  if (resetFiltersBtn) {
    resetFiltersBtn.addEventListener('click', async () => {
      filterSubject.value = '';
      filterExactDate.value = '';
      filterStartDate.value = '';
      filterEndDate.value = '';

      state.filters = {
        subject_id: '',
        date: '',
        start_date: '',
        end_date: ''
      };

      resetFiltersBtn.disabled = true;
      try {
        const filteredSessions = await learningService.getStudySessions(state.filters);
        state.sessions = Array.isArray(filteredSessions) ? filteredSessions : [];
        renderHistoryTable();
        showToast('Filters reset.');
      } catch (error) {
        console.error('Reset filter error:', error);
        showToast(error.message || 'Failed to reset filters', 'error');
      } finally {
        resetFiltersBtn.disabled = false;
      }
    });
  }

  // Initialize
  init();
});
