/**
 * Frontend Authentication & Session Security Automated Test Suite
 * Tests client-side JWT expiration checking, session clearing,
 * logout bindings, and unauthenticated redirects.
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');

// Helper to construct a JWT for testing
function createTestJwt(payload) {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payloadStr = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = 'test_signature';
  return `${header}.${payloadStr}.${signature}`;
}

async function runTests() {
  console.log('====================================================');
  console.log(' STARTING FRONTEND AUTH & SESSION SECURITY TESTS');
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

  // Read authService source code to test decodeJwtPayload and isAuthenticated logic
  const authServiceSource = fs.readFileSync(
    path.resolve(__dirname, '../../frontend/js/services/authService.js'),
    'utf-8'
  );

  // Mock localStorage
  const storage = {};
  const mockLocalStorage = {
    getItem: (key) => (key in storage ? storage[key] : null),
    setItem: (key, val) => {
      storage[key] = String(val);
    },
    removeItem: (key) => {
      delete storage[key];
    },
    clear: () => {
      Object.keys(storage).forEach((k) => delete storage[k]);
    }
  };

  const TOKEN_KEY = 'studentLifeOSToken';
  const USER_KEY = 'studentLifeOSUser';

  // Import decodeJwtPayload from authService
  // Since authService imports apiClient with ES modules, we evaluate the decodeJwtPayload and AuthService class in our mock context
  const evaluatedContext = {};
  const strippedCode = authServiceSource
    .replace(/import\s+[^;]+;/g, '')
    .replace(/export\s+const\s+authService\s*=\s*new\s+AuthService\(\);/g, '')
    .replace(/export\s+function/g, 'function');

  const wrappedScript = new Function(
    'localStorage',
    'TOKEN_STORAGE_KEY',
    'USER_STORAGE_KEY',
    `
    ${strippedCode}
    return {
      decodeJwtPayload,
      authService: new AuthService()
    };
    `
  );

  const { decodeJwtPayload, authService } = wrappedScript(mockLocalStorage, TOKEN_KEY, USER_KEY);

  // -----------------------------------------------------------
  // TEST 1: No token exists -> isAuthenticated() === false
  // -----------------------------------------------------------
  mockLocalStorage.clear();
  const res1 = authService.isAuthenticated();
  recordResult(1, 'No token exists returns false', res1 === false);

  // -----------------------------------------------------------
  // TEST 2: Valid JWT with future exp -> isAuthenticated() === true
  // -----------------------------------------------------------
  mockLocalStorage.clear();
  const futureExp = Math.floor(Date.now() / 1000) + 3600; // 1 hour in future
  const validToken = createTestJwt({ userId: 101, email: 'test@student.edu', exp: futureExp });
  mockLocalStorage.setItem(TOKEN_KEY, validToken);
  mockLocalStorage.setItem(USER_KEY, JSON.stringify({ id: 101 }));
  const res2 = authService.isAuthenticated();
  recordResult(2, 'Valid JWT with future exp returns true', res2 === true && mockLocalStorage.getItem(TOKEN_KEY) === validToken);

  // -----------------------------------------------------------
  // TEST 3: Expired JWT -> isAuthenticated() === false and cleared
  // -----------------------------------------------------------
  mockLocalStorage.clear();
  const pastExp = Math.floor(Date.now() / 1000) - 300; // 5 minutes ago
  const expiredToken = createTestJwt({ userId: 102, email: 'expired@student.edu', exp: pastExp });
  mockLocalStorage.setItem(TOKEN_KEY, expiredToken);
  mockLocalStorage.setItem(USER_KEY, JSON.stringify({ id: 102 }));
  const res3 = authService.isAuthenticated();
  const tokenAfterExpired = mockLocalStorage.getItem(TOKEN_KEY);
  const userAfterExpired = mockLocalStorage.getItem(USER_KEY);
  recordResult(
    3,
    'Expired JWT returns false and clears token and user storage',
    res3 === false && tokenAfterExpired === null && userAfterExpired === null
  );

  // -----------------------------------------------------------
  // TEST 4: Malformed JWT (invalid format) -> returns false and cleared
  // -----------------------------------------------------------
  mockLocalStorage.clear();
  const malformedToken = 'not.a.valid.jwt.token';
  mockLocalStorage.setItem(TOKEN_KEY, malformedToken);
  mockLocalStorage.setItem(USER_KEY, JSON.stringify({ id: 103 }));
  const res4 = authService.isAuthenticated();
  const tokenAfterMalformed = mockLocalStorage.getItem(TOKEN_KEY);
  recordResult(
    4,
    'Malformed JWT returns false and removes invalid token',
    res4 === false && tokenAfterMalformed === null
  );

  // -----------------------------------------------------------
  // TEST 5: JWT with invalid JSON payload -> returns false, no exception
  // -----------------------------------------------------------
  mockLocalStorage.clear();
  const header = Buffer.from('{"alg":"none"}').toString('base64url');
  const badPayload = Buffer.from('this is not json { [ }').toString('base64url');
  const brokenPayloadToken = `${header}.${badPayload}.sig`;
  mockLocalStorage.setItem(TOKEN_KEY, brokenPayloadToken);
  let caughtException = false;
  let res5 = null;
  try {
    res5 = authService.isAuthenticated();
  } catch (err) {
    caughtException = true;
  }
  recordResult(
    5,
    'JWT with malformed payload returns false without throwing exception',
    caughtException === false && res5 === false && mockLocalStorage.getItem(TOKEN_KEY) === null
  );

  // -----------------------------------------------------------
  // TEST 6: Logout button on Timeline view
  // -----------------------------------------------------------
  const timelineViewSource = fs.readFileSync(
    path.resolve(__dirname, '../../frontend/js/views/timelineView.js'),
    'utf-8'
  );
  const timelineHtml = fs.readFileSync(
    path.resolve(__dirname, '../../frontend/timeline.html'),
    'utf-8'
  );

  const timelineHasLogoutButton = timelineHtml.includes('id="logout-btn"') || timelineHtml.includes('id="logoutBtn"');
  const timelineBindsLogout = timelineViewSource.includes('authService.logout()') &&
    (timelineViewSource.includes('logoutBtn') || timelineViewSource.includes('logoutBtnEl') || timelineViewSource.includes('logout-btn'));
  recordResult(6, 'Logout button is bound in Timeline view', timelineHasLogoutButton && timelineBindsLogout);

  // -----------------------------------------------------------
  // TEST 7: Logout button on Analytics view
  // -----------------------------------------------------------
  const analyticsViewSource = fs.readFileSync(
    path.resolve(__dirname, '../../frontend/js/views/analyticsView.js'),
    'utf-8'
  );
  const analyticsHtml = fs.readFileSync(
    path.resolve(__dirname, '../../frontend/analytics.html'),
    'utf-8'
  );

  const analyticsHasLogoutButton = analyticsHtml.includes('id="logoutBtn"') || analyticsHtml.includes('id="logout-btn"');
  const analyticsBindsLogout = analyticsViewSource.includes('authService.logout()') &&
    (analyticsViewSource.includes('logoutBtn') || analyticsViewSource.includes('logout-btn'));
  recordResult(7, 'Logout button is bound in Analytics view', analyticsHasLogoutButton && analyticsBindsLogout);

  // -----------------------------------------------------------
  // TEST 8: Logout button on Coding view
  // -----------------------------------------------------------
  const codingViewSource = fs.readFileSync(
    path.resolve(__dirname, '../../frontend/js/views/codingView.js'),
    'utf-8'
  );
  const codingHtml = fs.readFileSync(
    path.resolve(__dirname, '../../frontend/coding.html'),
    'utf-8'
  );

  const codingHasLogoutButton = codingHtml.includes('id="logoutBtn"') || codingHtml.includes('id="logout-btn"');
  const codingBindsLogout = codingViewSource.includes('authService.logout()') &&
    (codingViewSource.includes('logoutBtn') || codingViewSource.includes('logout-btn'));
  recordResult(8, 'Logout button is bound in Coding view', codingHasLogoutButton && codingBindsLogout);

  // -----------------------------------------------------------
  // TEST 9: Unauthenticated Timeline access redirects to login.html
  // -----------------------------------------------------------
  const timelineRedirectMatchesLogin = timelineViewSource.includes("window.location.href = 'login.html'");
  const timelineRedirectDoesNotUseIndex = !timelineViewSource.includes("window.location.href = 'index.html'");
  recordResult(
    9,
    'Unauthenticated Timeline access redirects directly to login.html',
    timelineRedirectMatchesLogin && timelineRedirectDoesNotUseIndex
  );

  // -----------------------------------------------------------
  // TEST 10: Existing authenticated views all check isAuthenticated consistently
  // -----------------------------------------------------------
  const authenticatedViews = [
    'dashboardView.js',
    'learningView.js',
    'codingView.js',
    'tasksHabitsView.js',
    'goalsView.js',
    'fitnessView.js',
    'nutritionView.js',
    'weightCaloriesView.js',
    'analyticsView.js',
    'timelineView.js',
    'profileView.js'
  ];

  let allViewsConsistent = true;
  for (const viewFile of authenticatedViews) {
    const filePath = path.resolve(__dirname, '../../frontend/js/views', viewFile);
    if (!fs.existsSync(filePath)) {
      allViewsConsistent = false;
      break;
    }
    const content = fs.readFileSync(filePath, 'utf-8');
    const hasAuthGuard = content.includes('authService.isAuthenticated()');
    const redirectsToLogin = content.includes("window.location.href = 'login.html'");
    const hasLogoutBinding = content.includes('authService.logout()');
    if (!hasAuthGuard || !redirectsToLogin || !hasLogoutBinding) {
      allViewsConsistent = false;
      console.error(`Consistency failure in ${viewFile}: hasGuard=${hasAuthGuard}, redirectsToLogin=${redirectsToLogin}, hasLogout=${hasLogoutBinding}`);
      break;
    }
  }

  recordResult(
    10,
    'All 11 authenticated views consistently check isAuthenticated(), redirect to login.html, and bind logout()',
    allViewsConsistent
  );

  console.log('\n====================================================');
  console.log(` RESULTS: ${passed} PASSED, ${failed} FAILED (TOTAL 10)`);
  console.log('====================================================\n');

  if (failed === 0) {
    console.log('ALL FRONTEND AUTH & SESSION SECURITY TESTS PASSED PERFECTLY!\n');
    process.exit(0);
  } else {
    console.error('SOME TESTS FAILED:');
    failedTests.forEach((t) => console.error(` - Test ${t.testNumber}: ${t.testName}`));
    process.exit(1);
  }
}

runTests();
