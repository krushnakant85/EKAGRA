import { authService } from '../services/authService.js';
import { renderNavbar } from '../components/navbar.js';
import { API_BASE_URL } from '../core/config.js';

let debounceTimer = null;

document.addEventListener('DOMContentLoaded', async () => {
  if (!authService.isAuthenticated()) {
    authService.logout();
    return;
  }
  renderNavbar();

  await loadProfile();
  await loadSettings();
  
  attachChangeListeners();
});

async function loadProfile() {
  const summaryEl = document.getElementById('profileSummary');
  try {
    const res = await fetch(`${API_BASE_URL}/profile`, {
      headers: { 'Authorization': `Bearer ${authService.getToken()}` }
    });
    if (res.status === 401) return authService.logout();
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to load profile');

    const p = data.data;
    summaryEl.innerHTML = `
      <p><strong>Name:</strong> ${p.full_name || 'Not set'}</p>
      <p><strong>Email:</strong> ${p.email || 'Not set'}</p>
      <p><strong>Uni:</strong> ${p.university || 'Not set'}</p>
      <p><strong>Major:</strong> ${p.major || 'Not set'}</p>
    `;
  } catch (error) {
    console.error('Profile load error:', error);
    summaryEl.innerHTML = `<p class="text-error">Could not load profile details.</p>`;
  }
}

async function loadSettings() {
  try {
    const res = await fetch(`${API_BASE_URL}/settings`, {
      headers: { 'Authorization': `Bearer ${authService.getToken()}` }
    });
    if (res.status === 401) return authService.logout();
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to load settings');

    applySettingsToDOM(data.data);
  } catch (error) {
    console.error('Settings load error:', error);
    showAlert('Failed to load settings', 'error');
  }
}

function applyTheme(theme) {
  if (theme === 'light') {
    document.documentElement.setAttribute('data-theme', 'light');
  } else if (theme === 'dark') {
    document.documentElement.setAttribute('data-theme', 'dark');
  } else {
    // system preference
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches) {
      document.documentElement.setAttribute('data-theme', 'light');
    } else {
      document.documentElement.setAttribute('data-theme', 'dark');
    }
  }
}

function applySettingsToDOM(settings) {
  // Theme
  const themeRadios = document.getElementsByName('theme');
  for (let r of themeRadios) {
    if (r.value === settings.theme) r.checked = true;
  }
  applyTheme(settings.theme || 'system');
  localStorage.setItem('slos_theme', settings.theme || 'system');

  // Calendar Default View
  const calViewRadios = document.getElementsByName('calendar_default_view');
  for (let r of calViewRadios) {
    if (r.value === settings.calendar_default_view) r.checked = true;
  }

  // Calendar Week Starts On
  const calWeekRadios = document.getElementsByName('calendar_week_starts_on');
  for (let r of calWeekRadios) {
    if (r.value === settings.calendar_week_starts_on) r.checked = true;
  }

  // Learning
  document.getElementById('sessionDuration').value = settings.learning_default_session_minutes;
  document.getElementById('breakDuration').value = settings.learning_default_break_minutes;

  // Notifications
  document.getElementById('notificationsEnabled').checked = settings.notifications_enabled;
}

function attachChangeListeners() {
  const inputs = document.querySelectorAll('.settings-grid input');
  inputs.forEach(input => {
    input.addEventListener('change', () => {
      if (input.name === 'theme') {
        applyTheme(input.value);
      }
      queueSave();
    });
  });
  
  // For number inputs, trigger on input but debounce
  const numberInputs = document.querySelectorAll('.settings-grid input[type="number"]');
  numberInputs.forEach(input => {
    input.addEventListener('input', () => queueSave());
  });
}

function queueSave() {
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    saveSettings();
  }, 500);
}

async function saveSettings() {
  const payload = {
    theme: document.querySelector('input[name="theme"]:checked').value,
    calendar_default_view: document.querySelector('input[name="calendar_default_view"]:checked').value,
    calendar_week_starts_on: document.querySelector('input[name="calendar_week_starts_on"]:checked').value,
    learning_default_session_minutes: document.getElementById('sessionDuration').value,
    learning_default_break_minutes: document.getElementById('breakDuration').value,
    notifications_enabled: document.getElementById('notificationsEnabled').checked
  };

  try {
    const res = await fetch(`${API_BASE_URL}/settings`, {
      method: 'PATCH',
      headers: {
        'Authorization': `Bearer ${authService.getToken()}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });
    
    if (res.status === 401) return authService.logout();
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to save settings');
    
    // Theme might have changed, apply to HTML if necessary
    applyTheme(payload.theme);
    localStorage.setItem('slos_theme', payload.theme);
    
    // No alert unless error to avoid annoying toast on every click, or small save indicator
    const btn = document.createElement('span');
    btn.textContent = 'Saved';
    btn.className = 'text-success text-sm ml-2';
    // Add brief animation logic later if desired.
  } catch (error) {
    showAlert(error.message, 'error');
  }
}

function showAlert(message, type = 'info') {
  const alertEl = document.getElementById('settingsAlert');
  if (!alertEl) return;
  alertEl.querySelector('.alert-message').textContent = message;
  alertEl.className = 'alert ' + (type === 'error' ? 'alert-error' : 'alert-info');
  alertEl.classList.remove('alert-hidden');
  setTimeout(() => alertEl.classList.add('alert-hidden'), 5000);
}
