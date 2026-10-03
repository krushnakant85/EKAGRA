/**
 * Dashboard Automated Test Suite
 * Comprehensive regression coverage for Dashboard Summary, Metrics Aggregation,
 * Date Handling, Empty State, User Isolation, and Security.
 */

const http = require('http');
const pool = require('../src/config/database');
const app = require('../app');
const { generateToken } = require('../src/utils/jwt.util');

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

function getTodayString() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

async function runDashboardTestSuite() {
  console.log('====================================================');
  console.log(' DASHBOARD AUTOMATED TEST SUITE');
  console.log('====================================================\n');

  let serverInstance = null;
  try {
    await requestJson('http://localhost:5001/api/health', 'GET');
  } catch {
    console.log('Starting internal test server on port 5001...');
    serverInstance = app.listen(5001);
    await new Promise((r) => setTimeout(r, 500));
  }

  let passed = 0;
  let failed = 0;
  const failedTests = [];
  const createdUserIds = [];

  function recordResult(testNumber, testName, condition, details = '') {
    if (condition) {
      console.log(`[PASS] Test ${testNumber}: ${testName}`);
      passed++;
    } else {
      console.error(`[FAIL] Test ${testNumber}: ${testName} - ${details}`);
      failed++;
      failedTests.push({ testNumber, testName, details });
    }
  }

  const uniqueSuffix = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
  const emailA = `dash_user_a_${uniqueSuffix}@example.com`;
  const emailB = `dash_user_b_${uniqueSuffix}@example.com`;
  const emailHistoryOnly = `dash_user_hist_${uniqueSuffix}@example.com`;

  let userAId = null;
  let tokenA = null;
  let userBId = null;
  let tokenB = null;
  let userHistId = null;
  let tokenHist = null;

  try {
    // 1. Create Active User A (with target calories = 2400)
    const [resA] = await pool.query(
      `INSERT INTO users (email, password_hash, full_name, target_calories_daily)
       VALUES (?, '$2a$10$abcdefghijklmnopqrstuv', 'Dashboard Alice', 2400)`,
      [emailA]
    );
    userAId = resA.insertId;
    createdUserIds.push(userAId);
    tokenA = generateToken({ userId: userAId });

    // 2. Create Empty User B
    const [resB] = await pool.query(
      `INSERT INTO users (email, password_hash, full_name)
       VALUES (?, '$2a$10$abcdefghijklmnopqrstuv', 'Dashboard Bob')`,
      [emailB]
    );
    userBId = resB.insertId;
    createdUserIds.push(userBId);
    tokenB = generateToken({ userId: userBId });

    // 3. Create History-Only User
    const [resHist] = await pool.query(
      `INSERT INTO users (email, password_hash, full_name)
       VALUES (?, '$2a$10$abcdefghijklmnopqrstuv', 'Historical User')`,
      [emailHistoryOnly]
    );
    userHistId = resHist.insertId;
    createdUserIds.push(userHistId);
    tokenHist = generateToken({ userId: userHistId });

    // Populate User A with Today's activity
    // a. Study session: 90 minutes completed today
    await pool.query(
      `INSERT INTO study_sessions (user_id, start_time, end_time, duration_minutes, status)
       VALUES (?, UTC_TIMESTAMP(), UTC_TIMESTAMP(), 90, 'completed')`,
      [userAId]
    );

    // b. Coding log: 150 minutes, 7 problems solved today
    await pool.query(
      `INSERT INTO coding_logs (user_id, platform, time_spent_minutes, problems_solved, log_date)
       VALUES (?, 'LeetCode', 150, 7, CURRENT_DATE())`,
      [userAId]
    );

    // c. Completed task today
    await pool.query(
      `INSERT INTO tasks (user_id, title, status, completed_at)
       VALUES (?, 'Finish Calculus Assignment', 'completed', NOW())`,
      [userAId]
    );

    // d. Completed habit today
    const [habitRes] = await pool.query(
      `INSERT INTO habits (user_id, title) VALUES (?, 'Morning Meditation')`,
      [userAId]
    );
    await pool.query(
      `INSERT INTO habit_logs (habit_id, user_id, log_date, status)
       VALUES (?, ?, CURRENT_DATE(), 'completed')`,
      [habitRes.insertId, userAId]
    );

    // e. Workout today
    await pool.query(
      `INSERT INTO workouts (user_id, title, duration_minutes, performed_at)
       VALUES (?, 'Full Body Strength', 60, NOW())`,
      [userAId]
    );

    // f. Daily metrics: 9200 steps and 75.5 kg weight today
    await pool.query(
      `INSERT INTO daily_metrics (user_id, metric_date, step_count, weight_kg)
       VALUES (?, CURRENT_DATE(), 9200, 75.5)`,
      [userAId]
    );

    // g. Meal today: 720 calories
    await pool.query(
      `INSERT INTO meals (user_id, meal_type, consumed_at, total_calories)
       VALUES (?, 'lunch', NOW(), 720)`,
      [userAId]
    );

    // Populate History-Only User with YESTERDAY'S activity only
    await pool.query(
      `INSERT INTO study_sessions (user_id, start_time, end_time, duration_minutes, status)
       VALUES (?, DATE_SUB(NOW(), INTERVAL 2 DAY), DATE_SUB(NOW(), INTERVAL 2 DAY), 120, 'completed')`,
      [userHistId]
    );
    await pool.query(
      `INSERT INTO coding_logs (user_id, platform, time_spent_minutes, problems_solved, log_date)
       VALUES (?, 'Codeforces', 90, 4, DATE_SUB(CURRENT_DATE(), INTERVAL 1 DAY))`,
      [userHistId]
    );
    await pool.query(
      `INSERT INTO tasks (user_id, title, status, completed_at)
       VALUES (?, 'Yesterday Task', 'completed', DATE_SUB(NOW(), INTERVAL 1 DAY))`,
      [userHistId]
    );
    const [histHabit] = await pool.query(
      `INSERT INTO habits (user_id, title) VALUES (?, 'Read Book')`,
      [userHistId]
    );
    await pool.query(
      `INSERT INTO habit_logs (habit_id, user_id, log_date, status)
       VALUES (?, ?, DATE_SUB(CURRENT_DATE(), INTERVAL 1 DAY), 'completed')`,
      [histHabit.insertId, userHistId]
    );
    await pool.query(
      `INSERT INTO workouts (user_id, title, duration_minutes, performed_at)
       VALUES (?, 'Yesterday Run', 30, DATE_SUB(NOW(), INTERVAL 1 DAY))`,
      [userHistId]
    );
    await pool.query(
      `INSERT INTO daily_metrics (user_id, metric_date, step_count, weight_kg)
       VALUES (?, DATE_SUB(CURRENT_DATE(), INTERVAL 1 DAY), 14000, 68.0)`,
      [userHistId]
    );
    await pool.query(
      `INSERT INTO meals (user_id, meal_type, consumed_at, total_calories)
       VALUES (?, 'dinner', DATE_SUB(NOW(), INTERVAL 1 DAY), 950)`,
      [userHistId]
    );

    // ----------------------------------------------------
    // AUTHENTICATION
    // ----------------------------------------------------

    // 1. Unauthenticated dashboard request is rejected
    const unauthRes = await requestJson('http://localhost:5001/api/dashboard/summary', 'GET');
    recordResult(
      1,
      'Unauthenticated request to /api/dashboard/summary is rejected with 401',
      unauthRes.statusCode === 401,
      `Status: ${unauthRes.statusCode}`
    );

    // 2. Valid authenticated request succeeds
    const authRes = await requestJson('http://localhost:5001/api/dashboard/summary', 'GET', null, tokenA);
    recordResult(
      2,
      'Authenticated request succeeds with 200 OK',
      authRes.statusCode === 200 && authRes.data?.success === true,
      `Status: ${authRes.statusCode}`
    );

    // 3. Invalid token is rejected
    const invalidTokenRes = await requestJson('http://localhost:5001/api/dashboard/summary', 'GET', null, 'invalid.jwt.token');
    recordResult(
      3,
      'Invalid token is rejected with 401 Unauthorized',
      invalidTokenRes.statusCode === 401,
      `Status: ${invalidTokenRes.statusCode}`
    );

    // ----------------------------------------------------
    // SUMMARY
    // ----------------------------------------------------

    const dataA = authRes.data?.data;
    const summaryA = dataA?.summary;

    // 4. Dashboard returns today's summary structure
    const hasStructure =
      dataA?.date &&
      dataA?.user &&
      summaryA &&
      typeof summaryA.study_hours === 'number' &&
      typeof summaryA.coding_hours === 'number' &&
      typeof summaryA.coding_problems === 'number' &&
      typeof summaryA.completed_tasks === 'number' &&
      typeof summaryA.completed_habits === 'number' &&
      typeof summaryA.workouts === 'number' &&
      typeof summaryA.steps === 'number' &&
      typeof summaryA.calories_consumed === 'number';
    recordResult(
      4,
      "Dashboard returns expected today's summary schema",
      hasStructure,
      JSON.stringify(dataA)
    );

    // 5. Study hours calculated correctly (90 mins = 1.5 hrs)
    recordResult(
      5,
      'Study hours calculated correctly (90 mins -> 1.5 hrs)',
      Number(summaryA?.study_hours) === 1.5,
      `Expected 1.5, got: ${summaryA?.study_hours}`
    );

    // 6. Coding hours calculated correctly (150 mins = 2.5 hrs)
    recordResult(
      6,
      'Coding hours calculated correctly (150 mins -> 2.5 hrs)',
      Number(summaryA?.coding_hours) === 2.5,
      `Expected 2.5, got: ${summaryA?.coding_hours}`
    );

    // 7. Coding problems calculated correctly
    recordResult(
      7,
      'Coding problems calculated correctly (7 problems)',
      Number(summaryA?.coding_problems) === 7,
      `Expected 7, got: ${summaryA?.coding_problems}`
    );

    // 8. Completed tasks calculated correctly
    recordResult(
      8,
      'Completed tasks calculated correctly (1 task)',
      Number(summaryA?.completed_tasks) === 1,
      `Expected 1, got: ${summaryA?.completed_tasks}`
    );

    // 9. Completed habits calculated correctly
    recordResult(
      9,
      'Completed habits calculated correctly (1 habit)',
      Number(summaryA?.completed_habits) === 1,
      `Expected 1, got: ${summaryA?.completed_habits}`
    );

    // 10. Workout count calculated correctly
    recordResult(
      10,
      'Workout count calculated correctly (1 workout)',
      Number(summaryA?.workouts) === 1,
      `Expected 1, got: ${summaryA?.workouts}`
    );

    // 11. Steps calculated correctly
    recordResult(
      11,
      'Steps calculated correctly (9200 steps)',
      Number(summaryA?.steps) === 9200,
      `Expected 9200, got: ${summaryA?.steps}`
    );

    // 12. Nutrition/calories consumed calculated correctly
    recordResult(
      12,
      'Calories consumed calculated correctly (720 kcal)',
      Number(summaryA?.calories_consumed) === 720,
      `Expected 720, got: ${summaryA?.calories_consumed}`
    );

    // 13. Current weight is returned from daily_metrics
    recordResult(
      13,
      'Current weight returned correctly (75.5 kg)',
      Number(summaryA?.current_weight) === 75.5,
      `Expected 75.5, got: ${summaryA?.current_weight}`
    );

    // 14. Target calorie information returned
    recordResult(
      14,
      'Target calorie goal returned correctly (2400 kcal)',
      Number(summaryA?.calorie_target) === 2400,
      `Expected 2400, got: ${summaryA?.calorie_target}`
    );

    // ----------------------------------------------------
    // DATE HANDLING
    // ----------------------------------------------------

    // 15. Dashboard uses expected current/local date behavior
    const todayStr = getTodayString();
    recordResult(
      15,
      `Dashboard date string reflects current local date (${todayStr})`,
      dataA?.date === todayStr,
      `Expected ${todayStr}, got ${dataA?.date}`
    );

    // 16. Data from previous dates does not appear in today's activity metrics
    const histRes = await requestJson('http://localhost:5001/api/dashboard/summary', 'GET', null, tokenHist);
    const histSummary = histRes.data?.data?.summary;
    const historicalFiltered =
      Number(histSummary?.study_hours) === 0 &&
      Number(histSummary?.coding_hours) === 0 &&
      Number(histSummary?.coding_problems) === 0 &&
      Number(histSummary?.completed_tasks) === 0 &&
      Number(histSummary?.completed_habits) === 0 &&
      Number(histSummary?.workouts) === 0 &&
      Number(histSummary?.steps) === 0 &&
      Number(histSummary?.calories_consumed) === 0;
    recordResult(
      16,
      "Historical data from previous dates does not appear in today's activity summary",
      historicalFiltered,
      `Hist metrics: ${JSON.stringify(histSummary)}`
    );

    // ----------------------------------------------------
    // EMPTY STATE
    // ----------------------------------------------------

    // 17. New user / empty activity state returns valid zero/default values
    const emptyRes = await requestJson('http://localhost:5001/api/dashboard/summary', 'GET', null, tokenB);
    const emptySummary = emptyRes.data?.data?.summary;
    const validEmptyState =
      emptyRes.statusCode === 200 &&
      Number(emptySummary?.study_hours) === 0 &&
      Number(emptySummary?.coding_hours) === 0 &&
      Number(emptySummary?.coding_problems) === 0 &&
      Number(emptySummary?.completed_tasks) === 0 &&
      Number(emptySummary?.completed_habits) === 0 &&
      Number(emptySummary?.workouts) === 0 &&
      Number(emptySummary?.steps) === 0 &&
      Number(emptySummary?.calories_consumed) === 0 &&
      emptySummary?.current_weight === null &&
      (emptySummary?.calorie_target === 2200 || emptySummary?.calorie_target === null);
    recordResult(
      17,
      'Empty activity state returns clean zero/null defaults without error',
      validEmptyState,
      JSON.stringify(emptySummary)
    );

    // ----------------------------------------------------
    // USER ISOLATION
    // ----------------------------------------------------

    // 18. Dashboard only includes authenticated user's data
    const noUserACrossOver =
      emptySummary?.study_hours === 0 &&
      emptySummary?.completed_tasks === 0 &&
      emptySummary?.workouts === 0;
    recordResult(
      18,
      "User isolation: User B's dashboard excludes User A's activity",
      noUserACrossOver,
      `User B study hours: ${emptySummary?.study_hours}`
    );

    // 19. User profile in dashboard strictly belongs to authenticated user
    recordResult(
      19,
      "User identity in dashboard strictly matches authenticated user",
      emptyRes.data?.data?.user?.id === userBId &&
        emptyRes.data?.data?.user?.email === emailB,
      `Expected user ${userBId}, got ${emptyRes.data?.data?.user?.id}`
    );

    // ----------------------------------------------------
    // SECURITY
    // ----------------------------------------------------

    // 20. Invalid route/query input is safely handled
    const weirdQueryRes = await requestJson(
      'http://localhost:5001/api/dashboard/summary?extra=unexpected&flag=true&num=-99',
      'GET',
      null,
      tokenA
    );
    recordResult(
      20,
      'Extraneous query parameters are safely handled with 200 OK',
      weirdQueryRes.statusCode === 200,
      `Status: ${weirdQueryRes.statusCode}`
    );

    // 21. SQL injection attempt does not alter results
    const sqlQueryRes = await requestJson(
      "http://localhost:5001/api/dashboard/summary?date=2026-01-01'%20OR%201=1%20--",
      'GET',
      null,
      tokenA
    );
    recordResult(
      21,
      'SQL injection string in query is safely handled',
      sqlQueryRes.statusCode === 200 && sqlQueryRes.data?.success === true,
      `Status: ${sqlQueryRes.statusCode}`
    );

    // 22. Database/internal errors are sanitized
    const fakeToken = generateToken({ userId: 99999999 });
    const notFoundRes = await requestJson('http://localhost:5001/api/dashboard/summary', 'GET', null, fakeToken);
    const noLeak =
      !JSON.stringify(notFoundRes.data).toLowerCase().includes('sql') &&
      !JSON.stringify(notFoundRes.data).includes('    at ');
    recordResult(
      22,
      'Internal / non-existent user errors are sanitized without SQL or stack trace leaks',
      notFoundRes.statusCode === 404 && noLeak,
      `Status: ${notFoundRes.statusCode}, Body: ${JSON.stringify(notFoundRes.data)}`
    );

    // ----------------------------------------------------
    // TIMEZONE & DATE CONSISTENCY (TASK 13 REGRESSION TESTS)
    // ----------------------------------------------------

    // Create isolated Timezone Test User
    const emailTZ = `dash_tz_${uniqueSuffix}@example.com`;
    const [resTZ] = await pool.query(
      `INSERT INTO users (email, password_hash, full_name)
       VALUES (?, '$2a$10$abcdefghijklmnopqrstuv', 'Timezone User')`,
      [emailTZ]
    );
    const tzUserId = resTZ.insertId;
    createdUserIds.push(tzUserId);
    const tokenTZ = generateToken({ userId: tzUserId });

    // 23. UTC/IST boundary test:
    // Stored timestamp: 2026-10-01 20:00:00 UTC = 2026-10-02 01:30:00 IST
    // Requested local date: 2026-10-02 -> Session must be included.
    await pool.query(
      `INSERT INTO study_sessions (user_id, start_time, end_time, duration_minutes, status)
       VALUES (?, '2026-10-01 20:00:00', '2026-10-01 21:00:00', 60, 'completed')`,
      [tzUserId]
    );
    const tzRes23 = await requestJson('http://localhost:5001/api/dashboard/summary?date=2026-10-02', 'GET', null, tokenTZ);
    const tzSummary23 = tzRes23.data?.data?.summary;
    recordResult(
      23,
      'UTC/IST boundary: session at 2026-10-01 20:00:00 UTC is included in 2026-10-02 IST dashboard',
      tzRes23.statusCode === 200 && Number(tzSummary23?.study_hours) === 1,
      `Expected 1 hr, got: ${tzSummary23?.study_hours}`
    );

    // 24. Previous-day boundary test:
    // Timestamp clearly belonging to 2026-10-01 IST must NOT appear in 2026-10-02.
    // 2026-10-01 18:00:00 UTC = 2026-10-01 23:30:00 IST
    await pool.query(
      `INSERT INTO study_sessions (user_id, start_time, end_time, duration_minutes, status)
       VALUES (?, '2026-10-01 18:00:00', '2026-10-01 18:25:00', 25, 'completed')`,
      [tzUserId]
    );
    const tzRes24 = await requestJson('http://localhost:5001/api/dashboard/summary?date=2026-10-02', 'GET', null, tokenTZ);
    const tzSummary24 = tzRes24.data?.data?.summary;
    recordResult(
      24,
      'Previous-day boundary: session at 2026-10-01 18:00:00 UTC does not appear in 2026-10-02 IST',
      Number(tzSummary24?.study_hours) === 1,
      `Expected 1 hr (only boundary session), got: ${tzSummary24?.study_hours}`
    );

    // Also confirm the previous day session DOES appear in 2026-10-01 IST
    const tzRes24Prev = await requestJson('http://localhost:5001/api/dashboard/summary?date=2026-10-01', 'GET', null, tokenTZ);
    const tzSummary24Prev = tzRes24Prev.data?.data?.summary;
    recordResult(
      24.1,
      'Previous-day session at 2026-10-01 18:00:00 UTC correctly appears in 2026-10-01 IST',
      Number(tzSummary24Prev?.study_hours) === 0.42, // 25 mins = 0.4166... -> 0.42
      `Expected 0.42 hr, got: ${tzSummary24Prev?.study_hours}`
    );

    // 25. Normal same-day study session test:
    // 2026-10-02 06:30:00 UTC = 2026-10-02 12:00:00 IST
    await pool.query(
      `INSERT INTO study_sessions (user_id, start_time, end_time, duration_minutes, status)
       VALUES (?, '2026-10-02 06:30:00', '2026-10-02 07:30:00', 60, 'completed')`,
      [tzUserId]
    );
    const tzRes25 = await requestJson('http://localhost:5001/api/dashboard/summary?date=2026-10-02', 'GET', null, tokenTZ);
    const tzSummary25 = tzRes25.data?.data?.summary;
    recordResult(
      25,
      'Normal same-day session: 2026-10-02 06:30:00 UTC is included alongside boundary session (2.0 hrs total)',
      Number(tzSummary25?.study_hours) === 2,
      `Expected 2 hrs, got: ${tzSummary25?.study_hours}`
    );

    // 26. Multiple sessions around the boundary:
    // Insert:
    // - 2026-10-01 18:29:59 UTC (23:59:59 IST prev day) -> 30 mins (should NOT be included in 2026-10-02)
    // - 2026-10-01 18:30:00 UTC (00:00:00 IST start of 2026-10-02) -> 45 mins (SHOULD be included)
    // - 2026-10-02 18:29:59 UTC (23:59:59 IST end of 2026-10-02) -> 45 mins (SHOULD be included)
    // - 2026-10-02 18:30:00 UTC (00:00:00 IST next day 2026-10-03) -> 30 mins (should NOT be included in 2026-10-02)
    await pool.query(
      `INSERT INTO study_sessions (user_id, start_time, end_time, duration_minutes, status)
       VALUES
         (?, '2026-10-01 18:29:59', '2026-10-01 18:59:59', 30, 'completed'),
         (?, '2026-10-01 18:30:00', '2026-10-01 19:15:00', 45, 'completed'),
         (?, '2026-10-02 18:29:59', '2026-10-02 19:14:59', 45, 'completed'),
         (?, '2026-10-02 18:30:00', '2026-10-02 19:00:00', 30, 'completed')`,
      [tzUserId, tzUserId, tzUserId, tzUserId]
    );
    // Expected on 2026-10-02:
    // Session from Test 23 (60m) + Session from Test 25 (60m) + 45m + 45m = 210 mins = 3.5 hrs
    const tzRes26 = await requestJson('http://localhost:5001/api/dashboard/summary?date=2026-10-02', 'GET', null, tokenTZ);
    const tzSummary26 = tzRes26.data?.data?.summary;
    recordResult(
      26,
      'Multiple sessions around boundary correctly filter exact IST midnight boundaries (3.5 hrs total)',
      Number(tzSummary26?.study_hours) === 3.5,
      `Expected 3.5 hrs (210 mins), got: ${tzSummary26?.study_hours}`
    );

  } catch (error) {
    console.error('Unexpected exception during Dashboard test suite:', error);
    failed++;
  } finally {
    // Clean up created test accounts and cascade dependencies
    try {
      if (createdUserIds.length > 0) {
        await pool.query('DELETE FROM users WHERE id IN (?)', [createdUserIds]);
      }
    } catch (cleanupErr) {
      console.error('Failed to clean up test users:', cleanupErr.message);
    }

    if (serverInstance) {
      serverInstance.close();
    }
    await pool.end();
  }

  console.log('\n====================================================');
  console.log(` RESULTS: ${passed} PASSED | ${failed} FAILED`);
  console.log('====================================================\n');

  if (failed > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

runDashboardTestSuite();
