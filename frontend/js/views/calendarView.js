import { authService } from '../services/authService.js';
import { renderNavbar } from '../components/navbar.js';
import { API_BASE_URL } from '../core/config.js';

let currentMode = 'day'; // 'day' or 'week'
let currentDate = new Date(); // local IST equivalent Date object
let eventsData = [];

document.addEventListener('DOMContentLoaded', async () => {
  if (!authService.isAuthenticated()) {
    authService.logout();
    return;
  }
  renderNavbar();

  await fetchUserSettings();

  setupEventListeners();
  setupKeyboardShortcuts();
  
  await fetchAndRenderCalendar();
});

function setupEventListeners() {
  document.getElementById('btnDayView').addEventListener('click', () => switchMode('day'));
  document.getElementById('btnWeekView').addEventListener('click', () => switchMode('week'));
  
  document.getElementById('btnPrevDate').addEventListener('click', () => navigateDate(-1));
  document.getElementById('btnNextDate').addEventListener('click', () => navigateDate(1));
  document.getElementById('btnToday').addEventListener('click', () => navigateToday());
  
  document.getElementById('closeEventModalBtn').addEventListener('click', closeEventModal);
  
  // Empty state actions
  const btnReminder = document.getElementById('btnAddReminderFromEmpty');
  if (btnReminder) {
    btnReminder.addEventListener('click', () => {
      // If reminder modal exists from navbar.js, click it
      const navBtn = document.querySelector('[data-quick-action="reminder"]');
      if (navBtn) navBtn.click();
    });
  }
}

function setupKeyboardShortcuts() {
  document.addEventListener('keydown', (e) => {
    // Ignore if typing in an input
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.isContentEditable) return;

    if (e.key === 'ArrowLeft') {
      navigateDate(-1);
    } else if (e.key === 'ArrowRight') {
      navigateDate(1);
    } else if (e.key.toLowerCase() === 't') {
      navigateToday();
    } else if (e.key === 'Escape') {
      closeEventModal();
    }
  });
}

function switchMode(mode) {
  currentMode = mode;
  document.getElementById('btnDayView').classList.toggle('btn-active', mode === 'day');
  document.getElementById('btnDayView').classList.toggle('btn-secondary', mode !== 'day');
  
  document.getElementById('btnWeekView').classList.toggle('btn-active', mode === 'week');
  document.getElementById('btnWeekView').classList.toggle('btn-secondary', mode !== 'week');

  document.getElementById('dayViewContainer').classList.toggle('hidden', mode !== 'day');
  document.getElementById('weekViewContainer').classList.toggle('hidden', mode !== 'week');
  
  updateDateDisplay();
  fetchAndRenderCalendar();
}

function navigateDate(dir) {
  if (currentMode === 'day') {
    currentDate.setDate(currentDate.getDate() + dir);
  } else {
    currentDate.setDate(currentDate.getDate() + (dir * 7));
  }
  updateDateDisplay();
  fetchAndRenderCalendar();
}

function navigateToday() {
  currentDate = new Date();
  updateDateDisplay();
  fetchAndRenderCalendar();
}

function updateDateDisplay() {
  const display = document.getElementById('currentDateDisplay');
  if (currentMode === 'day') {
    display.textContent = currentDate.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
  } else {
    const { start, end } = getWeekRange(currentDate);
    display.textContent = `${start.toLocaleDateString(undefined, { month: 'short', day: 'numeric'})} - ${end.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric'})}`;
  }
}

function getWeekRange(date) {
  const d = new Date(date);
  const day = d.getDay();
  // start week on Monday for standard planning, or Sunday. Let's use Sunday (0).
  const diff = d.getDate() - day;
  const start = new Date(d.setDate(diff));
  const end = new Date(start);
  end.setDate(end.getDate() + 6);
  return { start, end };
}

function getIstDateString(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

async function fetchAndRenderCalendar() {
  setLoading(true);
  
  let startStr, endStr;
  
  if (currentMode === 'day') {
    startStr = getIstDateString(currentDate);
    endStr = startStr;
  } else {
    const { start, end } = getWeekRange(currentDate);
    startStr = getIstDateString(start);
    endStr = getIstDateString(end);
  }
  
  try {
    const response = await fetch(`${API_BASE_URL}/api/calendar?start=${startStr}&end=${endStr}`, {
      headers: {
        'Authorization': `Bearer ${authService.getToken()}`
      }
    });
    
    if (response.status === 401) {
      authService.logout();
      return;
    }
    
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || 'Failed to load events');
    
    eventsData = data.data || [];
    render();
  } catch (error) {
    console.error('Calendar load error:', error);
    showAlert(error.message, 'error');
  } finally {
    setLoading(false);
  }
}

