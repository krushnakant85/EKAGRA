/**
 * EKAGRA - Data Quality View
 * Module 22: Activity History, Data Quality & Bulk Management
 *
 * Client-side manager for auditing database integrity, viewing transparent
 * quality metrics, and resolving anomalies.
 */

import { initNavbar } from '../components/navbar.js';
import { API_BASE_URL } from '../core/config.js';
import { authService } from '../services/authService.js';

document.addEventListener('DOMContentLoaded', () => {
  initNavbar();

  const state = {
    filter: 'all',
    qualityData: null,
    activeDeleteItem: null
  };

  const els = {
    rescanBtn: document.getElementById('rescanQualityBtn'),
    retryBtn: document.getElementById('retryQualityBtn'),
    loading: document.getElementById('quality-loading'),
    error: document.getElementById('quality-error'),
    errorMsg: document.getElementById('quality-error-msg'),
    content: document.getElementById('quality-content'),
    // Score
    scoreValue: document.getElementById('qualityScoreValue'),
    ratingBadge: document.getElementById('qualityRatingBadge'),
    totalRecords: document.getElementById('totalRecordsAudited'),
    totalIssues: document.getElementById('totalIssuesDetected'),
    // Category counters
    countDuplicates: document.getElementById('countDuplicates'),
    countSuspicious: document.getElementById('countSuspicious'),
    countIncomplete: document.getElementById('countIncomplete'),
    countOrphans: document.getElementById('countOrphans'),
    // Findings
    filterButtons: document.querySelectorAll('.issue-filter-btn'),
    tableBody: document.getElementById('issuesTableBody'),
    cleanState: document.getElementById('quality-clean-state'),
    insufficientState: document.getElementById('quality-insufficient-state'),
    // Delete Modal
    deleteModal: document.getElementById('dqDeleteConfirmModal'),
    deleteItemPreview: document.getElementById('dqDeleteItemPreview'),
    closeDeleteModalBtn: document.getElementById('closeDqDeleteModalBtn'),
    cancelDeleteBtn: document.getElementById('cancelDqDeleteBtn'),
    confirmDeleteBtn: document.getElementById('confirmDqDeleteBtn')
  };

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

  function escapeHtml(text) {
    if (!text) return '';
    return String(text)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  async function loadQuality() {
    setViewState('loading');

    try {
      const token = authService.getToken();
      if (!token) {
        authService.logout();
        return;
      }

      const res = await fetch(`${API_BASE_URL}/data-quality`, {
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
        throw new Error(data.error?.message || data.message || 'Failed to analyze data quality');
      }

      state.qualityData = data.data;
      if (!state.qualityData || typeof state.qualityData !== 'object') {
        throw new Error('Unexpected response format received from data quality audit.');
      }
      const issuesList = extractFindingsList(state.qualityData);
      if (issuesList === null) {
        throw new Error('Data quality audit returned an unrecognized findings format.');
      }
      renderScore(state.qualityData);
      renderFindings();
      setViewState('content');
    } catch (err) {
      console.error('Error fetching data quality:', err);
      setViewState('error', err.message);
    }
  }

  function extractFindingsList(data) {
    if (!data) return [];
    if (Array.isArray(data.items)) return data.items;
    if (Array.isArray(data.issues)) return data.issues;
    if (Array.isArray(data.data)) return data.data;
    if (Array.isArray(data)) return data;
    if (typeof data.issues === 'number' && !data.items) return [];
    return null;
  }

  function renderScore(data) {
    const score = data.score;
    const breakdown = data.breakdown || data.categories || {};
    const totalRecords = typeof data.totalRecords === 'number' ? data.totalRecords : 0;
    const issuesList = extractFindingsList(data) || [];
    const totalIssues = typeof data.totalIssues === 'number'
      ? data.totalIssues
      : (typeof data.issues === 'number'
        ? data.issues
        : issuesList.length);

    els.totalRecords.textContent = totalRecords.toLocaleString();
    els.totalIssues.textContent = totalIssues.toLocaleString();

    // Category counters
    els.countDuplicates.textContent = (breakdown.duplicates ?? 0).toLocaleString();
    els.countSuspicious.textContent = (breakdown.suspicious ?? 0).toLocaleString();
    els.countIncomplete.textContent = (breakdown.incomplete ?? 0).toLocaleString();
    els.countOrphans.textContent = (breakdown.orphans ?? 0).toLocaleString();

    // Reset badge classes
    els.ratingBadge.className = 'score-badge';

    if (score === null || totalRecords === 0) {
      els.scoreValue.textContent = '--';
      els.scoreValue.style.color = '#94a3b8';
      els.ratingBadge.textContent = 'Not Enough Data';
      els.ratingBadge.classList.add('rating-neutral');
    } else {
      els.scoreValue.textContent = Math.round(score);

      if (score >= 90) {
        els.scoreValue.style.color = '#34d399';
        els.ratingBadge.textContent = 'Excellent';
        els.ratingBadge.classList.add('rating-excellent');
      } else if (score >= 75) {
        els.scoreValue.style.color = '#60a5fa';
        els.ratingBadge.textContent = 'Good';
        els.ratingBadge.classList.add('rating-good');
      } else if (score >= 50) {
        els.scoreValue.style.color = '#fbbf24';
        els.ratingBadge.textContent = 'Needs Attention';
        els.ratingBadge.classList.add('rating-warning');
      } else {
        els.scoreValue.style.color = '#f87171';
        els.ratingBadge.textContent = 'Critical Issues';
        els.ratingBadge.classList.add('rating-danger');
      }
    }
  }

  function renderFindings() {
    els.tableBody.innerHTML = '';
    els.cleanState.classList.add('hidden');
    els.insufficientState.classList.add('hidden');

    const data = state.qualityData;
    if (!data) return;

    const allIssues = extractFindingsList(data);
    if (!Array.isArray(allIssues)) {
      setViewState('error', 'Unable to display data quality findings: unexpected findings format.');
      return;
    }

    const totalRecords = typeof data.totalRecords === 'number' ? data.totalRecords : 0;

    if (totalRecords === 0 && allIssues.length === 0) {
      els.insufficientState.classList.remove('hidden');
      return;
    }

    // Filter issues
    let filtered = allIssues;
    if (state.filter !== 'all') {
      filtered = allIssues.filter(item => {
        const cat = (item.category || '').toLowerCase();
        return cat === state.filter.toLowerCase();
      });
    }

    if (filtered.length === 0) {
      els.cleanState.classList.remove('hidden');
      return;
    }

    filtered.forEach(item => {
      const tr = document.createElement('tr');

      const catBadgeClass = getCategoryBadgeClass(item.category);
      const sevClass = getSeverityClass(item.severity);
      const compositeId = item.activityId || (item.domain && item.recordId ? `${item.domain}:${item.recordId}` : null);

      tr.innerHTML = `
        <td class="col-issue-cat">
          <span class="badge-cat ${catBadgeClass}">${escapeHtml(item.category)}</span>
        </td>
        <td class="col-issue-domain">
          <span class="text-sm font-semibold">${escapeHtml(item.domain || 'general')}</span>
        </td>
        <td class="col-issue-desc">
          <div class="issue-entity-title">${escapeHtml(item.title || item.entity || 'Untitled record')}</div>
          <div class="issue-reason-text">${escapeHtml(item.reason || item.description || '')}</div>
        </td>
        <td class="col-issue-severity">
          <span class="severity-pill ${sevClass}">${escapeHtml(item.severity || 'medium')}</span>
        </td>
        <td class="col-issue-actions">
          <div class="table-actions">
            <a href="/history?search=${encodeURIComponent(item.title || item.domain || '')}" class="action-btn" title="Inspect matching records in history">Inspect</a>
            ${compositeId ? `<button type="button" class="action-btn action-btn-danger dq-delete-btn" title="Delete problematic record">Delete</button>` : ''}
          </div>
        </td>
      `;

      const deleteBtn = tr.querySelector('.dq-delete-btn');
      if (deleteBtn && compositeId) {
        deleteBtn.addEventListener('click', () => {
          openDeleteConfirm({
            compositeId,
            title: item.title || item.entity || 'Problematic Record',
            category: item.category,
            reason: item.reason || item.description
          });
        });
      }

      els.tableBody.appendChild(tr);
    });
  }

  function getCategoryBadgeClass(cat) {
    switch ((cat || '').toLowerCase()) {
      case 'duplicate':
      case 'duplicates':
        return 'badge-duplicate';
      case 'suspicious':
        return 'badge-suspicious';
      case 'incomplete':
        return 'badge-incomplete';
      case 'orphan':
      case 'orphans':
        return 'badge-orphan';
      default:
        return 'badge-duplicate';
    }
  }

  function getSeverityClass(sev) {
    switch ((sev || '').toLowerCase()) {
      case 'high':
        return 'severity-high';
      case 'medium':
        return 'severity-medium';
      case 'low':
        return 'severity-low';
      default:
        return 'severity-medium';
    }
  }

  function openDeleteConfirm(item) {
    state.activeDeleteItem = item;
    els.deleteItemPreview.innerHTML = `
      <div style="font-weight: 600; color: var(--text-primary); margin-bottom: 0.25rem;">${escapeHtml(item.title)}</div>
      <div style="color: var(--text-muted); font-size: 0.775rem;">${escapeHtml(item.category)} &bull; ${escapeHtml(item.reason || '')}</div>
    `;
    els.deleteModal.classList.remove('hidden');
  }

  function closeDeleteModal() {
    els.deleteModal.classList.add('hidden');
    state.activeDeleteItem = null;
  }

  async function executeDelete() {
    if (!state.activeDeleteItem) return;
    const item = state.activeDeleteItem;

    els.confirmDeleteBtn.disabled = true;
    els.confirmDeleteBtn.textContent = 'Deleting...';

    try {
      const token = authService.getToken();
      const res = await fetch(`${API_BASE_URL}/activity-history/${item.compositeId}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error?.message || 'Failed to delete record');
      }

      closeDeleteModal();
      await loadQuality();
    } catch (err) {
      alert(`Deletion failed: ${err.message}`);
    } finally {
      els.confirmDeleteBtn.disabled = false;
      els.confirmDeleteBtn.textContent = 'Yes, Delete Record';
    }
  }

  function bindEvents() {
    // Filter Pills
    els.filterButtons.forEach(btn => {
      btn.addEventListener('click', (e) => {
        const filter = e.currentTarget.dataset.filter;
        if (state.filter === filter) return;

        els.filterButtons.forEach(b => b.classList.remove('active'));
        e.currentTarget.classList.add('active');
        state.filter = filter;
        renderFindings();
      });
    });

    // Rescan & Retry
    els.rescanBtn.addEventListener('click', loadQuality);
    els.retryBtn.addEventListener('click', loadQuality);

    // Modal
    els.closeDeleteModalBtn.addEventListener('click', closeDeleteModal);
    els.cancelDeleteBtn.addEventListener('click', closeDeleteModal);
    els.confirmDeleteBtn.addEventListener('click', executeDelete);

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeDeleteModal();
    });
  }

  bindEvents();
  loadQuality();
});
