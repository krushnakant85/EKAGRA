/**
 * Student Life OS — Backup & Restore View Controller
 * Module 23: Data Backup, Import & Restore
 *
 * Client-side controller for managing user-scoped portable data backups,
 * file validation previews, duplicate detection, and transactional restores.
 */

import { initNavbar } from '../components/navbar.js';
import { API_BASE_URL } from '../core/config.js';
import { authService } from '../services/authService.js';

document.addEventListener('DOMContentLoaded', () => {
  initNavbar();

  const state = {
    selectedFile: null,
    fileContent: null,
    fileType: null, // 'json' or 'csv'
    previewResult: null,
    activeDeleteCode: null,
    isProcessing: false
  };

  const els = {
    // Actions
    btnCreateBackup: document.getElementById('btnCreateBackup'),
    btnRefreshHistory: document.getElementById('btnRefreshHistory'),
    backupAlert: document.getElementById('backupAlert'),
    backupAlertText: document.getElementById('backupAlertText'),
    backupAlertClose: document.getElementById('backupAlertClose'),

    // History
    historyTable: document.getElementById('backupHistoryTable'),
    historyTableBody: document.getElementById('backupHistoryTableBody'),
    historyEmptyState: document.getElementById('historyEmptyState'),

    // Dropzone / File Picker
    uploadDropzone: document.getElementById('uploadDropzone'),
    backupFileInput: document.getElementById('backupFileInput'),
    selectedFileInfo: document.getElementById('selectedFileInfo'),
    selectedFileName: document.getElementById('selectedFileName'),
    selectedFileSize: document.getElementById('selectedFileSize'),
    fileFormatIcon: document.getElementById('fileFormatIcon'),
    btnPreviewImport: document.getElementById('btnPreviewImport'),
    btnRemoveFile: document.getElementById('btnRemoveFile'),

    // Preview Analysis
    importPreviewCard: document.getElementById('importPreviewCard'),
    previewMetaText: document.getElementById('previewMetaText'),
    previewValidationBadge: document.getElementById('previewValidationBadge'),
    previewTotalRecords: document.getElementById('previewTotalRecords'),
    previewEntitiesCount: document.getElementById('previewEntitiesCount'),
    previewDuplicatesCount: document.getElementById('previewDuplicatesCount'),
    previewEntityPills: document.getElementById('previewEntityPills'),
    previewConflictsBox: document.getElementById('previewConflictsBox'),
    conflictsTitleText: document.getElementById('conflictsTitleText'),
    duplicatesList: document.getElementById('duplicatesList'),

    // Strategy
    radioStrategyMerge: document.getElementById('radioStrategyMerge'),
    radioStrategyReplace: document.getElementById('radioStrategyReplace'),
    strategyMergeLabel: document.getElementById('strategyMergeLabel'),
    strategyReplaceLabel: document.getElementById('strategyReplaceLabel'),
    replaceWarningContainer: document.getElementById('replaceWarningContainer'),
    chkConfirmReplace: document.getElementById('chkConfirmReplace'),
    btnCancelPreview: document.getElementById('btnCancelPreview'),
    btnExecuteRestore: document.getElementById('btnExecuteRestore'),

    // Replace Modal
    modalConfirmReplace: document.getElementById('modalConfirmReplace'),
    closeReplaceModalBtn: document.getElementById('closeReplaceModalBtn'),
    replaceConfirmInput: document.getElementById('replaceConfirmInput'),
    btnCancelReplaceModal: document.getElementById('btnCancelReplaceModal'),
    btnConfirmReplaceModal: document.getElementById('btnConfirmReplaceModal'),

    // Delete Modal
    modalDeleteBackup: document.getElementById('modalDeleteBackup'),
    closeDeleteBackupModalBtn: document.getElementById('closeDeleteBackupModalBtn'),
    deleteBackupItemPreview: document.getElementById('deleteBackupItemPreview'),
    btnCancelDeleteBackupModal: document.getElementById('btnCancelDeleteBackupModal'),
    btnConfirmDeleteBackupModal: document.getElementById('btnConfirmDeleteBackupModal')
  };

  // Helper: Escape HTML
  function escapeHtml(text) {
    if (text === null || text === undefined) return '';
    return String(text)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  // Format File Size
  function formatBytes(bytes) {
    if (!bytes || bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  }

  // Format IST Date Display
  function formatIST(isoString) {
    if (!isoString) return '--';
    try {
      const d = new Date(isoString);
      return d.toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true
      });
    } catch {
      return String(isoString);
    }
  }

  // Show Alert Banner
  function showAlert(message, type = 'info') {
    if (!els.backupAlert) return;
    els.backupAlert.className = `backup-alert alert-${type}`;
    if (els.backupAlertText) {
      els.backupAlertText.textContent = message;
    }
    els.backupAlert.classList.remove('hidden');
    // Scroll alert into view if scrolled down
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function hideAlert() {
    if (els.backupAlert) {
      els.backupAlert.classList.add('hidden');
    }
  }

  if (els.backupAlertClose) {
    els.backupAlertClose.addEventListener('click', hideAlert);
  }

  // Load Backup History
  async function loadHistory() {
    try {
      const token = authService.getToken();
      if (!token) return;

      const res = await fetch(`${API_BASE_URL}/backup/history`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });

      if (res.status === 401) {
        authService.logout();
        return;
      }

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error?.message || 'Failed to load backup snapshots');
      }

      renderHistory(data.data?.backups || []);
    } catch (err) {
      showAlert(err.message, 'error');
    }
  }

  // Render History Table
  function renderHistory(backups) {
    if (!els.historyTableBody) return;
    els.historyTableBody.innerHTML = '';

    if (!backups || backups.length === 0) {
      if (els.historyEmptyState) els.historyEmptyState.classList.remove('hidden');
      if (els.historyTable) els.historyTable.classList.add('hidden');
      return;
    }

    if (els.historyEmptyState) els.historyEmptyState.classList.add('hidden');
    if (els.historyTable) els.historyTable.classList.remove('hidden');

    backups.forEach((b) => {
      const tr = document.createElement('tr');
      const checksumSnippet = b.checksum ? `${b.checksum.substring(0, 10)}...` : '--';
      const recordSummary = b.recordCounts ? Object.values(b.recordCounts).reduce((a, c) => a + Number(c || 0), 0) : 0;

      tr.innerHTML = `
        <td class="col-filename">${escapeHtml(b.filename)}</td>
        <td class="col-created">${formatIST(b.createdAt)}</td>
        <td class="col-size">${formatBytes(b.fileSizeBytes)}</td>
        <td class="col-records">${recordSummary} items</td>
        <td class="col-checksum" title="${escapeHtml(b.checksum)}"><code>${checksumSnippet}</code></td>
        <td class="col-actions">
          <div class="table-actions">
            <button type="button" class="btn btn-sm btn-outline action-btn-icon btn-download-backup" data-code="${escapeHtml(b.backupCode)}" title="Download Snapshot">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
              <span>Download</span>
            </button>
            <button type="button" class="btn btn-sm btn-outline action-btn-icon btn-delete-backup" data-code="${escapeHtml(b.backupCode)}" data-filename="${escapeHtml(b.filename)}" title="Delete Snapshot">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
              <span>Delete</span>
            </button>
          </div>
        </td>
      `;
      els.historyTableBody.appendChild(tr);
    });

    // Attach Event Listeners to Buttons
    els.historyTableBody.querySelectorAll('.btn-download-backup').forEach((btn) => {
      btn.addEventListener('click', () => {
        downloadSnapshot(btn.dataset.code);
      });
    });

    els.historyTableBody.querySelectorAll('.btn-delete-backup').forEach((btn) => {
      btn.addEventListener('click', () => {
        openDeleteModal(btn.dataset.code, btn.dataset.filename);
      });
    });
  }

  // Create Full Backup Action
  async function handleCreateBackup() {
    if (state.isProcessing) return;
    try {
      state.isProcessing = true;
      els.btnCreateBackup.disabled = true;
      els.btnCreateBackup.innerHTML = '<span>Creating Backup...</span>';

      const token = authService.getToken();
      if (!token) return;

      const res = await fetch(`${API_BASE_URL}/backup/create`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        }
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error?.message || 'Failed to create backup snapshot');
      }

      showAlert(`Backup snapshot created successfully! (${data.data.filename})`, 'success');
      await loadHistory();
    } catch (err) {
      showAlert(err.message, 'error');
    } finally {
      state.isProcessing = false;
      els.btnCreateBackup.disabled = false;
      els.btnCreateBackup.innerHTML = `
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>
        <span>Create Backup Now</span>
      `;
    }
  }

  // Download Snapshot
  async function downloadSnapshot(backupCode) {
    try {
      const token = authService.getToken();
      if (!token) return;

      const res = await fetch(`${API_BASE_URL}/backup/${encodeURIComponent(backupCode)}/download`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error?.message || 'Failed to download snapshot');
      }

      const blob = await res.blob();
      const contentDisposition = res.headers.get('content-disposition');
      let filename = `backup-${backupCode}.json`;
      if (contentDisposition) {
        const match = contentDisposition.match(/filename="?([^"]+)"?/);
        if (match && match[1]) filename = match[1];
      }

      const downloadUrl = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = downloadUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(downloadUrl);
      a.remove();
    } catch (err) {
      showAlert(err.message, 'error');
    }
  }

  // Delete Modal Handlers
  function openDeleteModal(code, filename) {
    state.activeDeleteCode = code;
    if (els.deleteBackupItemPreview) {
      els.deleteBackupItemPreview.textContent = `${filename} (${code})`;
    }
    if (els.modalDeleteBackup) {
      els.modalDeleteBackup.classList.remove('hidden');
    }
  }

  function closeDeleteModal() {
    state.activeDeleteCode = null;
    if (els.modalDeleteBackup) {
      els.modalDeleteBackup.classList.add('hidden');
    }
  }

  async function handleConfirmDelete() {
    if (!state.activeDeleteCode) return;
    try {
      const token = authService.getToken();
      if (!token) return;

      const res = await fetch(`${API_BASE_URL}/backup/${encodeURIComponent(state.activeDeleteCode)}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error?.message || 'Failed to delete backup snapshot');
      }

      showAlert('Backup snapshot removed from persistent history', 'success');
      closeDeleteModal();
      await loadHistory();
    } catch (err) {
      showAlert(err.message, 'error');
      closeDeleteModal();
    }
  }

  // File Upload & Selection Handling
  function handleFilesSelected(files) {
    if (!files || files.length === 0) return;
    const file = files[0];

    const ext = file.name.split('.').pop().toLowerCase();
    if (ext !== 'json' && ext !== 'csv') {
      showAlert('Unsupported file format. Please select a JSON (.json) backup or CSV (.csv) export.', 'error');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      showAlert('File exceeds maximum upload size of 5MB', 'error');
      return;
    }

    state.selectedFile = file;
    state.fileType = ext;

    const reader = new FileReader();
    reader.onload = (e) => {
      state.fileContent = e.target.result;
      showSelectedFileInfo(file, ext);
    };
    reader.readAsText(file);
  }

  function showSelectedFileInfo(file, ext) {
    if (els.selectedFileName) els.selectedFileName.textContent = file.name;
    if (els.selectedFileSize) els.selectedFileSize.textContent = `${formatBytes(file.size)} • Ready to inspect`;
    if (els.fileFormatIcon) els.fileFormatIcon.textContent = ext === 'json' ? '📦' : '📊';

    if (els.selectedFileInfo) els.selectedFileInfo.classList.remove('hidden');
    if (els.importPreviewCard) els.importPreviewCard.classList.add('hidden');
  }

  function clearSelectedFile() {
    state.selectedFile = null;
    state.fileContent = null;
    state.fileType = null;
    state.previewResult = null;
    if (els.backupFileInput) els.backupFileInput.value = '';
    if (els.selectedFileInfo) els.selectedFileInfo.classList.add('hidden');
    if (els.importPreviewCard) els.importPreviewCard.classList.add('hidden');
  }

  // Pre-Import Dry Run Preview
  async function handlePreviewImport() {
    if (!state.fileContent) {
      showAlert('No file content loaded to inspect', 'error');
      return;
    }

    try {
      els.btnPreviewImport.disabled = true;
      els.btnPreviewImport.textContent = 'Inspecting...';

      let requestBody = {};
      if (state.fileType === 'json') {
        try {
          requestBody.backupData = JSON.parse(state.fileContent);
        } catch {
          throw new Error('Invalid JSON format. Failed to parse file content.');
        }
      } else {
        requestBody.csvContent = state.fileContent;
      }

      const token = authService.getToken();
      if (!token) return;

      const res = await fetch(`${API_BASE_URL}/backup/preview`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(requestBody)
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error?.message || 'Import preview inspection failed');
      }

      state.previewResult = data.data;
      renderPreview(data.data);
    } catch (err) {
      showAlert(err.message, 'error');
    } finally {
      els.btnPreviewImport.disabled = false;
      els.btnPreviewImport.textContent = 'Inspect & Preview';
    }
  }

  // Render Preview Analysis Card
  function renderPreview(preview) {
    if (!els.importPreviewCard) return;

    if (els.previewMetaText) {
      els.previewMetaText.textContent = `Inspected ${preview.format} format (v${preview.backupVersion}) safely without database modifications.`;
    }

    if (els.previewTotalRecords) els.previewTotalRecords.textContent = preview.totalRecords || 0;
    if (els.previewEntitiesCount) els.previewEntitiesCount.textContent = (preview.detectedEntities || []).length;
    if (els.previewDuplicatesCount) els.previewDuplicatesCount.textContent = (preview.potentialDuplicates || []).length;

    // Entity Pills
    if (els.previewEntityPills) {
      els.previewEntityPills.innerHTML = '';
      const counts = preview.entityRecordCounts || {};
      (preview.detectedEntities || []).forEach((entity) => {
        const count = counts[entity] || 0;
        const pill = document.createElement('span');
        pill.className = 'preview-pill';
        pill.innerHTML = `<span>${escapeHtml(entity)}</span><span class="preview-pill-count">${count}</span>`;
        els.previewEntityPills.appendChild(pill);
      });
    }

    // Conflicts / Duplicates
    const dups = preview.potentialDuplicates || [];
    if (dups.length > 0) {
      if (els.previewConflictsBox) els.previewConflictsBox.classList.remove('hidden');
      if (els.conflictsTitleText) els.conflictsTitleText.textContent = `${dups.length} Existing Duplicate(s) Found`;
      if (els.duplicatesList) {
        els.duplicatesList.innerHTML = '';
        dups.slice(0, 15).forEach((d) => {
          const item = document.createElement('div');
          item.className = 'duplicate-item';
          item.innerHTML = `
            <span><strong>${escapeHtml(d.identifier)}</strong></span>
            <span class="duplicate-domain-badge">${escapeHtml(d.domain)}</span>
          `;
          els.duplicatesList.appendChild(item);
        });
        if (dups.length > 15) {
          const more = document.createElement('div');
          more.className = 'duplicate-item';
          more.textContent = `... and ${dups.length - 15} more duplicates`;
          els.duplicatesList.appendChild(more);
        }
      }
    } else {
      if (els.previewConflictsBox) els.previewConflictsBox.classList.add('hidden');
    }

    // Reset strategy to Merge
    if (els.radioStrategyMerge) els.radioStrategyMerge.checked = true;
    updateStrategyDisplay('merge');

    els.importPreviewCard.classList.remove('hidden');
    els.importPreviewCard.scrollIntoView({ behavior: 'smooth' });
  }

  // Strategy Toggle Display
  function updateStrategyDisplay(strategy) {
    if (strategy === 'replace') {
      els.strategyMergeLabel.classList.remove('active');
      els.strategyReplaceLabel.classList.add('active');
      els.replaceWarningContainer.classList.remove('hidden');
    } else {
      els.strategyMergeLabel.classList.add('active');
      els.strategyReplaceLabel.classList.remove('active');
      els.replaceWarningContainer.classList.add('hidden');
      if (els.chkConfirmReplace) els.chkConfirmReplace.checked = false;
    }
  }

  if (els.radioStrategyMerge) {
    els.radioStrategyMerge.addEventListener('change', () => updateStrategyDisplay('merge'));
  }
  if (els.radioStrategyReplace) {
    els.radioStrategyReplace.addEventListener('change', () => updateStrategyDisplay('replace'));
  }

  // Execute Restore Flow
  function handleExecuteRestoreClick() {
    const isReplace = els.radioStrategyReplace && els.radioStrategyReplace.checked;

    if (isReplace) {
      if (!els.chkConfirmReplace || !els.chkConfirmReplace.checked) {
        showAlert('Please check the confirmation box acknowledging that Full Replace will overwrite existing records.', 'warning');
        return;
      }
      openReplaceModal();
    } else {
      performRestore('merge');
    }
  }

  function openReplaceModal() {
    if (els.replaceConfirmInput) els.replaceConfirmInput.value = '';
    if (els.btnConfirmReplaceModal) els.btnConfirmReplaceModal.disabled = true;
    if (els.modalConfirmReplace) els.modalConfirmReplace.classList.remove('hidden');
  }

  function closeReplaceModal() {
    if (els.modalConfirmReplace) els.modalConfirmReplace.classList.add('hidden');
  }

  if (els.replaceConfirmInput) {
    els.replaceConfirmInput.addEventListener('input', (e) => {
      const isMatch = e.target.value.trim() === 'RESTORE';
      if (els.btnConfirmReplaceModal) {
        els.btnConfirmReplaceModal.disabled = !isMatch;
      }
    });
  }

  // Perform Restore API Call
  async function performRestore(strategy) {
    if (!state.fileContent) {
      showAlert('No backup file loaded', 'error');
      return;
    }

    try {
      state.isProcessing = true;
      if (els.btnExecuteRestore) {
        els.btnExecuteRestore.disabled = true;
        els.btnExecuteRestore.textContent = 'Restoring Data...';
      }

      let requestBody = {
        strategy: strategy,
        idempotencyKey: `slos-restore-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`
      };

      if (state.fileType === 'json') {
        requestBody.backupData = JSON.parse(state.fileContent);
      } else {
        requestBody.csvContent = state.fileContent;
      }

      const token = authService.getToken();
      if (!token) return;

      const res = await fetch(`${API_BASE_URL}/backup/restore`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(requestBody)
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error?.message || 'Restore operation failed');
      }

      const counts = data.data?.restoredCounts || {};
      const totalCount = Object.values(counts).reduce((a, c) => a + Number(c || 0), 0);

      showAlert(`Restore completed successfully! Added/restored ${totalCount} records. Streaks & achievements reconciled.`, 'success');

      clearSelectedFile();
      closeReplaceModal();
      await loadHistory();
    } catch (err) {
      showAlert(err.message, 'error');
    } finally {
      state.isProcessing = false;
      if (els.btnExecuteRestore) {
        els.btnExecuteRestore.disabled = false;
        els.btnExecuteRestore.textContent = 'Apply Restore';
      }
    }
  }

  // Event Listeners Binding
  if (els.btnCreateBackup) {
    els.btnCreateBackup.addEventListener('click', handleCreateBackup);
  }

  if (els.btnRefreshHistory) {
    els.btnRefreshHistory.addEventListener('click', loadHistory);
  }

  if (els.closeDeleteBackupModalBtn) els.closeDeleteBackupModalBtn.addEventListener('click', closeDeleteModal);
  if (els.btnCancelDeleteBackupModal) els.btnCancelDeleteBackupModal.addEventListener('click', closeDeleteModal);
  if (els.btnConfirmDeleteBackupModal) els.btnConfirmDeleteBackupModal.addEventListener('click', handleConfirmDelete);

  if (els.closeReplaceModalBtn) els.closeReplaceModalBtn.addEventListener('click', closeReplaceModal);
  if (els.btnCancelReplaceModal) els.btnCancelReplaceModal.addEventListener('click', closeReplaceModal);
  if (els.btnConfirmReplaceModal) {
    els.btnConfirmReplaceModal.addEventListener('click', () => {
      closeReplaceModal();
      performRestore('replace');
    });
  }

  // Drag & Drop
  if (els.uploadDropzone) {
    ['dragenter', 'dragover'].forEach((eventName) => {
      els.uploadDropzone.addEventListener(eventName, (e) => {
        e.preventDefault();
        e.stopPropagation();
        els.uploadDropzone.classList.add('dragover');
      });
    });

    ['dragleave', 'drop'].forEach((eventName) => {
      els.uploadDropzone.addEventListener(eventName, (e) => {
        e.preventDefault();
        e.stopPropagation();
        els.uploadDropzone.classList.remove('dragover');
      });
    });

    els.uploadDropzone.addEventListener('drop', (e) => {
      const dt = e.dataTransfer;
      const files = dt.files;
      handleFilesSelected(files);
    });
  }

  if (els.backupFileInput) {
    els.backupFileInput.addEventListener('change', (e) => {
      handleFilesSelected(e.target.files);
    });
  }

  if (els.btnRemoveFile) {
    els.btnRemoveFile.addEventListener('click', clearSelectedFile);
  }

  if (els.btnPreviewImport) {
    els.btnPreviewImport.addEventListener('click', handlePreviewImport);
  }

  if (els.btnCancelPreview) {
    els.btnCancelPreview.addEventListener('click', clearSelectedFile);
  }

  if (els.btnExecuteRestore) {
    els.btnExecuteRestore.addEventListener('click', handleExecuteRestoreClick);
  }

  // Initial Load
  loadHistory();
});
