/**
 * EKAGRA - Reusable Frontend Navigation Component
 * Step 2: Persistent Left Sidebar Navigation + Slim Top Bar
 * 
 * Provides consistent, accessible, and responsive navigation across all
 * authenticated application pages.
 * 
 * Supports:
 * - Persistent left sidebar navigation (desktop)
 * - Collapsible to icon-only on narrow laptop viewports (768px - 1024px)
 * - Slim top bar with page title, date, and user account / sign-out controls
 * - Mobile drawer navigation (<768px) with accessible dialog and keyboard trap
 * - Clean routes (no .html extensions in URLs)
 * - Automatic active page detection based on window.location.pathname
 * - Unified logout handling via existing authService.logout()
 */

import { authService } from '../services/authService.js';
import { notificationService } from '../services/notificationService.js';
import { reminderService } from '../services/reminderService.js';
import { searchService } from '../services/searchService.js';

/**
 * Clean navigation items configuration (11 modules)
 */
export const NAV_ITEMS = [
  {
    path: '/',
    label: 'Dashboard',
    icon: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/></svg>`
  },
  {
    path: '/learning',
    label: 'Learning',
    icon: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>`
  },
  {
    path: '/coding',
    label: 'Coding',
    icon: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>`
  },
  {
    path: '/tasks-habits',
    label: 'Tasks & Habits',
    icon: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>`
  },
  {
    path: '/planner',
    label: 'Daily Planner',
    icon: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/><path d="m9 16 2 2 4-4"/></svg>`
  },
  {
    path: '/goals',
    label: 'Goals',
    icon: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/></svg>`
  },
  {
    path: '/fitness',
    label: 'Fitness',
    icon: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true"><path d="M6.5 6.5h11"/><path d="M6 3v7"/><path d="M18 3v7"/><path d="M4 6.5h2"/><path d="M18 6.5h2"/><path d="M4 17.5h2"/><path d="M18 17.5h2"/><path d="M6 14v7"/><path d="M18 14v7"/><path d="M6.5 17.5h11"/></svg>`
  },
  {
    path: '/nutrition',
    label: 'Nutrition',
    icon: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20.94c1.5 0 2.75 1.06 4 1.06 3 0 6-8 6-12.22A4.91 4.91 0 0 0 17 5c-2.22 0-4 1.44-5 2-1-.56-2.78-2-5-2a4.9 4.9 0 0 0-5 4.78C2 14 5 22 8 22c1.25 0 2.5-1.06 4-1.06Z"/><path d="M10 2c1 .5 2 2 2 5"/></svg>`
  },
  {
    path: '/weight-calories',
    label: 'Weight & Calories',
    icon: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z"/><path d="m2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z"/><path d="M7 21h10"/><path d="M12 3v18"/><path d="M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2"/></svg>`
  },
  {
    path: '/analytics',
    label: 'Analytics',
    icon: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>`
  },
  {
    path: '/insights',
    label: 'Insights',
    icon: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/></svg>`
  },
  {
    path: '/achievements',
    label: 'Achievements',
    icon: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/></svg>`
  },
  {
    id: 'nav-timeline',
    path: '/timeline',
    label: 'Timeline',
    icon: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6H5a2 2 0 0 0-2 2v3a2 2 0 0 0 2 2h13l4-3.5L18 6Z"/><path d="M12 13v8"/><path d="M12 3v3"/></svg>`
  },
  {
    path: '/history',
    label: 'History',
    icon: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/></svg>`
  },
  {
    path: '/data-quality',
    label: 'Data Quality',
    icon: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg>`
  },
  {
    path: '/calendar',
    label: 'Calendar',
    icon: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>`
  },
  {
    path: '/settings',
    label: 'Settings',
    icon: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`
  },
  {
    path: '/profile',
    label: 'Profile',
    icon: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`
  },
  {
    path: '/coach',
    label: 'AI Coach',
    icon: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true"><path d="M12 2a2 2 0 0 1 2 2c0 1.1-.9 2-2 2s-2-.9-2-2 .9-2 2-2zm7 4h-3.5L12 3 8.5 6H5a2 2 0 0 0-2 2v4h2v9h4v-7h2v7h4v-9h2V8a2 2 0 0 0-2-2z"/></svg>`
  }
];

/**
 * Normalize current URL pathname to canonical clean route.
 * Handles trailing slashes, .html suffixes, and /index or /dashboard aliases.
 * 
 * @param {string} [pathname]
 * @returns {string}
 */
export function normalizePath(pathname) {
  let path = (pathname || (typeof window !== 'undefined' ? window.location.pathname : '/')).toLowerCase();
  path = path.split('?')[0].split('#')[0];
  if (path.length > 1 && path.endsWith('/')) {
    path = path.slice(0, -1);
  }
  path = path.replace(/\.html$/, '');
  if (path === '/index' || path === '/dashboard' || path === '') {
    return '/';
  }
  return path;
}

/**
 * Format full user name into avatar initials (e.g. "Jane Doe" -> "JD")
 * 
 * @param {string} [name]
 * @returns {string}
 */
export function getInitials(name) {
  if (!name || typeof name !== 'string') return '--';
  const parts = name.trim().split(/\s+/);
  if (parts.length > 1) {
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }
  return parts[0].substring(0, 2).toUpperCase();
}

/**
 * Build HTML markup for the persistent left sidebar, slim top bar, and mobile drawer
 * 
 * @param {string} currentPath
 * @returns {string}
 */
