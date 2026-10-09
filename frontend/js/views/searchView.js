import { renderNavbar } from '../components/navbar.js';
import { authService } from '../services/authService.js';
import { searchService } from '../services/searchService.js';

/**
 * Advanced Search & Saved Views Controller (Module 24)
 * Orchestrates unified search, multi-domain filtering, pagination,
 * and user-scoped Saved Views management.
 */
class SearchView {
  constructor() {
    this.state = {
      query: '',
      type: 'all',
      page: 1,
      limit: 20,
      startDate: '',
      endDate: '',
      status: '',
      priority: '',
      category: '',
      sortBy: 'created_at',
      sortOrder: 'desc',
      activeSavedView: null
    };

    this.savedViews = [];
    this.debounceTimer = null;
    this.currentSearchSeq = 0;
  }

  async init() {
    if (!authService.isAuthenticated()) {
      window.location.href = '/login';
      return;
    }

    renderNavbar();

    this.cacheDom();
    this.bindEvents();
    this.parseUrlParams();

    await this.loadSavedViews();

    // Check if viewId parameter is in URL
    const params = new URLSearchParams(window.location.search);
    const viewIdParam = params.get('viewId');
    if (viewIdParam) {
      await this.applySavedViewById(viewIdParam);
    } else {
      await this.executeSearch();
    }
  }

  cacheDom() {
    this.dom = {
      searchInput: document.getElementById('advancedSearchInput'),
      searchClearBtn: document.getElementById('advancedSearchClearBtn'),
      domainPills: document.querySelectorAll('.domain-pill'),
      startDateInput: document.getElementById('filterStartDate'),
      endDateInput: document.getElementById('filterEndDate'),
      statusSelect: document.getElementById('filterStatus'),
      prioritySelect: document.getElementById('filterPriority'),
      categoryInput: document.getElementById('filterCategory'),
      sortBySelect: document.getElementById('filterSortBy'),
      sortOrderSelect: document.getElementById('filterSortOrder'),
      pageSizeSelect: document.getElementById('filterPageSize'),
      activeFilterBadge: document.getElementById('activeFilterBadge'),
      clearAllFiltersBtn: document.getElementById('clearAllFiltersBtn'),
      applyFiltersBtn: document.getElementById('applyFiltersBtn'),
      resultsCountTitle: document.getElementById('resultsCountTitle'),
      resultsPaginationSummary: document.getElementById('resultsPaginationSummary'),
      resultsContainer: document.getElementById('resultsContainer'),
      paginationBar: document.getElementById('paginationBar'),
      prevPageBtn: document.getElementById('prevPageBtn'),
      nextPageBtn: document.getElementById('nextPageBtn'),
      paginationInfo: document.getElementById('paginationInfo'),
      savedViewsList: document.getElementById('savedViewsList'),
      activeViewBanner: document.getElementById('activeViewBanner'),
      activeViewName: document.getElementById('activeViewName'),
      activeViewDesc: document.getElementById('activeViewDesc'),
      updateLoadedViewBtn: document.getElementById('updateLoadedViewBtn'),
      clearActiveViewBtn: document.getElementById('clearActiveViewBtn'),
      saveCurrentViewBtn: document.getElementById('saveCurrentViewBtn'),
      // Modals
      saveViewModal: document.getElementById('saveViewModal'),
      saveViewForm: document.getElementById('saveViewForm'),
      savedViewNameInput: document.getElementById('savedViewNameInput'),
      savedViewDescInput: document.getElementById('savedViewDescInput'),
      saveViewConfigSummary: document.getElementById('saveViewConfigSummary'),
      closeSaveViewModalBtn: document.getElementById('closeSaveViewModalBtn'),
      cancelSaveViewBtn: document.getElementById('cancelSaveViewBtn'),
      renameViewModal: document.getElementById('renameViewModal'),
      renameViewForm: document.getElementById('renameViewForm'),
      renameViewId: document.getElementById('renameViewId'),
      renameViewNameInput: document.getElementById('renameViewNameInput'),
      renameViewDescInput: document.getElementById('renameViewDescInput'),
      closeRenameViewModalBtn: document.getElementById('closeRenameViewModalBtn'),
      cancelRenameViewBtn: document.getElementById('cancelRenameViewBtn'),
      deleteViewModal: document.getElementById('deleteViewModal'),
      deleteViewTargetName: document.getElementById('deleteViewTargetName'),
      closeDeleteViewModalBtn: document.getElementById('closeDeleteViewModalBtn'),
      cancelDeleteViewBtn: document.getElementById('cancelDeleteViewBtn'),
      confirmDeleteViewBtn: document.getElementById('confirmDeleteViewBtn')
    };
  }

