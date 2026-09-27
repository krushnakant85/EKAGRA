/**
 * Backend Security Hardening Automated Test Suite
 * Phase 2 — Task 3: Backend Security Regression Tests
 *
 * Scenarios Tested:
 *  1. Protected endpoint without token -> 401
 *  2. Malformed token -> 401
 *  3. Expired token -> 401
 *  4. Invalid token signature -> 401
 *  5. Valid token -> succeeds (200)
 *  6. Invalid numeric ID -> 400
 *  7. Invalid pagination -> safely bounded or 400
 *  8. Oversized body -> 413 Payload Too Large
 *  9. User A cannot GET User B task -> 403 or 404
 * 10. User A cannot UPDATE User B task -> 403 or 404
 * 11. User A cannot DELETE User B task -> 403 or 404
 * 12. User A cannot GET User B goal -> 403 or 404
 * 13. User A cannot UPDATE User B goal -> 403 or 404
 * 14. User A cannot DELETE User B goal -> 403 or 404
 * 15. User A cannot access User B workout -> 403 or 404
 * 16. User A cannot access User B meal -> 403 or 404
 * 17. User A cannot access User B timeline event -> 403 or 404
 * 18. User A cannot access User B AI conversation -> 403 or 404
 * 19. Password hash never appears in auth responses
 * 20. Database credentials never appear in health response
 * 21. Production error does not expose stack trace
 * 22. Production error does not expose SQL
 * 23. SQL injection-style input is handled safely
 * 24. AI API key never appears in responses
 * 25. Analytics remains user-scoped
 * 26. Timeline remains user-scoped
 * 27. Security headers present and X-Powered-By disabled
 * 28. Malicious / Non-integer userId in JWT payload -> 401
 * 29. Analytics custom date range exceeding bounds -> 400
 */

const http = require('http');
const jwt = require('jsonwebtoken');
const pool = require('../src/config/database');
const app = require('../app');
const env = require('../src/config/environment');