export function buildNavbarMarkup(currentPath) {
  const normCurrent = normalizePath(currentPath);

  const currentItem = NAV_ITEMS.find((item) => item.path === normCurrent);
  let pageTitle = currentItem ? currentItem.label : 'Dashboard';
  if (normCurrent === '/backup' || normCurrent === '/backup-restore') {
    pageTitle = 'Backup & Restore';
  } else if (normCurrent === '/export') {
    pageTitle = 'Export Data';
  } else if (normCurrent === '/search') {
    pageTitle = 'Advanced Search & Views';
  } else if (normCurrent === '/reports' || normCurrent === '/progress-reports') {
    pageTitle = 'Progress Reports';
  }

  // Desktop sidebar navigation links
  const desktopLinksHtml = NAV_ITEMS.map((item) => {
    const isActive = normCurrent === item.path;
    const idAttr = item.id ? ` id="${item.id}"` : '';
    const activeClass = isActive ? ' active' : '';
    const currentAttr = isActive ? ' aria-current="page"' : '';
    return `
      <a href="${item.path}" class="nav-link-btn${activeClass}"${idAttr}${currentAttr} data-nav-route="${item.path}" title="${item.label}" data-tooltip="${item.label}">
        <span class="nav-link-icon" aria-hidden="true">${item.icon}</span>
        <span class="nav-link-text">${item.label}</span>
      </a>
    `;
  }).join('');

  // Mobile navigation drawer links
  const mobileLinksHtml = NAV_ITEMS.map((item) => {
    const isActive = normCurrent === item.path;
    const activeClass = isActive ? ' active' : '';
    const currentAttr = isActive ? ' aria-current="page"' : '';
    return `
      <a href="${item.path}" class="mobile-nav-link${activeClass}"${currentAttr} data-nav-route="${item.path}">
        <span class="nav-link-icon" aria-hidden="true">${item.icon}</span>
        <span class="nav-link-text">${item.label}</span>
      </a>
    `;
  }).join('');

  return `
    <!-- Persistent Left Sidebar Navigation -->
    <aside class="app-sidebar" id="appSidebar" aria-label="Main Navigation">
      <div class="sidebar-brand-wrapper">
        <a href="/" class="brand-link" aria-label="EKAGRA Dashboard" title="EKAGRA Dashboard">
          <img src="/assets/brand/ekagra-symbol.svg" alt="" class="brand-icon" width="26" height="26" aria-hidden="true">
          <span class="brand-title">EKAGRA</span>
        </a>
        <!-- Collapsible sidebar toggle button in sidebar header (ChatGPT-style) -->
        <button type="button" class="sidebar-toggle-btn" id="sidebarToggleBtn" aria-label="Collapse sidebar (Ctrl+B)" aria-expanded="true" aria-controls="appSidebar" title="Collapse sidebar (Ctrl+B)">
          <!-- Lucide panel-left-close -->
          <svg class="icon-panel-close" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <rect width="18" height="18" x="3" y="3" rx="2"/>
            <path d="M9 3v18"/>
            <path d="m16 15-3-3 3-3"/>
          </svg>
          <!-- Lucide panel-left-open -->
          <svg class="icon-panel-open" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <rect width="18" height="18" x="3" y="3" rx="2"/>
            <path d="M9 3v18"/>
            <path d="m14 9 3 3-3 3"/>
          </svg>
        </button>
      </div>

      <nav class="desktop-nav" aria-label="Sidebar Modules Navigation">
        <div class="desktop-nav-scroll">
          <div class="nav-section-label">Modules</div>
          ${desktopLinksHtml}
        </div>
      </nav>

      <div class="sidebar-footer">
        <div class="sidebar-user-pill" id="sidebarUserPill">
          <div class="user-avatar-badge" id="sidebarAvatarInitials">--</div>
          <div class="sidebar-user-info">
            <span class="sidebar-user-name" id="sidebarUserName">Student</span>
            <span class="sidebar-user-status">Online</span>
          </div>
        </div>
      </div>
    </aside>

    <!-- Slim Sticky Top Bar -->
    <div class="app-topbar" id="appTopbar">
      <div class="topbar-left">
        <!-- Mobile hamburger toggle button (visible on mobile < 900px) -->
        <button type="button" class="nav-toggle-btn" id="navToggleBtn" aria-label="Open navigation menu" aria-expanded="false" aria-controls="mobileNavMenu">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <line x1="3" y1="12" x2="21" y2="12"></line>
            <line x1="3" y1="6" x2="21" y2="6"></line>
            <line x1="3" y1="18" x2="21" y2="18"></line>
          </svg>
        </button>

        <!-- Compact mobile search trigger button -->
        <button type="button" class="mobile-search-trigger-btn" id="mobileSearchTriggerBtn" aria-label="Search EKAGRA">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <circle cx="11" cy="11" r="8"/>
            <line x1="21" y1="21" x2="16.65" y2="16.65"/>
          </svg>
        </button>

        <div class="topbar-page-meta">
          <h1 class="topbar-page-title" id="topbarPageTitle">${pageTitle}</h1>
        </div>
      </div>

      <div class="topbar-right">
        <!-- Global Search Trigger Bar (Desktop) -->
        <button type="button" class="global-search-btn" id="globalSearchBtn" aria-label="Search EKAGRA (Ctrl+K)" title="Quick Search (Ctrl+K)">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <circle cx="11" cy="11" r="8"/>
            <line x1="21" y1="21" x2="16.65" y2="16.65"/>
          </svg>
          <span class="search-placeholder-text">Search...</span>
          <kbd class="search-kbd-badge">Ctrl K</kbd>
        </button>

        <!-- Quick Actions Trigger & Dropdown -->
        <div class="topbar-quick-actions" id="topbarQuickActions">
          <button type="button" class="quick-actions-btn" id="quickActionsBtn" aria-label="Quick Actions Menu" aria-expanded="false" aria-controls="quickActionsMenu" title="Quick Actions">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>
            </svg>
            <span class="quick-actions-text">Actions</span>
            <svg class="chevron-icon" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <polyline points="6 9 12 15 18 9"/>
            </svg>
          </button>

          <!-- Quick Actions Dropdown Menu -->
          <div class="quick-actions-dropdown hidden" id="quickActionsMenu" role="menu" aria-label="Quick Actions Menu">
            <div class="quick-actions-header">Quick Actions</div>
            <div class="quick-actions-list">
              <button type="button" class="qa-item" data-action="add-task" role="menuitem">
                <span class="qa-icon">✅</span>
                <div class="qa-info">
                  <span class="qa-title">Add Task</span>
                  <span class="qa-desc">New task in Tasks & Habits</span>
                </div>
              </button>
              <button type="button" class="qa-item" data-action="add-habit" role="menuitem">
                <span class="qa-icon">🔄</span>
                <div class="qa-info">
                  <span class="qa-title">Add Habit</span>
                  <span class="qa-desc">Track a new daily or weekly habit</span>
                </div>
              </button>
              <button type="button" class="qa-item" data-action="create-goal" role="menuitem">
                <span class="qa-icon">🎯</span>
                <div class="qa-info">
                  <span class="qa-title">Create Goal</span>
                  <span class="qa-desc">Set academic or personal target</span>
                </div>
              </button>
              <button type="button" class="qa-item" data-action="start-learning" role="menuitem">
                <span class="qa-icon">⏱️</span>
                <div class="qa-info">
                  <span class="qa-title">Start Learning</span>
                  <span class="qa-desc">Launch a study timer session</span>
                </div>
              </button>
              <button type="button" class="qa-item" data-action="add-coding" role="menuitem">
                <span class="qa-icon">💻</span>
                <div class="qa-info">
                  <span class="qa-title">Add Coding Entry</span>
                  <span class="qa-desc">Log solved problems and time</span>
                </div>
              </button>
              <button type="button" class="qa-item" data-action="add-reminder" role="menuitem">
                <span class="qa-icon">⏰</span>
                <div class="qa-info">
                  <span class="qa-title">Add Reminder</span>
                  <span class="qa-desc">Schedule notification or alert</span>
                </div>
              </button>
              <button type="button" class="qa-item" data-action="log-weight" role="menuitem">
                <span class="qa-icon">⚖️</span>
                <div class="qa-info">
                  <span class="qa-title">Log Weight</span>
                  <span class="qa-desc">Record bodyweight & calorie intake</span>
                </div>
              </button>
              <button type="button" class="qa-item" data-action="log-nutrition" role="menuitem">
                <span class="qa-icon">🥗</span>
                <div class="qa-info">
                  <span class="qa-title">Log Nutrition</span>
                  <span class="qa-desc">Log meals & macronutrients</span>
                </div>
              </button>
              <button type="button" class="qa-item" data-action="open-calendar" role="menuitem">
                <span class="qa-icon">📅</span>
                <div class="qa-info">
                  <span class="qa-title">Open Calendar</span>
                  <span class="qa-desc">View daily & weekly plans</span>
                </div>
              </button>
            </div>
          </div>
        </div>

        <div class="topbar-date" id="topbarDateContainer">
          <span class="date-pill" id="dashboardTopDate">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="margin-right:4px;" aria-hidden="true">
              <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/>
              <line x1="16" y1="2" x2="16" y2="6"/>
              <line x1="8" y1="2" x2="8" y2="6"/>
              <line x1="3" y1="10" x2="21" y2="10"/>
            </svg>
            Today
          </span>
        </div>

        <!-- Notification Bell & Dropdown Panel -->
        <div class="topbar-notifications" id="topbarNotifications">
          <button type="button" class="notification-bell-btn" id="notificationBellBtn" aria-label="Notifications" aria-expanded="false" aria-controls="notificationPanel">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path>
              <path d="M13.73 21a2 2 0 0 1-3.46 0"></path>
            </svg>
            <span class="notification-badge hidden" id="notificationBadge">0</span>
          </button>

          <!-- Notification Dropdown Panel -->
          <div class="notification-panel hidden" id="notificationPanel" role="dialog" aria-label="Notifications" aria-hidden="true">
            <div class="notification-panel-header">
              <div class="notif-header-title">
                <h3>Notifications</h3>
                <span class="notif-count-pill" id="notifPanelCount">0</span>
              </div>
              <div class="notif-header-actions">
                <button type="button" class="btn-text-sm" id="markAllReadBtn" title="Mark all as read">Mark all read</button>
                <button type="button" class="btn-text-sm" id="openRemindersBtn" title="Manage Reminders">⏰ Reminders</button>
              </div>
            </div>

            <div class="notification-panel-body" id="notificationPanelList">
              <div class="notif-loading"><span class="btn-spinner" aria-hidden="true"></span> Loading...</div>
            </div>
          </div>
        </div>

        <div class="nav-user-actions">
          <div class="user-tag" id="navUserTag">
            <div class="user-avatar-badge" id="userAvatarInitials">--</div>
            <span id="userDisplayName">Student</span>
          </div>

          <button id="logoutBtn" class="btn btn-secondary btn-sm nav-logout-btn" aria-label="Sign out of account" data-nav-logout>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>
              <polyline points="16 17 21 12 16 7"/>
              <line x1="21" y1="12" x2="9" y2="12"/>
            </svg>
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    </div>

    <!-- Mobile Navigation Backdrop -->
    <div class="mobile-nav-backdrop" id="mobileNavBackdrop" aria-hidden="true"></div>

    <!-- Mobile Navigation Drawer Dialog -->
    <div class="mobile-nav" id="mobileNavMenu" role="dialog" aria-modal="true" aria-label="Navigation Menu" aria-hidden="true">
      <div class="mobile-nav-header">
        <a href="/" class="brand-link" aria-label="EKAGRA Dashboard" title="EKAGRA Dashboard">
          <img src="/assets/brand/ekagra-symbol.svg" alt="" class="brand-icon" width="28" height="28" aria-hidden="true">
          <span class="brand-title">EKAGRA</span>
        </a>
        <button type="button" class="mobile-nav-close-btn" id="mobileNavCloseBtn" aria-label="Close navigation menu">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <line x1="18" y1="6" x2="6" y2="18"/>
            <line x1="6" y1="6" x2="18" y2="18"/>
          </svg>
        </button>
      </div>

      <div class="mobile-nav-user">
        <div class="user-avatar-badge" id="mobileUserAvatarInitials">--</div>
        <div class="mobile-user-info">
          <span class="mobile-user-name" id="mobileUserDisplayName">Student</span>
          <span class="mobile-user-role">Student Account</span>
        </div>
      </div>

      <div class="mobile-nav-links" role="navigation" aria-label="Mobile Navigation Links">
        ${mobileLinksHtml}
      </div>

      <div class="mobile-nav-footer">
        <button type="button" id="mobileLogoutBtn" class="btn btn-secondary btn-sm mobile-logout-btn" aria-label="Sign out of account" data-nav-logout>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>
            <polyline points="16 17 21 12 16 7"/>
            <line x1="21" y1="12" x2="9" y2="12"/>
          </svg>
          <span>Sign Out</span>
        </button>
      </div>
    </div>

    <!-- Global Reminders Management Modal -->
    <div class="modal-overlay hidden" id="remindersModal" role="dialog" aria-modal="true" aria-labelledby="remindersModalTitle" aria-hidden="true">
      <div class="modal-window reminders-modal-window">
        <div class="modal-header">
          <div class="modal-title-group">
            <h2 id="remindersModalTitle" class="modal-title">Manage Reminders</h2>
            <p class="modal-subtitle">Scheduled notifications for learning, fitness, tasks, and habits.</p>
          </div>
          <button type="button" class="modal-close-btn" id="closeRemindersModalBtn" aria-label="Close Reminders Modal">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
          </button>
        </div>

        <div class="reminders-modal-body">
          <div class="reminder-form-card">
            <h4 id="reminderFormTitle">Set a New Reminder</h4>
            <form id="reminderForm" class="reminder-form">
              <input type="hidden" id="reminderEditId" value="" />
              <div class="form-group">
                <label for="reminderTitleInput">Title *</label>
                <input type="text" id="reminderTitleInput" class="form-input" placeholder="e.g. Study Java DSA, Evening Workout" required maxlength="150" />
              </div>
              <div class="form-group">
                <label for="reminderMessageInput">Message (optional)</label>
                <textarea id="reminderMessageInput" class="form-textarea" rows="2" placeholder="Reminder notes or details"></textarea>
              </div>
              <div class="form-row">
                <div class="form-group col-6">
                  <label for="reminderDateInput">Date (IST) *</label>
                  <input type="date" id="reminderDateInput" class="form-input" required />
                </div>
                <div class="form-group col-6">
                  <label for="reminderTimeInput">Time (IST) *</label>
                  <input type="time" id="reminderTimeInput" class="form-input" required value="09:00" />
                </div>
              </div>
              <div class="form-row">
                <div class="form-group col-6">
                  <label for="reminderRepeatSelect">Repeat</label>
                  <select id="reminderRepeatSelect" class="form-select">
                    <option value="none">Once (No repeat)</option>
                    <option value="daily">Daily</option>
                    <option value="weekly">Weekly</option>
                  </select>
                </div>
                <div class="form-group col-6">
                  <label for="reminderTypeSelect">Category</label>
                  <select id="reminderTypeSelect" class="form-select">
                    <option value="custom">General</option>
                    <option value="learning">Study / Learning</option>
                    <option value="fitness">Workout / Fitness</option>
                    <option value="task">Task</option>
                    <option value="habit">Habit</option>
                    <option value="goal">Goal</option>
                  </select>
                </div>
              </div>
              <div class="form-actions">
                <button type="submit" id="saveReminderBtn" class="btn btn-primary btn-sm">Save Reminder</button>
                <button type="button" id="cancelReminderEditBtn" class="btn btn-secondary btn-sm hidden">Cancel</button>
              </div>
            </form>
          </div>

          <div class="reminders-list-section">
            <h4>Your Active & Upcoming Reminders</h4>
            <div class="reminders-list" id="remindersListContainer">
              <div class="notif-loading"><span class="btn-spinner" aria-hidden="true"></span> Loading reminders...</div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Global Search Modal Dialog (Command Palette) -->
    <div class="modal-overlay hidden" id="globalSearchModal" role="dialog" aria-modal="true" aria-label="Global Search">
      <div class="modal-window global-search-dialog">
        <div class="global-search-header">
          <div class="search-input-box">
            <svg class="search-box-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <circle cx="11" cy="11" r="8"/>
              <line x1="21" y1="21" x2="16.65" y2="16.65"/>
            </svg>
            <input type="search" id="globalSearchInput" class="global-search-input" placeholder="Type to search tasks, habits, goals, learning, coding, reminders..." autocomplete="off" spellcheck="false" aria-label="Search EKAGRA">
            <button type="button" class="search-clear-btn hidden" id="searchClearBtn" aria-label="Clear query">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </button>
          </div>
          <button type="button" class="search-close-btn" id="closeSearchModalBtn" aria-label="Close search dialog">
            <kbd class="esc-kbd">ESC</kbd>
          </button>
        </div>

        <!-- Filter Category Pills -->
        <div class="search-filter-pills" id="searchFilterPills" role="tablist" aria-label="Filter results by category">
          <button type="button" class="search-pill active" data-type="all" role="tab" aria-selected="true">All</button>
          <button type="button" class="search-pill" data-type="tasks" role="tab" aria-selected="false">Tasks</button>
          <button type="button" class="search-pill" data-type="habits" role="tab" aria-selected="false">Habits</button>
          <button type="button" class="search-pill" data-type="goals" role="tab" aria-selected="false">Goals</button>
          <button type="button" class="search-pill" data-type="learning" role="tab" aria-selected="false">Learning</button>
          <button type="button" class="search-pill" data-type="coding" role="tab" aria-selected="false">Coding</button>
          <button type="button" class="search-pill" data-type="reminders" role="tab" aria-selected="false">Reminders</button>
          <button type="button" class="search-pill" data-type="notifications" role="tab" aria-selected="false">Notifications</button>
        </div>

        <!-- Search Results / States Container -->
        <div class="search-results-list" id="searchResultsList" role="region" aria-live="polite">
          <div class="search-state search-initial">
            <div class="search-initial-icon">🔍</div>
            <p class="search-initial-text">Search anything in EKAGRA</p>
            <span class="search-initial-sub">Type at least 2 characters to search across tasks, habits, goals, learning, coding, reminders, and notifications.</span>
          </div>
        </div>

        <div class="search-modal-footer">
          <div class="search-shortcut-hints">
            <span><kbd>↑</kbd><kbd>↓</kbd> Navigate</span>
            <span><kbd>↵</kbd> Select</span>
            <span><kbd>ESC</kbd> Close</span>
          </div>
          <div class="search-footer-actions">
            <a href="/search" class="open-advanced-search-link" id="openAdvancedSearchLink">Advanced Search & Saved Views &rarr;</a>
            <div class="search-results-count" id="searchResultsCount">0 results</div>
          </div>
        </div>
      </div>
    </div>
  `;
}