  bindEvents() {
    // Search input typing with debounce
    this.dom.searchInput?.addEventListener('input', () => {
      const val = this.dom.searchInput.value;
      if (val.length > 0) {
        this.dom.searchClearBtn?.classList.remove('hidden');
      } else {
        this.dom.searchClearBtn?.classList.add('hidden');
      }

      this.state.query = val;
      this.state.page = 1;
      this.syncUrlParams();

      clearTimeout(this.debounceTimer);
      this.debounceTimer = setTimeout(() => {
        this.executeSearch();
      }, 300);
    });

    // Clear search button
    this.dom.searchClearBtn?.addEventListener('click', () => {
      if (this.dom.searchInput) this.dom.searchInput.value = '';
      this.dom.searchClearBtn?.classList.add('hidden');
      this.state.query = '';
      this.state.page = 1;
      this.syncUrlParams();
      this.executeSearch();
      this.dom.searchInput?.focus();
    });

    // Domain pills
    this.dom.domainPills.forEach((pill) => {
      pill.addEventListener('click', () => {
        this.dom.domainPills.forEach((p) => {
          p.classList.remove('active');
          p.setAttribute('aria-selected', 'false');
        });
        pill.classList.add('active');
        pill.setAttribute('aria-selected', 'true');

        this.state.type = pill.getAttribute('data-type') || 'all';
        this.state.page = 1;
        this.syncUrlParams();
        this.executeSearch();
      });
    });

    // Filter control changes
    const filterInputs = [
      this.dom.startDateInput,
      this.dom.endDateInput,
      this.dom.statusSelect,
      this.dom.prioritySelect,
      this.dom.categoryInput,
      this.dom.sortBySelect,
      this.dom.sortOrderSelect,
      this.dom.pageSizeSelect
    ];

    filterInputs.forEach((inputEl) => {
      inputEl?.addEventListener('change', () => {
        this.readFiltersFromUi();
        this.updateFilterCountBadge();
      });
    });

    // Apply & Clear filter buttons
    this.dom.applyFiltersBtn?.addEventListener('click', () => {
      this.readFiltersFromUi();
      this.state.page = 1;
      this.syncUrlParams();
      this.executeSearch();
    });

    this.dom.clearAllFiltersBtn?.addEventListener('click', () => {
      this.clearAllFilters();
    });

    // Pagination
    this.dom.prevPageBtn?.addEventListener('click', () => {
      if (this.state.page > 1) {
        this.state.page--;
        this.syncUrlParams();
        this.executeSearch();
      }
    });

    this.dom.nextPageBtn?.addEventListener('click', () => {
      this.state.page++;
      this.syncUrlParams();
      this.executeSearch();
    });

    // Saved Views actions
    this.dom.saveCurrentViewBtn?.addEventListener('click', () => {
      this.openSaveViewModal();
    });

    this.dom.saveViewForm?.addEventListener('submit', (e) => {
      e.preventDefault();
      this.handleSaveViewSubmit();
    });

    this.dom.closeSaveViewModalBtn?.addEventListener('click', () => this.closeSaveViewModal());
    this.dom.cancelSaveViewBtn?.addEventListener('click', () => this.closeSaveViewModal());

    this.dom.renameViewForm?.addEventListener('submit', (e) => {
      e.preventDefault();
      this.handleRenameViewSubmit();
    });

    this.dom.closeRenameViewModalBtn?.addEventListener('click', () => this.closeRenameViewModal());
    this.dom.cancelRenameViewBtn?.addEventListener('click', () => this.closeRenameViewModal());

    this.dom.closeDeleteViewModalBtn?.addEventListener('click', () => this.closeDeleteViewModal());
    this.dom.cancelDeleteViewBtn?.addEventListener('click', () => this.closeDeleteViewModal());
    this.dom.confirmDeleteViewBtn?.addEventListener('click', () => this.handleConfirmDeleteView());

    this.dom.clearActiveViewBtn?.addEventListener('click', () => {
      this.state.activeSavedView = null;
      this.renderActiveViewBanner();
      this.renderSavedViewsList();
    });

    this.dom.updateLoadedViewBtn?.addEventListener('click', () => {
      this.handleUpdateLoadedView();
    });
  }

