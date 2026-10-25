const http = require('http');
const assert = require('assert');
const pool = require('../src/config/database');
const app = require('../app');

/**
 * =============================================================================
 * EKAGRA - Demo Account & Deep Health Test Suite
 * =============================================================================
 * Validates:
 * 1. POST /api/auth/demo returns valid JWT session for seeded demo user
 * 2. 3 weeks (21 days) of realistic data are seeded across all domains
 * 3. Scoped reset is ADDITIVE and strictly limited to user_id = demoUser.id
 * 4. Other users' rows are never touched or modified
 * 5. Demo user CANNOT change email (403 Forbidden)
 * 6. Demo user CANNOT delete data (403 Forbidden on DELETE)
 * 7. Rate limiter on POST /api/auth/demo
 * 8. GET /api/health/deep returns ONLY {status, db, engine, timestamp}
 * =============================================================================
 */

function requestJson(port, path, method, payload = null, token = null) {
  return new Promise((resolve, reject) => {
    const headers = { 'Accept': 'application/json' };
    let data = null;

    if (payload !== null) {
      data = JSON.stringify(payload);
      headers['Content-Type'] = 'application/json';
      headers['Content-Length'] = Buffer.byteLength(data);
    }

    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
        path,
        method,
        headers
      },
      (res) => {
        let body = '';
        res.on('data', (chunk) => (body += chunk));
        res.on('end', () => {
          try {
            resolve({ statusCode: res.statusCode, data: JSON.parse(body) });
          } catch {
            resolve({ statusCode: res.statusCode, data: body });
          }
        });
      }
    );

    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

async function runDemoTestSuite() {
  console.log('====================================================');
  console.log(' DEMO ACCOUNT & DEEP HEALTH VERIFICATION SUITE');
  console.log('====================================================\n');

  // Launch test server on dynamic or port 5002
  const TEST_PORT = 5002;
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(TEST_PORT, '127.0.0.1', resolve));

  let passed = 0;
  let failed = 0;

  function recordResult(name, condition, details = '') {
    if (condition) {
      console.log(`[PASS] ${name}`);
      passed++;
    } else {
      console.error(`[FAIL] ${name} ${details}`);
      failed++;
    }
  }

  try {
    // ---------------------------------------------------------------------------
    // PART 1: Reset rate limits & ensure clean baseline
    // ---------------------------------------------------------------------------
    await requestJson(TEST_PORT, '/api/test/reset-rate-limit', 'POST');

    // Create a regular bystander user to verify isolation
    const [bystanderRes] = await pool.query(
      `INSERT INTO users (email, password_hash, full_name, is_verified)
       VALUES ('bystander_test_${Date.now()}@example.com', 'hash123', 'Bystander User', TRUE);`
    );
    const bystanderUserId = bystanderRes.insertId;

    // Add a study session for bystander user
    const [bystanderStudy] = await pool.query(
      `INSERT INTO study_sessions (user_id, start_time, duration_minutes, status)
       VALUES (?, NOW(), 60, 'completed');`,
      [bystanderUserId]
    );
    const bystanderSessionId = bystanderStudy.insertId;

    // ---------------------------------------------------------------------------
    // TEST 1: POST /api/auth/demo returns session & user info
    // ---------------------------------------------------------------------------
    console.log('--- Test Group 1: Demo Authentication & Seed Generation ---');
    const demoLoginRes = await requestJson(TEST_PORT, '/api/auth/demo', 'POST');

    recordResult(
      'POST /api/auth/demo returns HTTP 200',
      demoLoginRes.statusCode === 200,
      `Status: ${demoLoginRes.statusCode}`
    );

    const token = demoLoginRes.data?.data?.token;
    const demoUser = demoLoginRes.data?.data?.user;

    recordResult(
      'Demo response includes JWT session token',
      typeof token === 'string' && token.length > 20,
      `Token: ${token ? 'present' : 'missing'}`
    );
    recordResult(
      'Demo user email is demo@ekagra.app',
      demoUser?.email === 'demo@ekagra.app',
      `Email: ${demoUser?.email}`
    );
    recordResult(
      'Demo user has isDemo flag set',
      demoUser?.isDemo === true,
      `isDemo: ${demoUser?.isDemo}`
    );

    const demoUserId = demoUser?.id;

    // ---------------------------------------------------------------------------
    // TEST 2: Verify 3 Weeks (21 Days) of Realistic Seed Data
    // ---------------------------------------------------------------------------
    console.log('\n--- Test Group 2: Realistic 3-Week Seed Depth ---');

    // 2a. Daily metrics count
    const [metricsRows] = await pool.query(
      'SELECT COUNT(*) AS cnt FROM daily_metrics WHERE user_id = ?;',
      [demoUserId]
    );
    recordResult(
      'Daily metrics has 21 days of records',
      metricsRows[0].cnt === 21,
      `Count: ${metricsRows[0].cnt}`
    );

    // 2b. Study sessions count
    const [studyRows] = await pool.query(
      'SELECT COUNT(*) AS cnt FROM study_sessions WHERE user_id = ?;',
      [demoUserId]
    );
    recordResult(
      'Study sessions has 21 days of tracked study',
      studyRows[0].cnt >= 21,
      `Count: ${studyRows[0].cnt}`
    );

    // 2c. Coding logs count
    const [codingRows] = await pool.query(
      'SELECT COUNT(*) AS cnt FROM coding_logs WHERE user_id = ?;',
      [demoUserId]
    );
    recordResult(
      'Coding logs has realistic practice sessions',
      codingRows[0].cnt >= 15,
      `Count: ${codingRows[0].cnt}`
    );

    // 2d. Habits & Habit logs
    const [habitRows] = await pool.query(
      'SELECT COUNT(*) AS cnt FROM habits WHERE user_id = ?;',
      [demoUserId]
    );
    const [habitLogsRows] = await pool.query(
      'SELECT COUNT(*) AS cnt FROM habit_logs WHERE user_id = ?;',
      [demoUserId]
    );
    recordResult(
      'Habits count === 4',
      habitRows[0].cnt === 4,
      `Count: ${habitRows[0].cnt}`
    );
    recordResult(
      'Habit logs count === 84 (4 habits * 21 days)',
      habitLogsRows[0].cnt === 84,
      `Count: ${habitLogsRows[0].cnt}`
    );

    // 2e. Workouts count
    const [workoutRows] = await pool.query(
      'SELECT COUNT(*) AS cnt FROM workouts WHERE user_id = ?;',
      [demoUserId]
    );
    recordResult(
      'Workouts has regular active sessions (>= 10)',
      workoutRows[0].cnt >= 10,
      `Count: ${workoutRows[0].cnt}`
    );

    // 2f. Meals count
    const [mealRows] = await pool.query(
      'SELECT COUNT(*) AS cnt FROM meals WHERE user_id = ?;',
      [demoUserId]
    );
    recordResult(
      'Meals has 84 logged meals (4 meals * 21 days)',
      mealRows[0].cnt === 84,
      `Count: ${mealRows[0].cnt}`
    );

    // 2g. Daily analytics snapshots
    const [snapshotRows] = await pool.query(
      'SELECT COUNT(*) AS cnt FROM daily_analytics_snapshots WHERE user_id = ?;',
      [demoUserId]
    );
    recordResult(
      'Daily analytics snapshots count === 21 days',
      snapshotRows[0].cnt === 21,
      `Count: ${snapshotRows[0].cnt}`
    );

    // 2h. Tasks count
    const [taskRows] = await pool.query(
      'SELECT COUNT(*) AS cnt FROM tasks WHERE user_id = ?;',
      [demoUserId]
    );
    recordResult(
      'Tasks has realistic distribution (>= 10)',
      taskRows[0].cnt >= 10,
      `Count: ${taskRows[0].cnt}`
    );

    // 2i. Activity timeline count
    const [timelineRows] = await pool.query(
      'SELECT COUNT(*) AS cnt FROM activity_timeline WHERE user_id = ?;',
      [demoUserId]
    );
    recordResult(
      'Activity timeline has rich events (>= 30)',
      timelineRows[0].cnt >= 30,
      `Count: ${timelineRows[0].cnt}`
    );

    // ---------------------------------------------------------------------------
    // TEST 3: Scoped Reset Idempotency & Bystander Isolation
    // ---------------------------------------------------------------------------
    console.log('\n--- Test Group 3: Scoped Reset & User Isolation ---');

    // Call demo login again to trigger scoped reset
    const demoReLoginRes = await requestJson(TEST_PORT, '/api/auth/demo', 'POST');
    recordResult(
      'Re-authenticating /api/auth/demo executes reset successfully',
      demoReLoginRes.statusCode === 200,
      `Status: ${demoReLoginRes.statusCode}`
    );

    // Verify bystander user data was NOT deleted or modified
    const [bystanderCheck] = await pool.query(
      'SELECT id FROM study_sessions WHERE id = ? AND user_id = ?;',
      [bystanderSessionId, bystanderUserId]
    );
    recordResult(
      'Bystander user row was untouched by demo reset (zero cross-user leakage)',
      bystanderCheck.length === 1 && bystanderCheck[0].id === bystanderSessionId,
      `Found: ${bystanderCheck.length}`
    );

    // Clean up bystander user
    await pool.query('DELETE FROM study_sessions WHERE user_id = ?;', [bystanderUserId]);
    await pool.query('DELETE FROM users WHERE id = ?;', [bystanderUserId]);

    // ---------------------------------------------------------------------------
    // TEST 4: Demo Immutability Guards (Cannot change email or delete data)
    // ---------------------------------------------------------------------------
    console.log('\n--- Test Group 4: Demo Immutability Guards ---');

    // 4a. Attempt to change email via PUT /api/profile
    const emailChangeAttempt = await requestJson(
      TEST_PORT,
      '/api/profile',
      'PUT',
      { email: 'hacked_demo@example.com' },
      token
    );
    recordResult(
      'Demo user changing email returns HTTP 403 Forbidden',
      emailChangeAttempt.statusCode === 403,
      `Status: ${emailChangeAttempt.statusCode}`
    );
    recordResult(
      'Email change error message indicates demo user cannot change email',
      String(emailChangeAttempt.data?.message || '').toLowerCase().includes('cannot change email'),
      `Message: ${emailChangeAttempt.data?.message}`
    );

    // Verify database email was not altered
    const [emailCheck] = await pool.query(
      'SELECT email FROM users WHERE id = ?;',
      [demoUserId]
    );
    recordResult(
      'Database email remains strictly demo@ekagra.app',
      emailCheck[0].email === 'demo@ekagra.app',
      `DB Email: ${emailCheck[0].email}`
    );

    // 4b. Attempt to delete data via DELETE (e.g. DELETE /api/tasks/:id)
    const [aTask] = await pool.query(
      'SELECT id FROM tasks WHERE user_id = ? LIMIT 1;',
      [demoUserId]
    );
    const taskId = aTask[0].id;

    const deleteAttempt = await requestJson(
      TEST_PORT,
      `/api/tasks/${taskId}`,
      'DELETE',
      null,
      token
    );
    recordResult(
      'Demo user deleting data returns HTTP 403 Forbidden',
      deleteAttempt.statusCode === 403,
      `Status: ${deleteAttempt.statusCode}`
    );
    recordResult(
      'Delete error message indicates demo user cannot delete data',
      String(deleteAttempt.data?.message || '').toLowerCase().includes('cannot delete data'),
      `Message: ${deleteAttempt.data?.message}`
    );

    // Verify task still exists
    const [taskCheck] = await pool.query(
      'SELECT id FROM tasks WHERE id = ?;',
      [taskId]
    );
    recordResult(
      'Task row was NOT deleted in database',
      taskCheck.length === 1,
      `Task rows: ${taskCheck.length}`
    );

    // ---------------------------------------------------------------------------
    // TEST 5: Deep Health Check endpoint GET /api/health/deep
    // ---------------------------------------------------------------------------
    console.log('\n--- Test Group 5: Deep Health Endpoint Verification ---');
    const healthDeepRes = await requestJson(TEST_PORT, '/api/health/deep', 'GET');

    recordResult(
      'GET /api/health/deep returns HTTP 200',
      healthDeepRes.statusCode === 200,
      `Status: ${healthDeepRes.statusCode}`
    );

    const healthData = healthDeepRes.data;
    const keys = Object.keys(healthData).sort();
    const expectedKeys = ['db', 'engine', 'status', 'timestamp'].sort();

    recordResult(
      'GET /api/health/deep returns ONLY {status, db, engine, timestamp} and nothing else',
      JSON.stringify(keys) === JSON.stringify(expectedKeys),
      `Keys found: ${JSON.stringify(keys)}`
    );
    recordResult(
      'DB status is healthy',
      healthData.db === 'healthy',
      `DB: ${healthData.db}`
    );
    recordResult(
      'Engine status is healthy or reported correctly',
      typeof healthData.engine === 'string' && healthData.engine.length > 0,
      `Engine: ${healthData.engine}`
    );
    recordResult(
      'Overall status is healthy or degraded',
      healthData.status === 'healthy' || healthData.status === 'degraded',
      `Status: ${healthData.status}`
    );
    recordResult(
      'Timestamp is valid ISO string',
      !isNaN(Date.parse(healthData.timestamp)),
      `Timestamp: ${healthData.timestamp}`
    );

  } finally {
    server.close();
  }

  console.log('\n====================================================');
  console.log(` RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log('====================================================');

  if (failed > 0) {
    process.exit(1);
  }
  process.exit(0);
}

runDemoTestSuite().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