/**
 * Render and attach the navbar component into document header
 * 
 * @param {HTMLElement} [container] - Optional target container, defaults to header.app-header
 * @returns {HTMLElement|null}
 */
export function renderNavbar(container) {
  if (typeof document === 'undefined') return null;

  const currentPath = normalizePath(window.location.pathname);

  // Never render navbar on login or register pages
  if (currentPath === '/login' || currentPath === '/register') {
    return null;
  }

  let headerEl = container || document.querySelector('header.app-header') || document.getElementById('appHeader');
  if (!headerEl) {
    headerEl = document.createElement('header');
    headerEl.className = 'app-header';
    headerEl.id = 'appHeader';
    document.body.insertBefore(headerEl, document.body.firstChild);
  }

  headerEl.innerHTML = buildNavbarMarkup(currentPath);

  // Populate user data from authService cache if available
  populateUserData();

  // Attach interactive behaviors (mobile drawer, keyboard events, logout)
  initNavbarEvents(headerEl);

  return headerEl;
}

/**
 * Populate user avatar initials and full name into navbar elements
 */
export function populateUserData() {
  if (typeof document === 'undefined') return;

  try {
    const user = authService.getUser();
    if (!user) return;

    const name = user.full_name || user.email || 'Student';
    const initials = getInitials(name);

    const desktopInitials = document.getElementById('userAvatarInitials');
    const desktopName = document.getElementById('userDisplayName');
    const mobileInitials = document.getElementById('mobileUserAvatarInitials');
    const mobileName = document.getElementById('mobileUserDisplayName');
    const sidebarInitials = document.getElementById('sidebarAvatarInitials');
    const sidebarName = document.getElementById('sidebarUserName');

    if (desktopInitials) desktopInitials.textContent = initials;
    if (desktopName) desktopName.textContent = name;
    if (mobileInitials) mobileInitials.textContent = initials;
    if (mobileName) mobileName.textContent = name;
    if (sidebarInitials) sidebarInitials.textContent = initials;
    if (sidebarName) sidebarName.textContent = name;

    // Set today's date on topbar date pill if available
    const topDateEl = document.getElementById('dashboardTopDate');
    if (topDateEl && !topDateEl.dataset.initialized) {
      const now = new Date();
      const options = { weekday: 'short', month: 'short', day: 'numeric' };
      topDateEl.textContent = now.toLocaleDateString(undefined, options);
      topDateEl.dataset.initialized = 'true';
    }
  } catch (err) {
    console.warn('Navbar user data sync error:', err);
  }
}