  parseUrlParams() {
    const params = new URLSearchParams(window.location.search);
    if (params.has('q')) {
      this.state.query = params.get('q') || '';
      if (this.dom.searchInput) this.dom.searchInput.value = this.state.query;
      if (this.state.query.length > 0) this.dom.searchClearBtn?.classList.remove('hidden');
    }
    if (params.has('type')) {
      this.state.type = params.get('type') || 'all';
      this.dom.domainPills.forEach((p) => {
        const matches = p.getAttribute('data-type') === this.state.type;
        p.classList.toggle('active', matches);
        p.setAttribute('aria-selected', matches ? 'true' : 'false');
      });
    }
    if (params.has('page')) this.state.page = parseInt(params.get('page'), 10) || 1;
    if (params.has('limit')) {
      this.state.limit = parseInt(params.get('limit'), 10) || 20;
      if (this.dom.pageSizeSelect) this.dom.pageSizeSelect.value = String(this.state.limit);
    }
    if (params.has('startDate') && this.dom.startDateInput) {
      this.state.startDate = params.get('startDate');
      this.dom.startDateInput.value = this.state.startDate;
    }
    if (params.has('endDate') && this.dom.endDateInput) {
      this.state.endDate = params.get('endDate');
      this.dom.endDateInput.value = this.state.endDate;
    }
    if (params.has('status') && this.dom.statusSelect) {
      this.state.status = params.get('status');
      this.dom.statusSelect.value = this.state.status;
    }
    if (params.has('priority') && this.dom.prioritySelect) {
      this.state.priority = params.get('priority');
      this.dom.prioritySelect.value = this.state.priority;
    }
    if (params.has('category') && this.dom.categoryInput) {
      this.state.category = params.get('category');
      this.dom.categoryInput.value = this.state.category;
    }
    if (params.has('sortBy') && this.dom.sortBySelect) {
      this.state.sortBy = params.get('sortBy');
      this.dom.sortBySelect.value = this.state.sortBy;
    }
    if (params.has('sortOrder') && this.dom.sortOrderSelect) {
      this.state.sortOrder = params.get('sortOrder');
      this.dom.sortOrderSelect.value = this.state.sortOrder;
    }

    this.updateFilterCountBadge();
  }

  syncUrlParams() {
    const params = new URLSearchParams();
    if (this.state.query) params.set('q', this.state.query);
    if (this.state.type && this.state.type !== 'all') params.set('type', this.state.type);
    if (this.state.page > 1) params.set('page', String(this.state.page));
    if (this.state.limit !== 20) params.set('limit', String(this.state.limit));
    if (this.state.startDate) params.set('startDate', this.state.startDate);
    if (this.state.endDate) params.set('endDate', this.state.endDate);
    if (this.state.status) params.set('status', this.state.status);
    if (this.state.priority) params.set('priority', this.state.priority);
    if (this.state.category) params.set('category', this.state.category);
    if (this.state.sortBy && this.state.sortBy !== 'created_at') params.set('sortBy', this.state.sortBy);
    if (this.state.sortOrder && this.state.sortOrder !== 'desc') params.set('sortOrder', this.state.sortOrder);
    if (this.state.activeSavedView?.id) params.set('viewId', String(this.state.activeSavedView.id));

    const newUrl = `${window.location.pathname}${params.toString() ? '?' + params.toString() : ''}`;
    window.history.replaceState({}, '', newUrl);
  }