function render() {
  if (currentMode === 'day') {
    renderDayView();
  } else {
    renderWeekView();
  }
}

function renderDayView() {
  const allDayContainer = document.getElementById('allDayEventsContainer');
  const allDayList = document.getElementById('allDayEventsList');
  const timedList = document.getElementById('timedEventsList');
  const emptyState = document.getElementById('emptyStateDay');
  
  allDayList.innerHTML = '';
  timedList.innerHTML = '';
  
  const allDayEvents = eventsData.filter(e => e.allDay);
  const timedEvents = eventsData.filter(e => !e.allDay);
  
  // Sort timed events
  timedEvents.sort((a, b) => new Date(a.start) - new Date(b.start));
  
  if (allDayEvents.length === 0 && timedEvents.length === 0) {
    emptyState.classList.remove('hidden');
    allDayContainer.classList.add('hidden');
  } else {
    emptyState.classList.add('hidden');
    
    if (allDayEvents.length > 0) {
      allDayContainer.classList.remove('hidden');
      allDayEvents.forEach(e => {
        allDayList.appendChild(createEventCard(e));
      });
    } else {
      allDayContainer.classList.add('hidden');
    }
    
    timedEvents.forEach(e => {
      timedList.appendChild(createEventCard(e));
    });
  }
}

function renderWeekView() {
  const grid = document.getElementById('weekGrid');
  grid.innerHTML = '';
  
  const { start } = getWeekRange(currentDate);
  const todayStr = getIstDateString(new Date());
  
  for (let i = 0; i < 7; i++) {
    const dayDate = new Date(start);
    dayDate.setDate(dayDate.getDate() + i);
    const dateStr = getIstDateString(dayDate);
    
    const col = document.createElement('div');
    col.className = 'week-day-col';
    if (dateStr === todayStr) col.classList.add('is-today');
    
    // Header
    const header = document.createElement('div');
    header.className = 'week-day-header';
    header.innerHTML = `
      <span class="week-day-name">${dayDate.toLocaleDateString(undefined, { weekday: 'short' })}</span>
      <span class="week-day-num">${dayDate.getDate()}</span>
    `;
    
    // Events
    const eventsCont = document.createElement('div');
    eventsCont.className = 'week-day-events';
    
    const dayEvents = eventsData.filter(e => {
      const eDate = new Date(e.start);
      return getIstDateString(eDate) === dateStr;
    });
    
    // sort all-day first, then by time
    dayEvents.sort((a, b) => {
      if (a.allDay && !b.allDay) return -1;
      if (!a.allDay && b.allDay) return 1;
      return new Date(a.start) - new Date(b.start);
    });
    
    dayEvents.forEach(e => {
      const mini = document.createElement('div');
      mini.className = `week-event-mini ${e.status === 'completed' ? 'event-completed' : ''}`;
      mini.style.borderLeftColor = getCategoryColor(e.colorKey);
      
      let timePrefix = '';
      if (!e.allDay) {
        timePrefix = new Date(e.start).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + ' ';
      }
      mini.textContent = timePrefix + e.title;
      mini.addEventListener('click', (ev) => {
        ev.stopPropagation();
        openEventModal(e);
      });
      eventsCont.appendChild(mini);
    });
    
    col.appendChild(header);
    col.appendChild(eventsCont);
    
    // click day column to navigate to that day in Day View
    col.addEventListener('click', () => {
      currentDate = dayDate;
      switchMode('day');
    });
    
    grid.appendChild(col);
  }
}