/**
 * Attach interactive events to navbar elements
 * 
 * @param {HTMLElement} headerEl
 */
export function initNavbarEvents(headerEl) {
  const sidebarToggleBtn = headerEl.querySelector('#sidebarToggleBtn');
  const toggleBtn = headerEl.querySelector('#navToggleBtn') || sidebarToggleBtn;
  const closeBtn = headerEl.querySelector('#mobileNavCloseBtn');
  const mobileMenu = headerEl.querySelector('#mobileNavMenu');
  const backdrop = headerEl.querySelector('#mobileNavBackdrop');
  const logoutButtons = headerEl.querySelectorAll('[data-nav-logout]');

  if (!mobileMenu || !backdrop) return;

  // Topbar sidebar toggle button (handles mobile drawer when <900px, desktop rail when >=900px)
  if (sidebarToggleBtn && !sidebarToggleBtn._bound) {
    sidebarToggleBtn._bound = true;
    sidebarToggleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleSidebar(headerEl);
    });
  }

  // Backward-compatible click handler for test / legacy toggleBtn
  if (toggleBtn && toggleBtn !== sidebarToggleBtn && !toggleBtn._bound) {
    toggleBtn._bound = true;
    toggleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleMobileMenu(headerEl);
    });
  }

  // Close button click
  if (closeBtn && !closeBtn._bound) {
    closeBtn._bound = true;
    closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      closeMobileMenu(headerEl);
      const returnBtn = headerEl.querySelector('#sidebarToggleBtn') || headerEl.querySelector('#navToggleBtn');
      returnBtn?.focus?.();
    });
  }

  // Backdrop click closes menu
  if (!backdrop._bound) {
    backdrop._bound = true;
    backdrop.addEventListener('click', () => {
      closeMobileMenu(headerEl);
      const returnBtn = headerEl.querySelector('#sidebarToggleBtn') || headerEl.querySelector('#navToggleBtn');
      returnBtn?.focus?.();
    });
  }

  // Global keydown handler: Escape closes menu; Tab cycles inside drawer when open
  document.addEventListener('keydown', (e) => {
    const isOpen = mobileMenu.classList.contains('is-open');
    if (!isOpen) return;

    if (e.key === 'Escape') {
      e.preventDefault();
      closeMobileMenu(headerEl);
      const returnBtn = headerEl.querySelector('#sidebarToggleBtn') || headerEl.querySelector('#navToggleBtn');
      returnBtn?.focus?.();
      return;
    }

    if (e.key === 'Tab') {
      const focusables = mobileMenu.querySelectorAll(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      if (!focusables.length) return;

      const firstEl = focusables[0];
      const lastEl = focusables[focusables.length - 1];

      if (e.shiftKey) {
        if (document.activeElement === firstEl) {
          e.preventDefault();
          lastEl.focus();
        }
      } else {
        if (document.activeElement === lastEl) {
          e.preventDefault();
          firstEl.focus();
        }
      }
    }
  });

  // Clicking any mobile navigation link closes the drawer to prevent blocking view
  const mobileLinks = mobileMenu.querySelectorAll('.mobile-nav-link');
  mobileLinks.forEach((link) => {
    link.addEventListener('click', () => {
      closeMobileMenu(headerEl);
    });
  });

  // Connect logout functionality via unified authService
  logoutButtons.forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      authService.logout();
    });
  });

  // Listen for width transitionend on desktop sidebar to dispatch resize event
  const appSidebar = headerEl.querySelector('#appSidebar');
  if (appSidebar && !appSidebar._transitionBound) {
    appSidebar._transitionBound = true;
    appSidebar.addEventListener('transitionend', (e) => {
      if (e.propertyName === 'width') {
        window.dispatchEvent(new Event('resize'));
      }
    });
  }

  // ---------------------------------------------------------------------------
  // Notification Center, Global Search, and Quick Actions Handlers
  // ---------------------------------------------------------------------------
  initNotificationCenter(headerEl);
  initGlobalSearch(headerEl);
  initQuickActions(headerEl);

  // ---------------------------------------------------------------------------
  // Sidebar Collapse Toggle, Floating Tooltips & Keyboard Shortcuts
  // ---------------------------------------------------------------------------
  initSidebarTooltips();
  initSidebarKeyboardShortcut();
  setSidebarCollapsed(isSidebarCollapsed());
}

/**
 * Initialize Notification Center and Reminder Management logic
 * @param {HTMLElement} headerEl
 */