  readFiltersFromUi() {
    if (this.dom.startDateInput) this.state.startDate = this.dom.startDateInput.value;
    if (this.dom.endDateInput) this.state.endDate = this.dom.endDateInput.value;
    if (this.dom.statusSelect) this.state.status = this.dom.statusSelect.value;
    if (this.dom.prioritySelect) this.state.priority = this.dom.prioritySelect.value;
    if (this.dom.categoryInput) this.state.category = this.dom.categoryInput.value.trim();
    if (this.dom.sortBySelect) this.state.sortBy = this.dom.sortBySelect.value;
    if (this.dom.sortOrderSelect) this.state.sortOrder = this.dom.sortOrderSelect.value;
    if (this.dom.pageSizeSelect) this.state.limit = parseInt(this.dom.pageSizeSelect.value, 10) || 20;
  }

  updateFilterCountBadge() {
    let count = 0;
    if (this.state.startDate) count++;
    if (this.state.endDate) count++;
    if (this.state.status) count++;
    if (this.state.priority) count++;
    if (this.state.category) count++;
    if (this.state.sortBy && this.state.sortBy !== 'created_at') count++;
    if (this.state.sortOrder && this.state.sortOrder !== 'desc') count++;

    if (this.dom.activeFilterBadge) {
      this.dom.activeFilterBadge.textContent = `${count} filter${count === 1 ? '' : 's'} active`;
    }
  }

  clearAllFilters() {
    if (this.dom.startDateInput) this.dom.startDateInput.value = '';
    if (this.dom.endDateInput) this.dom.endDateInput.value = '';
    if (this.dom.statusSelect) this.dom.statusSelect.value = '';
    if (this.dom.prioritySelect) this.dom.prioritySelect.value = '';
    if (this.dom.categoryInput) this.dom.categoryInput.value = '';
    if (this.dom.sortBySelect) this.dom.sortBySelect.value = 'created_at';
    if (this.dom.sortOrderSelect) this.dom.sortOrderSelect.value = 'desc';
    if (this.dom.pageSizeSelect) this.dom.pageSizeSelect.value = '20';

    this.state.startDate = '';
    this.state.endDate = '';
    this.state.status = '';
    this.state.priority = '';
    this.state.category = '';
    this.state.sortBy = 'created_at';
    this.state.sortOrder = 'desc';
    this.state.limit = 20;
    this.state.page = 1;

    this.updateFilterCountBadge();
    this.syncUrlParams();
    this.executeSearch();
  }

  // ===========================================================================
  // SEARCH EXECUTION & RESULTS RENDERING
  // ===========================================================================

  async executeSearch() {
    const seq = ++this.currentSearchSeq;
    this.renderLoadingState();

    try {
      const searchParams = {
        q: this.state.query,
        type: this.state.type,
        page: this.state.page,
        limit: this.state.limit,
        startDate: this.state.startDate || undefined,
        endDate: this.state.endDate || undefined,
        status: this.state.status || undefined,
        priority: this.state.priority || undefined,
        category: this.state.category || undefined,
        sortBy: this.state.sortBy || undefined,
        sortOrder: this.state.sortOrder || undefined,
        allowEmpty: true
      };

      const data = await searchService.search(searchParams);
      if (seq !== this.currentSearchSeq) return; // Stale request

      const results = data.results || [];
      const pagination = data.pagination || { total: 0, totalPages: 1, page: 1, limit: 20 };

      this.renderResults(results, pagination);
    } catch (err) {
      if (seq !== this.currentSearchSeq) return;
      this.renderErrorState(err.message || 'Failed to execute search');
    }
  }

