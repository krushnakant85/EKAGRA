/**
 * Frontend Server Routing Test Suite
 * Validates clean route resolution, .html fallback, static asset delivery, and 404 behavior.
 */

const http = require('http');
const app = require('./server');

function makeRequest(server, path) {
  return new Promise((resolve, reject) => {
    const port = server.address().port;
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
        path,
        method: 'GET'
      },
      (res) => {
        let body = '';
        res.on('data', (chunk) => (body += chunk));
        res.on('end', () => {
          resolve({
            statusCode: res.statusCode,
            headers: res.headers,
            body
          });
        });
      }
    );
    req.on('error', reject);
    req.end();
  });
}

async function runTests() {
  console.log('====================================================');
  console.log(' FRONTEND SERVER ROUTING TEST SUITE');
  console.log('====================================================\n');

  const server = app.listen(0);
  let passed = 0;
  let failed = 0;

  function assert(name, condition, details = '') {
    if (condition) {
      console.log(`[PASS] ${name}`);
      passed++;
    } else {
      console.error(`[FAIL] ${name} ${details}`);
      failed++;
    }
  }

  try {
    const cleanRoutes = [
      { path: '/', titleSnippet: 'Dashboard' },
      { path: '/login', titleSnippet: 'Login' },
      { path: '/register', titleSnippet: 'Register' },
      { path: '/profile', titleSnippet: 'Profile' },
      { path: '/learning', titleSnippet: 'Learning' },
      { path: '/coding', titleSnippet: 'Coding' },
      { path: '/tasks-habits', titleSnippet: 'Tasks' },
      { path: '/goals', titleSnippet: 'Goals' },
      { path: '/fitness', titleSnippet: 'Fitness' },
      { path: '/nutrition', titleSnippet: 'Nutrition' },
      { path: '/weight-calories', titleSnippet: 'Weight' },
      { path: '/analytics', titleSnippet: 'Analytics' },
      { path: '/timeline', titleSnippet: 'Timeline' },
      { path: '/insights', titleSnippet: 'Insights' }
    ];

    // 1. Verify all clean routes return 200 and relevant HTML
    for (const route of cleanRoutes) {
      const res = await makeRequest(server, route.path);
      assert(
        `Clean route ${route.path} returns 200 with HTML content`,
        res.statusCode === 200 &&
          res.headers['content-type'].includes('text/html') &&
          res.body.toLowerCase().includes(route.titleSnippet.toLowerCase()),
        `(Status: ${res.statusCode})`
      );
    }

    // 2. Verify direct .html access works
    const htmlRes = await makeRequest(server, '/profile.html');
    assert(
      'Direct .html route /profile.html returns 200',
      htmlRes.statusCode === 200 && htmlRes.headers['content-type'].includes('text/html'),
      `(Status: ${htmlRes.statusCode})`
    );

    const codingHtmlRes = await makeRequest(server, '/coding.html');
    assert(
      'Direct .html route /coding.html returns 200',
      codingHtmlRes.statusCode === 200 && codingHtmlRes.headers['content-type'].includes('text/html'),
      `(Status: ${codingHtmlRes.statusCode})`
    );

    // 3. Verify static assets return 200 with correct Content-Type
    const jsRes = await makeRequest(server, '/js/core/config.js');
    assert(
      'Static asset /js/core/config.js returns 200 with javascript MIME',
      jsRes.statusCode === 200 &&
        (jsRes.headers['content-type'].includes('javascript') || jsRes.headers['content-type'].includes('text/javascript')) &&
        jsRes.body.includes('API_BASE_URL'),
      `(Status: ${jsRes.statusCode})`
    );

    const cssRes = await makeRequest(server, '/css/main.css');
    assert(
      'Static asset /css/main.css returns 200 with css MIME',
      cssRes.statusCode === 200 && cssRes.headers['content-type'].includes('text/css'),
      `(Status: ${cssRes.statusCode})`
    );

    const pageCssRes = await makeRequest(server, '/css/pages/profile.css');
    assert(
      'Static asset /css/pages/profile.css returns 200 with css MIME',
      pageCssRes.statusCode === 200 && pageCssRes.headers['content-type'].includes('text/css'),
      `(Status: ${pageCssRes.statusCode})`
    );

    // 4. Verify non-existent route returns 404
    const notFoundRes = await makeRequest(server, '/non-existent-route-xyz');
    assert(
      'Non-existent route /non-existent-route-xyz returns 404',
      notFoundRes.statusCode === 404 && notFoundRes.body.includes('404'),
      `(Status: ${notFoundRes.statusCode})`
    );

    // 5. Verify security: parent directory files and dotfiles are blocked
    const dotfileRes = await makeRequest(server, '/.env');
    assert(
      'Access to /.env returns 404',
      dotfileRes.statusCode === 404,
      `(Status: ${dotfileRes.statusCode})`
    );

    const traversalRes = await makeRequest(server, '/../backend/app.js');
    assert(
      'Directory traversal attempt returns 404',
      traversalRes.statusCode === 404,
      `(Status: ${traversalRes.statusCode})`
    );

    // 6. UI & Design System Consistency Verification (Phase 2 Task 10)
    console.log('\n--- UI & Design System Consistency Checks ---');
    const fs = require('fs');
    const path = require('path');

    // 6a. Verify all 13 required frontend pages exist
    const expectedPages = [
      'index.html', 'login.html', 'register.html', 'profile.html',
      'learning.html', 'coding.html', 'tasks-habits.html', 'goals.html',
      'fitness.html', 'nutrition.html', 'weight-calories.html',
      'analytics.html', 'timeline.html'
    ];
    for (const page of expectedPages) {
      const pagePath = path.join(__dirname, page);
      assert(`Frontend page ${page} exists on disk`, fs.existsSync(pagePath));
    }

    // 6b. Verify core design system and component CSS files exist
    const expectedCssFiles = [
      'css/main.css',
      'css/variables.css',
      'css/components/navbar.css',
      'css/components/buttons.css',
      'css/components/forms.css',
      'css/components/cards.css',
      'css/components/tables.css',
      'css/components/modals.css',
      'css/components/alerts.css',
      'css/components/empty-states.css',
      'css/components/loading.css'
    ];
    for (const cssFile of expectedCssFiles) {
      const cssPath = path.join(__dirname, cssFile);
      assert(`Component stylesheet ${cssFile} exists`, fs.existsSync(cssPath));
    }

    // 6c. Verify design tokens in variables.css
    const variablesContent = fs.readFileSync(path.join(__dirname, 'css/variables.css'), 'utf8');
    const requiredTokens = [
      '--bg-primary', '--bg-secondary', '--bg-card', '--accent-primary',
      '--color-success', '--color-error', '--color-warning',
      '--text-primary', '--text-secondary', '--text-muted',
      '--border-card', '--shadow-md', '--radius-md'
    ];
    for (const token of requiredTokens) {
      assert(`Design token ${token} defined in variables.css`, variablesContent.includes(token));
    }

    // 6d. Verify main.css imports all modular component styles
    const mainCssContent = fs.readFileSync(path.join(__dirname, 'css/main.css'), 'utf8');
    assert('main.css imports variables.css', mainCssContent.includes('variables.css'));
    assert('main.css imports navbar.css', mainCssContent.includes('components/navbar.css'));
    assert('main.css imports buttons.css', mainCssContent.includes('components/buttons.css'));
    assert('main.css imports forms.css', mainCssContent.includes('components/forms.css'));
    assert('main.css imports cards.css', mainCssContent.includes('components/cards.css'));
    assert('main.css imports tables.css', mainCssContent.includes('components/tables.css'));
    assert('main.css imports modals.css', mainCssContent.includes('components/modals.css'));
    assert('main.css imports empty-states.css', mainCssContent.includes('components/empty-states.css'));
    assert('main.css imports loading.css', mainCssContent.includes('components/loading.css'));

    // 6e. Verify all 13 pages link css/main.css
    for (const page of expectedPages) {
      const pageHtml = fs.readFileSync(path.join(__dirname, page), 'utf8');
      assert(`Page ${page} links css/main.css`, pageHtml.includes('css/main.css'));
    }

    // 6f. Verify all 11 authenticated pages include navbar.js
    const authenticatedPages = expectedPages.filter(p => p !== 'login.html' && p !== 'register.html');
    for (const page of authenticatedPages) {
      const pageHtml = fs.readFileSync(path.join(__dirname, page), 'utf8');
      assert(`Page ${page} includes navbar.js`, pageHtml.includes('js/components/navbar.js'));
    }

    // 6g. Verify navbar.js exports 11 items and mobile drawer logic
    const navbarJsContent = fs.readFileSync(path.join(__dirname, 'js/components/navbar.js'), 'utf8');
    assert('navbar.js defines NAV_ITEMS', navbarJsContent.includes('NAV_ITEMS = ['));
    assert('navbar.js contains mobile navigation drawer markup', navbarJsContent.includes('mobile-nav'));
    assert('navbar.js contains hamburger toggle button markup', navbarJsContent.includes('nav-toggle-btn'));

    // 6i. In-App Notifications & Reminders UI Verification (Module 13)
    console.log('\n--- Notification Center & Reminders UI Checks ---');
    assert('Frontend service notificationService.js exists', fs.existsSync(path.join(__dirname, 'js/services/notificationService.js')));
    assert('Frontend service reminderService.js exists', fs.existsSync(path.join(__dirname, 'js/services/reminderService.js')));
    assert('navbar.js contains notification bell button markup', navbarJsContent.includes('notification-bell-btn'));
    assert('navbar.js contains unread notification badge markup', navbarJsContent.includes('notification-badge'));
    assert('navbar.js contains notification panel dropdown markup', navbarJsContent.includes('notification-panel'));
    assert('navbar.js contains notification empty state markup', navbarJsContent.includes('notif-empty'));
    assert('navbar.js contains mark-read interaction logic', navbarJsContent.includes('markAsRead'));
    assert('navbar.js contains mark-all-read interaction logic', navbarJsContent.includes('markAllAsRead'));
    assert('navbar.js contains global reminders modal markup', navbarJsContent.includes('remindersModal'));
    assert('navbar.js contains reminder creation form and inputs', navbarJsContent.includes('reminderForm') && navbarJsContent.includes('reminderTitleInput') && navbarJsContent.includes('reminderDateInput'));
    assert('navbar.js contains reminder enable/disable toggle logic', navbarJsContent.includes('toggleReminder'));

    // 6j. Global Search & Quick Actions Verification (Module 14)
    console.log('\n--- Global Search & Quick Actions UI Checks (Module 14) ---');
    const navbarCssContent = fs.readFileSync(path.join(__dirname, 'css/components/navbar.css'), 'utf8');
    assert('Frontend service searchService.js exists', fs.existsSync(path.join(__dirname, 'js/services/searchService.js')));
    assert('navbar.js contains desktop search trigger button markup', navbarJsContent.includes('globalSearchBtn'));
    assert('navbar.js contains mobile search trigger button markup', navbarJsContent.includes('mobileSearchTriggerBtn'));
    assert('navbar.js contains global search modal markup', navbarJsContent.includes('globalSearchModal'));
    assert('navbar.js contains search input and clear button markup', navbarJsContent.includes('globalSearchInput') && navbarJsContent.includes('searchClearBtn'));
    assert('navbar.js contains category filter pills markup', navbarJsContent.includes('searchFilterPills'));
    assert('navbar.js contains search results container markup', navbarJsContent.includes('searchResultsList'));
    assert('navbar.js contains Ctrl+K keyboard shortcut listener logic', navbarJsContent.includes("e.key.toLowerCase() === 'k'") && navbarJsContent.includes('ctrlKey'));
    assert('navbar.js contains Escape key close logic', navbarJsContent.includes("e.key === 'Escape'") && navbarJsContent.includes('closeSearch'));
    assert('navbar.js contains search debouncing logic (300ms)', navbarJsContent.includes('debounceTimer') && navbarJsContent.includes('300'));
    assert('navbar.js contains search loading state logic', navbarJsContent.includes('search-loading'));
    assert('navbar.js contains search empty/no-results state logic', navbarJsContent.includes('search-empty') && navbarJsContent.includes('No results found for'));
    assert('navbar.js contains search error state logic', navbarJsContent.includes('search-error'));
    assert('navbar.js contains arrow-key navigation and Enter activation logic', navbarJsContent.includes("e.key === 'ArrowDown'") && navbarJsContent.includes("e.key === 'Enter'"));
    assert('navbar.js contains Quick Actions button and dropdown menu markup', navbarJsContent.includes('quickActionsBtn') && navbarJsContent.includes('quickActionsMenu'));
    assert('navbar.js contains Quick Actions 8 action handlers',
      navbarJsContent.includes('add-task') &&
      navbarJsContent.includes('add-habit') &&
      navbarJsContent.includes('create-goal') &&
      navbarJsContent.includes('start-learning') &&
      navbarJsContent.includes('add-coding') &&
      navbarJsContent.includes('add-reminder') &&
      navbarJsContent.includes('log-weight') &&
      navbarJsContent.includes('log-nutrition')
    );
    assert('navbar.css contains global search and quick actions styles',
      navbarCssContent.includes('.global-search-btn') &&
      navbarCssContent.includes('.global-search-dialog') &&
      navbarCssContent.includes('.quick-actions-btn') &&
      navbarCssContent.includes('.quick-actions-dropdown')
    );

    // 6k. Verify no hardcoded backend API URLs exist outside config.js
    const jsDir = path.join(__dirname, 'js');
    function scanJsFiles(dir, fileList = []) {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          scanJsFiles(fullPath, fileList);
        } else if (entry.isFile() && entry.name.endsWith('.js')) {
          fileList.push(fullPath);
        }
      }
      return fileList;
    }
    const jsFiles = scanJsFiles(jsDir);
    let hardcodedUrlsFound = 0;
    for (const file of jsFiles) {
      if (file.endsWith(path.join('js', 'core', 'config.js'))) continue;
      const content = fs.readFileSync(file, 'utf8');
      if (content.includes('http://localhost:5001') || content.includes('http://127.0.0.1:5001')) {
        console.error(`Found hardcoded API URL in ${file}`);
        hardcodedUrlsFound++;
      }
    }
    assert('No hardcoded backend API URLs outside config.js', hardcodedUrlsFound === 0);

    // 6l. Personal Insights & Recommendations UI Checks (Module 19)
    console.log('\n--- Personal Insights & Recommendations UI Checks (Module 19) ---');
    const insightsHtmlPath = path.join(__dirname, 'insights.html');
    assert('Frontend page insights.html exists on disk', fs.existsSync(insightsHtmlPath));
    const insightsHtml = fs.readFileSync(insightsHtmlPath, 'utf8');
    assert('insights.html links css/main.css', insightsHtml.includes('css/main.css'));
    assert('insights.html links css/pages/insights.css', insightsHtml.includes('css/pages/insights.css'));
    assert('insights.html includes navbar.js', insightsHtml.includes('js/components/navbar.js'));
    assert('insights.html includes insightsView.js', insightsHtml.includes('js/views/insightsView.js'));

    // Period selector
    assert('insights.html contains period selector with 7, 30, 90 days',
      insightsHtml.includes('data-range="7"') &&
      insightsHtml.includes('data-range="30"') &&
      insightsHtml.includes('data-range="90"')
    );

    // Consistency score card
    assert('insights.html contains Consistency Score card',
      insightsHtml.includes('id="consistency-card"') &&
      insightsHtml.includes('id="consistency-score-val"') &&
      insightsHtml.includes('id="consistency-rating-badge"') &&
      insightsHtml.includes('id="strong-points-list"') &&
      insightsHtml.includes('id="needs-attention-list"')
    );

    // Period / Weekly report
    assert('insights.html contains Period Summary Report with 5 pillars',
      insightsHtml.includes('id="report-biggest-win"') &&
      insightsHtml.includes('id="report-biggest-improvement"') &&
      insightsHtml.includes('id="report-needs-attention"') &&
      insightsHtml.includes('id="report-important-trend"') &&
      insightsHtml.includes('id="report-recommended-focus"')
    );

    // Recommendations, Cross-domain, and Domain containers
    assert('insights.html contains Actionable Recommendations container', insightsHtml.includes('id="recommendations-container"'));
    assert('insights.html contains Cross-Domain Insights container', insightsHtml.includes('id="cross-domain-container"'));
    assert('insights.html contains Domain Insights container', insightsHtml.includes('id="domains-container"'));

    // Loading, error, and empty states
    assert('insights.html contains loading state', insightsHtml.includes('id="insights-loading"'));
    assert('insights.html contains error state with retry button', insightsHtml.includes('id="insights-error"') && insightsHtml.includes('id="retry-btn"'));
    assert('insights.html contains empty state with helpful guidance', insightsHtml.includes('id="insights-empty"'));

    // Controller logic in insightsView.js
    const insightsViewPath = path.join(__dirname, 'js/views/insightsView.js');
    assert('Frontend view insightsView.js exists', fs.existsSync(insightsViewPath));
    const insightsViewContent = fs.readFileSync(insightsViewPath, 'utf8');
    assert('insightsView.js initializes navbar', insightsViewContent.includes('initNavbar()'));
    assert('insightsView.js fetches /insights with range parameter', insightsViewContent.includes('/insights?range='));
    assert('insightsView.js renders consistency score & ratings', insightsViewContent.includes('renderConsistency'));
    assert('insightsView.js renders weekly report', insightsViewContent.includes('renderWeeklyReport'));
    assert('insightsView.js renders prioritized recommendations', insightsViewContent.includes('renderRecommendations'));
    assert('insightsView.js renders cross-domain relationships', insightsViewContent.includes('renderCrossDomain'));
    assert('insightsView.js renders domain cards conditionally', insightsViewContent.includes('renderDomainCards'));
    assert('insightsView.js handles empty state', insightsViewContent.includes('setViewState(\'empty\')'));
    assert('insightsView.js handles error state', insightsViewContent.includes('setViewState(\'error\''));

    // Styling & responsiveness in insights.css
    const insightsCssPath = path.join(__dirname, 'css/pages/insights.css');
    assert('Frontend stylesheet insights.css exists', fs.existsSync(insightsCssPath));
    const insightsCssContent = fs.readFileSync(insightsCssPath, 'utf8');
    assert('insights.css defines recommendation priority borders',
      insightsCssContent.includes('.priority-high') &&
      insightsCssContent.includes('.priority-medium') &&
      insightsCssContent.includes('.priority-low')
    );
    assert('insights.css defines consistency rating badges',
      insightsCssContent.includes('.rating-exceptional') &&
      insightsCssContent.includes('.rating-good') &&
      insightsCssContent.includes('.rating-moderate') &&
      insightsCssContent.includes('.rating-attention')
    );
    assert('insights.css defines responsive mobile styles', insightsCssContent.includes('@media (max-width: 600px)'));

  } catch (err) {
    console.error('Unexpected test error:', err);
    failed++;
  } finally {
    server.close();
  }

  console.log('\n====================================================');
  console.log(` RESULTS: ${passed} PASSED | ${failed} FAILED`);
  console.log('====================================================\n');

  if (failed > 0) {
    process.exit(1);
  } else {
    console.log('All frontend server routing tests passed successfully!');
    process.exit(0);
  }
}

runTests();