function initNotificationCenter(headerEl) {
  const bellBtn = headerEl.querySelector('#notificationBellBtn');
  const badge = headerEl.querySelector('#notificationBadge');
  const panel = headerEl.querySelector('#notificationPanel');
  const panelList = headerEl.querySelector('#notificationPanelList');
  const panelCount = headerEl.querySelector('#notifPanelCount');
  const markAllBtn = headerEl.querySelector('#markAllReadBtn');
  const openRemindersBtn = headerEl.querySelector('#openRemindersBtn');
  const remindersModal = headerEl.querySelector('#remindersModal');
  const closeRemindersBtn = headerEl.querySelector('#closeRemindersModalBtn');
  const reminderForm = headerEl.querySelector('#reminderForm');
  const reminderDateInput = headerEl.querySelector('#reminderDateInput');
  const remindersListContainer = headerEl.querySelector('#remindersListContainer');
  const cancelEditBtn = headerEl.querySelector('#cancelReminderEditBtn');
  const reminderFormTitle = headerEl.querySelector('#reminderFormTitle');
  const reminderEditId = headerEl.querySelector('#reminderEditId');

  if (!bellBtn || !panel) return;

  // Set default date in reminder form to today in IST
  if (reminderDateInput && !reminderDateInput.value) {
    const now = new Date();
    // Use local or IST date string YYYY-MM-DD
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    reminderDateInput.value = `${y}-${m}-${d}`;
  }

  /**
   * Update unread count badge
   */
  async function updateUnreadBadge() {
    try {
      if (!authService.isAuthenticated()) return;
      const count = await notificationService.getUnreadCount();
      if (badge) {
        if (count > 0) {
          badge.textContent = count > 99 ? '99+' : String(count);
          badge.classList.remove('hidden');
        } else {
          badge.classList.add('hidden');
          badge.textContent = '0';
        }
      }
      if (panelCount) {
        panelCount.textContent = String(count);
      }
    } catch {
      // Graceful offline/network failure
    }
  }

  /**
   * Render notifications list in panel
   */
  async function loadNotifications() {
    if (!panelList) return;
    panelList.innerHTML = '<div class="notif-loading"><span class="btn-spinner" aria-hidden="true"></span> Loading...</div>';

    try {
      const data = await notificationService.getNotifications({ limit: 30 });
      const items = data.notifications || [];

      if (panelCount) {
        panelCount.textContent = String(data.total_unread || 0);
      }

      if (items.length === 0) {
        panelList.innerHTML = `
          <div class="notif-empty">
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
              <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path>
              <path d="M13.73 21a2 2 0 0 1-3.46 0"></path>
            </svg>
            <span>No notifications yet</span>
          </div>
        `;
        return;
      }

      panelList.innerHTML = items.map((item) => {
        const timeDisplay = item.formatted_date && item.formatted_time
          ? `${item.formatted_date} ${item.formatted_time.slice(0, 5)}`
          : (item.created_at ? new Date(item.created_at).toLocaleDateString() : '');

        return `
          <div class="notif-item ${item.is_read ? 'read' : 'unread'}" data-notif-id="${item.id}">
            <div class="notif-icon-circle">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                <circle cx="12" cy="12" r="10"></circle>
                <polyline points="12 6 12 12 16 14"></polyline>
              </svg>
            </div>
            <div class="notif-content">
              <div class="notif-item-title">${escapeHtml(item.title)}</div>
              ${item.message ? `<div class="notif-item-msg">${escapeHtml(item.message)}</div>` : ''}
              <div class="notif-item-meta">
                <span>${timeDisplay}</span>
                <span>• ${escapeHtml(item.reference_type)}</span>
              </div>
            </div>
            <div class="notif-actions">
              ${!item.is_read ? `
                <button type="button" class="notif-action-btn mark-read-btn" data-notif-action="read" title="Mark as read" aria-label="Mark as read">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"></polyline></svg>
                </button>
              ` : ''}
              <button type="button" class="notif-action-btn delete-notif-btn" data-notif-action="delete" title="Dismiss notification" aria-label="Dismiss">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
              </button>
            </div>
          </div>
        `;
      }).join('');

      // Wire up item action buttons
      panelList.querySelectorAll('.notif-item').forEach((itemEl) => {
        const notifId = itemEl.getAttribute('data-notif-id');

        const readBtn = itemEl.querySelector('[data-notif-action="read"]');
        if (readBtn) {
          readBtn.addEventListener('click', async (e) => {
            e.stopPropagation();
            try {
              await notificationService.markAsRead(notifId);
              itemEl.classList.remove('unread');
              itemEl.classList.add('read');
              readBtn.remove();
              updateUnreadBadge();
            } catch (err) {
              console.warn('Failed to mark read:', err);
            }
          });
        }

        const deleteBtn = itemEl.querySelector('[data-notif-action="delete"]');
        if (deleteBtn) {
          deleteBtn.addEventListener('click', async (e) => {
            e.stopPropagation();
            try {
              await notificationService.deleteNotification(notifId);
              itemEl.remove();
              updateUnreadBadge();
              if (panelList.querySelectorAll('.notif-item').length === 0) {
                loadNotifications();
              }
            } catch (err) {
              console.warn('Failed to delete notification:', err);
            }
          });
        }
      });
    } catch {
      panelList.innerHTML = `
        <div class="notif-empty">
          <span>Failed to load notifications. Please check connection.</span>
        </div>
      `;
    }
  }

  // Bell button toggle
  bellBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const isHidden = panel.classList.contains('hidden');
    if (isHidden) {
      panel.classList.remove('hidden');
      bellBtn.setAttribute('aria-expanded', 'true');
      panel.setAttribute('aria-hidden', 'false');
      loadNotifications();
    } else {
      panel.classList.add('hidden');
      bellBtn.setAttribute('aria-expanded', 'false');
      panel.setAttribute('aria-hidden', 'true');
    }
  });

  // Close panel on outside click
  document.addEventListener('click', (e) => {
    if (!panel.classList.contains('hidden') && !headerEl.querySelector('#topbarNotifications').contains(e.target)) {
      panel.classList.add('hidden');
      bellBtn.setAttribute('aria-expanded', 'false');
      panel.setAttribute('aria-hidden', 'true');
    }
  });

  // Mark all read button
  if (markAllBtn) {
    markAllBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      try {
        await notificationService.markAllAsRead();
        panelList.querySelectorAll('.notif-item.unread').forEach((item) => {
          item.classList.remove('unread');
          item.classList.add('read');
          const readBtn = item.querySelector('[data-notif-action="read"]');
          if (readBtn) readBtn.remove();
        });
        updateUnreadBadge();
      } catch (err) {
        console.warn('Mark all read error:', err);
      }
    });
  }

  // ---------------------------------------------------------------------------
  // Reminders Modal Logic
  // ---------------------------------------------------------------------------
  async function loadReminders() {
    if (!remindersListContainer) return;
    remindersListContainer.innerHTML = '<div class="notif-loading"><span class="btn-spinner" aria-hidden="true"></span> Loading reminders...</div>';

    try {
      const reminders = await reminderService.getReminders();
      if (!reminders || reminders.length === 0) {
        remindersListContainer.innerHTML = '<div class="notif-empty"><span>No reminders configured yet. Add your first reminder above!</span></div>';
        return;
      }

      remindersListContainer.innerHTML = reminders.map((rem) => {
        const timeFormatted = rem.scheduled_ist_formatted || (rem.scheduled_at ? new Date(rem.scheduled_at).toLocaleString() : '');
        return `
          <div class="reminder-card ${rem.is_active ? 'active' : 'inactive'}" data-reminder-id="${rem.id}">
            <div class="reminder-card-left">
              <div class="reminder-card-title-row">
                <span class="reminder-card-title">${escapeHtml(rem.title)}</span>
                <span class="reminder-repeat-badge">${escapeHtml(rem.repeat_type)}</span>
                ${!rem.is_active ? '<span class="chip chip-muted" style="font-size:10px;padding:1px 5px;">Paused</span>' : ''}
              </div>
              <div class="reminder-card-meta">
                <span>⏰ Next: ${timeFormatted}</span>
                <span>• ${escapeHtml(rem.reminder_type)}</span>
              </div>
            </div>
            <div class="reminder-card-actions">
              <button type="button" class="btn btn-secondary btn-sm toggle-rem-btn" title="${rem.is_active ? 'Disable' : 'Enable'}">
                ${rem.is_active ? 'Disable' : 'Enable'}
              </button>
              <button type="button" class="btn btn-secondary btn-sm edit-rem-btn" title="Edit reminder">Edit</button>
              <button type="button" class="btn btn-secondary btn-sm delete-rem-btn" title="Delete reminder" style="color:var(--color-error,#EF4444);">✕</button>
            </div>
          </div>
        `;
      }).join('');

      // Wire up reminder buttons
      remindersListContainer.querySelectorAll('.reminder-card').forEach((card) => {
        const remId = card.getAttribute('data-reminder-id');
        const remData = reminders.find((r) => String(r.id) === String(remId));

        card.querySelector('.toggle-rem-btn')?.addEventListener('click', async () => {
          try {
            await reminderService.toggleReminder(remId);
            loadReminders();
          } catch (err) {
            alert('Failed to toggle reminder: ' + err.message);
          }
        });

        card.querySelector('.delete-rem-btn')?.addEventListener('click', async () => {
          if (!confirm('Are you sure you want to delete this reminder?')) return;
          try {
            await reminderService.deleteReminder(remId);
            loadReminders();
          } catch (err) {
            alert('Failed to delete reminder: ' + err.message);
          }
        });

        card.querySelector('.edit-rem-btn')?.addEventListener('click', () => {
          if (!remData) return;
          if (reminderEditId) reminderEditId.value = remData.id;
          headerEl.querySelector('#reminderTitleInput').value = remData.title;
          headerEl.querySelector('#reminderMessageInput').value = remData.message || '';
          if (remData.scheduled_ist_date) headerEl.querySelector('#reminderDateInput').value = remData.scheduled_ist_date;
          if (remData.scheduled_ist_time) headerEl.querySelector('#reminderTimeInput').value = remData.scheduled_ist_time.slice(0, 5);
          headerEl.querySelector('#reminderRepeatSelect').value = remData.repeat_type || 'none';
          headerEl.querySelector('#reminderTypeSelect').value = remData.reminder_type || 'custom';
          if (reminderFormTitle) reminderFormTitle.textContent = 'Edit Reminder';
          if (cancelEditBtn) cancelEditBtn.classList.remove('hidden');
          headerEl.querySelector('#saveReminderBtn').textContent = 'Update Reminder';
        });
      });
    } catch {
      remindersListContainer.innerHTML = '<div class="notif-empty"><span>Failed to load reminders.</span></div>';
    }
  }

  function resetReminderForm() {
    if (reminderEditId) reminderEditId.value = '';
    if (reminderForm) reminderForm.reset();
    if (reminderDateInput) {
      const now = new Date();
      const y = now.getFullYear();
      const m = String(now.getMonth() + 1).padStart(2, '0');
      const d = String(now.getDate()).padStart(2, '0');
      reminderDateInput.value = `${y}-${m}-${d}`;
    }
    if (reminderFormTitle) reminderFormTitle.textContent = 'Set a New Reminder';
    if (cancelEditBtn) cancelEditBtn.classList.add('hidden');
    const saveBtn = headerEl.querySelector('#saveReminderBtn');
    if (saveBtn) saveBtn.textContent = 'Save Reminder';
  }

  if (openRemindersBtn && remindersModal) {
    openRemindersBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      panel.classList.add('hidden');
      bellBtn.setAttribute('aria-expanded', 'false');
      remindersModal.classList.remove('hidden');
      remindersModal.setAttribute('aria-hidden', 'false');
      resetReminderForm();
      loadReminders();
    });
  }

  if (closeRemindersBtn && remindersModal) {
    closeRemindersBtn.addEventListener('click', () => {
      remindersModal.classList.add('hidden');
      remindersModal.setAttribute('aria-hidden', 'true');
    });
  }

  if (cancelEditBtn) {
    cancelEditBtn.addEventListener('click', () => {
      resetReminderForm();
    });
  }

  if (reminderForm) {
    reminderForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const title = headerEl.querySelector('#reminderTitleInput').value.trim();
      const message = headerEl.querySelector('#reminderMessageInput').value.trim();
      const date = headerEl.querySelector('#reminderDateInput').value;
      const time = headerEl.querySelector('#reminderTimeInput').value;
      const repeatType = headerEl.querySelector('#reminderRepeatSelect').value;
      const reminderType = headerEl.querySelector('#reminderTypeSelect').value;
      const editId = reminderEditId ? reminderEditId.value : null;

      try {
        const payload = {
          title,
          message,
          date,
          time,
          repeat_type: repeatType,
          reminder_type: reminderType
        };

        if (editId) {
          await reminderService.updateReminder(editId, payload);
        } else {
          await reminderService.createReminder(payload);
        }

        resetReminderForm();
        loadReminders();
      } catch (err) {
        alert('Failed to save reminder: ' + err.message);
      }
    });
  }

  // Initial badge update
  updateUnreadBadge();

  // Periodic polling for notifications (every 45s while active)
  const pollInterval = setInterval(() => {
    if (!authService.isAuthenticated()) {
      clearInterval(pollInterval);
      return;
    }
    updateUnreadBadge();
    if (!panel.classList.contains('hidden')) {
      loadNotifications();
    }
  }, 45000);
}