  renderLoadingState() {
    if (this.dom.resultsContainer) {
      this.dom.resultsContainer.innerHTML = `
        <div class="results-state-card">
          <span class="btn-spinner" aria-hidden="true"></span>
          <p class="mt-2 text-muted">Searching across records...</p>
        </div>
      `;
    }
    if (this.dom.resultsCountTitle) this.dom.resultsCountTitle.textContent = 'Searching...';
  }

  renderResults(results, pagination) {
    if (!this.dom.resultsContainer) return;

    const total = pagination.total || 0;
    const typeLabel = this.state.type.charAt(0).toUpperCase() + this.state.type.slice(1);
    const queryDisplay = this.state.query ? ` for "${this.escapeHtml(this.state.query)}"` : '';

    if (this.dom.resultsCountTitle) {
      this.dom.resultsCountTitle.textContent = `${total} record${total === 1 ? '' : 's'} found${queryDisplay} (${typeLabel})`;
    }

    if (this.dom.resultsPaginationSummary) {
      const start = total === 0 ? 0 : (pagination.page - 1) * pagination.limit + 1;
      const end = Math.min(pagination.page * pagination.limit, total);
      this.dom.resultsPaginationSummary.textContent = total > 0 ? `Showing ${start}-${end} of ${total}` : '';
    }

    if (results.length === 0) {
      this.dom.resultsContainer.innerHTML = `
        <div class="results-state-card">
          <div class="results-state-icon">🔍</div>
          <h3>No matching records found</h3>
          <p>Try broadening your query keywords, choosing "All Domains", or adjusting date boundaries and filter criteria.</p>
        </div>
      `;
      this.dom.paginationBar?.classList.add('hidden');
      return;
    }

    this.dom.resultsContainer.innerHTML = results.map((item) => {
      const metaChips = [];
      if (item.meta) {
        if (item.meta.status) metaChips.push(`<span class="result-meta-chip">Status: ${this.escapeHtml(String(item.meta.status))}</span>`);
        if (item.meta.priority) metaChips.push(`<span class="result-meta-chip">Priority: ${this.escapeHtml(String(item.meta.priority))}</span>`);
        if (item.meta.due_date) metaChips.push(`<span class="result-meta-chip">Due: ${this.escapeHtml(String(item.meta.due_date).slice(0, 10))}</span>`);
        if (item.meta.log_date) metaChips.push(`<span class="result-meta-chip">Date: ${this.escapeHtml(String(item.meta.log_date))}</span>`);
        if (item.meta.platform) metaChips.push(`<span class="result-meta-chip">Platform: ${this.escapeHtml(String(item.meta.platform))}</span>`);
        if (item.meta.total_calories) metaChips.push(`<span class="result-meta-chip">${item.meta.total_calories} kcal</span>`);
        if (item.meta.duration_minutes) metaChips.push(`<span class="result-meta-chip">${item.meta.duration_minutes} mins</span>`);
        if (item.meta.target_value) metaChips.push(`<span class="result-meta-chip">Target: ${item.meta.target_value}</span>`);
        if (item.meta.created_at) metaChips.push(`<span class="result-meta-chip">Added: ${this.escapeHtml(String(item.meta.created_at).slice(0, 10))}</span>`);
      }

      return `
        <a href="${item.url}" class="search-result-row" title="Open in ${this.escapeHtml(item.type)}">
          <div class="result-main">
            <span class="domain-badge badge-${item.type}">${this.escapeHtml(item.type)}</span>
            <div class="result-body">
              <span class="result-title">${this.escapeHtml(item.title)}</span>
              <span class="result-desc">${this.escapeHtml(item.description || '')}</span>
              <div class="result-meta-tags">${metaChips.join('')}</div>
            </div>
          </div>
          <span class="result-link-arrow" aria-hidden="true">&rarr;</span>
        </a>
      `;
    }).join('');

    // Pagination controls
    if (this.dom.paginationBar) {
      if (pagination.totalPages > 1) {
        this.dom.paginationBar.classList.remove('hidden');
        if (this.dom.prevPageBtn) this.dom.prevPageBtn.disabled = pagination.page <= 1;
        if (this.dom.nextPageBtn) this.dom.nextPageBtn.disabled = pagination.page >= pagination.totalPages;
        if (this.dom.paginationInfo) {
          this.dom.paginationInfo.textContent = `Page ${pagination.page} of ${pagination.totalPages}`;
        }
      } else {
        this.dom.paginationBar.classList.add('hidden');
      }
    }
  }

