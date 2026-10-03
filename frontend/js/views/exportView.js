import { authState } from '../auth.js';
import { HTTP_STATUS } from '../config.js';
import { showToast } from '../components/toast.js';
import { updateNavbarUI } from '../components/navbar.js';

class ExportView {
  constructor() {
    this.btnExportJson = document.getElementById('btnExportJson');
    this.csvButtons = document.querySelectorAll('.btn-export');
    this.alertElement = document.getElementById('exportAlert');
    this.alertMessage = this.alertElement?.querySelector('.alert-message');

    this.init();
  }

  async init() {
    // Ensure user is authenticated
    if (!authState.isAuthenticated()) {
      window.location.href = '/login.html';
      return;
    }

    // Initialize Navbar
    updateNavbarUI();

    // Attach Event Listeners
    if (this.btnExportJson) {
      this.btnExportJson.addEventListener('click', () => this.handleJsonExport());
    }

    this.csvButtons.forEach(btn => {
      btn.addEventListener('click', (e) => {
        const dataset = e.currentTarget.dataset.dataset;
        this.handleCsvExport(dataset);
      });
    });
  }

  showAlert(message, type = 'error') {
    if (!this.alertElement || !this.alertMessage) return;
    
    this.alertElement.className = `alert alert-${type} animate-fade-in`;
    this.alertMessage.textContent = message;
    
    setTimeout(() => {
      this.alertElement.classList.add('alert-hidden');
    }, 5000);
  }

  async handleJsonExport() {
    try {
      this.btnExportJson.disabled = true;
      this.btnExportJson.textContent = 'Generating Backup...';

      const token = authState.getToken();
      const response = await fetch('/api/export/json', {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      if (!response.ok) {
        throw new Error('Failed to generate JSON export');
      }

      const blob = await response.blob();
      const contentDisposition = response.headers.get('Content-Disposition');
      let filename = 'student-life-os-backup.json';
      
      if (contentDisposition && contentDisposition.includes('filename=')) {
        filename = contentDisposition.split('filename=')[1].replace(/"/g, '');
      }

      this.downloadBlob(blob, filename);
      showToast('success', 'JSON backup downloaded successfully');
    } catch (error) {
      console.error('Export JSON error:', error);
      this.showAlert(error.message || 'An error occurred during export');
    } finally {
      this.btnExportJson.disabled = false;
      this.btnExportJson.textContent = 'Download Full JSON Backup';
    }
  }

  async handleCsvExport(dataset) {
    try {
      const token = authState.getToken();
      const response = await fetch(`/api/export/${dataset}.csv`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      if (!response.ok) {
        throw new Error(`Failed to generate ${dataset} CSV export`);
      }

      const blob = await response.blob();
      const contentDisposition = response.headers.get('Content-Disposition');
      let filename = `student-life-os-${dataset}.csv`;
      
      if (contentDisposition && contentDisposition.includes('filename=')) {
        filename = contentDisposition.split('filename=')[1].replace(/"/g, '');
      }

      this.downloadBlob(blob, filename);
      showToast('success', `${dataset} CSV downloaded successfully`);
    } catch (error) {
      console.error(`Export CSV error (${dataset}):`, error);
      this.showAlert(error.message || `An error occurred during ${dataset} export`);
    }
  }

  downloadBlob(blob, filename) {
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    window.URL.revokeObjectURL(url);
    a.remove();
  }
}

document.addEventListener('DOMContentLoaded', () => {
  new ExportView();
});