/**
 * Initialize Global Search (Command Palette) logic
 * @param {HTMLElement} headerEl
 */
function initGlobalSearch(headerEl) {
  const searchBtn = headerEl.querySelector('#globalSearchBtn');
  const mobileSearchBtn = headerEl.querySelector('#mobileSearchTriggerBtn');
  const modal = headerEl.querySelector('#globalSearchModal');
  const input = headerEl.querySelector('#globalSearchInput');
  const clearBtn = headerEl.querySelector('#searchClearBtn');
  const closeBtn = headerEl.querySelector('#closeSearchModalBtn');
  const pillsContainer = headerEl.querySelector('#searchFilterPills');
  const resultsContainer = headerEl.querySelector('#searchResultsList');
  const countEl = headerEl.querySelector('#searchResultsCount');
  const advancedLink = headerEl.querySelector('#openAdvancedSearchLink');

  if (!modal || !input || !resultsContainer) return;

  let currentType = 'all';
  let debounceTimer = null;
  let currentSeq = 0;
  let currentResults = [];
  let activeIndex = -1;

  function openSearch() {
    modal.classList.remove('hidden');
    modal.setAttribute('aria-hidden', 'false');
    if (searchBtn) searchBtn.setAttribute('aria-expanded', 'true');
    input.focus();
    input.select();
  }

  function closeSearch() {
    modal.classList.add('hidden');
    modal.setAttribute('aria-hidden', 'true');
    if (searchBtn) searchBtn.setAttribute('aria-expanded', 'false');
    activeIndex = -1;
    updateSelection();
  }

  function renderInitialState() {
    resultsContainer.innerHTML = `
      <div class="search-state search-initial">
        <div class="search-initial-icon">🔍</div>
        <p class="search-initial-text">Search anything in EKAGRA</p>
        <span class="search-initial-sub">Type at least 2 characters to search across tasks, habits, goals, learning, coding, reminders, and notifications.</span>
      </div>
    `;
    if (countEl) countEl.textContent = '0 results';
    currentResults = [];
    activeIndex = -1;
  }

  function renderLoadingState() {
    resultsContainer.innerHTML = `
      <div class="search-state search-loading">
        <span class="btn-spinner" aria-hidden="true"></span>
        <span>Searching across ${escapeHtml(currentType)}...</span>
      </div>
    `;
  }

  function renderEmptyState(query) {
    resultsContainer.innerHTML = `
      <div class="search-state search-empty">
        <div class="search-state-icon">🔍</div>
        <p>No results found for "${escapeHtml(query)}"</p>
        <span class="search-state-sub">Try searching with different keywords or choosing another category filter.</span>
      </div>
    `;
    if (countEl) countEl.textContent = '0 results';
    currentResults = [];
    activeIndex = -1;
  }

  function renderErrorState() {
    resultsContainer.innerHTML = `
      <div class="search-state search-error">
        <div class="search-state-icon">⚠️</div>
        <p>Unable to load search results</p>
        <span class="search-state-sub">Please verify your connection and try again.</span>
      </div>
    `;
    if (countEl) countEl.textContent = 'Error';
    currentResults = [];
    activeIndex = -1;
  }

  function renderResults(results, total) {
    currentResults = results;
    activeIndex = -1;
    if (countEl) {
      countEl.textContent = `${total} result${total === 1 ? '' : 's'}`;
    }

    resultsContainer.innerHTML = results
      .map(
        (item, idx) => `
        <a href="${item.url}" class="search-result-item" data-index="${idx}" role="option" aria-selected="false">
          <span class="search-result-badge badge-${item.type}">${escapeHtml(item.type)}</span>
          <div class="search-result-content">
            <div class="search-result-title">${escapeHtml(item.title)}</div>
            <div class="search-result-desc">${escapeHtml(item.description || '')}</div>
          </div>
          <span class="search-result-arrow" aria-hidden="true">→</span>
        </a>
      `
      )
      .join('');
  }

  function updateSelection() {
    const items = resultsContainer.querySelectorAll('.search-result-item');
    items.forEach((item, idx) => {
      if (idx === activeIndex) {
        item.classList.add('selected');
        item.setAttribute('aria-selected', 'true');
        item.scrollIntoView({ block: 'nearest' });
      } else {
        item.classList.remove('selected');
        item.setAttribute('aria-selected', 'false');
      }
    });
  }

  async function performSearch(query) {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      renderInitialState();
      return;
    }

    if (advancedLink) {
      advancedLink.href = `/search?q=${encodeURIComponent(trimmed)}&type=${encodeURIComponent(currentType)}`;
    }
    renderLoadingState();
    const seq = ++currentSeq;

    try {
      const data = await searchService.search(trimmed, currentType, 1, 20);
      if (seq !== currentSeq) return; // Stale request cancelled

      const results = data?.results || [];
      const total = data?.pagination?.total || results.length;

      if (results.length === 0) {
        renderEmptyState(trimmed);
      } else {
        renderResults(results, total);
      }
    } catch {
      if (seq === currentSeq) {
        renderErrorState();
      }
    }
  }

  if (searchBtn) searchBtn.addEventListener('click', openSearch);
  if (mobileSearchBtn) mobileSearchBtn.addEventListener('click', openSearch);
  if (closeBtn) closeBtn.addEventListener('click', closeSearch);

  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeSearch();
  });

  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      input.value = '';
      clearBtn.classList.add('hidden');
      renderInitialState();
      input.focus();
    });
  }

  input.addEventListener('input', () => {
    const val = input.value;
    if (val.length > 0) {
      clearBtn?.classList.remove('hidden');
    } else {
      clearBtn?.classList.add('hidden');
    }

    clearTimeout(debounceTimer);
    if (val.trim().length < 2) {
      renderInitialState();
      return;
    }

    debounceTimer = setTimeout(() => {
      performSearch(val);
    }, 300);
  });

  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (currentResults.length > 0) {
        activeIndex = (activeIndex + 1) % currentResults.length;
        updateSelection();
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (currentResults.length > 0) {
        activeIndex = (activeIndex - 1 + currentResults.length) % currentResults.length;
        updateSelection();
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (activeIndex >= 0 && currentResults[activeIndex]) {
        window.location.href = currentResults[activeIndex].url;
      } else if (currentResults.length > 0) {
        window.location.href = currentResults[0].url;
      }
    }
  });

  if (pillsContainer) {
    const pills = pillsContainer.querySelectorAll('.search-pill');
    pills.forEach((pill) => {
      pill.addEventListener('click', () => {
        pills.forEach((p) => {
          p.classList.remove('active');
          p.setAttribute('aria-selected', 'false');
        });
        pill.classList.add('active');
        pill.setAttribute('aria-selected', 'true');
        currentType = pill.getAttribute('data-type') || 'all';
        if (input.value.trim().length >= 2) {
          performSearch(input.value);
        }
      });
    });
  }

  // Global keyboard shortcuts (Ctrl+K and Escape)
  document.addEventListener('keydown', (e) => {
    const isCtrlK = (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k';
    if (isCtrlK) {
      const activeEl = document.activeElement;
      const isInput =
        activeEl &&
        (activeEl.tagName === 'INPUT' ||
          activeEl.tagName === 'TEXTAREA' ||
          activeEl.tagName === 'SELECT' ||
          activeEl.isContentEditable);

      if (isInput && activeEl !== input) {
        return; // Ignore Ctrl+K if user is currently typing in an input/textarea
      }

      e.preventDefault();
      if (modal.classList.contains('hidden')) {
        openSearch();
      } else {
        closeSearch();
      }
      return;
    }

    if (e.key === 'Escape') {
      if (!modal.classList.contains('hidden')) {
        closeSearch();
      }
    }
  });
}