  renderErrorState(message) {
    if (this.dom.resultsContainer) {
      this.dom.resultsContainer.innerHTML = `
        <div class="results-state-card text-danger">
          <div class="results-state-icon">⚠️</div>
          <h3>Search Error</h3>
          <p>${this.escapeHtml(message)}</p>
        </div>
      `;
    }
    if (this.dom.resultsCountTitle) this.dom.resultsCountTitle.textContent = 'Error occurred';
  }

  // ===========================================================================
  // SAVED VIEWS MANAGEMENT
  // ===========================================================================

  async loadSavedViews() {
    try {
      this.savedViews = await searchService.getSavedViews();
      this.renderSavedViewsList();
      this.renderActiveViewBanner();
    } catch (err) {
      console.warn('Failed to load saved views:', err);
      if (this.dom.savedViewsList) {
        this.dom.savedViewsList.innerHTML = `<span class="saved-views-empty text-danger">Unable to load saved views</span>`;
      }
    }
  }

  renderSavedViewsList() {
    if (!this.dom.savedViewsList) return;

    if (!this.savedViews || this.savedViews.length === 0) {
      this.dom.savedViewsList.innerHTML = `
        <span class="saved-views-empty">No saved views yet. Save your frequently used search &amp; filter combinations for quick one-click access.</span>
      `;
      return;
    }

    this.dom.savedViewsList.innerHTML = this.savedViews.map((view) => {
      const isActive = this.state.activeSavedView?.id === view.id;
      return `
        <div class="saved-view-chip${isActive ? ' active' : ''}" data-view-id="${view.id}" role="button" tabindex="0">
          <span>${this.escapeHtml(view.name)}</span>
          <div class="chip-actions">
            <button type="button" class="chip-action-btn edit-view-btn" data-view-id="${view.id}" title="Rename view" aria-label="Rename view">&#9998;</button>
            <button type="button" class="chip-action-btn delete-view-btn" data-view-id="${view.id}" title="Delete view" aria-label="Delete view">&times;</button>
          </div>
        </div>
      `;
    }).join('');

    // Wire chips
    this.dom.savedViewsList.querySelectorAll('.saved-view-chip').forEach((chip) => {
      const viewId = chip.getAttribute('data-view-id');
      chip.addEventListener('click', (e) => {
        if (e.target.closest('.chip-action-btn')) return; // Ignore action clicks
        this.applySavedViewById(viewId);
      });
    });

    // Wire edit buttons
    this.dom.savedViewsList.querySelectorAll('.edit-view-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const viewId = btn.getAttribute('data-view-id');
        this.openRenameViewModal(viewId);
      });
    });

    // Wire delete buttons
    this.dom.savedViewsList.querySelectorAll('.delete-view-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const viewId = btn.getAttribute('data-view-id');
        this.openDeleteViewModal(viewId);
      });
    });
  }

  renderActiveViewBanner() {
    if (!this.dom.activeViewBanner) return;

    if (this.state.activeSavedView) {
      this.dom.activeViewBanner.classList.remove('hidden');
      if (this.dom.activeViewName) this.dom.activeViewName.textContent = this.state.activeSavedView.name;
      if (this.dom.activeViewDesc) {
        this.dom.activeViewDesc.textContent = this.state.activeSavedView.description ? `— ${this.state.activeSavedView.description}` : '';
      }
    } else {
      this.dom.activeViewBanner.classList.add('hidden');
    }
  }

  async applySavedViewById(viewId) {
    const view = this.savedViews.find((v) => String(v.id) === String(viewId));
    if (!view) return;

    this.state.activeSavedView = view;
    this.state.query = view.searchQuery || '';
    this.state.type = view.entityType || 'all';
    this.state.sortBy = view.sortBy || 'created_at';
    this.state.sortOrder = view.sortOrder || 'desc';
    this.state.limit = view.pageSize || 20;
    this.state.page = 1;

    // Apply stored filters
    const f = view.filters || {};
    this.state.startDate = f.startDate || '';
    this.state.endDate = f.endDate || '';
    this.state.status = f.status || '';
    this.state.priority = f.priority || '';
    this.state.category = f.category || '';

    // Update UI controls
    if (this.dom.searchInput) this.dom.searchInput.value = this.state.query;
    if (this.state.query.length > 0) this.dom.searchClearBtn?.classList.remove('hidden');
    else this.dom.searchClearBtn?.classList.add('hidden');

    this.dom.domainPills.forEach((p) => {
      const match = p.getAttribute('data-type') === this.state.type;
      p.classList.toggle('active', match);
      p.setAttribute('aria-selected', match ? 'true' : 'false');
    });

    if (this.dom.startDateInput) this.dom.startDateInput.value = this.state.startDate;
    if (this.dom.endDateInput) this.dom.endDateInput.value = this.state.endDate;
    if (this.dom.statusSelect) this.dom.statusSelect.value = this.state.status;
    if (this.dom.prioritySelect) this.dom.prioritySelect.value = this.state.priority;
    if (this.dom.categoryInput) this.dom.categoryInput.value = this.state.category;
    if (this.dom.sortBySelect) this.dom.sortBySelect.value = this.state.sortBy;
    if (this.dom.sortOrderSelect) this.dom.sortOrderSelect.value = this.state.sortOrder;
    if (this.dom.pageSizeSelect) this.dom.pageSizeSelect.value = String(this.state.limit);

    this.updateFilterCountBadge();
    this.renderActiveViewBanner();
    this.renderSavedViewsList();
    this.syncUrlParams();

    await this.executeSearch();
  }

  openSaveViewModal() {
    this.readFiltersFromUi();

    if (this.dom.savedViewNameInput) this.dom.savedViewNameInput.value = '';
    if (this.dom.savedViewDescInput) this.dom.savedViewDescInput.value = '';

    const summaryParts = [
      `Domain: ${this.state.type}`,
      this.state.query ? `Query: "${this.state.query}"` : null,
      this.state.status ? `Status: ${this.state.status}` : null,
      this.state.priority ? `Priority: ${this.state.priority}` : null,
      this.state.category ? `Category: ${this.state.category}` : null,
      this.state.startDate ? `From: ${this.state.startDate}` : null,
      this.state.endDate ? `To: ${this.state.endDate}` : null,
      `Sort: ${this.state.sortBy} (${this.state.sortOrder.toUpperCase()})`,
      `Page Size: ${this.state.limit}`
    ].filter(Boolean);

    if (this.dom.saveViewConfigSummary) {
      this.dom.saveViewConfigSummary.textContent = summaryParts.join(' • ');
    }

    this.dom.saveViewModal?.classList.remove('hidden');
    this.dom.savedViewNameInput?.focus();
  }

  closeSaveViewModal() {
    this.dom.saveViewModal?.classList.add('hidden');
  }

  async handleSaveViewSubmit() {
    const name = this.dom.savedViewNameInput?.value.trim();
    const desc = this.dom.savedViewDescInput?.value.trim() || null;

    if (!name) return;

    const payload = {
      name,
      description: desc,
      searchQuery: this.state.query || null,
      entityType: this.state.type,
      filters: {
        startDate: this.state.startDate || undefined,
        endDate: this.state.endDate || undefined,
        status: this.state.status || undefined,
        priority: this.state.priority || undefined,
        category: this.state.category || undefined
      },
      sortBy: this.state.sortBy,
      sortOrder: this.state.sortOrder,
      pageSize: this.state.limit
    };

    try {
      const created = await searchService.createSavedView(payload);
      this.closeSaveViewModal();
      await this.loadSavedViews();
      this.state.activeSavedView = created;
      this.renderActiveViewBanner();
      this.renderSavedViewsList();
      this.syncUrlParams();
    } catch (err) {
      alert(err.message || 'Failed to save view');
    }
  }

  openRenameViewModal(viewId) {
    const view = this.savedViews.find((v) => String(v.id) === String(viewId));
    if (!view) return;

    if (this.dom.renameViewId) this.dom.renameViewId.value = view.id;
    if (this.dom.renameViewNameInput) this.dom.renameViewNameInput.value = view.name;
    if (this.dom.renameViewDescInput) this.dom.renameViewDescInput.value = view.description || '';

    this.dom.renameViewModal?.classList.remove('hidden');
    this.dom.renameViewNameInput?.focus();
  }

  closeRenameViewModal() {
    this.dom.renameViewModal?.classList.add('hidden');
  }

  async handleRenameViewSubmit() {
    const id = this.dom.renameViewId?.value;
    const name = this.dom.renameViewNameInput?.value.trim();
    const desc = this.dom.renameViewDescInput?.value.trim() || null;

    if (!id || !name) return;

    try {
      const updated = await searchService.updateSavedView(id, { name, description: desc });
      this.closeRenameViewModal();
      await this.loadSavedViews();
      if (this.state.activeSavedView?.id === updated.id) {
        this.state.activeSavedView = updated;
        this.renderActiveViewBanner();
      }
    } catch (err) {
      alert(err.message || 'Failed to update view');
    }
  }

  openDeleteViewModal(viewId) {
    const view = this.savedViews.find((v) => String(v.id) === String(viewId));
    if (!view) return;

    this.pendingDeleteViewId = view.id;
    if (this.dom.deleteViewTargetName) {
      this.dom.deleteViewTargetName.textContent = `"${view.name}"`;
    }

    this.dom.deleteViewModal?.classList.remove('hidden');
  }

  closeDeleteViewModal() {
    this.pendingDeleteViewId = null;
    this.dom.deleteViewModal?.classList.add('hidden');
  }

  async handleConfirmDeleteView() {
    if (!this.pendingDeleteViewId) return;

    const idToDelete = this.pendingDeleteViewId;
    try {
      await searchService.deleteSavedView(idToDelete);
      this.closeDeleteViewModal();
      if (this.state.activeSavedView?.id === idToDelete) {
        this.state.activeSavedView = null;
        this.renderActiveViewBanner();
      }
      await this.loadSavedViews();
    } catch (err) {
      alert(err.message || 'Failed to delete view');
    }
  }

  async handleUpdateLoadedView() {
    if (!this.state.activeSavedView) return;

    this.readFiltersFromUi();
    const payload = {
      searchQuery: this.state.query || null,
      entityType: this.state.type,
      filters: {
        startDate: this.state.startDate || undefined,
        endDate: this.state.endDate || undefined,
        status: this.state.status || undefined,
        priority: this.state.priority || undefined,
        category: this.state.category || undefined
      },
      sortBy: this.state.sortBy,
      sortOrder: this.state.sortOrder,
      pageSize: this.state.limit
    };

    try {
      const updated = await searchService.updateSavedView(this.state.activeSavedView.id, payload);
      this.state.activeSavedView = updated;
      await this.loadSavedViews();
      alert(`Saved view "${updated.name}" updated successfully.`);
    } catch (err) {
      alert(err.message || 'Failed to update saved view');
    }
  }

  escapeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }
}

const searchView = new SearchView();
document.addEventListener('DOMContentLoaded', () => {
  searchView.init();
});

export { searchView };
