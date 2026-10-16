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
      { path: '/planner', titleSnippet: 'Daily Planner' },
      { path: '/goals', titleSnippet: 'Goals' },
      { path: '/fitness', titleSnippet: 'Fitness' },
      { path: '/nutrition', titleSnippet: 'Nutrition' },
      { path: '/weight-calories', titleSnippet: 'Weight' },
      { path: '/analytics', titleSnippet: 'Analytics' },
      { path: '/timeline', titleSnippet: 'Timeline' },
      { path: '/insights', titleSnippet: 'Insights' },
      { path: '/achievements', titleSnippet: 'Achievements' },
      { path: '/history', titleSnippet: 'Activity History' },
      { path: '/data-quality', titleSnippet: 'Data Quality' },
      { path: '/backup', titleSnippet: 'Backup & Restore' },
      { path: '/backup-restore', titleSnippet: 'Backup & Restore' },
      { path: '/reports', titleSnippet: 'Progress Reports' },
      { path: '/progress-reports', titleSnippet: 'Progress Reports' },
      { path: '/coach', titleSnippet: 'Coach' },
      { path: '/verify-otp', titleSnippet: 'Verify' },
      { path: '/set-password', titleSnippet: 'Set Password' }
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

    const plannerHtmlRes = await makeRequest(server, '/planner.html');
    assert(
      'Direct .html route /planner.html returns 200',
      plannerHtmlRes.statusCode === 200 && plannerHtmlRes.headers['content-type'].includes('text/html'),
      `(Status: ${plannerHtmlRes.statusCode})`
    );

    const achievementsHtmlRes = await makeRequest(server, '/achievements.html');
    assert(
      'Direct .html route /achievements.html returns 200',
      achievementsHtmlRes.statusCode === 200 && achievementsHtmlRes.headers['content-type'].includes('text/html'),
      `(Status: ${achievementsHtmlRes.statusCode})`
    );

    const historyHtmlRes = await makeRequest(server, '/history.html');
    assert(
      'Direct .html route /history.html returns 200',
      historyHtmlRes.statusCode === 200 && historyHtmlRes.headers['content-type'].includes('text/html'),
      `(Status: ${historyHtmlRes.statusCode})`
    );

    const dataQualityHtmlRes = await makeRequest(server, '/data-quality.html');
    assert(
      'Direct .html route /data-quality.html returns 200',
      dataQualityHtmlRes.statusCode === 200 && dataQualityHtmlRes.headers['content-type'].includes('text/html'),
      `(Status: ${dataQualityHtmlRes.statusCode})`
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

    // =========================================================================
    // MODULE 20: SMART DAILY PLANNER & EXECUTION SYSTEM VERIFICATION
    // =========================================================================
    console.log('\n--- Module 20: Daily Planner & Execution Verification ---');

    const plannerHtmlPath = path.join(__dirname, 'planner.html');
    assert('planner.html exists in frontend directory', fs.existsSync(plannerHtmlPath));
    const plannerHtml = fs.readFileSync(plannerHtmlPath, 'utf8');

    // Title and structure
    assert('planner.html includes Daily Planner title', plannerHtml.includes('Daily Planner - EKAGRA'));
    assert('planner.html includes date navigator controls',
      plannerHtml.includes('id="prevDayBtn"') &&
      plannerHtml.includes('id="todayBtn"') &&
      plannerHtml.includes('id="nextDayBtn"') &&
      plannerHtml.includes('id="datePickerInput"') &&
      plannerHtml.includes('id="formattedDateDisplay"')
    );
    assert('planner.html includes daily progress card',
      plannerHtml.includes('id="planner-progress-card"') &&
      plannerHtml.includes('id="progress-bar-fill"') &&
      plannerHtml.includes('id="stat-total-items"') &&
      plannerHtml.includes('id="stat-completed-items"') &&
      plannerHtml.includes('id="stat-remaining-items"') &&
      plannerHtml.includes('id="stat-overdue-items"')
    );
    assert('planner.html includes Next Best Action hero card',
      plannerHtml.includes('id="next-action-card"') &&
      plannerHtml.includes('id="next-action-title"') &&
      plannerHtml.includes('id="next-action-reason"') &&
      plannerHtml.includes('id="next-action-btn"')
    );
    assert('planner.html includes priority buckets section',
      plannerHtml.includes('id="priority-buckets-section"') &&
      plannerHtml.includes('id="high-priority-list"') &&
      plannerHtml.includes('id="medium-priority-list"') &&
      plannerHtml.includes('id="low-priority-list"')
    );
    assert('planner.html includes activity breakdown across domains',
      plannerHtml.includes('id="breakdown-section"') &&
      plannerHtml.includes('id="breakdown-tasks-list"') &&
      plannerHtml.includes('id="breakdown-habits-list"') &&
      plannerHtml.includes('id="breakdown-reminders-list"') &&
      plannerHtml.includes('id="breakdown-calendar-list"') &&
      plannerHtml.includes('id="breakdown-learning-list"') &&
      plannerHtml.includes('id="breakdown-coding-list"') &&
      plannerHtml.includes('id="breakdown-workouts-list"') &&
      plannerHtml.includes('id="breakdown-goals-list"')
    );
    assert('planner.html includes completed collapsible drawer',
      plannerHtml.includes('id="completed-drawer-card"') &&
      plannerHtml.includes('id="completed-toggle-btn"') &&
      plannerHtml.includes('id="completed-items-wrapper"')
    );
    assert('planner.html includes quick actions bar',
      plannerHtml.includes('id="quick-actions-bar"') &&
      plannerHtml.includes('id="quickAddTask"') &&
      plannerHtml.includes('id="quickAddHabit"') &&
      plannerHtml.includes('id="quickStartLearning"') &&
      plannerHtml.includes('id="quickStartWorkout"')
    );
    assert('planner.html includes loading, error, and empty states',
      plannerHtml.includes('id="planner-loading"') &&
      plannerHtml.includes('id="planner-error"') &&
      plannerHtml.includes('id="planner-empty"')
    );

    // Controller logic in plannerView.js
    const plannerViewPath = path.join(__dirname, 'js/views/plannerView.js');
    assert('Frontend view plannerView.js exists', fs.existsSync(plannerViewPath));
    const plannerViewContent = fs.readFileSync(plannerViewPath, 'utf8');
    assert('plannerView.js initializes navbar', plannerViewContent.includes('initNavbar()'));
    assert('plannerView.js fetches /planner endpoint with date', plannerViewContent.includes('/planner?date='));
    assert('plannerView.js supports date offset navigation', plannerViewContent.includes('changeDay('));
    assert('plannerView.js renders progress and stats', plannerViewContent.includes('renderProgress'));
    assert('plannerView.js renders Next Best Action', plannerViewContent.includes('renderNextAction'));
    assert('plannerView.js renders priority buckets', plannerViewContent.includes('renderPriorityBuckets'));
    assert('plannerView.js renders activity breakdown', plannerViewContent.includes('renderBreakdown'));
    assert('plannerView.js renders completed items', plannerViewContent.includes('renderCompletedItems'));
    assert('plannerView.js handles item completion toggle', plannerViewContent.includes('toggleItemCompletion'));
    assert('plannerView.js calls complete and reopen endpoints',
      plannerViewContent.includes('complete') &&
      plannerViewContent.includes('reopen')
    );

    // Stylesheet planner.css
    const plannerCssPath = path.join(__dirname, 'css/pages/planner.css');
    assert('Frontend stylesheet planner.css exists', fs.existsSync(plannerCssPath));
    const plannerCssContent = fs.readFileSync(plannerCssPath, 'utf8');
    assert('planner.css defines priority pill classes',
      plannerCssContent.includes('.priority-high') &&
      plannerCssContent.includes('.priority-medium') &&
      plannerCssContent.includes('.priority-low')
    );
    assert('planner.css defines priority bucket column borders',
      plannerCssContent.includes('.bucket-high') &&
      plannerCssContent.includes('.bucket-medium') &&
      plannerCssContent.includes('.bucket-low')
    );
    assert('planner.css defines mobile responsive media queries',
      plannerCssContent.includes('@media (max-width: 768px)')
    );

    // =========================================================================
    // Module 21: Achievements, Streaks & Milestones Frontend Assertions
    // =========================================================================
    console.log('\n--- Module 21: Achievements, Streaks & Milestones ---');

    // Template structure: achievements.html
    const achievementsHtmlPath = path.join(__dirname, 'achievements.html');
    assert('Frontend template achievements.html exists', fs.existsSync(achievementsHtmlPath));
    const achievementsHtml = fs.readFileSync(achievementsHtmlPath, 'utf8');
    assert('achievements.html includes title and header',
      achievementsHtml.includes('Achievements - EKAGRA') &&
      achievementsHtml.includes('Achievements & Milestones') &&
      achievementsHtml.includes("Recognize the progress you've earned")
    );
    assert('achievements.html includes sync reconcile button',
      achievementsHtml.includes('id="reconcileBtn"')
    );
    assert('achievements.html includes mastery progress overview card',
      achievementsHtml.includes('id="unlockedCount"') &&
      achievementsHtml.includes('id="totalCount"') &&
      achievementsHtml.includes('id="summaryPercentageLabel"') &&
      achievementsHtml.includes('id="summaryProgressBar"')
    );
    assert('achievements.html includes active consistency streaks section',
      achievementsHtml.includes('id="streaks-grid"')
    );
    assert('achievements.html includes recently unlocked showcase section',
      achievementsHtml.includes('id="recent-unlocks-section"') &&
      achievementsHtml.includes('id="recent-unlocks-list"')
    );
    assert('achievements.html includes category filter pills',
      achievementsHtml.includes('class="category-filters"') &&
      achievementsHtml.includes('data-category="all"') &&
      achievementsHtml.includes('data-category="learning"') &&
      achievementsHtml.includes('data-category="coding"') &&
      achievementsHtml.includes('data-category="fitness"') &&
      achievementsHtml.includes('data-category="goals"') &&
      achievementsHtml.includes('data-category="productivity"') &&
      achievementsHtml.includes('data-category="nutrition"')
    );
    assert('achievements.html includes all achievements grid and states',
      achievementsHtml.includes('id="achievements-grid"') &&
      achievementsHtml.includes('id="achievements-loading"') &&
      achievementsHtml.includes('id="achievements-error"') &&
      achievementsHtml.includes('id="achievements-empty"')
    );
    assert('achievements.html includes in-app toast notification container',
      achievementsHtml.includes('id="unlockToastContainer"')
    );

    // Controller logic: achievementsView.js
    const achievementsViewPath = path.join(__dirname, 'js/views/achievementsView.js');
    assert('Frontend view achievementsView.js exists', fs.existsSync(achievementsViewPath));
    const achievementsViewContent = fs.readFileSync(achievementsViewPath, 'utf8');
    assert('achievementsView.js initializes navbar', achievementsViewContent.includes('initNavbar()'));
    assert('achievementsView.js fetches /achievements and /achievements/summary',
      achievementsViewContent.includes('/achievements') &&
      achievementsViewContent.includes('/achievements/summary')
    );
    assert('achievementsView.js supports manual reconciliation',
      achievementsViewContent.includes('/achievements/reconcile')
    );
    assert('achievementsView.js renders mastery summary card',
      achievementsViewContent.includes('renderSummary(')
    );
    assert('achievementsView.js renders active consistency streaks',
      achievementsViewContent.includes('renderStreaks(')
    );
    assert('achievementsView.js renders recently unlocked achievements',
      achievementsViewContent.includes('renderRecentUnlocks(')
    );
    assert('achievementsView.js renders achievement cards with progress',
      achievementsViewContent.includes('renderAchievementsList(') &&
      achievementsViewContent.includes('ach-progress-fill')
    );
    assert('achievementsView.js filters achievements by category',
      achievementsViewContent.includes('state.category') &&
      achievementsViewContent.includes('bindEvents')
    );
    assert('achievementsView.js supports in-app toast notifications with grouping',
      achievementsViewContent.includes('showUnlockToast(')
    );

    // Stylesheet: achievements.css
    const achievementsCssPath = path.join(__dirname, 'css/pages/achievements.css');
    assert('Frontend stylesheet achievements.css exists', fs.existsSync(achievementsCssPath));
    const achievementsCssContent = fs.readFileSync(achievementsCssPath, 'utf8');
    assert('achievements.css defines tier badges and cards',
      achievementsCssContent.includes('.tier-bronze') &&
      achievementsCssContent.includes('.tier-silver') &&
      achievementsCssContent.includes('.tier-gold') &&
      achievementsCssContent.includes('.tier-milestone')
    );
    assert('achievements.css defines streak card styles and animations',
      achievementsCssContent.includes('.streak-card') &&
      achievementsCssContent.includes('.streak-count') &&
      achievementsCssContent.includes('.streak-flame')
    );
    assert('achievements.css defines achievement card lock and unlock states',
      achievementsCssContent.includes('.achievement-card.is-unlocked') &&
      achievementsCssContent.includes('.achievement-card.is-locked')
    );
    assert('achievements.css defines toast animations and responsive media queries',
      achievementsCssContent.includes('.unlock-toast') &&
      achievementsCssContent.includes('@media (max-width: 768px)')
    );

    // Main layout integration: css/main.css offset rule
    const achievementsMainCssContent = fs.readFileSync(path.join(__dirname, 'css/main.css'), 'utf8');
    assert('css/main.css defines sidebar layout offset for achievements-container',
      achievementsMainCssContent.includes('.achievements-container')
    );

    // Dashboard integration: index.html & dashboardView.js
    const indexHtmlPath = path.join(__dirname, 'index.html');
    const indexHtmlContent = fs.readFileSync(indexHtmlPath, 'utf8');
    assert('index.html contains Recent Achievements dashboard section',
      indexHtmlContent.includes('id="dashboardRecentAchievements"')
    );
    const dashboardViewPath = path.join(__dirname, 'js/views/dashboardView.js');
    const dashboardViewContent = fs.readFileSync(dashboardViewPath, 'utf8');
    assert('dashboardView.js loads /achievements/summary and renders widgets',
      dashboardViewContent.includes('/api/achievements/summary') &&
      dashboardViewContent.includes('loadRecentAchievements')
    );

    // Daily Planner integration: planner.html & plannerView.js
    assert('planner.html includes streak motivational badge container',
      plannerHtml.includes('id="plannerStreakBadge"')
    );
    assert('plannerView.js loads top streak badge from /achievements/summary',
      plannerViewContent.includes('/achievements/summary') &&
      plannerViewContent.includes('plannerStreakBadge')
    );

    // =========================================================================
    // Module 22: Data Quality, Activity History & Bulk Management Verification
    // =========================================================================
    console.log('\n--- Module 22: Activity History & Data Quality UI Checks ---');

    // History Page: history.html
    const historyHtmlPath = path.join(__dirname, 'history.html');
    assert('Frontend template history.html exists on disk', fs.existsSync(historyHtmlPath));
    const historyHtml = fs.readFileSync(historyHtmlPath, 'utf8');
    assert('history.html links css/main.css', historyHtml.includes('href="css/main.css"'));
    assert('history.html links css/pages/history.css', historyHtml.includes('href="css/pages/history.css"'));
    assert('history.html links css/components/modals.css', historyHtml.includes('href="css/components/modals.css"'));
    assert('history.html imports navbar.js module', historyHtml.includes('src="js/components/navbar.js"'));
    assert('history.html imports historyView.js module', historyHtml.includes('src="js/views/historyView.js"'));
    assert('history.html includes search input and clear button',
      historyHtml.includes('id="historySearchInput"') &&
      historyHtml.includes('id="clearSearchBtn"')
    );
    assert('history.html includes activity type dropdown', historyHtml.includes('id="historyTypeSelect"'));
    assert('history.html includes start and end date pickers',
      historyHtml.includes('id="historyStartDate"') &&
      historyHtml.includes('id="historyEndDate"')
    );
    assert('history.html includes sort order selector', historyHtml.includes('id="historySortSelect"'));
    assert('history.html includes bulk action floating bar',
      historyHtml.includes('id="bulkActionBar"') &&
      historyHtml.includes('id="bulkDeleteBtn"')
    );
    assert('history.html includes activity table and select-all checkbox',
      historyHtml.includes('id="historyTable"') &&
      historyHtml.includes('id="selectAllCheckbox"')
    );
    assert('history.html includes pagination controls',
      historyHtml.includes('id="historyPagination"') &&
      historyHtml.includes('id="prevPageBtn"') &&
      historyHtml.includes('id="nextPageBtn"')
    );
    assert('history.html includes activity detail modal',
      historyHtml.includes('id="activityDetailModal"') &&
      historyHtml.includes('id="detailModalBody"')
    );
    assert('history.html includes single delete confirmation modal',
      historyHtml.includes('id="deleteConfirmModal"') &&
      historyHtml.includes('id="confirmDeleteBtn"')
    );
    assert('history.html includes bulk delete confirmation modal',
      historyHtml.includes('id="bulkDeleteConfirmModal"') &&
      historyHtml.includes('id="confirmBulkDeleteBtn"')
    );

    // History View: historyView.js
    const historyViewPath = path.join(__dirname, 'js/views/historyView.js');
    assert('Frontend view historyView.js exists on disk', fs.existsSync(historyViewPath));
    const historyViewContent = fs.readFileSync(historyViewPath, 'utf8');
    assert('historyView.js initializes navbar', historyViewContent.includes('initNavbar()'));
    assert('historyView.js queries /activity-history with pagination and filters',
      historyViewContent.includes('/activity-history') &&
      historyViewContent.includes('loadHistory')
    );
    assert('historyView.js supports single item deletion',
      historyViewContent.includes('executeSingleDelete') &&
      historyViewContent.includes('DELETE')
    );
    assert('historyView.js supports bulk deletion',
      historyViewContent.includes('executeBulkDelete') &&
      historyViewContent.includes('/activity-history/bulk-delete')
    );
    assert('historyView.js supports CSV history export',
      historyViewContent.includes('exportHistory') &&
      historyViewContent.includes('/activity-history/export')
    );
    assert('historyView.js formats timestamps in IST (Asia/Kolkata)',
      historyViewContent.includes('Asia/Kolkata')
    );

    // History Stylesheet: history.css
    const historyCssPath = path.join(__dirname, 'css/pages/history.css');
    assert('Frontend stylesheet history.css exists on disk', fs.existsSync(historyCssPath));
    const historyCssContent = fs.readFileSync(historyCssPath, 'utf8');
    assert('history.css styles domain type badges',
      historyCssContent.includes('.type-task') &&
      historyCssContent.includes('.type-study') &&
      historyCssContent.includes('.type-workout')
    );
    assert('history.css styles bulk action floating bar', historyCssContent.includes('.bulk-action-bar'));
    assert('history.css defines mobile responsive media queries', historyCssContent.includes('@media (max-width: 768px)'));

    // Data Quality Page: data-quality.html
    const dataQualityHtmlPath = path.join(__dirname, 'data-quality.html');
    assert('Frontend template data-quality.html exists on disk', fs.existsSync(dataQualityHtmlPath));
    const dataQualityHtml = fs.readFileSync(dataQualityHtmlPath, 'utf8');
    assert('data-quality.html links css/main.css', dataQualityHtml.includes('href="css/main.css"'));
    assert('data-quality.html links css/pages/dataQuality.css', dataQualityHtml.includes('href="css/pages/dataQuality.css"'));
    assert('data-quality.html imports navbar.js module', dataQualityHtml.includes('src="js/components/navbar.js"'));
    assert('data-quality.html imports dataQualityView.js module', dataQualityHtml.includes('src="js/views/dataQualityView.js"'));
    assert('data-quality.html displays transparent scoring hero card',
      dataQualityHtml.includes('id="qualityScoreHeroCard"') &&
      dataQualityHtml.includes('id="qualityScoreValue"')
    );
    assert('data-quality.html displays category breakdown cards',
      dataQualityHtml.includes('id="catCardDuplicates"') &&
      dataQualityHtml.includes('id="catCardSuspicious"') &&
      dataQualityHtml.includes('id="catCardIncomplete"') &&
      dataQualityHtml.includes('id="catCardOrphans"')
    );
    assert('data-quality.html displays findings table and filter pills',
      dataQualityHtml.includes('id="issuesTable"') &&
      dataQualityHtml.includes('id="filterAllIssues"')
    );
    assert('data-quality.html displays clean state and insufficient state',
      dataQualityHtml.includes('id="quality-clean-state"') &&
      dataQualityHtml.includes('id="quality-insufficient-state"')
    );
    assert('data-quality.html includes delete confirmation modal',
      dataQualityHtml.includes('id="dqDeleteConfirmModal"') &&
      dataQualityHtml.includes('id="confirmDqDeleteBtn"')
    );

    // Data Quality View: dataQualityView.js
    const dataQualityViewPath = path.join(__dirname, 'js/views/dataQualityView.js');
    assert('Frontend view dataQualityView.js exists on disk', fs.existsSync(dataQualityViewPath));
    const dataQualityViewContent = fs.readFileSync(dataQualityViewPath, 'utf8');
    assert('dataQualityView.js initializes navbar', dataQualityViewContent.includes('initNavbar()'));
    assert('dataQualityView.js fetches /data-quality endpoint', dataQualityViewContent.includes('/data-quality'));
    assert('dataQualityView.js renders health score and rating badge',
      dataQualityViewContent.includes('renderScore') &&
      dataQualityViewContent.includes('ratingBadge')
    );
    assert('dataQualityView.js renders category breakdown counters',
      dataQualityViewContent.includes('countDuplicates') &&
      dataQualityViewContent.includes('countSuspicious') &&
      dataQualityViewContent.includes('countIncomplete') &&
      dataQualityViewContent.includes('countOrphans')
    );
    assert('dataQualityView.js supports filtering findings by category',
      dataQualityViewContent.includes('renderFindings') &&
      dataQualityViewContent.includes('filterButtons')
    );
    assert('dataQualityView.js supports resolving/deleting problematic records',
      dataQualityViewContent.includes('executeDelete') &&
      dataQualityViewContent.includes('DELETE')
    );

    // Data Quality Stylesheet: dataQuality.css
    const dataQualityCssPath = path.join(__dirname, 'css/pages/dataQuality.css');
    assert('Frontend stylesheet dataQuality.css exists on disk', fs.existsSync(dataQualityCssPath));
    const dataQualityCssContent = fs.readFileSync(dataQualityCssPath, 'utf8');
    assert('dataQuality.css styles rating badges',
      dataQualityCssContent.includes('.rating-excellent') &&
      dataQualityCssContent.includes('.rating-good') &&
      dataQualityCssContent.includes('.rating-danger')
    );
    assert('dataQuality.css styles category and severity badges',
      dataQualityCssContent.includes('.badge-duplicate') &&
      dataQualityCssContent.includes('.badge-suspicious') &&
      dataQualityCssContent.includes('.severity-high')
    );
    assert('dataQuality.css defines responsive media queries', dataQualityCssContent.includes('@media (max-width: 768px)'));

    // Layout integration: css/main.css offset rule
    const module22MainCssContent = fs.readFileSync(path.join(__dirname, 'css/main.css'), 'utf8');
    assert('css/main.css defines sidebar layout offset for history-container',
      module22MainCssContent.includes('.history-container')
    );
    assert('css/main.css defines sidebar layout offset for data-quality-container',
      module22MainCssContent.includes('.data-quality-container')
    );

    // Module 23: Data Backup, Import & Restore UI & Asset Checks
    console.log('\n--- Module 23: Data Backup, Import & Restore UI Checks ---');

    // Frontend Template: backup.html
    const backupHtmlPath = path.join(__dirname, 'backup.html');
    assert('Frontend template backup.html exists on disk', fs.existsSync(backupHtmlPath));
    const backupHtml = fs.readFileSync(backupHtmlPath, 'utf8');
    assert('backup.html links css/main.css', backupHtml.includes('css/main.css'));
    assert('backup.html links css/pages/backup.css', backupHtml.includes('css/pages/backup.css'));
    assert('backup.html links css/components/modals.css', backupHtml.includes('css/components/modals.css'));
    assert('backup.html imports navbar.js module', backupHtml.includes('js/components/navbar.js'));
    assert('backup.html imports backupView.js module', backupHtml.includes('js/views/backupView.js'));
    assert('backup.html includes create backup button and header',
      backupHtml.includes('id="btnCreateBackup"') &&
      backupHtml.includes('Backup & Restore Center')
    );
    assert('backup.html displays overview card and 15 entity chips',
      backupHtml.includes('id="entitiesChipsGrid"') &&
      backupHtml.includes('Subjects') &&
      backupHtml.includes('User Settings')
    );
    assert('backup.html displays persistent backup history table and refresh button',
      backupHtml.includes('id="backupHistoryTable"') &&
      backupHtml.includes('id="backupHistoryTableBody"') &&
      backupHtml.includes('id="btnRefreshHistory"') &&
      backupHtml.includes('id="historyEmptyState"')
    );
    assert('backup.html includes upload dropzone and hidden file input',
      backupHtml.includes('id="uploadDropzone"') &&
      backupHtml.includes('id="backupFileInput"') &&
      backupHtml.includes('accept=".json,.csv"')
    );
    assert('backup.html includes selected file meta card',
      backupHtml.includes('id="selectedFileInfo"') &&
      backupHtml.includes('id="btnPreviewImport"') &&
      backupHtml.includes('id="btnRemoveFile"')
    );
    assert('backup.html includes pre-import preview dry run analysis card',
      backupHtml.includes('id="importPreviewCard"') &&
      backupHtml.includes('id="previewValidationBadge"') &&
      backupHtml.includes('id="previewTotalRecords"') &&
      backupHtml.includes('id="previewEntityPills"')
    );
    assert('backup.html includes duplicates conflict box and items list',
      backupHtml.includes('id="previewConflictsBox"') &&
      backupHtml.includes('id="duplicatesList"')
    );
    assert('backup.html provides restore strategy selector with merge and replace',
      backupHtml.includes('id="radioStrategyMerge"') &&
      backupHtml.includes('id="radioStrategyReplace"') &&
      backupHtml.includes('id="replaceWarningContainer"') &&
      backupHtml.includes('id="chkConfirmReplace"')
    );
    assert('backup.html includes replace safety confirmation modal with RESTORE input',
      backupHtml.includes('id="modalConfirmReplace"') &&
      backupHtml.includes('id="replaceConfirmInput"') &&
      backupHtml.includes('id="btnConfirmReplaceModal"')
    );
    assert('backup.html includes snapshot deletion confirmation modal',
      backupHtml.includes('id="modalDeleteBackup"') &&
      backupHtml.includes('id="btnConfirmDeleteBackupModal"')
    );

    // Frontend View: backupView.js
    const backupViewPath = path.join(__dirname, 'js/views/backupView.js');
    assert('Frontend view backupView.js exists on disk', fs.existsSync(backupViewPath));
    const backupViewContent = fs.readFileSync(backupViewPath, 'utf8');
    assert('backupView.js initializes navbar', backupViewContent.includes('initNavbar()'));
    assert('backupView.js queries /backup/history endpoint', backupViewContent.includes('/backup/history'));
    assert('backupView.js calls /backup/create endpoint', backupViewContent.includes('/backup/create'));
    assert('backupView.js calls /backup/preview endpoint', backupViewContent.includes('/backup/preview'));
    assert('backupView.js calls /backup/restore endpoint', backupViewContent.includes('/backup/restore'));
    assert('backupView.js supports snapshot download', backupViewContent.includes('/download'));
    assert('backupView.js supports snapshot deletion', backupViewContent.includes('DELETE'));
    assert('backupView.js formats timestamps in IST (Asia/Kolkata)', backupViewContent.includes('Asia/Kolkata'));

    // Frontend Stylesheet: backup.css
    const backupCssPath = path.join(__dirname, 'css/pages/backup.css');
    assert('Frontend stylesheet backup.css exists on disk', fs.existsSync(backupCssPath));
    const backupCssContent = fs.readFileSync(backupCssPath, 'utf8');
    assert('backup.css styles backup cards and overview',
      backupCssContent.includes('.backup-card') &&
      backupCssContent.includes('.overview-card') &&
      backupCssContent.includes('.entity-chip')
    );
    assert('backup.css styles upload dropzone with drag hover state',
      backupCssContent.includes('.upload-dropzone') &&
      backupCssContent.includes('.upload-dropzone.dragover')
    );
    assert('backup.css styles strategy options and tags',
      backupCssContent.includes('.strategy-option') &&
      backupCssContent.includes('.tag-safe') &&
      backupCssContent.includes('.tag-destructive')
    );
    assert('backup.css defines responsive media queries', backupCssContent.includes('@media (max-width: 640px)'));

    // Layout integration: css/main.css offset rule
    const module23MainCssContent = fs.readFileSync(path.join(__dirname, 'css/main.css'), 'utf8');
    assert('css/main.css defines sidebar layout offset for backup-container',
      module23MainCssContent.includes('.backup-container')
    );

    // Module 24: Advanced Search, Filters & Saved Views UI & Asset Checks
    console.log('\n--- Module 24: Advanced Search, Filters & Saved Views UI Checks ---');

    // Clean route
    const resSearchRoute = await makeRequest(server, '/search');
    assert('Clean route /search serves 200 OK', resSearchRoute.statusCode === 200);

    // Frontend Template: search.html
    const searchHtmlPath = path.join(__dirname, 'search.html');
    assert('Frontend template search.html exists on disk', fs.existsSync(searchHtmlPath));
    const searchHtml = fs.readFileSync(searchHtmlPath, 'utf8');
    assert('search.html links css/main.css', searchHtml.includes('href="css/main.css"'));
    assert('search.html links css/pages/search.css', searchHtml.includes('href="css/pages/search.css"'));
    assert('search.html links css/components/modals.css', searchHtml.includes('href="css/components/modals.css"'));
    assert('search.html imports searchView.js module', searchHtml.includes('src="js/views/searchView.js"'));
    assert('search.html includes search input and clear button',
      searchHtml.includes('id="advancedSearchInput"') &&
      searchHtml.includes('id="advancedSearchClearBtn"')
    );
    assert('search.html includes domain filter pills tablist',
      searchHtml.includes('id="domainFilterPills"') &&
      searchHtml.includes('data-type="all"') &&
      searchHtml.includes('data-type="tasks"') &&
      searchHtml.includes('data-type="habits"') &&
      searchHtml.includes('data-type="goals"') &&
      searchHtml.includes('data-type="fitness"') &&
      searchHtml.includes('data-type="meals"')
    );
    assert('search.html includes advanced filter controls (dates, status, priority, sorting)',
      searchHtml.includes('id="filterStartDate"') &&
      searchHtml.includes('id="filterEndDate"') &&
      searchHtml.includes('id="filterStatus"') &&
      searchHtml.includes('id="filterPriority"') &&
      searchHtml.includes('id="filterSortBy"') &&
      searchHtml.includes('id="filterSortOrder"') &&
      searchHtml.includes('id="filterPageSize"')
    );
    assert('search.html includes filter action buttons (apply, clear all)',
      searchHtml.includes('id="applyFiltersBtn"') &&
      searchHtml.includes('id="clearAllFiltersBtn"')
    );
    assert('search.html includes saved views bar and save view trigger',
      searchHtml.includes('id="savedViewsSection"') &&
      searchHtml.includes('id="savedViewsList"') &&
      searchHtml.includes('id="saveCurrentViewBtn"')
    );
    assert('search.html includes active view banner and controls',
      searchHtml.includes('id="activeViewBanner"') &&
      searchHtml.includes('id="updateLoadedViewBtn"') &&
      searchHtml.includes('id="clearActiveViewBtn"')
    );
    assert('search.html includes results container and pagination bar',
      searchHtml.includes('id="resultsContainer"') &&
      searchHtml.includes('id="resultsCountTitle"') &&
      searchHtml.includes('id="paginationBar"')
    );
    assert('search.html includes save view, rename view, and delete view modals',
      searchHtml.includes('id="saveViewModal"') &&
      searchHtml.includes('id="renameViewModal"') &&
      searchHtml.includes('id="deleteViewModal"')
    );

    // Frontend View: searchView.js
    const searchViewPath = path.join(__dirname, 'js/views/searchView.js');
    assert('Frontend view searchView.js exists on disk', fs.existsSync(searchViewPath));
    const searchViewContent = fs.readFileSync(searchViewPath, 'utf8');
    assert('searchView.js initializes navbar', searchViewContent.includes('renderNavbar()'));
    assert('searchView.js supports URL parameters synchronization', searchViewContent.includes('parseUrlParams') && searchViewContent.includes('syncUrlParams'));
    assert('searchView.js executes debounced search', searchViewContent.includes('debounceTimer') && searchViewContent.includes('executeSearch'));
    assert('searchView.js manages saved views (create, rename, delete, apply)',
      searchViewContent.includes('loadSavedViews') &&
      searchViewContent.includes('createSavedView') &&
      searchViewContent.includes('updateSavedView') &&
      searchViewContent.includes('deleteSavedView') &&
      searchViewContent.includes('applySavedViewById')
    );

    // Frontend Stylesheet: search.css
    const searchCssPath = path.join(__dirname, 'css/pages/search.css');
    assert('Frontend stylesheet search.css exists on disk', fs.existsSync(searchCssPath));
    const searchCssContent = fs.readFileSync(searchCssPath, 'utf8');
    assert('search.css styles domain badges and chips',
      searchCssContent.includes('.domain-badge') &&
      searchCssContent.includes('.badge-tasks') &&
      searchCssContent.includes('.badge-meals') &&
      searchCssContent.includes('.saved-view-chip')
    );
    assert('search.css styles search toolbar and filters',
      searchCssContent.includes('.search-toolbar-card') &&
      searchCssContent.includes('.search-input-field') &&
      searchCssContent.includes('.domain-pill')
    );
    assert('search.css defines responsive media queries', searchCssContent.includes('@media (max-width: 768px)'));

    // Layout integration: css/main.css offset rule
    const module24MainCssContent = fs.readFileSync(path.join(__dirname, 'css/main.css'), 'utf8');
    assert('css/main.css defines sidebar layout offset for search-container',
      module24MainCssContent.includes('.search-container')
    );

    // Module 25: Progress Reports & Period Comparisons UI & Asset Checks
    console.log('\n--- Module 25: Progress Reports & Period Comparisons UI Checks ---');

    // Clean routes
    const resReportsRoute = await makeRequest(server, '/reports');
    assert('Clean route /reports serves 200 OK', resReportsRoute.statusCode === 200);

    const resProgReportsRoute = await makeRequest(server, '/progress-reports');
    assert('Clean route /progress-reports serves 200 OK', resProgReportsRoute.statusCode === 200);

    // Frontend Template: reports.html
    const reportsHtmlPath = path.join(__dirname, 'reports.html');
    assert('Frontend template reports.html exists on disk', fs.existsSync(reportsHtmlPath));
    const reportsHtml = fs.readFileSync(reportsHtmlPath, 'utf8');
    assert('reports.html links css/main.css', reportsHtml.includes('href="css/main.css"'));
    assert('reports.html links css/pages/reports.css', reportsHtml.includes('href="css/pages/reports.css"'));
    assert('reports.html imports navbar.js module', reportsHtml.includes('src="js/components/navbar.js"'));
    assert('reports.html imports reportsView.js module', reportsHtml.includes('src="js/views/reportsView.js"'));
    assert('reports.html includes print report and export CSV buttons',
      reportsHtml.includes('id="printReportBtn"') &&
      reportsHtml.includes('id="exportReportCsvBtn"') &&
      reportsHtml.includes('id="refreshReportBtn"')
    );
    assert('reports.html includes period presets group (this_week, last_week, this_month, etc.)',
      reportsHtml.includes('id="periodPresetsGroup"') &&
      reportsHtml.includes('data-period="this_week"') &&
      reportsHtml.includes('data-period="last_week"') &&
      reportsHtml.includes('data-period="this_month"') &&
      reportsHtml.includes('data-period="last_month"') &&
      reportsHtml.includes('data-period="last_7_days"') &&
      reportsHtml.includes('data-period="last_30_days"')
    );
    assert('reports.html includes custom range form with date fields',
      reportsHtml.includes('id="customRangeForm"') &&
      reportsHtml.includes('id="reportStartDate"') &&
      reportsHtml.includes('id="reportEndDate"') &&
      reportsHtml.includes('id="applyCustomRangeBtn"')
    );
    assert('reports.html includes explicit reporting boundaries bar',
      reportsHtml.includes('id="periodBoundariesBar"') &&
      reportsHtml.includes('id="curPeriodDateRange"') &&
      reportsHtml.includes('id="prevPeriodDateRange"')
    );
    assert('reports.html includes transparent scorecard section and highlights',
      reportsHtml.includes('id="scorecardCard"') &&
      reportsHtml.includes('id="scorecardConfidencePill"') &&
      reportsHtml.includes('id="scorecardImprovementsList"') &&
      reportsHtml.includes('id="scorecardDeclinesList"') &&
      reportsHtml.includes('id="scorecardTargetsList"') &&
      reportsHtml.includes('id="scorecardGapsList"')
    );
    assert('reports.html includes summary KPI cards across core domains',
      reportsHtml.includes('id="kpiGrid"') &&
      reportsHtml.includes('id="kpiStudyHours"') &&
      reportsHtml.includes('id="kpiCodingHours"') &&
      reportsHtml.includes('id="kpiTasksDone"') &&
      reportsHtml.includes('id="kpiGoalsAchieved"') &&
      reportsHtml.includes('id="kpiWorkoutsCount"') &&
      reportsHtml.includes('id="kpiCaloriesAvg"')
    );
    assert('reports.html includes period comparison table, goals in period, achievements in period, and trends',
      reportsHtml.includes('id="summaryComparisonTable"') &&
      reportsHtml.includes('id="goalsCompletedContainer"') &&
      reportsHtml.includes('id="achievementsUnlockedContainer"') &&
      reportsHtml.includes('id="dailyTrendTable"')
    );

    // Frontend View: reportsView.js
    const reportsViewPath = path.join(__dirname, 'js/views/reportsView.js');
    assert('Frontend view reportsView.js exists on disk', fs.existsSync(reportsViewPath));
    const reportsViewContent = fs.readFileSync(reportsViewPath, 'utf8');
    assert('reportsView.js initializes navbar', reportsViewContent.includes('renderNavbar()'));
    assert('reportsView.js fetches report data via reportsService', reportsViewContent.includes('reportsService.getProgressReport'));
    assert('reportsView.js triggers CSV export', reportsViewContent.includes('reportsService.downloadReportCsv'));
    assert('reportsView.js supports window.print', reportsViewContent.includes('window.print()'));

    // Frontend Service: reportsService.js
    const reportsServicePath = path.join(__dirname, 'js/services/reportsService.js');
    assert('Frontend service reportsService.js exists on disk', fs.existsSync(reportsServicePath));
    const reportsServiceContent = fs.readFileSync(reportsServicePath, 'utf8');
    assert('reportsService.js calls /reports/progress and /reports/export/csv',
      reportsServiceContent.includes('/reports/progress') &&
      reportsServiceContent.includes('/reports/export/csv')
    );

    // Frontend Stylesheet: reports.css
    const reportsCssPath = path.join(__dirname, 'css/pages/reports.css');
    assert('Frontend stylesheet reports.css exists on disk', fs.existsSync(reportsCssPath));
    const reportsCssContent = fs.readFileSync(reportsCssPath, 'utf8');
    assert('reports.css styles delta badges and scorecard confidence',
      reportsCssContent.includes('.kpi-diff-badge') &&
      reportsCssContent.includes('.badge-improved') &&
      reportsCssContent.includes('.badge-declined') &&
      reportsCssContent.includes('.confidence-pill')
    );
    assert('reports.css defines print media styles (@media print)',
      reportsCssContent.includes('@media print') &&
      reportsCssContent.includes('page-break-inside')
    );
    assert('reports.css defines responsive media queries', reportsCssContent.includes('@media (max-width: 768px)'));

    // Layout integration: css/main.css offset rule
    const module25MainCssContent = fs.readFileSync(path.join(__dirname, 'css/main.css'), 'utf8');
    assert('css/main.css defines sidebar layout offset for reports-container',
      module25MainCssContent.includes('.reports-container')
    );

    // --- Module 26 / EKAGRA: 6-Digit Email OTP Verification UI Checks ---
    console.log('\n--- EKAGRA 6-Digit Email OTP Verification UI Checks ---');
    const verifyOtpRes = await makeRequest(server, '/verify-otp');
    assert('Clean route /verify-otp serves 200 OK',
      verifyOtpRes.statusCode === 200 && verifyOtpRes.body.includes('Verify your email')
    );

    const verifyOtpHtmlPath = path.join(__dirname, 'verify-otp.html');
    assert('Frontend template verify-otp.html exists on disk', fs.existsSync(verifyOtpHtmlPath));
    const verifyOtpHtmlContent = fs.readFileSync(verifyOtpHtmlPath, 'utf8');
    assert('verify-otp.html includes EKAGRA brand symbol and title',
      verifyOtpHtmlContent.includes('ekagra-symbol.svg') && verifyOtpHtmlContent.includes('EKAGRA')
    );
    assert('verify-otp.html includes heading "Verify your email"',
      verifyOtpHtmlContent.includes('Verify your email')
    );
    assert('verify-otp.html includes 6 numeric OTP inputs with accessible labels',
      verifyOtpHtmlContent.includes('otp0') &&
      verifyOtpHtmlContent.includes('otp5') &&
      verifyOtpHtmlContent.includes('inputmode="numeric"')
    );
    assert('verify-otp.html includes 10-minute expiry timer badge',
      verifyOtpHtmlContent.includes('expiryTimer') &&
      verifyOtpHtmlContent.includes('Expires in')
    );
    assert('verify-otp.html includes Resend OTP button with cooldown',
      verifyOtpHtmlContent.includes('resendOtpBtn') &&
      verifyOtpHtmlContent.includes('Resend OTP')
    );
    assert('verify-otp.html does not hardcode any plaintext OTP or mock success',
      !verifyOtpHtmlContent.includes('123456') &&
      !verifyOtpHtmlContent.includes('mockOtp')
    );

    const verifyOtpViewPath = path.join(__dirname, 'js/views/verifyOtpView.js');
    assert('Frontend view verifyOtpView.js exists on disk', fs.existsSync(verifyOtpViewPath));
    const verifyOtpViewContent = fs.readFileSync(verifyOtpViewPath, 'utf8');
    assert('verifyOtpView.js supports pasting 6-digit codes',
      verifyOtpViewContent.includes('paste') &&
      verifyOtpViewContent.includes('clipboardData')
    );
    assert('verifyOtpView.js masks email addresses for privacy',
      verifyOtpViewContent.includes('maskEmail')
    );
    assert('verifyOtpView.js calls authService.verifyOtp and authService.resendOtp',
      verifyOtpViewContent.includes('authService.verifyOtp') &&
      verifyOtpViewContent.includes('authService.resendOtp')
    );

    const authServicePath = path.join(__dirname, 'js/services/authService.js');
    const authServiceContent = fs.readFileSync(authServicePath, 'utf8');
    assert('authService.js provides verifyOtp and resendOtp endpoints',
      authServiceContent.includes('verifyOtp') &&
      authServiceContent.includes('resendOtp') &&
      authServiceContent.includes('/auth/verify-otp') &&
      authServiceContent.includes('/auth/resend-otp')
    );

    const registerViewPath = path.join(__dirname, 'js/views/registerView.js');
    const registerViewContent = fs.readFileSync(registerViewPath, 'utf8');
    assert('registerView.js redirects to verify-otp.html after registration',
      registerViewContent.includes('verify-otp.html?email=')
    );

    const authCssPath = path.join(__dirname, 'css/pages/auth.css');
    const authCssContent = fs.readFileSync(authCssPath, 'utf8');
    assert('auth.css styles OTP digit inputs, expiry badge, and resend button',
      authCssContent.includes('.otp-digit-input') &&
      authCssContent.includes('.otp-inputs-wrapper') &&
      authCssContent.includes('.otp-timer-badge') &&
      authCssContent.includes('.resend-btn-action')
    );

    // --- EKAGRA Password Setup Flow UI Checks ---
    const registerHtmlPath = path.join(__dirname, 'register.html');
    const registerHtmlContent = fs.readFileSync(registerHtmlPath, 'utf8');
    assert('register.html contains Full Name and Email Address only (no password input)',
      registerHtmlContent.includes('id="fullName"') &&
      registerHtmlContent.includes('id="email"') &&
      !registerHtmlContent.includes('id="password"') &&
      !registerHtmlContent.includes('type="password"') &&
      registerHtmlContent.includes('Continue')
    );

    assert('verifyOtpView.js stores setupToken in sessionStorage and navigates to set-password.html',
      verifyOtpViewContent.includes('ekagra_setup_token') &&
      verifyOtpViewContent.includes('set-password.html?email=')
    );

    const setPasswordHtmlPath = path.join(__dirname, 'set-password.html');
    assert('Frontend template set-password.html exists on disk', fs.existsSync(setPasswordHtmlPath));
    const setPasswordHtmlContent = fs.readFileSync(setPasswordHtmlPath, 'utf8');
    assert('set-password.html includes EKAGRA brand symbol and title',
      setPasswordHtmlContent.includes('assets/brand/ekagra-symbol.svg') &&
      setPasswordHtmlContent.includes('EKAGRA')
    );
    assert('set-password.html includes heading "Set your password"',
      setPasswordHtmlContent.includes('Set your password')
    );
    assert('set-password.html includes password and confirmPassword inputs',
      setPasswordHtmlContent.includes('id="password"') &&
      setPasswordHtmlContent.includes('id="confirmPassword"')
    );
    assert('set-password.html includes Complete Registration button',
      setPasswordHtmlContent.includes('Complete Registration')
    );

    const setPasswordViewPath = path.join(__dirname, 'js/views/setPasswordView.js');
    assert('Frontend view setPasswordView.js exists on disk', fs.existsSync(setPasswordViewPath));
    const setPasswordViewContent = fs.readFileSync(setPasswordViewPath, 'utf8');
    assert('setPasswordView.js verifies setupToken, calls completeRegistration, and redirects to login.html',
      setPasswordViewContent.includes('ekagra_setup_token') &&
      setPasswordViewContent.includes('completeRegistration') &&
      setPasswordViewContent.includes('login.html?registered=true')
    );
    assert('authService.js provides completeRegistration endpoint',
      authServiceContent.includes('completeRegistration') &&
      authServiceContent.includes('/auth/complete-registration')
    );

    // --- UI Bug Audit Regression Tests ---
    console.log('\n--- Live UI Bug Audit Regression Checks ---');

    // Regression 1: Form Feedback Error styling & input validation
    const formsCssPath = path.join(__dirname, 'css/components/forms.css');
    const formsCssContent = fs.readFileSync(formsCssPath, 'utf8');
    assert('forms.css hides .form-feedback-error by default and reveals it on .is-invalid',
      formsCssContent.includes('.form-feedback-error') &&
      formsCssContent.includes('display: none') &&
      formsCssContent.includes('.is-invalid')
    );

    const validationJsPath = path.join(__dirname, 'js/utils/validation.js');
    const validationJsContent = fs.readFileSync(validationJsPath, 'utf8');
    assert('validation.js exports clearInputValidation and setInputInvalid',
      validationJsContent.includes('export function clearInputValidation') &&
      validationJsContent.includes('export function setInputInvalid')
    );

    const regViewAuditPath = path.join(__dirname, 'js/views/registerView.js');
    const regViewAuditContent = fs.readFileSync(regViewAuditPath, 'utf8');
    assert('registerView.js registers input listeners to clear errors and enforces min name length 2',
      regViewAuditContent.includes('clearInputValidation') &&
      regViewAuditContent.includes('fullName.length < 2') &&
      regViewAuditContent.includes('setButtonLoading') &&
      regViewAuditContent.includes('resetButtonLoading')
    );

    // Regression 2: Clean API endpoint URLs without double /api prefix
    const settingsViewPath = path.join(__dirname, 'js/views/settingsView.js');
    const settingsViewContent = fs.readFileSync(settingsViewPath, 'utf8');
    assert('settingsView.js calls clean endpoints without duplicate /api/api prefix',
      !settingsViewContent.includes('${API_BASE_URL}/api/') &&
      settingsViewContent.includes('${API_BASE_URL}/profile') &&
      settingsViewContent.includes('${API_BASE_URL}/settings')
    );

    const calendarViewPath = path.join(__dirname, 'js/views/calendarView.js');
    const calendarViewContent = fs.readFileSync(calendarViewPath, 'utf8');
    assert('calendarView.js does not contain duplicate /api/api/settings URL',
      !calendarViewContent.includes('${API_BASE_URL}/api/settings') &&
      calendarViewContent.includes('${API_BASE_URL}/settings')
    );

    // Regression 3: Data Quality runtime crash prevention
    const dqViewAuditPath = path.join(__dirname, 'js/views/dataQualityView.js');
    const dqViewAuditContent = fs.readFileSync(dqViewAuditPath, 'utf8');
    assert('dataQualityView.js provides extractFindingsList to safely handle items and issues arrays',
      dqViewAuditContent.includes('extractFindingsList') &&
      dqViewAuditContent.includes('Array.isArray(data.items)') &&
      dqViewAuditContent.includes('Array.isArray(data.issues)')
    );

    // Regression 4: Mojibake elimination in target views
    const coachHtmlContent = fs.readFileSync(path.join(__dirname, 'coach.html'), 'utf8');
    assert('coach.html contains clean UTF-8 emojis and no mojibake',
      !coachHtmlContent.includes('Ã') &&
      !coachHtmlContent.includes('ðŸ') &&
      !coachHtmlContent.includes('â€')
    );

    const plannerHtmlContent = fs.readFileSync(path.join(__dirname, 'planner.html'), 'utf8');
    assert('planner.html contains clean UTF-8 emojis and no mojibake',
      !plannerHtmlContent.includes('Ã') &&
      !plannerHtmlContent.includes('ðŸ') &&
      !plannerHtmlContent.includes('âš')
    );

    const achievementsHtmlContent = fs.readFileSync(path.join(__dirname, 'achievements.html'), 'utf8');
    assert('achievements.html contains clean UTF-8 emojis and no mojibake',
      !achievementsHtmlContent.includes('Ã') &&
      !achievementsHtmlContent.includes('ðŸ') &&
      !achievementsHtmlContent.includes('âš')
    );

    const dataQualityHtmlContent = fs.readFileSync(path.join(__dirname, 'data-quality.html'), 'utf8');
    assert('data-quality.html contains clean UTF-8 emojis and no mojibake',
      !dataQualityHtmlContent.includes('Ã') &&
      !dataQualityHtmlContent.includes('ðŸ') &&
      !dataQualityHtmlContent.includes('âš')
    );

    const learningHtmlContent = fs.readFileSync(path.join(__dirname, 'learning.html'), 'utf8');
    assert('learning.html contains clean UTF-8 icons and zero mojibake',
      !learningHtmlContent.includes('Ã') &&
      !learningHtmlContent.includes('ðŸ') &&
      !learningHtmlContent.includes('â') &&
      learningHtmlContent.includes('📅') &&
      learningHtmlContent.includes('⏱️') &&
      learningHtmlContent.includes('📝') &&
      learningHtmlContent.includes('📚') &&
      learningHtmlContent.includes('🎯')
    );

    const timelineHtmlContent = fs.readFileSync(path.join(__dirname, 'timeline.html'), 'utf8');
    assert('timeline.html contains clean UTF-8 icons and zero mojibake',
      !timelineHtmlContent.includes('Ã') &&
      !timelineHtmlContent.includes('ðŸ') &&
      !timelineHtmlContent.includes('â') &&
      timelineHtmlContent.includes('📚') &&
      timelineHtmlContent.includes('💻') &&
      timelineHtmlContent.includes('🔥') &&
      timelineHtmlContent.includes('💪') &&
      timelineHtmlContent.includes('🥗') &&
      timelineHtmlContent.includes('⚖️') &&
      timelineHtmlContent.includes('🎯')
    );

    const backupHtmlContent = fs.readFileSync(path.join(__dirname, 'backup.html'), 'utf8');
    assert('backup.html contains clean UTF-8 icons and zero mojibake',
      !backupHtmlContent.includes('Ã') &&
      !backupHtmlContent.includes('ðŸ') &&
      !backupHtmlContent.includes('â') &&
      backupHtmlContent.includes('📚') &&
      backupHtmlContent.includes('⏱️') &&
      backupHtmlContent.includes('💻') &&
      backupHtmlContent.includes('🎯') &&
      backupHtmlContent.includes('🥗')
    );

    const reportsHtmlContent = fs.readFileSync(path.join(__dirname, 'reports.html'), 'utf8');
    assert('reports.html contains clean UTF-8 icons and zero mojibake',
      !reportsHtmlContent.includes('Ã') &&
      !reportsHtmlContent.includes('ðŸ') &&
      !reportsHtmlContent.includes('â') &&
      reportsHtmlContent.includes('📈') &&
      reportsHtmlContent.includes('📉') &&
      reportsHtmlContent.includes('🎯') &&
      reportsHtmlContent.includes('📚')
    );

    const nutritionHtmlContent = fs.readFileSync(path.join(__dirname, 'nutrition.html'), 'utf8');
    assert('nutrition.html contains clean UTF-8 icons and zero mojibake',
      !nutritionHtmlContent.includes('Ã') &&
      !nutritionHtmlContent.includes('ðŸ') &&
      !nutritionHtmlContent.includes('â') &&
      nutritionHtmlContent.includes('🥗') &&
      nutritionHtmlContent.includes('📖') &&
      nutritionHtmlContent.includes('📊')
    );

    const fitnessHtmlContent = fs.readFileSync(path.join(__dirname, 'fitness.html'), 'utf8');
    assert('fitness.html contains clean UTF-8 icons and zero mojibake',
      !fitnessHtmlContent.includes('Ã') &&
      !fitnessHtmlContent.includes('ðŸ') &&
      !fitnessHtmlContent.includes('â') &&
      fitnessHtmlContent.includes('⚡') &&
      fitnessHtmlContent.includes('📅') &&
      fitnessHtmlContent.includes('⏱️') &&
      fitnessHtmlContent.includes('📊') &&
      fitnessHtmlContent.includes('🏋️')
    );

    const goalsHtmlContent = fs.readFileSync(path.join(__dirname, 'goals.html'), 'utf8');
    assert('goals.html contains clean UTF-8 icons and zero mojibake',
      !goalsHtmlContent.includes('Ã') &&
      !goalsHtmlContent.includes('ðŸ') &&
      !goalsHtmlContent.includes('â') &&
      goalsHtmlContent.includes('🎯') &&
      goalsHtmlContent.includes('🏆') &&
      goalsHtmlContent.includes('⏳') &&
      goalsHtmlContent.includes('📈')
    );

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