/**
 * Initialize Quick Actions dropdown logic
 * @param {HTMLElement} headerEl
 */
function initQuickActions(headerEl) {
  const qaBtn = headerEl.querySelector('#quickActionsBtn');
  const qaMenu = headerEl.querySelector('#quickActionsMenu');
  const openRemindersBtn = headerEl.querySelector('#openRemindersBtn');

  if (!qaBtn || !qaMenu) return;

  function toggleMenu(show) {
    const shouldOpen = show !== undefined ? show : qaMenu.classList.contains('hidden');
    if (shouldOpen) {
      qaMenu.classList.remove('hidden');
      qaBtn.setAttribute('aria-expanded', 'true');
    } else {
      qaMenu.classList.add('hidden');
      qaBtn.setAttribute('aria-expanded', 'false');
    }
  }

  qaBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleMenu();
  });

  document.addEventListener('click', (e) => {
    if (!qaMenu.classList.contains('hidden') && !qaMenu.contains(e.target) && e.target !== qaBtn) {
      toggleMenu(false);
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !qaMenu.classList.contains('hidden')) {
      toggleMenu(false);
    }
  });

  const items = qaMenu.querySelectorAll('.qa-item');
  items.forEach((item) => {
    item.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleMenu(false);
      const action = item.getAttribute('data-action');

      switch (action) {
        case 'add-task':
          if (window.location.pathname.includes('/tasks-habits')) {
            const taskBtn = document.querySelector('#openCreateTaskBtn') || document.querySelector('#createTaskBtn');
            if (taskBtn) {
              taskBtn.click();
              return;
            }
          }
          window.location.href = '/tasks-habits';
          break;

        case 'add-habit':
          if (window.location.pathname.includes('/tasks-habits')) {
            const habitBtn = document.querySelector('#openCreateHabitBtn') || document.querySelector('#createHabitBtn');
            if (habitBtn) {
              habitBtn.click();
              return;
            }
          }
          window.location.href = '/tasks-habits';
          break;

        case 'create-goal':
          if (window.location.pathname.includes('/goals')) {
            const goalBtn = document.querySelector('#openCreateGoalBtn') || document.querySelector('#createGoalBtn');
            if (goalBtn) {
              goalBtn.click();
              return;
            }
          }
          window.location.href = '/goals';
          break;

        case 'start-learning':
          window.location.href = '/learning';
          break;

        case 'add-coding':
          window.location.href = '/coding';
          break;

        case 'add-reminder':
          if (openRemindersBtn) {
            openRemindersBtn.click();
          } else {
            window.location.href = '/dashboard';
          }
          break;

        case 'log-weight':
          window.location.href = '/weight-calories';
          break;

        case 'log-nutrition':
          window.location.href = '/nutrition';
          break;

        case 'open-calendar':
          window.location.href = '/calendar';
          break;
      }
    });
  });
}

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const SIDEBAR_STORAGE_KEY = 'ekagra_sidebar_collapsed';

function findNavElement(id, scopeEl) {
  if (scopeEl && typeof scopeEl.querySelector === 'function') {
    const el = scopeEl.querySelector('#' + id);
    if (el) return el;
  }
  if (typeof document !== 'undefined') {
    if (typeof document.getElementById === 'function') {
      const el = document.getElementById(id);
      if (el) return el;
    }
    if (typeof document.querySelector === 'function') {
      return document.querySelector('#' + id);
    }
  }
  return null;
}

/**
 * Open the mobile navigation drawer
 * @param {HTMLElement} [scopeEl]
 */
export function openMobileMenu(scopeEl) {
  const mobileMenu = findNavElement('mobileNavMenu', scopeEl);
  const backdrop = findNavElement('mobileNavBackdrop', scopeEl);
  const sidebarToggleBtn = findNavElement('sidebarToggleBtn', scopeEl);
  const toggleBtn = findNavElement('navToggleBtn', scopeEl);
  const closeBtn = findNavElement('mobileNavCloseBtn', scopeEl);
  if (!mobileMenu || !backdrop) return;

  if (sidebarToggleBtn) {
    sidebarToggleBtn.setAttribute('aria-expanded', 'true');
    sidebarToggleBtn.setAttribute('aria-label', 'Close navigation menu');
  }
  if (toggleBtn) {
    toggleBtn.setAttribute('aria-expanded', 'true');
  }
  mobileMenu.setAttribute('aria-hidden', 'false');
  mobileMenu.classList.add('is-open');
  backdrop.classList.add('is-open');
  backdrop.setAttribute('aria-hidden', 'false');
  if (typeof document !== 'undefined' && document.body?.classList) {
    document.body.classList.add('nav-open');
  }

  if (closeBtn) {
    setTimeout(() => {
      try { closeBtn.focus?.(); } catch (e) {}
    }, 50);
  }
}

