/**
 * Student Life OS - Activity History View
 * Module 22: Activity History, Data Quality & Bulk Management
 *
 * Client-side controller for inspecting, filtering, searching,
 * viewing details, and deleting activities across all domains.
 */

import { initNavbar } from '../components/navbar.js';
import { API_BASE_URL } from '../core/config.js';
import { authService } from '../services/authService.js';

document.addEventListener('DOMContentLoaded', () => {
  initNavbar();

  // Internal State
  const state = {
    page: 1,
    limit: 25,
    type: 'all',
    search: '',
    startDate: '',
    endDate: '',
    sort: 'desc',
    selectedIds: new Set(),
    activities: [],
    pagination: {
      total: 0,
      page: 1,
      limit: 25,
      totalPages: 1
    },
    activeDetailItem: null,
    activeDeleteItem: null
  };

  // DOM Elements
  const els = {
    // Controls
    searchInput: document.getElementById('historySearchInput'),
    clearSearchBtn: document.getElementById('clearSearchBtn'),
    typeSelect: document.getElementById('historyTypeSelect'),
    startDateInput: document.getElementById('historyStartDate'),
    endDateInput: document.getElementById('historyEndDate'),
    sortSelect: document.getElementById('historySortSelect'),
    resetFiltersBtn: document.getElementById('resetFiltersBtn'),
    exportHistoryBtn: document.getElementById('exportHistoryBtn'),
    // Bulk bar
    bulkActionBar: document.getElementById('bulkActionBar'),
    bulkCountBadge: document.getElementById('bulkCountBadge'),
    bulkSelectedText: document.getElementById('bulkSelectedText'),
    bulkDeleteBtn: document.getElementById('bulkDeleteBtn'),
    bulkCancelBtn: document.getElementById('bulkCancelBtn'),
    // Table & States
    loading: document.getElementById('history-loading'),
    error: document.getElementById('history-error'),
    errorMsg: document.getElementById('history-error-msg'),
    retryBtn: document.getElementById('retryHistoryBtn'),
    content: document.getElementById('history-content'),
    tableBody: document.getElementById('historyTableBody'),
    selectAllCheckbox: document.getElementById('selectAllCheckbox'),
    empty: document.getElementById('history-empty'),
    emptyMsg: document.getElementById('history-empty-msg'),
    emptyResetBtn: document.getElementById('emptyResetBtn'),
    // Pagination
    paginationSummary: document.getElementById('paginationSummary'),
    limitSelect: document.getElementById('historyLimitSelect'),
    prevPageBtn: document.getElementById('prevPageBtn'),
    nextPageBtn: document.getElementById('nextPageBtn'),
    currentPageBadge: document.getElementById('currentPageBadge'),
    // Detail Modal
    detailModal: document.getElementById('activityDetailModal'),
    detailModalBody: document.getElementById('detailModalBody'),
    closeDetailModalBtn: document.getElementById('closeDetailModalBtn'),
    detailCloseBtn: document.getElementById('detailCloseBtn'),
    detailEditLink: document.getElementById('detailEditLink'),
    detailDeleteBtn: document.getElementById('detailDeleteBtn'),
    // Single Delete Modal
    deleteModal: document.getElementById('deleteConfirmModal'),
    deleteItemPreview: document.getElementById('deleteItemPreview'),
    closeDeleteModalBtn: document.getElementById('closeDeleteModalBtn'),
    cancelDeleteBtn: document.getElementById('cancelDeleteBtn'),
    confirmDeleteBtn: document.getElementById('confirmDeleteBtn'),
    // Bulk Delete Modal
    bulkDeleteModal: document.getElementById('bulkDeleteConfirmModal'),
    bulkDeleteCountText: document.getElementById('bulkDeleteCountText'),
    closeBulkDeleteModalBtn: document.getElementById('closeBulkDeleteModalBtn'),
    cancelBulkDeleteBtn: document.getElementById('cancelBulkDeleteBtn'),
    confirmBulkDeleteBtn: document.getElementById('confirmBulkDeleteBtn')
  };

  let searchTimeout = null;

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

  function formatIST(isoDateString) {
    if (!isoDateString) return '--';
    try {
      const date = new Date(isoDateString);
      return new Intl.DateTimeFormat('en-IN', {
        timeZone: 'Asia/Kolkata',
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true
      }).format(date);
    } catch (e) {
      return String(isoDateString);
    }
  }

  function getTypeBadgeClass(type) {
    switch (type) {
      case 'task': return 'type-task';
      case 'study': return 'type-study';
      case 'coding': return 'type-coding';
      case 'workout': return 'type-workout';
      case 'meal': return 'type-meal';
      case 'weight': return 'type-weight';
      case 'habit': return 'type-habit';
      case 'goal': return 'type-goal';
      default: return 'type-default';
    }
  }

  function escapeHtml(text) {
    if (!text) return '';
    return String(text)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  async function loadHistory() {
    setViewState('loading');

    try {
      const token = authService.getToken();
      if (!token) {
        authService.logout();
        return;
      }

      const params = new URLSearchParams({
        page: state.page,
        limit: state.limit,
        sort: state.sort
      });

      if (state.type && state.type !== 'all') params.append('type', state.type);
      if (state.search.trim()) params.append('search', state.search.trim());
      if (state.startDate) params.append('startDate', state.startDate);
      if (state.endDate) params.append('endDate', state.endDate);

      const res = await fetch(`${API_BASE_URL}/activity-history?${params.toString()}`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      if (res.status === 401) {
        authService.logout();
        return;
      }

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error?.message || data.message || 'Failed to load history');
      }

      state.activities = data.data.activities || [];
      state.pagination = data.data.pagination || {
        total: 0,
        page: state.page,
        limit: state.limit,
        totalPages: 1
      };

      renderTable();
      renderPagination();
      setViewState('content');
    } catch (err) {
      console.error('Error loading activity history:', err);
      setViewState('error', err.message);
    }
  }

  function renderTable() {
    els.tableBody.innerHTML = '';

    if (state.activities.length === 0) {
      els.empty.classList.remove('hidden');
      els.selectAllCheckbox.checked = false;
      els.selectAllCheckbox.disabled = true;
      updateBulkBar();
      return;
    }

    els.empty.classList.add('hidden');
    els.selectAllCheckbox.disabled = false;

    // Check if all visible activities are selected
    const allSelected = state.activities.length > 0 &&
      state.activities.every(a => state.selectedIds.has(a.id));
    els.selectAllCheckbox.checked = allSelected;

    state.activities.forEach(item => {
      const isSelected = state.selectedIds.has(item.id);
      const tr = document.createElement('tr');
      if (isSelected) tr.classList.add('row-selected');

      const istFormatted = formatIST(item.timestamp);
      const badgeClass = getTypeBadgeClass(item.type);
      const provenance = item.provenance || 'manual_entry';

      // Meta snippets
      let snippetHtml = '';
      if (item.details) {
        const details = item.details;
        if (details.durationMinutes) snippetHtml += `<span class="activity-meta-tag">${details.durationMinutes}m</span>`;
        if (details.subject) snippetHtml += `<span class="activity-meta-tag">${escapeHtml(details.subject)}</span>`;
        if (details.calories) snippetHtml += `<span class="activity-meta-tag">${details.calories} kcal</span>`;
        if (details.weightKg) snippetHtml += `<span class="activity-meta-tag">${details.weightKg} kg</span>`;
        if (details.totalExercises) snippetHtml += `<span class="activity-meta-tag">${details.totalExercises} exercises</span>`;
        if (details.status) snippetHtml += `<span class="activity-meta-tag">${escapeHtml(details.status)}</span>`;
      }

      tr.innerHTML = `
        <td class="col-checkbox">
          <input type="checkbox" class="row-checkbox" data-id="${escapeHtml(item.id)}" ${isSelected ? 'checked' : ''} aria-label="Select activity ${escapeHtml(item.title)}">
        </td>
        <td class="col-timestamp">${istFormatted}</td>
        <td class="col-type">
          <span class="type-badge ${badgeClass}">${escapeHtml(item.displayType || item.type)}</span>
        </td>
        <td class="col-title">
          <div class="activity-title-cell">
            <span class="activity-main-title">${escapeHtml(item.title)}</span>
            <div class="activity-meta-snippet">
              ${escapeHtml(item.description || '')}
              ${snippetHtml}
            </div>
          </div>
        </td>
        <td class="col-provenance">
          <span class="provenance-badge">${escapeHtml(provenance)}</span>
        </td>
        <td class="col-actions">
          <div class="table-actions">
            <button type="button" class="action-btn view-detail-btn" data-id="${escapeHtml(item.id)}" title="View full details">Details</button>
            ${item.canEdit && item.editUrl ? `<a href="${item.editUrl}" class="action-btn" title="Open in domain view">Edit</a>` : ''}
            ${item.canDelete ? `<button type="button" class="action-btn action-btn-danger delete-item-btn" data-id="${escapeHtml(item.id)}" title="Delete record">Delete</button>` : ''}
          </div>
        </td>
      `;

      // Checkbox event
      const chk = tr.querySelector('.row-checkbox');
      chk.addEventListener('change', (e) => {
        handleRowCheck(item.id, e.target.checked);
      });

      // Details button event
      const detailBtn = tr.querySelector('.view-detail-btn');
      detailBtn.addEventListener('click', () => {
        openDetailModal(item);
      });

      // Delete button event
      const deleteBtn = tr.querySelector('.delete-item-btn');
      if (deleteBtn) {
        deleteBtn.addEventListener('click', () => {
          openDeleteConfirm(item);
        });
      }

      els.tableBody.appendChild(tr);
    });

    updateBulkBar();
  }

  function handleRowCheck(id, isChecked) {
    if (isChecked) {
      state.selectedIds.add(id);
    } else {
      state.selectedIds.delete(id);
    }
    renderTableSelectionStates();
    updateBulkBar();
  }

  function renderTableSelectionStates() {
    const checkboxes = els.tableBody.querySelectorAll('.row-checkbox');
    checkboxes.forEach(chk => {
      const id = chk.dataset.id;
      const row = chk.closest('tr');
      if (state.selectedIds.has(id)) {
        chk.checked = true;
        if (row) row.classList.add('row-selected');
      } else {
        chk.checked = false;
        if (row) row.classList.remove('row-selected');
      }
    });

    const allChecked = state.activities.length > 0 &&
      state.activities.every(a => state.selectedIds.has(a.id));
    els.selectAllCheckbox.checked = allChecked;
  }

  function updateBulkBar() {
    const count = state.selectedIds.size;
    if (count > 0) {
      els.bulkCountBadge.textContent = count;
      els.bulkSelectedText.textContent = count === 1 ? 'record selected' : 'records selected';
      els.bulkActionBar.classList.remove('hidden');
    } else {
      els.bulkActionBar.classList.add('hidden');
    }
  }

  function renderPagination() {
    const { total, page, limit, totalPages } = state.pagination;
    const start = total === 0 ? 0 : (page - 1) * limit + 1;
    const end = Math.min(page * limit, total);

    els.paginationSummary.textContent = `Showing ${start}–${end} of ${total} records`;
    els.currentPageBadge.textContent = `Page ${page} of ${totalPages || 1}`;

    els.prevPageBtn.disabled = page <= 1;
    els.nextPageBtn.disabled = page >= totalPages;
    els.limitSelect.value = String(limit);
  }

  async function openDetailModal(item) {
    state.activeDetailItem = item;
    els.detailModalBody.innerHTML = '<div class="spinner"></div><p style="text-align:center;margin-top:0.5rem;">Loading activity details...</p>';
    els.detailModal.classList.remove('hidden');

    try {
      const token = authService.getToken();
      const res = await fetch(`${API_BASE_URL}/activity-history/${item.id}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error?.message || 'Failed to fetch details');
      }

      const detail = data.data;
      state.activeDetailItem = detail;

      renderDetailModalContent(detail);
    } catch (err) {
      console.error('Error fetching detail:', err);
      els.detailModalBody.innerHTML = `
        <div class="error-state">
          <p>Unable to load complete details: ${escapeHtml(err.message)}</p>
        </div>
      `;
    }
  }

  function renderDetailModalContent(detail) {
    const istTime = formatIST(detail.timestamp);
    const badgeClass = getTypeBadgeClass(detail.type);

    let domainSpecificHtml = '';
    if (detail.domainData) {
      domainSpecificHtml = `
        <div class="detail-section">
          <h4 class="detail-section-title">Domain Attributes</h4>
          <div class="detail-raw-data">${escapeHtml(JSON.stringify(detail.domainData, null, 2))}</div>
        </div>
      `;
    }

    let warningHtml = '';
    if (detail.dependencies && detail.dependencies.length > 0) {
      warningHtml = `
        <div class="impact-warning-box" style="margin-top: 1rem;">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
          <div>
            <strong>Associated Dependencies:</strong>
            <ul style="margin: 0.25rem 0 0 1rem; padding: 0;">
              ${detail.dependencies.map(d => `<li>${escapeHtml(d)}</li>`).join('')}
            </ul>
          </div>
        </div>
      `;
    }

    els.detailModalBody.innerHTML = `
      <div class="detail-section">
        <h4 class="detail-section-title">Core Metadata</h4>
        <div class="detail-grid">
          <div class="detail-item">
            <span class="detail-label">Activity ID</span>
            <span class="detail-val detail-val-mono">${escapeHtml(detail.id)}</span>
          </div>
          <div class="detail-item">
            <span class="detail-label">Domain Type</span>
            <span class="detail-val"><span class="type-badge ${badgeClass}">${escapeHtml(detail.displayType || detail.type)}</span></span>
          </div>
          <div class="detail-item">
            <span class="detail-label">Timestamp (IST)</span>
            <span class="detail-val">${istTime}</span>
          </div>
          <div class="detail-item">
            <span class="detail-label">Provenance</span>
            <span class="detail-val detail-val-mono">${escapeHtml(detail.provenance || 'manual_entry')}</span>
          </div>
        </div>
      </div>

      <div class="detail-section">
        <h4 class="detail-section-title">Summary & Description</h4>
        <div class="detail-item" style="margin-bottom: 0.5rem;">
          <span class="detail-label">Title</span>
          <span class="detail-val" style="font-size: 1rem; font-weight: 600;">${escapeHtml(detail.title)}</span>
        </div>
        ${detail.description ? `
          <div class="detail-item">
            <span class="detail-label">Description</span>
            <span class="detail-val">${escapeHtml(detail.description)}</span>
          </div>
        ` : ''}
      </div>

      ${domainSpecificHtml}
      ${warningHtml}
    `;

    // Configure footer buttons
    if (detail.canEdit && detail.editUrl) {
      els.detailEditLink.href = detail.editUrl;
      els.detailEditLink.classList.remove('hidden');
    } else {
      els.detailEditLink.classList.add('hidden');
    }

    if (detail.canDelete) {
      els.detailDeleteBtn.classList.remove('hidden');
    } else {
      els.detailDeleteBtn.classList.add('hidden');
    }
  }

  function closeDetailModal() {
    els.detailModal.classList.add('hidden');
    state.activeDetailItem = null;
  }

  function openDeleteConfirm(item) {
    state.activeDeleteItem = item;
    const istTime = formatIST(item.timestamp);
    els.deleteItemPreview.innerHTML = `
      <div style="font-weight: 600; color: var(--text-primary); margin-bottom: 0.25rem;">${escapeHtml(item.title)}</div>
      <div style="color: var(--text-muted); font-size: 0.775rem;">${escapeHtml(item.displayType || item.type)} &bull; ${istTime}</div>
    `;
    els.deleteModal.classList.remove('hidden');
  }

  function closeDeleteModal() {
    els.deleteModal.classList.add('hidden');
    state.activeDeleteItem = null;
  }

  async function executeSingleDelete() {
    if (!state.activeDeleteItem) return;
    const item = state.activeDeleteItem;

    els.confirmDeleteBtn.disabled = true;
    els.confirmDeleteBtn.textContent = 'Deleting...';

    try {
      const token = authService.getToken();
      const res = await fetch(`${API_BASE_URL}/activity-history/${item.id}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error?.message || 'Failed to delete record');
      }

      state.selectedIds.delete(item.id);
      closeDeleteModal();
      if (state.activeDetailItem && state.activeDetailItem.id === item.id) {
        closeDetailModal();
      }
      await loadHistory();
    } catch (err) {
      alert(`Deletion failed: ${err.message}`);
    } finally {
      els.confirmDeleteBtn.disabled = false;
      els.confirmDeleteBtn.textContent = 'Yes, Delete Record';
    }
  }

  function openBulkDeleteConfirm() {
    const count = state.selectedIds.size;
    if (count === 0) return;
    els.bulkDeleteCountText.textContent = count;
    els.bulkDeleteModal.classList.remove('hidden');
  }

  function closeBulkDeleteModal() {
    els.bulkDeleteModal.classList.add('hidden');
  }

  async function executeBulkDelete() {
    const ids = Array.from(state.selectedIds);
    if (ids.length === 0) return;

    els.confirmBulkDeleteBtn.disabled = true;
    els.confirmBulkDeleteBtn.textContent = 'Deleting...';

    try {
      const token = authService.getToken();
      const res = await fetch(`${API_BASE_URL}/activity-history/bulk-delete`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ ids })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error?.message || 'Bulk deletion failed');
      }

      state.selectedIds.clear();
      closeBulkDeleteModal();
      await loadHistory();
    } catch (err) {
      alert(`Bulk deletion error: ${err.message}`);
    } finally {
      els.confirmBulkDeleteBtn.disabled = false;
      els.confirmBulkDeleteBtn.textContent = 'Yes, Delete All Selected';
    }
  }

  async function exportHistory() {
    const token = authService.getToken();
    if (!token) return;

    els.exportHistoryBtn.disabled = true;
    const origHtml = els.exportHistoryBtn.innerHTML;
    els.exportHistoryBtn.innerHTML = '<span>Exporting...</span>';

    try {
      const params = new URLSearchParams({
        format: 'csv',
        sort: state.sort
      });

      if (state.type && state.type !== 'all') params.append('type', state.type);
      if (state.search.trim()) params.append('search', state.search.trim());
      if (state.startDate) params.append('startDate', state.startDate);
      if (state.endDate) params.append('endDate', state.endDate);

      const res = await fetch(`${API_BASE_URL}/activity-history/export?${params.toString()}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });

      if (!res.ok) throw new Error('Failed to export history CSV');

      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.style.display = 'none';
      a.href = url;
      a.download = `student-life-activity-history-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      a.remove();
    } catch (err) {
      alert(`Export error: ${err.message}`);
    } finally {
      els.exportHistoryBtn.disabled = false;
      els.exportHistoryBtn.innerHTML = origHtml;
    }
  }

  function bindEvents() {
    // Search input with debounce
    els.searchInput.addEventListener('input', (e) => {
      const val = e.target.value;
      if (val) {
        els.clearSearchBtn.classList.remove('hidden');
      } else {
        els.clearSearchBtn.classList.add('hidden');
      }

      clearTimeout(searchTimeout);
      searchTimeout = setTimeout(() => {
        state.search = val;
        state.page = 1;
        loadHistory();
      }, 350);
    });

    els.clearSearchBtn.addEventListener('click', () => {
      els.searchInput.value = '';
      els.clearSearchBtn.classList.add('hidden');
      state.search = '';
      state.page = 1;
      loadHistory();
    });

    // Type filter
    els.typeSelect.addEventListener('change', (e) => {
      state.type = e.target.value;
      state.page = 1;
      loadHistory();
    });

    // Date filters
    els.startDateInput.addEventListener('change', (e) => {
      state.startDate = e.target.value;
      state.page = 1;
      loadHistory();
    });

    els.endDateInput.addEventListener('change', (e) => {
      state.endDate = e.target.value;
      state.page = 1;
      loadHistory();
    });

    // Sort order
    els.sortSelect.addEventListener('change', (e) => {
      state.sort = e.target.value;
      state.page = 1;
      loadHistory();
    });

    // Reset filters
    function resetFilters() {
      state.search = '';
      state.type = 'all';
      state.startDate = '';
      state.endDate = '';
      state.sort = 'desc';
      state.page = 1;

      els.searchInput.value = '';
      els.clearSearchBtn.classList.add('hidden');
      els.typeSelect.value = 'all';
      els.startDateInput.value = '';
      els.endDateInput.value = '';
      els.sortSelect.value = 'desc';

      loadHistory();
    }

    els.resetFiltersBtn.addEventListener('click', resetFilters);
    els.emptyResetBtn.addEventListener('click', resetFilters);

    // Export button
    els.exportHistoryBtn.addEventListener('click', exportHistory);

    // Pagination
    els.prevPageBtn.addEventListener('click', () => {
      if (state.page > 1) {
        state.page--;
        loadHistory();
      }
    });

    els.nextPageBtn.addEventListener('click', () => {
      if (state.page < state.pagination.totalPages) {
        state.page++;
        loadHistory();
      }
    });

    els.limitSelect.addEventListener('change', (e) => {
      state.limit = parseInt(e.target.value, 10) || 25;
      state.page = 1;
      loadHistory();
    });

    // Select All
    els.selectAllCheckbox.addEventListener('change', (e) => {
      const isChecked = e.target.checked;
      state.activities.forEach(item => {
        if (isChecked) {
          state.selectedIds.add(item.id);
        } else {
          state.selectedIds.delete(item.id);
        }
      });
      renderTableSelectionStates();
      updateBulkBar();
    });

    // Bulk buttons
    els.bulkCancelBtn.addEventListener('click', () => {
      state.selectedIds.clear();
      renderTableSelectionStates();
      updateBulkBar();
    });

    els.bulkDeleteBtn.addEventListener('click', openBulkDeleteConfirm);

    // Detail Modal Buttons
    els.closeDetailModalBtn.addEventListener('click', closeDetailModal);
    els.detailCloseBtn.addEventListener('click', closeDetailModal);
    els.detailDeleteBtn.addEventListener('click', () => {
      if (state.activeDetailItem) {
        openDeleteConfirm(state.activeDetailItem);
      }
    });

    // Single Delete Modal Buttons
    els.closeDeleteModalBtn.addEventListener('click', closeDeleteModal);
    els.cancelDeleteBtn.addEventListener('click', closeDeleteModal);
    els.confirmDeleteBtn.addEventListener('click', executeSingleDelete);

    // Bulk Delete Modal Buttons
    els.closeBulkDeleteModalBtn.addEventListener('click', closeBulkDeleteModal);
    els.cancelBulkDeleteBtn.addEventListener('click', closeBulkDeleteModal);
    els.confirmBulkDeleteBtn.addEventListener('click', executeBulkDelete);

    // Retry
    els.retryBtn.addEventListener('click', loadHistory);

    // Escape closes modals
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeDetailModal();
        closeDeleteModal();
        closeBulkDeleteModal();
      }
    });
  }

  // Initial load
  bindEvents();
  loadHistory();
});
