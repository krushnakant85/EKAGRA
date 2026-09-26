import { timelineService } from '../services/timelineService.js';
import { authService } from '../services/authService.js';

class TimelineViewController {
  constructor() {
    this.currentPeriod = 'today';
    this.selectedActivityType = '';
    this.startDate = null;
    this.endDate = null;
    this.searchTerm = '';
    this.currentPage = 1;
    this.limit = 20;
    this.hasNextPage = false;
    this.loadedItems = [];
    this.activeEventForModal = null;
    this.searchDebounceTimer = null;
  }

  /**
   * Helper: format YYYY-MM-DD string
   */
  _formatDate(date) {
    const d = date instanceof Date ? date : new Date(date);
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  /**
   * Helper: get today's date string
   */
  _getTodayDate() {
    return this._formatDate(new Date());
  }

  /**
   * Helper: get yesterday's date string
   */
  _getYesterdayDate() {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return this._formatDate(d);
  }

  /**
   * Helper: format time for display (e.g. 08:30 AM)
   */
  _formatTime(timestamp) {
    if (!timestamp) return '—';
    const d = new Date(timestamp);
    if (isNaN(d.getTime())) return '—';
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });
  }

  /**
   * Helper: format date for header (e.g. Friday, Sep 25, 2026)
   */
  _formatDateHeader(dateStr) {
    const today = this._getTodayDate();
    const yesterday = this._getYesterdayDate();

    if (dateStr === today) return 'Today';
    if (dateStr === yesterday) return 'Yesterday';

    const d = new Date(`${dateStr}T00:00:00`);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
  }

  /**
   * Helper: map activity type to human label, icon, and module link
   */
  _getActivityMeta(type) {
    const map = {
      study: { label: 'Study', icon: '📚', badgeClass: 'badge-study', markerClass: 'marker-study', moduleUrl: 'learning.html' },
      coding: { label: 'Coding', icon: '💻', badgeClass: 'badge-coding', markerClass: 'marker-coding', moduleUrl: 'coding.html' },
      task: { label: 'Task', icon: '✅', badgeClass: 'badge-task', markerClass: 'marker-task', moduleUrl: 'tasks-habits.html' },
      habit: { label: 'Habit', icon: '🔥', badgeClass: 'badge-habit', markerClass: 'marker-habit', moduleUrl: 'tasks-habits.html' },
      workout: { label: 'Fitness', icon: '💪', badgeClass: 'badge-workout', markerClass: 'marker-workout', moduleUrl: 'fitness.html' },
      meal: { label: 'Nutrition', icon: '🥗', badgeClass: 'badge-meal', markerClass: 'marker-meal', moduleUrl: 'nutrition.html' },
      weight: { label: 'Weight', icon: '⚖️', badgeClass: 'badge-weight', markerClass: 'marker-weight', moduleUrl: 'weight-calories.html' },
      goal: { label: 'Goal', icon: '🎯', badgeClass: 'badge-goal', markerClass: 'marker-goal', moduleUrl: 'goals.html' },
      goal_milestone: { label: 'Goal Milestone', icon: '🏆', badgeClass: 'badge-goal', markerClass: 'marker-goal', moduleUrl: 'goals.html' },
      system: { label: 'System', icon: '⚙️', badgeClass: 'badge-system', markerClass: 'marker-system', moduleUrl: '#' },
      profile: { label: 'Profile', icon: '👤', badgeClass: 'badge-system', markerClass: 'marker-system', moduleUrl: 'profile.html' }
    };
    return map[type] || { label: type, icon: '📌', badgeClass: 'badge-system', markerClass: 'marker-system', moduleUrl: '#' };
  }

  /**
   * Initialize view, bind listeners, load data
   */
  async init() {
    // 1. Auth check
    if (!authService.isAuthenticated()) {
      window.location.href = 'login.html';
      return;
    }

    // 2. User Nav Pill
    const user = authService.getUser();
    const userAvatarEl = document.getElementById('userAvatarInitials');
    const userDisplayEl = document.getElementById('userDisplayName');
    if (userAvatarEl && user) {
      userAvatarEl.textContent = (user.full_name ? user.full_name[0] : (user.email ? user.email[0] : 'S')).toUpperCase();
    }
    if (userDisplayEl && user) {
      userDisplayEl.textContent = user.full_name || user.email || 'Student';
    }

    // 3. Bind DOM elements
    this._bindElements();

    // 4. Initial load
    await this.refreshData();
  }

  _bindElements() {
    // Logout
    const logoutBtn = document.getElementById('logoutBtn') || document.getElementById('logout-btn');
    if (logoutBtn) {
      logoutBtn.addEventListener('click', () => {
        authService.logout();
      });
    }

    // Date Preset Pills
    const datePills = document.querySelectorAll('.date-pill');
    datePills.forEach((pill) => {
      pill.addEventListener('click', (e) => {
        datePills.forEach((p) => p.classList.remove('active'));
        pill.classList.add('active');
        const period = pill.getAttribute('data-period');
        this._handlePeriodChange(period);
      });
    });

    // Custom date range inputs
    const applyRangeBtn = document.getElementById('btn-apply-custom-dates');
    if (applyRangeBtn) {
      applyRangeBtn.addEventListener('click', () => {
        const s = document.getElementById('input-start-date').value;
        const e = document.getElementById('input-end-date').value;
        if (!s || !e) {
          this.showToast('Please select both start and end dates', 'error');
          return;
        }
        if (s > e) {
          this.showToast('Start date cannot be after end date', 'error');
          return;
        }
        this.startDate = s;
        this.endDate = e;
        this.currentPage = 1;
        this.loadedItems = [];
        this.refreshData();
      });
    }

    // Category Filter Chips
    const chips = document.querySelectorAll('.chip-btn');
    chips.forEach((chip) => {
      chip.addEventListener('click', () => {
        chips.forEach((c) => c.classList.remove('active'));
        chip.classList.add('active');
        this.selectedActivityType = chip.getAttribute('data-type') || '';
        this.currentPage = 1;
        this.loadedItems = [];
        this.refreshData();
      });
    });

    // Search Input (Debounced 300ms)
    const searchInput = document.getElementById('timeline-search-input');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        clearTimeout(this.searchDebounceTimer);
        this.searchDebounceTimer = setTimeout(() => {
          this.searchTerm = e.target.value.trim();
          this.currentPage = 1;
          this.loadedItems = [];
          this.refreshData();
        }, 300);
      });
    }

    // Rebuild Timeline Button
    const rebuildBtn = document.getElementById('btn-rebuild-timeline');
    if (rebuildBtn) {
      rebuildBtn.addEventListener('click', async () => {
        const originalText = rebuildBtn.innerHTML;
        rebuildBtn.disabled = true;
        rebuildBtn.innerHTML = `<span>Syncing...</span>`;
        try {
          const stats = await timelineService.rebuildTimeline();
          this.showToast(`Timeline Rebuilt: ${stats.created} new events synced!`, 'success');
          this.loadedItems = [];
          this.currentPage = 1;
          await this.refreshData();
        } catch (err) {
          this.showToast('Failed to rebuild timeline: ' + (err.message || 'Error'), 'error');
        } finally {
          rebuildBtn.disabled = false;
          rebuildBtn.innerHTML = originalText;
        }
      });
    }

    // Manual Event Modal Triggers
    const openModalBtn = document.getElementById('btn-open-manual-modal');
    const closeModalBtn = document.getElementById('btn-close-manual-modal');
    const cancelModalBtn = document.getElementById('btn-cancel-manual-modal');
    const manualModal = document.getElementById('modal-manual-event');
    const manualForm = document.getElementById('form-manual-event');

    if (openModalBtn && manualModal) {
      openModalBtn.addEventListener('click', () => {
        manualModal.style.display = 'flex';
        // Set default time to current local datetime
        const now = new Date();
        now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
        const localIso = now.toISOString().slice(0, 16);
        const timeInput = document.getElementById('input-manual-time');
        if (timeInput) timeInput.value = localIso;
      });
    }

    const closeManual = () => {
      if (manualModal) manualModal.style.display = 'none';
      if (manualForm) manualForm.reset();
    };

    if (closeModalBtn) closeModalBtn.addEventListener('click', closeManual);
    if (cancelModalBtn) cancelModalBtn.addEventListener('click', closeManual);

    if (manualForm) {
      manualForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const title = document.getElementById('input-manual-title').value.trim();
        const summary = document.getElementById('input-manual-summary').value.trim();
        const occurred_at = document.getElementById('input-manual-time').value;

        try {
          await timelineService.createManualEvent({
            title,
            summary: summary || null,
            occurred_at: occurred_at || null
          });
          closeManual();
          this.showToast('Milestone note added to timeline', 'success');
          this.loadedItems = [];
          this.currentPage = 1;
          await this.refreshData();
        } catch (err) {
          this.showToast(err.message || 'Failed to create event', 'error');
        }
      });
    }

    // Details Modal Close & Delete Triggers
    const closeDetailsBtn = document.getElementById('btn-close-details-modal');
    const detailsModal = document.getElementById('modal-event-details');
    if (closeDetailsBtn && detailsModal) {
      closeDetailsBtn.addEventListener('click', () => {
        detailsModal.style.display = 'none';
        this.activeEventForModal = null;
      });
    }

    const deleteModalBtn = document.getElementById('btn-modal-delete');
    if (deleteModalBtn) {
      deleteModalBtn.addEventListener('click', async () => {
        if (!this.activeEventForModal) return;
        const confirmDelete = confirm('Delete this timeline event? (Your original source activity will NOT be deleted).');
        if (!confirmDelete) return;

        try {
          await timelineService.deleteTimelineEvent(this.activeEventForModal.id);
          detailsModal.style.display = 'none';
          this.showToast('Timeline event removed', 'success');
          this.loadedItems = [];
          this.currentPage = 1;
          await this.refreshData();
        } catch (err) {
          this.showToast('Failed to delete event: ' + err.message, 'error');
        }
      });
    }

    // Load More Button
    const loadMoreBtn = document.getElementById('btn-load-more');
    if (loadMoreBtn) {
      loadMoreBtn.addEventListener('click', async () => {
        this.currentPage++;
        await this._fetchAndAppendTimeline();
      });
    }
  }

  _handlePeriodChange(period) {
    this.currentPeriod = period;
    const customWrap = document.getElementById('custom-range-wrap');
    if (period === 'custom') {
      if (customWrap) customWrap.style.display = 'flex';
      return;
    } else {
      if (customWrap) customWrap.style.display = 'none';
    }

    this.startDate = null;
    this.endDate = null;
    this.currentPage = 1;
    this.loadedItems = [];
    this.refreshData();
  }

  /**
   * Fetch both summary and items
   */
  async refreshData() {
    await Promise.all([
      this._fetchSummary(),
      this._fetchTimelineItems()
    ]);
  }

  /**
   * Fetch KPI summary
   */
  async _fetchSummary() {
    try {
      const params = {};
      if (this.currentPeriod === 'today') {
        params.period = 'today';
      } else if (this.currentPeriod === 'yesterday') {
        params.start_date = this._getYesterdayDate();
        params.end_date = this._getYesterdayDate();
      } else if (this.currentPeriod === 'week') {
        params.period = '7';
      } else if (this.startDate && this.endDate) {
        params.start_date = this.startDate;
        params.end_date = this.endDate;
      }

      const summary = await timelineService.getTimelineSummary(params);
      const totalEl = document.getElementById('kpi-total-events');
      const activeEl = document.getElementById('kpi-active-days');
      const firstEl = document.getElementById('kpi-first-activity');
      const lastEl = document.getElementById('kpi-last-activity');

      if (totalEl) totalEl.textContent = summary.total_events || 0;
      if (activeEl) activeEl.textContent = summary.active_days || 0;

      if (firstEl) {
        if (summary.first_activity) {
          const d = new Date(summary.first_activity);
          firstEl.textContent = d.toLocaleDateString([], { month: 'short', day: 'numeric' }) + ' ' + this._formatTime(d);
        } else {
          firstEl.textContent = '—';
        }
      }

      if (lastEl) {
        if (summary.last_activity) {
          const d = new Date(summary.last_activity);
          lastEl.textContent = d.toLocaleDateString([], { month: 'short', day: 'numeric' }) + ' ' + this._formatTime(d);
        } else {
          lastEl.textContent = '—';
        }
      }
    } catch (err) {
      console.error('Failed to load timeline summary:', err);
    }
  }

  /**
   * Fetch timeline items based on current mode
   */
  async _fetchTimelineItems() {
    const container = document.getElementById('timeline-stream-container');
    const paginationWrap = document.getElementById('timeline-pagination-wrap');

    if (!container) return;
    container.innerHTML = '<div style="text-align: center; color: #94a3b8; padding: 2rem;">Loading timeline...</div>';

    try {
      // 1. If Today is selected and no search term, use GET /api/timeline/day/:date for chronological order
      if (this.currentPeriod === 'today' && !this.searchTerm && !this.selectedActivityType) {
        const todayDate = this._getTodayDate();
        const res = await timelineService.getDailyTimeline(todayDate);
        this.loadedItems = res.items || [];
        this.hasNextPage = false;
        if (paginationWrap) paginationWrap.style.display = 'none';
        this._renderTimeline(this.loadedItems, true);
        return;
      }

      // 2. If Yesterday is selected and no search term, use daily chronological endpoint
      if (this.currentPeriod === 'yesterday' && !this.searchTerm && !this.selectedActivityType) {
        const yestDate = this._getYesterdayDate();
        const res = await timelineService.getDailyTimeline(yestDate);
        this.loadedItems = res.items || [];
        this.hasNextPage = false;
        if (paginationWrap) paginationWrap.style.display = 'none';
        this._renderTimeline(this.loadedItems, true);
        return;
      }

      // 3. Otherwise, use paginated list endpoint
      const params = {
        page: this.currentPage,
        limit: this.limit
      };

      if (this.selectedActivityType) {
        params.activity_type = this.selectedActivityType;
      }

      if (this.searchTerm) {
        params.search = this.searchTerm;
      }

      if (this.currentPeriod === 'today') {
        params.start_date = this._getTodayDate();
        params.end_date = this._getTodayDate();
      } else if (this.currentPeriod === 'yesterday') {
        params.start_date = this._getYesterdayDate();
        params.end_date = this._getYesterdayDate();
      } else if (this.currentPeriod === 'week') {
        const d = new Date();
        d.setDate(d.getDate() - 6);
        params.start_date = this._formatDate(d);
        params.end_date = this._getTodayDate();
      } else if (this.startDate && this.endDate) {
        params.start_date = this.startDate;
        params.end_date = this.endDate;
      }

      const res = await timelineService.getTimeline(params);
      this.loadedItems = res.items || [];
      this.hasNextPage = res.pagination?.has_next || false;

      if (paginationWrap) {
        paginationWrap.style.display = this.hasNextPage ? 'flex' : 'none';
      }

      this._renderTimeline(this.loadedItems, false);
    } catch (err) {
      container.innerHTML = `<div style="text-align: center; color: #ef4444; padding: 2rem;">Error: ${err.message || 'Failed to load timeline'}</div>`;
    }
  }

  /**
   * Append next page when clicking Load More
   */
  async _fetchAndAppendTimeline() {
    const paginationWrap = document.getElementById('timeline-pagination-wrap');
    const loadMoreBtn = document.getElementById('btn-load-more');
    if (loadMoreBtn) loadMoreBtn.textContent = 'Loading...';

    try {
      const params = {
        page: this.currentPage,
        limit: this.limit
      };

      if (this.selectedActivityType) params.activity_type = this.selectedActivityType;
      if (this.searchTerm) params.search = this.searchTerm;

      if (this.currentPeriod === 'week') {
        const d = new Date();
        d.setDate(d.getDate() - 6);
        params.start_date = this._formatDate(d);
        params.end_date = this._getTodayDate();
      } else if (this.startDate && this.endDate) {
        params.start_date = this.startDate;
        params.end_date = this.endDate;
      }

      const res = await timelineService.getTimeline(params);
      const newItems = res.items || [];

      // Deduplicate before appending
      const existingIds = new Set(this.loadedItems.map((it) => it.id));
      for (const item of newItems) {
        if (!existingIds.has(item.id)) {
          this.loadedItems.push(item);
        }
      }

      this.hasNextPage = res.pagination?.has_next || false;
      if (paginationWrap) {
        paginationWrap.style.display = this.hasNextPage ? 'flex' : 'none';
      }

      this._renderTimeline(this.loadedItems, false);
    } catch (err) {
      this.showToast('Failed to load more activities', 'error');
    } finally {
      if (loadMoreBtn) loadMoreBtn.textContent = 'Load More Activities';
    }
  }

  /**
   * Render timeline items into DOM
   * @param {Array} items
   * @param {boolean} isChronological - true for daily ascending, false for stream descending
   */
  _renderTimeline(items, isChronological = false) {
    const container = document.getElementById('timeline-stream-container');
    if (!container) return;

    if (!items || items.length === 0) {
      container.innerHTML = this._renderEmptyState();
      this._bindEmptyShortcuts();
      return;
    }

    // Group items by calendar day
    const dayGroups = new Map();
    for (const item of items) {
      const rawDate = item.occurred_at || item.timestamp;
      const dateKey = this._formatDate(rawDate);
      if (!dayGroups.has(dateKey)) {
        dayGroups.set(dateKey, []);
      }
      dayGroups.get(dateKey).push(item);
    }

    let html = '';
    for (const [dateStr, dayItems] of dayGroups.entries()) {
      html += `
        <div class="timeline-day-group">
          <div class="day-header">
            <span class="day-badge">${this._formatDateHeader(dateStr)}</span>
            <div class="day-line"></div>
            <span class="day-count">${dayItems.length} activit${dayItems.length === 1 ? 'y' : 'ies'}</span>
          </div>

          <div class="timeline-stream">
            ${dayItems.map((item) => this._renderEventCard(item)).join('')}
          </div>
        </div>
      `;
    }

    container.innerHTML = html;
    this._bindEventCardListeners();
  }

  /**
   * Render individual timeline card
   */
  _renderEventCard(item) {
    const meta = this._getActivityMeta(item.activity_type);
    const timeStr = this._formatTime(item.occurred_at || item.timestamp);
    const summaryStr = item.summary || 'Activity recorded';
    const actionLabel = item.event_action ? `• ${item.event_action}` : '';

    return `
      <div class="timeline-event-card" data-event-id="${item.id}">
        <div class="event-marker ${meta.markerClass}"></div>

        <div class="event-body">
          <div class="event-meta-line">
            <span class="event-time-badge">${timeStr}</span>
            <span class="event-type-badge ${meta.badgeClass}">${meta.icon} ${meta.label}</span>
            <span class="event-action-badge">${actionLabel}</span>
          </div>
          <h4 class="event-title">${this._escapeHtml(item.title)}</h4>
          <p class="event-summary">${this._escapeHtml(summaryStr)}</p>
        </div>

        <div class="event-actions">
          ${
            meta.moduleUrl !== '#'
              ? `<a href="${meta.moduleUrl}" class="btn-event-action btn-view-module" title="Open source module">View Details</a>`
              : ''
          }
          <button class="btn-event-action btn-delete-event btn-card-delete" data-event-id="${item.id}" title="Remove from timeline">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <line x1="18" y1="6" x2="6" y2="18"/>
              <line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          </button>
        </div>
      </div>
    `;
  }

  /**
   * Render empty state with shortcuts
   */
  _renderEmptyState() {
    return `
      <div class="timeline-empty-state">
        <div class="empty-icon-wrap">
          <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <circle cx="12" cy="12" r="10"/>
            <polyline points="12 6 12 12 16 14"/>
          </svg>
        </div>
        <h3 class="empty-title">No activity recorded for this period</h3>
        <p class="empty-desc">Activities you perform in Student Life OS (studying, coding, workouts, meals, tasks) automatically appear here in chronological order.</p>

        <div class="empty-shortcuts">
          <a href="learning.html" class="empty-shortcut-btn">📚 Start Study Session</a>
          <a href="coding.html" class="empty-shortcut-btn">💻 Log Coding</a>
          <a href="tasks-habits.html" class="empty-shortcut-btn">✅ Create Task</a>
          <a href="fitness.html" class="empty-shortcut-btn">💪 Log Workout</a>
          <a href="nutrition.html" class="empty-shortcut-btn">🥗 Log Meal</a>
          <a href="weight-calories.html" class="empty-shortcut-btn">⚖️ Log Weight</a>
        </div>
      </div>
    `;
  }

  _bindEmptyShortcuts() {
    // Standard link clicks
  }

  /**
   * Bind event card clicks (details modal and delete)
   */
  _bindEventCardListeners() {
    // Delete buttons on cards
    const deleteBtns = document.querySelectorAll('.btn-card-delete');
    deleteBtns.forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const eventId = btn.getAttribute('data-event-id');
        const confirmDelete = confirm('Remove this timeline event? (Original activity record will remain safe).');
        if (!confirmDelete) return;

        try {
          await timelineService.deleteTimelineEvent(eventId);
          this.showToast('Timeline event removed', 'success');
          this.loadedItems = this.loadedItems.filter((it) => it.id !== Number(eventId));
          this._renderTimeline(this.loadedItems, this.currentPeriod === 'today');
          await this._fetchSummary();
        } catch (err) {
          this.showToast('Failed to delete event: ' + err.message, 'error');
        }
      });
    });

    // Card click for detailed modal
    const cards = document.querySelectorAll('.timeline-event-card');
    cards.forEach((card) => {
      card.addEventListener('click', (e) => {
        if (e.target.closest('.btn-event-action')) return; // ignore action clicks
        const eventId = Number(card.getAttribute('data-event-id'));
        const eventItem = this.loadedItems.find((it) => it.id === eventId);
        if (eventItem) {
          this._openDetailsModal(eventItem);
        }
      });
    });
  }

  _openDetailsModal(item) {
    this.activeEventForModal = item;
    const modal = document.getElementById('modal-event-details');
    const modalTitle = document.getElementById('details-modal-title');
    const modalBody = document.getElementById('details-modal-body');
    const moduleLink = document.getElementById('btn-modal-view-module');

    if (!modal) return;
    const meta = this._getActivityMeta(item.activity_type);

    modalTitle.textContent = `${meta.icon} ${item.title}`;

    const dateFormatted = new Date(item.occurred_at || item.timestamp).toLocaleString();

    modalBody.innerHTML = `
      <div style="display: flex; gap: 0.5rem; align-items: center; margin-bottom: 0.5rem;">
        <span class="event-type-badge ${meta.badgeClass}">${meta.label}</span>
        <span style="font-size: 0.8125rem; color: #64748b;">Action: ${item.event_action || 'completed'}</span>
      </div>
      <div style="font-size: 0.875rem; color: #cbd5e1; line-height: 1.5;">
        ${this._escapeHtml(item.summary || 'No additional summary details recorded.')}
      </div>
      <div style="font-size: 0.8125rem; color: #94a3b8; font-family: 'JetBrains Mono', monospace; margin-top: 0.5rem;">
        Recorded at: ${dateFormatted}
      </div>
      <div style="font-size: 0.75rem; color: #64748b; margin-top: 0.25rem;">
        Source: ${item.activity_type} #${item.reference_id || 'System'}
      </div>
    `;

    if (moduleLink) {
      if (meta.moduleUrl !== '#') {
        moduleLink.href = meta.moduleUrl;
        moduleLink.style.display = 'inline-flex';
      } else {
        moduleLink.style.display = 'none';
      }
    }

    modal.style.display = 'flex';
  }

  /**
   * Helper: show floating toast notification
   */
  showToast(message, type = 'info') {
    const toast = document.getElementById('timeline-toast');
    if (!toast) return;

    toast.textContent = message;
    toast.style.borderColor = type === 'error' ? '#ef4444' : '#6366f1';
    toast.style.display = 'flex';

    setTimeout(() => {
      toast.style.display = 'none';
    }, 3200);
  }

  _escapeHtml(text) {
    if (!text) return '';
    return String(text)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }
}

// Auto-instantiate on page load
document.addEventListener('DOMContentLoaded', () => {
  const controller = new TimelineViewController();
  controller.init();
});