function createEventCard(event) {
  const card = document.createElement('div');
  const isCompleted = event.status === 'completed';
  
  card.className = `event-card ${isCompleted ? 'event-completed' : ''}`;
  card.setAttribute('data-color', event.colorKey);
  
  const timeCol = document.createElement('div');
  timeCol.className = `event-time-col ${event.allDay ? 'all-day' : ''}`;
  
  if (event.allDay) {
    timeCol.textContent = 'All Day';
  } else {
    const s = new Date(event.start);
    timeCol.innerHTML = `<div>${s.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>`;
    if (event.end) {
      const e = new Date(event.end);
      timeCol.innerHTML += `<div style="font-size: 0.75rem; color: var(--text-muted); margin-top: 4px;">to ${e.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>`;
    }
  }
  
  const detailCol = document.createElement('div');
  detailCol.className = 'event-details-col';
  
  const title = document.createElement('h4');
  title.className = 'event-title';
  title.textContent = event.title;
  
  detailCol.appendChild(title);
  
  if (event.description) {
    const desc = document.createElement('p');
    desc.className = 'event-desc';
    desc.textContent = event.description;
    detailCol.appendChild(desc);
  }
  
  const meta = document.createElement('div');
  meta.className = 'event-meta-row';
  
  const catChip = document.createElement('span');
  catChip.className = 'event-chip';
  catChip.textContent = event.category;
  
  const statChip = document.createElement('span');
  statChip.className = 'event-chip';
  statChip.textContent = event.status;
  if (isCompleted) {
    statChip.style.background = 'var(--color-success)';
    statChip.style.color = '#fff';
  }
  
  meta.appendChild(catChip);
  meta.appendChild(statChip);
  detailCol.appendChild(meta);
  
  card.appendChild(timeCol);
  card.appendChild(detailCol);
  
  card.addEventListener('click', () => openEventModal(event));
  
  return card;
}

function openEventModal(event) {
  document.getElementById('eventModalTitle').textContent = event.title;
  document.getElementById('eventModalCategory').textContent = event.category;
  document.getElementById('eventModalStatus').textContent = event.status;
  
  const timeEl = document.getElementById('eventModalTime');
  if (event.allDay) {
    timeEl.textContent = `Date: ${new Date(event.start).toLocaleDateString()}`;
  } else {
    const s = new Date(event.start);
    let str = `Time: ${s.toLocaleString()}`;
    if (event.end) {
      str += ` to ${new Date(event.end).toLocaleTimeString()}`;
    }
    timeEl.textContent = str;
  }
  
  document.getElementById('eventModalDesc').textContent = event.description || 'No description provided.';
  
  const btnSrc = document.getElementById('btnOpenSource');
  btnSrc.onclick = () => {
    // navigate based on module
    let path = '/';
    switch (event.sourceType) {
      case 'task':
      case 'habit': path = '/tasks-habits'; break;
      case 'goal': path = '/goals'; break;
      case 'learning': path = '/learning'; break;
      case 'coding': path = '/coding'; break;
      case 'fitness': path = '/fitness'; break;
      case 'reminder': 
        // trigger global reminder if supported
        closeEventModal();
        const rBtn = document.querySelector('[data-quick-action="reminder"]');
        if (rBtn) rBtn.click();
        return;
    }
    window.location.href = path;
  };
  
  document.getElementById('eventModal').classList.remove('hidden');
}

function closeEventModal() {
  document.getElementById('eventModal').classList.add('hidden');
}

function getCategoryColor(colorKey) {
  const map = {
    'tasks': '#3b82f6',
    'habits': '#10b981',
    'goals': '#f59e0b',
    'learning': '#8b5cf6',
    'coding': '#06b6d4',
    'fitness': '#ef4444',
    'reminders': '#ec4899'
  };
  return map[colorKey] || '#9ca3af';
}

function setLoading(isLoading) {
  document.getElementById('calendarLoading').classList.toggle('hidden', !isLoading);
  if (isLoading) {
    document.getElementById('dayViewContainer').classList.add('hidden');
    document.getElementById('weekViewContainer').classList.add('hidden');
  } else {
    document.getElementById('dayViewContainer').classList.toggle('hidden', currentMode !== 'day');
    document.getElementById('weekViewContainer').classList.toggle('hidden', currentMode !== 'week');
  }
}

function showAlert(message, type = 'info') {
  const alertEl = document.getElementById('calendarAlert');
  alertEl.querySelector('.alert-message').textContent = message;
  
  alertEl.className = 'alert';
  if (type === 'error') alertEl.classList.add('alert-error');
  else alertEl.classList.add('alert-info');
  
  alertEl.classList.remove('alert-hidden');
  
  setTimeout(() => {
    alertEl.classList.add('alert-hidden');
  }, 5000);
}

// initialize immediately for display
updateDateDisplay();

async function fetchUserSettings() {
  try {
    const res = await fetch(`${API_BASE_URL}/api/settings`, {
      headers: { 'Authorization': `Bearer ${authService.getToken()}` }
    });
    if (res.ok) {
      const data = await res.json();
      const settings = data.data;
      if (settings.calendar_default_view === 'week') {
        currentMode = 'week';
        document.getElementById('dayViewBtn').classList.remove('active');
        document.getElementById('weekViewBtn').classList.add('active');
      }
    }
  } catch (err) {
    console.error('Failed to fetch settings', err);
  }
}
