/**
 * =============================================================================
 * EKAGRA - Real DOM Sidebar & Responsive Navigation Test Suite (JSDOM)
 * =============================================================================
 * Real DOM tests verifying:
 * 1. Mobile (390px):
 *    - Clicking #sidebarToggleBtn adds is-open to #mobileNavMenu and nav-open to body, sets aria-expanded=true
 *    - Second click closes it (removes is-open, removes nav-open, aria-expanded=false)
 *    - Escape key closes it
 *    - Backdrop click closes it
 *    - Nav link click closes it
 * 2. Desktop (1280px):
 *    - Toggle adds/removes html.sidebar-collapsed
 *    - Persists state in localStorage
 *    - Survives reload via pre-paint inline script
 * 3. Event handler safety:
 *    - Click handler does NOT run twice per click (no recursion / duplicate invocation)
 * 4. Mid-range (900px-1100px):
 *    - Defaults to collapsed rail when uncached, retains toggleability
 * =============================================================================
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { JSDOM } = require('jsdom');

const FRONTEND_DIR = path.resolve(__dirname, '../../frontend');
const navbarJsRaw = fs.readFileSync(path.join(FRONTEND_DIR, 'js/components/navbar.js'), 'utf-8');

// Strip ES module import/export for sandbox execution inside JSDOM window
const executableNavbarCode = navbarJsRaw
  .replace(/import\s+[^;]+;/g, '')
  .replace(/export\s+const\s+/g, 'window.')
  .replace(/export\s+function\s+([a-zA-Z0-9_$]+)/g, 'window.$1 = function $1')
  .replace(/export\s+default\s+/g, 'window.defaultExport = ');

function createRealDomEnvironment(width = 1280, initialStorage = {}) {
  const indexHtml = fs.readFileSync(path.join(FRONTEND_DIR, 'index.html'), 'utf-8');
  const dom = new JSDOM(indexHtml, {
    url: 'http://localhost:3000/dashboard',
    runScripts: 'dangerously',
    resources: 'usable'
  });

  const { window } = dom;
  const { document } = window;

  // Set viewport width
  Object.defineProperty(window, 'innerWidth', {
    writable: true,
    configurable: true,
    value: width
  });

  // Polyfill matchMedia
  window.matchMedia = window.matchMedia || function (query) {
    return {
      matches: false,
      media: query,
      onchange: null,
      addListener: function () {},
      removeListener: function () {},
      addEventListener: function () {},
      removeEventListener: function () {},
      dispatchEvent: function () { return true; }
    };
  };

  // Seed localStorage
  for (const [k, v] of Object.entries(initialStorage)) {
    window.localStorage.setItem(k, v);
  }

  // Provide mock authService for navbar rendering
  window.authService = {
    getUser: () => ({ full_name: 'Test Student', email: 'student@ekagra.app', role: 'student' }),
    isAuthenticated: () => true,
    logout: () => {}
  };

  // Execute navbar script inside JSDOM environment
  window.eval(executableNavbarCode);

  // Mount header if container exists
  const headerContainer = document.querySelector('header.app-header') || document.querySelector('#appHeader') || document.querySelector('#navbarMount');
  if (headerContainer && window.buildNavbarMarkup) {
    headerContainer.innerHTML = window.buildNavbarMarkup('/dashboard');
    window.initNavbarEvents(headerContainer);
  }

  return { dom, window, document };
}

async function runTests() {
  console.log('====================================================');
  console.log(' STARTING REAL-DOM SIDEBAR & RESPONSIVE UX TESTS');
  console.log('====================================================\n');

  let passed = 0;
  let failed = 0;

  function test(name, fn) {
    try {
      fn();
      passed++;
      console.log(`PASS: ${name}`);
    } catch (err) {
      failed++;
      console.error(`FAIL: ${name}`);
      console.error('  ', err.message);
    }
  }

  // ---------------------------------------------------------------------------
  // 1. MOBILE TESTS (Width 390px, using visible topbar hamburger #navToggleBtn)
  // ---------------------------------------------------------------------------
  test('[Mobile 390px] Clicking visible topbar #navToggleBtn adds is-open to #mobileNavMenu and nav-open to body, sets aria-expanded=true', () => {
    const { document } = createRealDomEnvironment(390);
    const toggleBtn = document.getElementById('navToggleBtn');
    const mobileMenu = document.getElementById('mobileNavMenu');
    assert(toggleBtn, 'navToggleBtn (visible mobile hamburger) must exist in DOM');
    assert(mobileMenu, 'mobileNavMenu must exist in DOM');

    assert.strictEqual(mobileMenu.classList.contains('is-open'), false, 'Menu initially closed');
    assert.strictEqual(document.body.classList.contains('nav-open'), false, 'Body initially not locked');

    toggleBtn.click();

    assert.strictEqual(mobileMenu.classList.contains('is-open'), true, 'Menu has is-open');
    assert.strictEqual(document.body.classList.contains('nav-open'), true, 'Body has nav-open');
    assert.strictEqual(toggleBtn.getAttribute('aria-expanded'), 'true', 'aria-expanded is true');
  });

  test('[Mobile 390px] #navToggleBtn click handler does NOT run twice per click (no recursion / duplicate execution)', () => {
    const { window, document } = createRealDomEnvironment(390);
    const toggleBtn = document.getElementById('navToggleBtn');
    let clickCount = 0;
    toggleBtn.addEventListener('click', () => {
      clickCount++;
    });

    toggleBtn.click();
    assert.strictEqual(clickCount, 1, `Click listener should run exactly 1 time, ran ${clickCount} times`);
  });

  test('[Mobile 390px] Second click on visible topbar #navToggleBtn closes the mobile drawer', () => {
    const { document } = createRealDomEnvironment(390);
    const toggleBtn = document.getElementById('navToggleBtn');
    const mobileMenu = document.getElementById('mobileNavMenu');

    // First click: open
    toggleBtn.click();
    assert.strictEqual(mobileMenu.classList.contains('is-open'), true, 'Drawer opened on first click');

    // Second click: close
    toggleBtn.click();
    assert.strictEqual(mobileMenu.classList.contains('is-open'), false, 'Drawer closed on second click');
    assert.strictEqual(document.body.classList.contains('nav-open'), false, 'Body scroll lock removed');
    assert.strictEqual(toggleBtn.getAttribute('aria-expanded'), 'false', 'aria-expanded set back to false');
  });

  test('[Mobile 390px] Pressing Escape key closes the mobile drawer', () => {
    const { window, document } = createRealDomEnvironment(390);
    const toggleBtn = document.getElementById('navToggleBtn');
    const mobileMenu = document.getElementById('mobileNavMenu');

    toggleBtn.click();
    assert.strictEqual(mobileMenu.classList.contains('is-open'), true);

    const escEvent = new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true });
    document.dispatchEvent(escEvent);

    assert.strictEqual(mobileMenu.classList.contains('is-open'), false, 'Drawer closed on Escape');
    assert.strictEqual(document.body.classList.contains('nav-open'), false, 'Body unlocked on Escape');
    assert.strictEqual(toggleBtn.getAttribute('aria-expanded'), 'false', 'aria-expanded reset');
  });

  test('[Mobile 390px] Clicking #mobileNavBackdrop closes the mobile drawer', () => {
    const { document } = createRealDomEnvironment(390);
    const toggleBtn = document.getElementById('navToggleBtn');
    const backdrop = document.getElementById('mobileNavBackdrop');
    const mobileMenu = document.getElementById('mobileNavMenu');

    toggleBtn.click();
    assert.strictEqual(mobileMenu.classList.contains('is-open'), true);

    backdrop.click();

    assert.strictEqual(mobileMenu.classList.contains('is-open'), false, 'Drawer closed on backdrop click');
    assert.strictEqual(document.body.classList.contains('nav-open'), false, 'Body unlocked on backdrop click');
    assert.strictEqual(toggleBtn.getAttribute('aria-expanded'), 'false', 'aria-expanded reset');
  });

  test('[Mobile 390px] Clicking a navigation link in the drawer closes the drawer', () => {
    const { document } = createRealDomEnvironment(390);
    const toggleBtn = document.getElementById('navToggleBtn');
    const mobileMenu = document.getElementById('mobileNavMenu');
    const navLink = mobileMenu.querySelector('.mobile-nav-link');
    assert(navLink, 'At least one mobile nav link must exist');

    navLink.addEventListener('click', (e) => e.preventDefault(), { capture: true });
    toggleBtn.click();
    assert.strictEqual(mobileMenu.classList.contains('is-open'), true);

    navLink.click();

    assert.strictEqual(mobileMenu.classList.contains('is-open'), false, 'Drawer closed after tapping nav link');
    assert.strictEqual(document.body.classList.contains('nav-open'), false, 'Body unlocked after tapping nav link');
    assert.strictEqual(toggleBtn.getAttribute('aria-expanded'), 'false', 'aria-expanded reset');
  });

  // ---------------------------------------------------------------------------
  // 2. DESKTOP TESTS (Width 1280px)
  // ---------------------------------------------------------------------------
  test('[Desktop 1280px] Clicking #sidebarToggleBtn toggles html.sidebar-collapsed and persists in localStorage', () => {
    const { window, document } = createRealDomEnvironment(1280);
    const toggleBtn = document.getElementById('sidebarToggleBtn');
    assert(toggleBtn, 'sidebarToggleBtn must exist in DOM');

    // Default at 1280px: expanded
    assert.strictEqual(document.documentElement.classList.contains('sidebar-collapsed'), false, 'Initially expanded');
    assert.strictEqual(toggleBtn.getAttribute('aria-expanded'), 'true', 'aria-expanded is true when expanded');

    // Click 1: collapse
    toggleBtn.click();
    assert.strictEqual(document.documentElement.classList.contains('sidebar-collapsed'), true, 'html gains sidebar-collapsed');
    assert.strictEqual(document.body.classList.contains('sidebar-collapsed'), true, 'body gains sidebar-collapsed');
    assert.strictEqual(window.localStorage.getItem('ekagra_sidebar_collapsed'), 'true', 'localStorage updated to true');
    assert.strictEqual(toggleBtn.getAttribute('aria-expanded'), 'false', 'aria-expanded is false when collapsed');

    // Click 2: expand
    toggleBtn.click();
    assert.strictEqual(document.documentElement.classList.contains('sidebar-collapsed'), false, 'html loses sidebar-collapsed');
    assert.strictEqual(document.body.classList.contains('sidebar-collapsed'), false, 'body loses sidebar-collapsed');
    assert.strictEqual(window.localStorage.getItem('ekagra_sidebar_collapsed'), 'false', 'localStorage updated to false');
    assert.strictEqual(toggleBtn.getAttribute('aria-expanded'), 'true', 'aria-expanded is true when expanded');
  });

  test('[Desktop 1280px] Desktop click handler does NOT run twice per click', () => {
    const { document } = createRealDomEnvironment(1280);
    const toggleBtn = document.getElementById('sidebarToggleBtn');
    let clicks = 0;
    toggleBtn.addEventListener('click', () => { clicks++; });

    toggleBtn.click();
    assert.strictEqual(clicks, 1, `Desktop click listener should run exactly 1 time, ran ${clicks}`);
  });

  test('[Desktop 1280px] Collapsed state survives page reload via pre-paint inline script', () => {
    // Simulate user having previously collapsed the sidebar in localStorage
    const { document, window } = createRealDomEnvironment(1280, {
      ekagra_sidebar_collapsed: 'true'
    });

    // Verify pre-paint behavior: html already has sidebar-collapsed
    assert.strictEqual(
      document.documentElement.classList.contains('sidebar-collapsed'),
      true,
      'html must have sidebar-collapsed restored from localStorage on reload'
    );

    const toggleBtn = document.getElementById('sidebarToggleBtn');
    assert.strictEqual(toggleBtn.getAttribute('aria-expanded'), 'false', 'Toggle button reflects collapsed state');
  });

  // ---------------------------------------------------------------------------
  // 3. MID-RANGE TESTS (Width 900px to 1100px)
  // ---------------------------------------------------------------------------
  test('[Mid-Range 1024px] Defaults to collapsed rail when localStorage is unset, and remains toggleable', () => {
    // 1024px without prior localStorage setting
    const { document, window } = createRealDomEnvironment(1024);
    assert.strictEqual(
      document.documentElement.classList.contains('sidebar-collapsed'),
      true,
      'At 1024px uncached, sidebar defaults to collapsed icon rail'
    );

    const toggleBtn = document.getElementById('sidebarToggleBtn');
    // Toggle to expanded
    toggleBtn.click();
    assert.strictEqual(document.documentElement.classList.contains('sidebar-collapsed'), false, 'Toggled to expanded');
    assert.strictEqual(window.localStorage.getItem('ekagra_sidebar_collapsed'), 'false', 'Persisted false');

    // Toggle back to collapsed
    toggleBtn.click();
    assert.strictEqual(document.documentElement.classList.contains('sidebar-collapsed'), true, 'Toggled back to collapsed');
    assert.strictEqual(window.localStorage.getItem('ekagra_sidebar_collapsed'), 'true', 'Persisted true');
  });

  console.log('\n====================================================');
  console.log(` RESULTS: ${passed} PASSED | ${failed} FAILED (TOTAL ${passed + failed})`);
  console.log('====================================================\n');

  if (failed > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

runTests();
