/**
 * Student Life OS - Reusable Frontend Navigation Component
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
    icon: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true"><path d="M12 2a9 9 0 0 1 9 9c0 4.97-4.03 9-9 9a9 9 0 0 1-9-9c0-4.97 4.03-9 9-9z"/><path d="M12 6v6l4 2"/></svg>`
  },
  {
    path: '/weight-calories',
    label: 'Weight & Calories',
    icon: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 3"/><path d="M8 3h8"/></svg>`
  },
  {
    path: '/analytics',
    label: 'Analytics',
    icon: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>`
  },
  {
    id: 'nav-timeline',
    path: '/timeline',
    label: 'Timeline',
    icon: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>`
  },
  {
    path: '/profile',
    label: 'Profile',
    icon: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`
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

  // Determine current page title
  const currentItem = NAV_ITEMS.find((item) => item.path === normCurrent);
  const pageTitle = currentItem ? currentItem.label : 'Dashboard';

  // Desktop sidebar navigation links
  const desktopLinksHtml = NAV_ITEMS.map((item) => {
    const isActive = normCurrent === item.path;
    const idAttr = item.id ? ` id="${item.id}"` : '';
    const activeClass = isActive ? ' active' : '';
    const currentAttr = isActive ? ' aria-current="page"' : '';
    return `
      <a href="${item.path}" class="nav-link-btn${activeClass}"${idAttr}${currentAttr} data-nav-route="${item.path}" title="${item.label}">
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
        <a href="/" class="brand-link" aria-label="Student Life OS Dashboard">
          <div class="brand-icon" aria-hidden="true">OS</div>
          <span class="brand-title">Student Life OS</span>
        </a>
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
        <!-- Mobile hamburger toggle button -->
        <button type="button" class="nav-toggle-btn" id="navToggleBtn" aria-label="Toggle navigation menu" aria-expanded="false" aria-controls="mobileNavMenu">
          <div class="nav-toggle-icon" aria-hidden="true">
            <span class="nav-toggle-bar"></span>
            <span class="nav-toggle-bar"></span>
            <span class="nav-toggle-bar"></span>
          </div>
        </button>

        <div class="topbar-page-meta">
          <h1 class="topbar-page-title" id="topbarPageTitle">${pageTitle}</h1>
        </div>
      </div>

      <div class="topbar-right">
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
        <a href="/" class="brand-link" aria-label="Student Life OS Dashboard">
          <div class="brand-icon" aria-hidden="true">OS</div>
          <span class="brand-title">Student Life OS</span>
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
  const toggleBtn = headerEl.querySelector('#navToggleBtn');
  const closeBtn = headerEl.querySelector('#mobileNavCloseBtn');
  const mobileMenu = headerEl.querySelector('#mobileNavMenu');
  const backdrop = headerEl.querySelector('#mobileNavBackdrop');
  const logoutButtons = headerEl.querySelectorAll('[data-nav-logout]');

  if (!toggleBtn || !mobileMenu || !backdrop) return;

  /**
   * Open the mobile navigation drawer
   */
  function openMobileMenu() {
    toggleBtn.setAttribute('aria-expanded', 'true');
    mobileMenu.setAttribute('aria-hidden', 'false');
    mobileMenu.classList.add('is-open');
    backdrop.classList.add('is-open');
    document.body.classList.add('nav-open');

    // Focus close button or first link inside drawer
    if (closeBtn) {
      setTimeout(() => closeBtn.focus(), 50);
    }
  }

  /**
   * Close the mobile navigation drawer
   */
  function closeMobileMenu() {
    toggleBtn.setAttribute('aria-expanded', 'false');
    mobileMenu.setAttribute('aria-hidden', 'true');
    mobileMenu.classList.remove('is-open');
    backdrop.classList.remove('is-open');
    document.body.classList.remove('nav-open');
  }

  /**
   * Toggle mobile navigation open/closed
   */
  function toggleMobileMenu() {
    const isExpanded = toggleBtn.getAttribute('aria-expanded') === 'true';
    if (isExpanded) {
      closeMobileMenu();
    } else {
      openMobileMenu();
    }
  }

  // Toggle button click
  toggleBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleMobileMenu();
  });

  // Close button click
  if (closeBtn) {
    closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      closeMobileMenu();
      toggleBtn.focus();
    });
  }

  // Backdrop click closes menu
  backdrop.addEventListener('click', () => {
    closeMobileMenu();
    toggleBtn.focus();
  });

  // Global keydown handler: Escape closes menu; Tab cycles inside drawer when open
  document.addEventListener('keydown', (e) => {
    const isOpen = mobileMenu.classList.contains('is-open');
    if (!isOpen) return;

    if (e.key === 'Escape') {
      e.preventDefault();
      closeMobileMenu();
      toggleBtn.focus();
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
      closeMobileMenu();
    });
  });

  // Connect logout functionality via unified authService
  logoutButtons.forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      authService.logout();
    });
  });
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