/**
 * Close the mobile navigation drawer
 * @param {HTMLElement} [scopeEl]
 */
export function closeMobileMenu(scopeEl) {
  const mobileMenu = findNavElement('mobileNavMenu', scopeEl);
  const backdrop = findNavElement('mobileNavBackdrop', scopeEl);
  const sidebarToggleBtn = findNavElement('sidebarToggleBtn', scopeEl);
  const toggleBtn = findNavElement('navToggleBtn', scopeEl);
  if (!mobileMenu || !backdrop) return;

  if (sidebarToggleBtn) {
    sidebarToggleBtn.setAttribute('aria-expanded', 'false');
    sidebarToggleBtn.setAttribute('aria-label', 'Open navigation menu');
  }
  if (toggleBtn) {
    toggleBtn.setAttribute('aria-expanded', 'false');
  }
  mobileMenu.setAttribute('aria-hidden', 'true');
  mobileMenu.classList.remove('is-open');
  backdrop.classList.remove('is-open');
  backdrop.setAttribute('aria-hidden', 'true');
  if (typeof document !== 'undefined' && document.body?.classList) {
    document.body.classList.remove('nav-open');
  }
}

/**
 * Toggle the mobile navigation drawer
 * @param {HTMLElement} [scopeEl]
 * @returns {boolean} Whether the drawer is now open
 */
export function toggleMobileMenu(scopeEl) {
  const mobileMenu = findNavElement('mobileNavMenu', scopeEl);
  if (!mobileMenu) return false;
  const isExpanded = mobileMenu.classList.contains('is-open');
  if (isExpanded) {
    closeMobileMenu(scopeEl);
    return false;
  } else {
    openMobileMenu(scopeEl);
    return true;
  }
}

/**
 * Check if the desktop sidebar is currently collapsed
 * @returns {boolean}
 */
export function isSidebarCollapsed() {
  try {
    if (typeof window === 'undefined') return false;
    if (window.innerWidth < 900) return false;
    // Desktop persists user preference across navigation & refreshes
    const saved = localStorage.getItem(SIDEBAR_STORAGE_KEY);
    if (saved !== null) {
      return saved === 'true';
    }
    // Default to collapsed rail in cramped 900px-1100px range, expanded for >= 1100px
    return window.innerWidth < 1100;
  } catch (e) {
    return false;
  }
}

/**
 * Set the sidebar collapsed state
 * @param {boolean} collapsed
 */
export function setSidebarCollapsed(collapsed) {
  const isCollapsed = Boolean(collapsed);
  try {
    if (typeof window !== 'undefined' && window.innerWidth < 900) {
      document.documentElement?.classList?.remove('sidebar-collapsed');
      document.body?.classList?.remove('sidebar-collapsed', 'sidebar-expanded');
      return;
    }

    if (isCollapsed) {
      document.documentElement?.classList?.add('sidebar-collapsed');
      document.body?.classList?.add('sidebar-collapsed');
      document.body?.classList?.remove('sidebar-expanded');
    } else {
      document.documentElement?.classList?.remove('sidebar-collapsed');
      document.body?.classList?.remove('sidebar-collapsed');
      document.body?.classList?.add('sidebar-expanded');
    }

    try {
      localStorage.setItem(SIDEBAR_STORAGE_KEY, isCollapsed ? 'true' : 'false');
    } catch (e) {}

    const toggleBtn = findNavElement('sidebarToggleBtn');
    if (toggleBtn) {
      toggleBtn.setAttribute('aria-expanded', isCollapsed ? 'false' : 'true');
      const label = isCollapsed ? 'Expand sidebar (Ctrl+B)' : 'Collapse sidebar (Ctrl+B)';
      toggleBtn.setAttribute('aria-label', label);
      toggleBtn.setAttribute('title', label);
    }

    // Dispatch resize event so width-dependent components (charts, coach grid) readjust smoothly
    setTimeout(() => {
      window.dispatchEvent?.(new Event('resize'));
    }, 220);

    window.dispatchEvent?.(new CustomEvent('ekagra:sidebar-toggle', { detail: { collapsed: isCollapsed } }));
  } catch (e) {}
}

/**
 * Toggle the sidebar collapsed state
 * @param {HTMLElement} [scopeEl]
 * @returns {boolean} New collapsed state
 */
export function toggleSidebar(scopeEl) {
  try {
    if (typeof window !== 'undefined' && window.innerWidth < 900) {
      // Call mobile toggle directly - NEVER click sidebarToggleBtn from inside its own handler
      return toggleMobileMenu(scopeEl);
    }
    const currentlyCollapsed = isSidebarCollapsed();
    const next = !currentlyCollapsed;
    setSidebarCollapsed(next);
    return next;
  } catch (e) {
    return false;
  }
}

/**
 * Global floating tooltips for compact sidebar icon rail
 */
function initSidebarTooltips() {
  try {
    let tooltipEl = document.getElementById?.('sidebarFloatingTooltip');
    if (!tooltipEl && document.createElement && document.body?.appendChild) {
      tooltipEl = document.createElement('div');
      tooltipEl.id = 'sidebarFloatingTooltip';
      tooltipEl.className = 'sidebar-floating-tooltip';
      tooltipEl.setAttribute('role', 'tooltip');
      tooltipEl.setAttribute('aria-hidden', 'true');
      document.body.appendChild(tooltipEl);
    }

    function showTooltip(target) {
      try {
        const isCollapsed = Boolean(document.documentElement?.classList?.contains('sidebar-collapsed')) ||
          Boolean(document.body?.classList?.contains('sidebar-collapsed'));
        if (!isCollapsed || !tooltipEl) return;

        const text = (typeof target.getAttribute === 'function' && target.getAttribute('data-tooltip')) ||
          (typeof target.getAttribute === 'function' && target.getAttribute('title'));
        if (!text) return;

        tooltipEl.textContent = text;
        const rect = target.getBoundingClientRect();
        const tooltipTop = rect.top + rect.height / 2;
        const tooltipLeft = rect.right + 10;

        tooltipEl.style.top = `${Math.round(tooltipTop)}px`;
        tooltipEl.style.left = `${Math.round(tooltipLeft)}px`;
        tooltipEl.classList.add('show');
        tooltipEl.setAttribute('aria-hidden', 'false');
      } catch (e) {}
    }

    function hideTooltip() {
      try {
        if (tooltipEl) {
          tooltipEl.classList.remove('show');
          tooltipEl.setAttribute('aria-hidden', 'true');
        }
      } catch (e) {}
    }

    const sidebarEl = document.getElementById?.('appSidebar');
    if (!sidebarEl || typeof sidebarEl.querySelectorAll !== 'function') return;

    const targets = sidebarEl.querySelectorAll('.nav-link-btn');
    targets.forEach((el) => {
      el.addEventListener('mouseenter', () => showTooltip(el));
      el.addEventListener('mouseleave', hideTooltip);
      el.addEventListener('focusin', () => showTooltip(el));
      el.addEventListener('focusout', hideTooltip);
    });
  } catch (e) {}
}

/**
 * Register global keyboard shortcut Ctrl+B (or Cmd+B)
 */
function initSidebarKeyboardShortcut() {
  try {
    if (!document.addEventListener || document._ekagraSidebarShortcutBound) return;
    document._ekagraSidebarShortcutBound = true;

    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && (e.key === 'b' || e.key === 'B') && !e.shiftKey && !e.altKey) {
        const active = document.activeElement;
        const isInput = active && (
          active.tagName === 'INPUT' ||
          active.tagName === 'TEXTAREA' ||
          active.tagName === 'SELECT' ||
          active.isContentEditable ||
          (typeof active.getAttribute === 'function' && active.getAttribute('role') === 'textbox')
        );
        if (!isInput) {
          if (typeof e.preventDefault === 'function') e.preventDefault();
          toggleSidebar();
        }
      }
    });
  } catch (e) {}
}

/**
 * Initialize navbar automatically on script execution or DOMContentLoaded
 */
export function initNavbar() {
  if (typeof document === 'undefined') return;
  renderNavbar();
}

// Auto-run if executed in a browser environment
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => initNavbar());
  } else {
    initNavbar();
  }
}
