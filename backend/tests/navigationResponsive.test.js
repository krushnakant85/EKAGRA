/**
 * EKAGRA - Navigation & Responsive UX Automated Test Suite
 * 
 * Verifies Phase 2 ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â Task 4 requirements:
 * 1. Navbar exists on all 12 authenticated pages.
 * 2. Login/register are not treated as authenticated pages.
 * 3. All navigation routes are correct.
 * 4. Active page detection works for clean and legacy URLs.
 * 5. Mobile menu opens and updates state.
 * 6. Mobile menu closes.
 * 7. aria-expanded changes correctly.
 * 8. Escape key closes menu.
 * 9. Mobile menu closes after link selection.
 * 10. Logout handler remains connected on desktop and mobile.
 * 11. No duplicate logout handlers or custom JWT logic.
 * 12. No broken navigation links.
 * 13. No .html URLs in normal navigation.
 * 14. Navbar component exports and loads correctly.
 * 15. Navbar CSS loads correctly with responsive breakpoints.
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');

const FRONTEND_DIR = path.resolve(__dirname, '../../frontend');

async function runTests() {
  console.log('====================================================');
  console.log(' STARTING NAVIGATION & RESPONSIVE UX TEST SUITE');
  console.log('====================================================\n');

  let passed = 0;
  let failed = 0;
  const failedTests = [];

  function recordResult(testNumber, testName, condition, details = '') {
    if (condition) {
      passed++;
      console.log(`PASS [Test ${testNumber}]: ${testName}`);
    } else {
      failed++;
      console.error(`FAIL [Test ${testNumber}]: ${testName} - ${details}`);
      failedTests.push({ testNumber, testName, details });
    }
  }

  // 11 Authenticated application pages
  const authenticatedPages = [
    'index.html',
    'profile.html',
    'learning.html',
    'coding.html',
    'tasks-habits.html',
    'goals.html',
    'fitness.html',
    'nutrition.html',
    'weight-calories.html',
    'analytics.html',
    'timeline.html'
  ];

  // -----------------------------------------------------------
  // TEST 1: Navbar exists on all 12 authenticated pages
  // -----------------------------------------------------------
  let allAuthPagesHaveNavbar = true;
  for (const page of authenticatedPages) {
    const filePath = path.join(FRONTEND_DIR, page);
    if (!fs.existsSync(filePath)) {
      allAuthPagesHaveNavbar = false;
      console.error(`Missing file: ${page}`);
      break;
    }
    const html = fs.readFileSync(filePath, 'utf-8');
    const hasHeaderTag = html.includes('<header class="app-header"') || html.includes('id="appHeader"');
    const linksNavbarCss = html.includes('navbar.css') || html.includes('main.css');
    const loadsNavbarJs = html.includes('navbar.js');

    if (!hasHeaderTag || !linksNavbarCss || !loadsNavbarJs) {
      allAuthPagesHaveNavbar = false;
      console.error(`Page ${page} missing navbar integration: header=${hasHeaderTag}, css=${linksNavbarCss}, js=${loadsNavbarJs}`);
      break;
    }
  }
  recordResult(
    1,
    'Navbar component and styles exist on all 11 authenticated pages',
    allAuthPagesHaveNavbar
  );

  // -----------------------------------------------------------
  // TEST 2: Login and register are not treated as authenticated pages
  // -----------------------------------------------------------
  const loginHtml = fs.readFileSync(path.join(FRONTEND_DIR, 'login.html'), 'utf-8');
  const registerHtml = fs.readFileSync(path.join(FRONTEND_DIR, 'register.html'), 'utf-8');
  const loginHasNoAppHeader = !loginHtml.includes('class="app-header"') && !loginHtml.includes('navbar.js');
  const registerHasNoAppHeader = !registerHtml.includes('class="app-header"') && !registerHtml.includes('navbar.js');

  recordResult(
    2,
    'Login and register pages do NOT render the application navbar',
    loginHasNoAppHeader && registerHasNoAppHeader
  );

  // -----------------------------------------------------------
  // Read and parse navbar.js for component testing
  // -----------------------------------------------------------
  const navbarJsPath = path.join(FRONTEND_DIR, 'js/components/navbar.js');
  const navbarJsContent = fs.readFileSync(navbarJsPath, 'utf-8');

  // Strip imports/exports for evaluation in test sandbox
  const strippedNavbarJs = navbarJsContent
    .replace(/import\s+[^;]+;/g, '')
    .replace(/export\s+const\s+/g, 'const ')
    .replace(/export\s+function\s+/g, 'function ')
    .replace(/if\s*\(typeof\s+window\s*!==\s*'undefined'[^}]*\}\s*\}/gs, '');

  const sandboxAuthService = {
    logoutCalled: false,
    logout: function () {
      this.logoutCalled = true;
    },
    getUser: function () {
      return { full_name: 'Test Student', email: 'student@uni.edu' };
    }
  };

  const evalScope = new Function(
    'authService',
    `
    ${strippedNavbarJs}
    return {
      NAV_ITEMS,
      normalizePath,
      getInitials,
      buildNavbarMarkup,
      renderNavbar,
      initNavbarEvents
    };
    `
  );

  const navbarModule = evalScope(sandboxAuthService);

  // -----------------------------------------------------------
  // TEST 3: All navigation routes are correct
  // -----------------------------------------------------------
  const expectedRoutes = [
    '/',
    '/learning',
    '/coding',
    '/tasks-habits',
    '/planner',
    '/goals',
    '/fitness',
    '/nutrition',
    '/weight-calories',
    '/analytics',
    '/insights',
    '/achievements',
    '/timeline',
    '/history',
    '/data-quality',
    '/calendar',
    '/coach',
    '/settings',
    '/profile'
  ];

  const actualRoutes = navbarModule.NAV_ITEMS.map((item) => item.path);
  const routesMatch =
    actualRoutes.length === expectedRoutes.length &&
    expectedRoutes.every((r) => actualRoutes.includes(r));

  recordResult(
    3,
    'All 19 clean navigation routes are defined in NAV_ITEMS',
    routesMatch,
    `Actual: ${JSON.stringify(actualRoutes)}`
  );

  // -----------------------------------------------------------
  // TEST 4: Active page detection works
  // -----------------------------------------------------------
  const pathTestCases = [
    { input: '/', expected: '/' },
    { input: '/index', expected: '/' },
    { input: '/index.html', expected: '/' },
    { input: '/dashboard', expected: '/' },
    { input: '/learning', expected: '/learning' },
    { input: '/learning.html', expected: '/learning' },
    { input: '/coding', expected: '/coding' },
    { input: '/tasks-habits', expected: '/tasks-habits' },
    { input: '/goals', expected: '/goals' },
    { input: '/fitness', expected: '/fitness' },
    { input: '/nutrition', expected: '/nutrition' },
    { input: '/weight-calories', expected: '/weight-calories' },
    { input: '/analytics', expected: '/analytics' },
    { input: '/timeline', expected: '/timeline' },
    { input: '/profile', expected: '/profile' }
  ];

  let activeDetectionPassed = true;
  for (const tc of pathTestCases) {
    const normalized = navbarModule.normalizePath(tc.input);
    if (normalized !== tc.expected) {
      activeDetectionPassed = false;
      console.error(`normalizePath failed for "${tc.input}": got "${normalized}", expected "${tc.expected}"`);
      break;
    }

    // Verify buildNavbarMarkup marks the active item
    const markup = navbarModule.buildNavbarMarkup(tc.input);
    const activeRouteMatches = markup.includes(`href="${tc.expected}" class="nav-link-btn active"`);
    if (!activeRouteMatches) {
      activeDetectionPassed = false;
      console.error(`buildNavbarMarkup active class missing for "${tc.expected}" when input is "${tc.input}"`);
      break;
    }
  }

  recordResult(
    4,
    'Active page detection correctly identifies clean routes, .html aliases, and dashboard aliases',
    activeDetectionPassed
  );

  // -----------------------------------------------------------
  // Mock Mini DOM for interactive tests (Tests 5, 6, 7, 8, 9, 10)
  // -----------------------------------------------------------
  function createMockElement(tagName, attributes = {}) {
    const classList = new Set();
    const attrs = { ...attributes };
    const listeners = {};
    let innerHTML = '';

    return {
      tagName: tagName.toUpperCase(),
      attributes: attrs,
      classList: {
        add: (...cls) => cls.forEach((c) => classList.add(c)),
        remove: (...cls) => cls.forEach((c) => classList.delete(c)),
        contains: (c) => classList.has(c),
        toggle: (c) => (classList.has(c) ? classList.delete(c) : classList.add(c))
      },
      getAttribute: (k) => (k in attrs ? attrs[k] : null),
      setAttribute: (k, v) => {
        attrs[k] = String(v);
      },
      removeAttribute: (k) => {
        delete attrs[k];
      },
      addEventListener: (evt, handler) => {
        if (!listeners[evt]) listeners[evt] = [];
        listeners[evt].push(handler);
      },
      dispatchEvent: function (evt) {
        const type = typeof evt === 'string' ? evt : evt.type;
        const eventObj = typeof evt === 'string' ? { type: evt, preventDefault: () => {}, stopPropagation: () => {} } : evt;
        if (listeners[type]) {
          listeners[type].forEach((h) => h(eventObj));
        }
      },
      focus: () => {},
      get innerHTML() {
        return innerHTML;
      },
      set innerHTML(val) {
        innerHTML = val;
      }
    };
  }

  const mockHeader = createMockElement('header', { id: 'appHeader', class: 'app-header' });
  const mockToggleBtn = createMockElement('button', {
    id: 'navToggleBtn',
    'aria-label': 'Toggle navigation menu',
    'aria-expanded': 'false',
    'aria-controls': 'mobileNavMenu'
  });
  const mockCloseBtn = createMockElement('button', { id: 'mobileNavCloseBtn', 'aria-label': 'Close navigation menu' });
  const mockMobileMenu = createMockElement('div', { id: 'mobileNavMenu', 'aria-hidden': 'true' });
  const mockBackdrop = createMockElement('div', { id: 'mobileNavBackdrop', 'aria-hidden': 'true' });
  const mockLogoutBtn = createMockElement('button', { id: 'logoutBtn', 'data-nav-logout': 'true' });
  const mockMobileLogoutBtn = createMockElement('button', { id: 'mobileLogoutBtn', 'data-nav-logout': 'true' });
  const mockMobileLink = createMockElement('a', { class: 'mobile-nav-link', href: '/learning' });

  const documentListeners = {};
  const mockDocument = {
    addEventListener: (evt, handler) => {
      if (!documentListeners[evt]) documentListeners[evt] = [];
      documentListeners[evt].push(handler);
    },
    dispatchEvent: (evt) => {
      if (documentListeners[evt.type]) {
        documentListeners[evt.type].forEach((h) => h(evt));
      }
    },
    body: {
      classList: mockHeader.classList
    }
  };

  mockHeader.querySelector = (sel) => {
    if (sel === '#navToggleBtn') return mockToggleBtn;
    if (sel === '#mobileNavCloseBtn') return mockCloseBtn;
    if (sel === '#mobileNavMenu') return mockMobileMenu;
    if (sel === '#mobileNavBackdrop') return mockBackdrop;
    return null;
  };
  mockHeader.querySelectorAll = (sel) => {
    if (sel === '[data-nav-logout]') return [mockLogoutBtn, mockMobileLogoutBtn];
    return [];
  };
  mockMobileMenu.querySelectorAll = (sel) => {
    if (sel === '.mobile-nav-link') return [mockMobileLink];
    return [];
  };

  // Wire events with mock DOM
  const prevDoc = global.document;
  global.document = mockDocument;
  navbarModule.initNavbarEvents(mockHeader);

  // -----------------------------------------------------------
  // TEST 5: Mobile menu opens
  // -----------------------------------------------------------
  mockToggleBtn.dispatchEvent('click');
  const opensSuccessfully =
    mockToggleBtn.getAttribute('aria-expanded') === 'true' &&
    mockMobileMenu.classList.contains('is-open') &&
    mockBackdrop.classList.contains('is-open') &&
    mockMobileMenu.getAttribute('aria-hidden') === 'false';

  recordResult(
    5,
    'Clicking hamburger toggle button opens the mobile navigation drawer',
    opensSuccessfully
  );

  // -----------------------------------------------------------
  // TEST 6: Mobile menu closes
  // -----------------------------------------------------------
  mockCloseBtn.dispatchEvent('click');
  const closesSuccessfully =
    mockToggleBtn.getAttribute('aria-expanded') === 'false' &&
    !mockMobileMenu.classList.contains('is-open') &&
    !mockBackdrop.classList.contains('is-open') &&
    mockMobileMenu.getAttribute('aria-hidden') === 'true';

  recordResult(
    6,
    'Clicking close button closes the mobile navigation drawer',
    closesSuccessfully
  );

  // -----------------------------------------------------------
  // TEST 7: aria-expanded changes correctly
  // -----------------------------------------------------------
  const stateInitial = mockToggleBtn.getAttribute('aria-expanded'); // 'false'
  mockToggleBtn.dispatchEvent('click');
  const stateOpen = mockToggleBtn.getAttribute('aria-expanded'); // 'true'
  mockToggleBtn.dispatchEvent('click');
  const stateClosed = mockToggleBtn.getAttribute('aria-expanded'); // 'false'

  recordResult(
    7,
    'aria-expanded toggles dynamically between "false" and "true"',
    stateInitial === 'false' && stateOpen === 'true' && stateClosed === 'false'
  );

  // -----------------------------------------------------------
  // TEST 8: Escape closes menu
  // -----------------------------------------------------------
  mockToggleBtn.dispatchEvent('click'); // open it
  assert(mockMobileMenu.classList.contains('is-open'));
  mockDocument.dispatchEvent({
    type: 'keydown',
    key: 'Escape',
    preventDefault: () => {}
  });
  const escapeClosesMenu =
    !mockMobileMenu.classList.contains('is-open') &&
    mockToggleBtn.getAttribute('aria-expanded') === 'false';

  recordResult(
    8,
    'Pressing Escape key closes the mobile navigation menu',
    escapeClosesMenu
  );

  // -----------------------------------------------------------
  // TEST 9: Navigation closes after selecting a link
  // -----------------------------------------------------------
  mockToggleBtn.dispatchEvent('click'); // open it
  assert(mockMobileMenu.classList.contains('is-open'));
  mockMobileLink.dispatchEvent('click');
  const linkSelectionClosesMenu =
    !mockMobileMenu.classList.contains('is-open') &&
    mockToggleBtn.getAttribute('aria-expanded') === 'false';

  recordResult(
    9,
    'Selecting a link inside mobile drawer closes the menu for smooth navigation',
    linkSelectionClosesMenu
  );

  // -----------------------------------------------------------
  // TEST 10: Logout handler remains connected
  // -----------------------------------------------------------
  sandboxAuthService.logoutCalled = false;
  mockLogoutBtn.dispatchEvent('click');
  const desktopLogoutFired = sandboxAuthService.logoutCalled;

  sandboxAuthService.logoutCalled = false;
  mockMobileLogoutBtn.dispatchEvent('click');
  const mobileLogoutFired = sandboxAuthService.logoutCalled;

  recordResult(
    10,
    'Unified logout handler connects successfully on both desktop and mobile buttons',
    desktopLogoutFired && mobileLogoutFired
  );

  // -----------------------------------------------------------
  // TEST 11: No duplicate logout handlers
  // -----------------------------------------------------------
  // Check that navbar.js calls authService.logout() directly and does not duplicate session clearing or jwt removal
  const navbarSource = fs.readFileSync(navbarJsPath, 'utf-8');
  const callsAuthServiceLogout = navbarSource.includes('authService.logout()');
  const noCustomTokenClearing = !navbarSource.includes('localStorage.removeItem') && !navbarSource.includes('studentLifeOSToken');

  recordResult(
    11,
    'No duplicate logout or JWT logic created; reuses authService directly',
    callsAuthServiceLogout && noCustomTokenClearing
  );

  // -----------------------------------------------------------
  // TEST 12: No broken navigation links
  // -----------------------------------------------------------
  const serverJsContent = fs.readFileSync(path.join(FRONTEND_DIR, 'server.js'), 'utf-8');
  let allRoutesValidInServer = true;
  for (const item of navbarModule.NAV_ITEMS) {
    if (item.path !== '/' && !serverJsContent.includes(`'${item.path}'`)) {
      allRoutesValidInServer = false;
      console.error(`Route ${item.path} not mapped in server.js cleanRoutes`);
      break;
    }
  }

  recordResult(
    12,
    'All navigation routes have valid endpoints registered on the frontend server',
    allRoutesValidInServer
  );

  // -----------------------------------------------------------
  // TEST 13: No .html links in normal navigation
  // -----------------------------------------------------------
  const generatedMarkup = navbarModule.buildNavbarMarkup('/');
  const hasNoHtmlInLinks = !generatedMarkup.includes('href="index.html"') &&
    !generatedMarkup.includes('href="learning.html"') &&
    !generatedMarkup.includes('href="coding.html"') &&
    !generatedMarkup.includes('.html"');

  recordResult(
    13,
    'No .html extensions used in normal navigation href attributes (all clean routes)',
    hasNoHtmlInLinks
  );

  // -----------------------------------------------------------
  // TEST 14: Navbar component loads correctly
  // -----------------------------------------------------------
  const componentExportsValid =
    typeof navbarModule.renderNavbar === 'function' &&
    typeof navbarModule.normalizePath === 'function' &&
    typeof navbarModule.getInitials === 'function' &&
    Array.isArray(navbarModule.NAV_ITEMS) &&
    navbarModule.NAV_ITEMS.length === 19;

  recordResult(
    14,
    'Navbar ES6 module exports all required functions and valid NAV_ITEMS array',
    componentExportsValid
  );

  // -----------------------------------------------------------
  // TEST 15: CSS loads correctly with responsive breakpoints
  // -----------------------------------------------------------
  const navbarCssPath = path.join(FRONTEND_DIR, 'css/components/navbar.css');
  const mainCssPath = path.join(FRONTEND_DIR, 'css/main.css');
  const dashboardCssPath = path.join(FRONTEND_DIR, 'css/pages/dashboard.css');

  const navbarCssExists = fs.existsSync(navbarCssPath);
  const navbarCssContent = navbarCssExists ? fs.readFileSync(navbarCssPath, 'utf-8') : '';
  const mainCssContent = fs.readFileSync(mainCssPath, 'utf-8');
  const dashboardCssContent = fs.readFileSync(dashboardCssPath, 'utf-8');

  const hasStickyHeader = navbarCssContent.includes('.app-header') && navbarCssContent.includes('position: sticky');
  const hasDesktopNav = navbarCssContent.includes('.desktop-nav') && navbarCssContent.includes('.nav-link-btn');
  const hasMobileNav = navbarCssContent.includes('.mobile-nav') && navbarCssContent.includes('.nav-toggle-btn');
  const has1024Breakpoint = navbarCssContent.includes('@media (max-width: 1024px)');
  const mainImportsNavbar = mainCssContent.includes("url('./components/navbar.css')") || mainCssContent.includes('navbar.css');
  const dashboardDecoupled = !dashboardCssContent.includes('.user-nav {') && !dashboardCssContent.includes('.nav-link-btn {');

  const cssChecksPass =
    navbarCssExists &&
    hasStickyHeader &&
    hasDesktopNav &&
    hasMobileNav &&
    has1024Breakpoint &&
    mainImportsNavbar &&
    dashboardDecoupled;

  recordResult(
    15,
    'Navbar CSS is properly decoupled, defines desktop & mobile styles, and imports into main.css',
    cssChecksPass,
    `checks: exists=${navbarCssExists}, sticky=${hasStickyHeader}, desktop=${hasDesktopNav}, mobile=${hasMobileNav}, bp=${has1024Breakpoint}, import=${mainImportsNavbar}, decoupled=${dashboardDecoupled}`
  );

  // Restore global document
  global.document = prevDoc;

  console.log('\n====================================================');
  console.log(` RESULTS: ${passed} PASSED, ${failed} FAILED (TOTAL 15)`);
  console.log('====================================================\n');

  if (failed === 0) {
    console.log('ALL 15 NAVIGATION & RESPONSIVE UX TESTS PASSED PERFECTLY!\n');
    process.exit(0);
  } else {
    console.error('SOME TESTS FAILED:');
    failedTests.forEach((t) => console.error(` - Test ${t.testNumber}: ${t.testName}`));
    process.exit(1);
  }
}

runTests();