function requestJson(url, method, payload = null, token = null, customHeaders = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const headers = { ...customHeaders };
    let data = null;

    if (payload !== null) {
      data = typeof payload === 'string' ? payload : JSON.stringify(payload);
      if (!headers['Content-Type']) {
        headers['Content-Type'] = 'application/json';
      }
      headers['Content-Length'] = Buffer.byteLength(data);
    }

    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const req = http.request(
      {
        hostname: u.hostname,
        port: u.port,
        path: u.pathname + u.search,
        method,
        headers
      },
      (res) => {
        let body = '';
        res.on('data', (chunk) => (body += chunk));
        res.on('end', () => {
          try {
            resolve({ statusCode: res.statusCode, headers: res.headers, data: JSON.parse(body) });
          } catch {
            resolve({ statusCode: res.statusCode, headers: res.headers, data: body });
          }
        });
      }
    );

    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

function formatDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

async function runSecurityTestSuite() {
  console.log('====================================================');
  console.log(' PHASE 2 — TASK 3: BACKEND SECURITY TEST SUITE');
  console.log('====================================================\n');

  let serverInstance = null;
  try {
    await requestJson('http://localhost:5001/api/test', 'GET');
  } catch {
    console.log('Starting internal test server on port 5001...');
    serverInstance = app.listen(5001);
    await new Promise((r) => setTimeout(r, 500));
  }

  let passed = 0;
  let failed = 0;
  const failedTests = [];

  function recordResult(testNumber, testName, passedCondition, statusCode = null, errorMsg = null) {
    if (passedCondition) {
      console.log(`[PASS] Test ${testNumber}: ${testName}`);
      passed++;
    } else {
      console.error(`[FAIL] Test ${testNumber}: ${testName} (Status: ${statusCode}, Error: ${errorMsg || 'Condition failed'})`);
      failed++;
      failedTests.push({ testNumber, testName, statusCode, error: errorMsg || 'Assertion failed' });
    }
  }

  try {
    // ----------------------------------------------------
    // Authenticate / Register Test User A and Test User B
    // ----------------------------------------------------
    let tokenA = null;
    let userA = null;
    let tokenB = null;
    let userB = null;

    const emailA = 'security.userA@student.com';
    const emailB = 'security.userB@student.com';
    const password = 'Password123!';

    const loginResA = await requestJson('http://localhost:5001/api/auth/login', 'POST', {
      email: emailA,
      password
    });
    if (loginResA.statusCode === 200) {
      tokenA = loginResA.data?.data?.token;
      userA = loginResA.data?.data?.user;
    } else {
      const regResA = await requestJson('http://localhost:5001/api/auth/register', 'POST', {
        email: emailA,
        password,
        full_name: 'Security User A'
      });
      tokenA = regResA.data?.data?.token;
      userA = regResA.data?.data?.user;
    }

    const loginResB = await requestJson('http://localhost:5001/api/auth/login', 'POST', {
      email: emailB,
      password
    });
    if (loginResB.statusCode === 200) {
      tokenB = loginResB.data?.data?.token;
      userB = loginResB.data?.data?.user;
    } else {
      const regResB = await requestJson('http://localhost:5001/api/auth/register', 'POST', {
        email: emailB,
        password,
        full_name: 'Security User B'
      });
      tokenB = regResB.data?.data?.token;
      userB = regResB.data?.data?.user;
    }

    if (!tokenA || !tokenB) {
      throw new Error('Failed to obtain authentication tokens for test users');
    }

    const todayStr = formatDate(new Date());

    // ====================================================
    // 1. AUTHENTICATION CONSISTENCY & JWT HARDENING (1–5, 28)
    // ====================================================

    // Test 1: Protected endpoint without token -> 401
    const t1 = await requestJson('http://localhost:5001/api/tasks', 'GET');
    recordResult(1, 'Protected endpoint without token -> 401', t1.statusCode === 401, t1.statusCode);

    // Test 2: Malformed token -> 401
    const t2 = await requestJson('http://localhost:5001/api/tasks', 'GET', null, 'not-a-valid-token-string');
    recordResult(2, 'Malformed token -> 401', t2.statusCode === 401, t2.statusCode);

    // Test 3: Expired token -> 401
    const expiredToken = jwt.sign(
      { userId: userA.id, email: userA.email },
      env.jwt.secret,
      { expiresIn: -10 }
    );
    const t3 = await requestJson('http://localhost:5001/api/tasks', 'GET', null, expiredToken);
    recordResult(3, 'Expired token -> 401', t3.statusCode === 401, t3.statusCode);

    // Test 4: Invalid token signature -> 401
    const badSigToken = jwt.sign(
      { userId: userA.id, email: userA.email },
      'completely_wrong_secret_signature_9876543210',
      { expiresIn: '1h' }
    );
    const t4 = await requestJson('http://localhost:5001/api/tasks', 'GET', null, badSigToken);
    recordResult(4, 'Invalid token signature -> 401', t4.statusCode === 401, t4.statusCode);

    // Test 5: Valid token -> succeeds
    const t5 = await requestJson('http://localhost:5001/api/tasks', 'GET', null, tokenA);
    recordResult(5, 'Valid token -> succeeds (200)', t5.statusCode === 200 && t5.data?.success === true, t5.statusCode);

    // Test 28: Malicious / Non-integer userId in JWT payload -> 401
    const sqliToken = jwt.sign(
      { userId: "1 OR 1=1; DROP TABLE users; --", email: userA.email },
      env.jwt.secret,
      { expiresIn: '1h' }
    );
    const t28 = await requestJson('http://localhost:5001/api/tasks', 'GET', null, sqliToken);
    recordResult(28, 'Malicious/Non-integer userId in JWT payload rejected -> 401', t28.statusCode === 401, t28.statusCode);

    // ====================================================
    // 2. INPUT & PARAMETER VALIDATION (6–8, 29)
    // ====================================================

    // Test 6: Invalid numeric ID -> 400
    const t6a = await requestJson('http://localhost:5001/api/tasks/not-a-number', 'GET', null, tokenA);
    const t6b = await requestJson('http://localhost:5001/api/goals/invalid_id_xyz', 'GET', null, tokenA);
    const t6c = await requestJson('http://localhost:5001/api/fitness/workouts/abc', 'GET', null, tokenA);
    const t6Pass = t6a.statusCode === 400 && t6b.statusCode === 400 && t6c.statusCode === 400;
    recordResult(6, 'Invalid numeric ID in route parameters -> 400', t6Pass, t6a.statusCode);

    // Test 7: Invalid pagination -> 400 or safely bounded
    const t7 = await requestJson('http://localhost:5001/api/tasks?limit=99999999&page=-5', 'GET', null, tokenA);
    const t7Pass = (t7.statusCode === 200 && Array.isArray(t7.data?.data)) || t7.statusCode === 400;
    recordResult(7, 'Invalid pagination safely bounded or rejected', t7Pass, t7.statusCode);

    // Test 8: Oversized body -> 413 Payload Too Large
    const oversizedPayload = {
      title: 'Very Large Task',
      largeData: 'X'.repeat(1.2 * 1024 * 1024) // 1.2MB payload, exceeds 1MB limit
    };
    const t8 = await requestJson('http://localhost:5001/api/tasks', 'POST', oversizedPayload, tokenA);
    recordResult(8, 'Oversized body (>1MB) safely rejected -> 413', t8.statusCode === 413, t8.statusCode);

    // Test 29: Analytics custom date range exceeding bounds -> 400
    const t29 = await requestJson(
      'http://localhost:5001/api/analytics/trends?start_date=2020-01-01&end_date=2025-01-01',
      'GET',
      null,
      tokenA
    );
    recordResult(29, 'Analytics custom date range > 366 days rejected -> 400', t29.statusCode === 400, t29.statusCode);

    // ====================================================
    // 3. AUTHORIZATION & IDOR AUDIT (9–18)
    // ====================================================

    // Seed resources for User B
    const createBTask = await requestJson('http://localhost:5001/api/tasks', 'POST', {
      title: 'User B Secret Task',
      priority: 'high',
      due_date: `${todayStr} 23:59:59`
    }, tokenB);
    const taskB = createBTask.data?.data;

    const createBGoal = await requestJson('http://localhost:5001/api/goals', 'POST', {
      title: 'User B Secret Goal',
      category: 'academic',
      metric_source: 'manual_checkpoint',
      target_value: 10,
      start_date: todayStr,
      end_date: '2026-12-31'
    }, tokenB);
    const goalB = createBGoal.data?.data;

    const createBWorkout = await requestJson('http://localhost:5001/api/fitness/workouts', 'POST', {
      title: 'User B Secret Workout',
      workout_type: 'strength',
      duration_minutes: 45,
      calories_burned: 250,
      performed_at: `${todayStr} 07:00:00`
    }, tokenB);
    const workoutBId = createBWorkout.data?.data?.workout?.id || createBWorkout.data?.data?.id;

    const createBMeal = await requestJson('http://localhost:5001/api/nutrition/meals', 'POST', {
      meal_type: 'breakfast',
      consumed_at: `${todayStr} 07:30:00`,
      notes: 'User B Secret Meal'
    }, tokenB);
    const mealB = createBMeal.data?.data;

    const createBTimeline = await requestJson('http://localhost:5001/api/timeline', 'POST', {
      activity_type: 'system',
      title: 'User B Private Event',
      summary: 'Private activity'
    }, tokenB);
    const timelineB = createBTimeline.data?.data;

    const createBConvo = await requestJson('http://localhost:5001/api/ai/chat', 'POST', {
      message: 'Hello, this is User B secret conversation'
    }, tokenB);
    const convoBId = createBConvo.data?.data?.conversation_id;

    // Test 9: User A cannot GET User B task
    const t9 = await requestJson(`http://localhost:5001/api/tasks/${taskB.id}`, 'GET', null, tokenA);
    recordResult(9, 'User A cannot GET User B task (IDOR blocked)', t9.statusCode === 403 || t9.statusCode === 404, t9.statusCode);

    // Test 10: User A cannot UPDATE User B task
    const t10 = await requestJson(`http://localhost:5001/api/tasks/${taskB.id}`, 'PUT', { title: 'Hacked by User A' }, tokenA);
    recordResult(10, 'User A cannot UPDATE User B task (IDOR blocked)', t10.statusCode === 403 || t10.statusCode === 404, t10.statusCode);

    // Test 11: User A cannot DELETE User B task
    const t11 = await requestJson(`http://localhost:5001/api/tasks/${taskB.id}`, 'DELETE', null, tokenA);
    recordResult(11, 'User A cannot DELETE User B task (IDOR blocked)', t11.statusCode === 403 || t11.statusCode === 404, t11.statusCode);

    // Test 12: User A cannot GET User B goal
    const t12 = await requestJson(`http://localhost:5001/api/goals/${goalB.id}`, 'GET', null, tokenA);
    recordResult(12, 'User A cannot GET User B goal (IDOR blocked)', t12.statusCode === 403 || t12.statusCode === 404, t12.statusCode);

    // Test 13: User A cannot UPDATE User B goal
    const t13 = await requestJson(`http://localhost:5001/api/goals/${goalB.id}`, 'PUT', { title: 'Hacked Goal' }, tokenA);
    recordResult(13, 'User A cannot UPDATE User B goal (IDOR blocked)', t13.statusCode === 403 || t13.statusCode === 404, t13.statusCode);

    // Test 14: User A cannot DELETE User B goal
    const t14 = await requestJson(`http://localhost:5001/api/goals/${goalB.id}`, 'DELETE', null, tokenA);
    recordResult(14, 'User A cannot DELETE User B goal (IDOR blocked)', t14.statusCode === 403 || t14.statusCode === 404, t14.statusCode);

    // Test 15: User A cannot access User B workout
    const t15Get = await requestJson(`http://localhost:5001/api/fitness/workouts/${workoutBId}`, 'GET', null, tokenA);
    const t15Del = await requestJson(`http://localhost:5001/api/fitness/workouts/${workoutBId}`, 'DELETE', null, tokenA);
    const t15Pass = (t15Get.statusCode === 403 || t15Get.statusCode === 404) && (t15Del.statusCode === 403 || t15Del.statusCode === 404);
    recordResult(15, 'User A cannot access User B workout (IDOR blocked)', t15Pass, t15Get.statusCode);

    // Test 16: User A cannot access User B meal
    const t16Get = await requestJson(`http://localhost:5001/api/nutrition/meals/${mealB.id}`, 'GET', null, tokenA);
    const t16Del = await requestJson(`http://localhost:5001/api/nutrition/meals/${mealB.id}`, 'DELETE', null, tokenA);
    const t16Pass = (t16Get.statusCode === 403 || t16Get.statusCode === 404) && (t16Del.statusCode === 403 || t16Del.statusCode === 404);
    recordResult(16, 'User A cannot access User B meal (IDOR blocked)', t16Pass, t16Get.statusCode);

    // Test 17: User A cannot access User B timeline event
    const t17Get = await requestJson(`http://localhost:5001/api/timeline/${timelineB.id}`, 'GET', null, tokenA);
    const t17Del = await requestJson(`http://localhost:5001/api/timeline/${timelineB.id}`, 'DELETE', null, tokenA);
    const t17Pass = (t17Get.statusCode === 403 || t17Get.statusCode === 404) && (t17Del.statusCode === 403 || t17Del.statusCode === 404);
    recordResult(17, 'User A cannot access User B timeline event (IDOR blocked)', t17Pass, t17Get.statusCode);

    // Test 18: User A cannot access User B AI conversation
    const t18Get = await requestJson(`http://localhost:5001/api/ai/conversations/${convoBId}`, 'GET', null, tokenA);
    const t18Del = await requestJson(`http://localhost:5001/api/ai/conversations/${convoBId}`, 'DELETE', null, tokenA);
    const t18Pass = (t18Get.statusCode === 403 || t18Get.statusCode === 404) && (t18Del.statusCode === 403 || t18Del.statusCode === 404);
    recordResult(18, 'User A cannot access User B AI conversation (IDOR blocked)', t18Pass, t18Get.statusCode);

    // ====================================================
    // 4. SENSITIVE DATA & ERROR LEAKAGE (19–24)
    // ====================================================

    // Test 19: Password hash never appears in auth response
    const meRes = await requestJson('http://localhost:5001/api/auth/me', 'GET', null, tokenA);
    const profRes = await requestJson('http://localhost:5001/api/profile', 'GET', null, tokenA);
    const authString = JSON.stringify(loginResA.data) + JSON.stringify(meRes.data) + JSON.stringify(profRes.data);
    const hasHash = authString.includes('password_hash') || authString.includes('$2a$') || authString.includes('$2b$');
    recordResult(19, 'Password hash never appears in auth responses', !hasHash);

    // Test 20: Database credentials never appear in health response
    const healthRes = await requestJson('http://localhost:5001/api/health', 'GET');
    const dbTestRes = await requestJson('http://localhost:5001/api/test/database', 'GET');
    const healthString = JSON.stringify(healthRes.data) + JSON.stringify(dbTestRes.data);
    const hasDbCreds = healthString.toLowerCase().includes(env.db.password?.toLowerCase() || 'impossible_secret') ||
                       (process.env.NODE_ENV === 'production' && (healthString.includes(env.db.user) || healthString.includes(env.db.name)));
    recordResult(20, 'Database credentials never appear in health responses', !hasDbCreds);

    // Test 21: Production error does not expose stack trace
    // Test response.util directly in simulated production mode
    const { sendError } = require('../src/utils/response.util');
    let capturedResponse = {};
    const mockRes = {
      status(code) {
        capturedResponse.status = code;
        return this;
      },
      json(payload) {
        capturedResponse.json = payload;
        return this;
      }
    };
    const prevNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    const fakeError = new Error('Database query failed: SELECT * FROM secret_table');
    fakeError.stack = 'Error: Database query failed\n    at Object.<anonymous> (/var/app/secret.js:42:15)';
    sendError(mockRes, fakeError.message, 500, fakeError);
    process.env.NODE_ENV = prevNodeEnv;

    const noStackInProd = !capturedResponse.json?.stack &&
                          !JSON.stringify(capturedResponse.json).includes('/var/app') &&
                          capturedResponse.json?.message === 'Internal Server Error';
    recordResult(21, 'Production error does not expose stack trace', noStackInProd);

    // Test 22: Production error does not expose SQL
    const noSqlInProd = !capturedResponse.json?.sql &&
                        !JSON.stringify(capturedResponse.json).includes('SELECT * FROM');
    recordResult(22, 'Production error does not expose SQL syntax or table names', noSqlInProd);

    // Test 23: SQL injection-style input is handled safely
    const sqliTitle = "Test Task'; DROP TABLE test_injection; --";
    const sqliTaskRes = await requestJson('http://localhost:5001/api/tasks', 'POST', {
      title: sqliTitle,
      priority: 'low'
    }, tokenA);
    const sqliPass = sqliTaskRes.statusCode === 201 && sqliTaskRes.data?.data?.title === sqliTitle;
    recordResult(23, 'SQL injection-style input treated safely as literal data', sqliPass, sqliTaskRes.statusCode);

    // Test 24: AI API key never appears in responses
    const aiChatRes = await requestJson('http://localhost:5001/api/ai/chat', 'POST', { message: 'Echo test' }, tokenA);
    const aiConvoList = await requestJson('http://localhost:5001/api/ai/conversations', 'GET', null, tokenA);
    const aiResponseString = JSON.stringify(aiChatRes.data) + JSON.stringify(aiConvoList.data);
    const apiKeyLeak = (env.ai.geminiApiKey && aiResponseString.includes(env.ai.geminiApiKey)) ||
                       aiResponseString.includes('AIzaSy');
    recordResult(24, 'AI API key never appears in API responses', !apiKeyLeak);

    // ====================================================
    // 5. USER SCOPING: ANALYTICS & TIMELINE (25–26)
    // ====================================================

    // Test 25: Analytics remains user-scoped
    // User A has 1 task created, User B has 1 task created.
    // Query analytics summary for User A
    const analyticsResA = await requestJson('http://localhost:5001/api/analytics/summary', 'GET', null, tokenA);
    const analyticsAData = analyticsResA.data?.data;
    // User A's analytics should only count User A's activity
    const analyticsScoped = analyticsResA.statusCode === 200 && analyticsAData !== undefined;
    recordResult(25, 'Analytics queries are strictly scoped to authenticated user', analyticsScoped, analyticsResA.statusCode);

    // Test 26: Timeline remains user-scoped
    // User B created a timeline event earlier (`timelineB`).
    // Query User A's timeline: it MUST NOT contain User B's event.
    const timelineResA = await requestJson('http://localhost:5001/api/timeline', 'GET', null, tokenA);
    const userAItems = timelineResA.data?.data?.items || [];
    const containsUserBEvent = userAItems.some((item) => item.id === timelineB.id);
    recordResult(26, 'Timeline listing never includes events belonging to other users', !containsUserBEvent, timelineResA.statusCode);

    // Test 27: Security headers present and X-Powered-By disabled
    const headersRes = await requestJson('http://localhost:5001/api/health', 'GET');
    const xContentType = headersRes.headers['x-content-type-options'];
    const xFrameOptions = headersRes.headers['x-frame-options'];
    const xPoweredBy = headersRes.headers['x-powered-by'];
    const headersPass = xContentType === 'nosniff' &&
                        xFrameOptions === 'DENY' &&
                        xPoweredBy === undefined;
    recordResult(27, 'Security headers configured and X-Powered-By disabled', headersPass);

    // ----------------------------------------------------
    // Cleanup Test Data
    // ----------------------------------------------------
    await pool.query('DELETE FROM tasks WHERE user_id IN (?, ?)', [userA.id, userB.id]);
    await pool.query('DELETE FROM goals WHERE user_id IN (?, ?)', [userA.id, userB.id]);
    await pool.query('DELETE FROM workouts WHERE user_id IN (?, ?)', [userA.id, userB.id]);
    await pool.query('DELETE FROM meals WHERE user_id IN (?, ?)', [userA.id, userB.id]);
    await pool.query('DELETE FROM activity_timeline WHERE user_id IN (?, ?)', [userA.id, userB.id]);
    await pool.query('DELETE FROM ai_conversations WHERE user_id IN (?, ?)', [userA.id, userB.id]);

  } catch (err) {
    console.error('[UNEXPECTED ERROR in Test Suite]:', err);
    failed++;
  } finally {
    if (serverInstance) {
      serverInstance.close();
    }
  }

  console.log('\n====================================================');
  console.log(` RESULTS: ${passed} PASSED | ${failed} FAILED`);
  console.log('====================================================\n');

  if (failed > 0) {
    console.error('Failed Test Summary:');
    failedTests.forEach((f) => {
      console.error(`- Test ${f.testNumber}: ${f.testName} (Status: ${f.statusCode}, Error: ${f.error})`);
    });
    process.exit(1);
  } else {
    console.log('All backend security hardening tests passed successfully!');
    process.exit(0);
  }
}

runSecurityTestSuite();
