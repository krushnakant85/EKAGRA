const http = require('http');
const mysql = require('mysql2/promise');
const app = require('../app');
const { db, nodeEnv } = require('../src/config/environment');
const { generateToken } = require('../src/utils/jwt.util');

// Test utilities
const TEST_PORT = 5002; // use 5002 so it doesn't conflict

const requestData = (url, method = 'GET', token = null) => {
  return new Promise((resolve, reject) => {
    const options = {
      method,
      headers: {}
    };

    if (token) {
      options.headers['Authorization'] = `Bearer ${token}`;
    }

    const req = http.request(url, options, (res) => {
      let data = '';
      res.on('data', chunk => { data += chunk; });
      res.on('end', () => {
        resolve({
          statusCode: res.statusCode,
          headers: res.headers,
          body: data
        });
      });
    });

    req.on('error', error => {
      reject(error);
    });

    req.end();
  });
};

let serverInstance = null;
let pool = null;
let testUserId = null;

async function setupDatabase() {
  pool = mysql.createPool({
    host: db.host,
    user: db.user,
    password: db.password,
    database: db.database,
    waitForConnections: true,
    connectionLimit: 5,
    queueLimit: 0
  });

  const uniqueEmail = `calendar_${Date.now()}@example.com`;
  const [resUser] = await pool.query(
    `INSERT INTO users (email, password_hash, full_name) VALUES (?, 'hash', 'Calendar User')`,
    [uniqueEmail]
  );
  testUserId = resUser.insertId;

  // Insert mock data for tests
  // Tasks
  await pool.query(
    `INSERT INTO tasks (user_id, title, status, due_date, created_at) VALUES (?, 'Cal Task', 'pending', '2026-10-15 10:00:00', NOW())`,
    [testUserId]
  );

  // Learning
  await pool.query(
    `INSERT INTO study_sessions (user_id, subject_id, session_type, start_time, end_time, status) VALUES (?, NULL, 'pomodoro', '2026-10-15 14:00:00', '2026-10-15 14:25:00', 'completed')`,
    [testUserId]
  );

  return generateToken({ userId: testUserId });
}

async function cleanupDatabase() {
  if (testUserId && pool) {
    await pool.query('DELETE FROM tasks WHERE user_id = ?', [testUserId]);
    await pool.query('DELETE FROM study_sessions WHERE user_id = ?', [testUserId]);
    await pool.query('DELETE FROM users WHERE id = ?', [testUserId]);
  }
  if (pool) {
    await pool.end();
  }
}

let passedCount = 0;
let failedCount = 0;

function recordResult(testNum, testName, isSuccess, details = '') {
  if (isSuccess) {
    passedCount++;
    console.log(`[PASS] Test ${testNum}: ${testName}`);
  } else {
    failedCount++;
    console.error(`[FAIL] Test ${testNum}: ${testName} ${details ? '- ' + details : ''}`);
  }
}

async function runCalendarTestSuite() {
  console.log('\n====================================================');
  console.log(' MODULE 16: CALENDAR AUTOMATED TEST SUITE');
  console.log('====================================================\n');

  try {
    await requestData(`http://localhost:${TEST_PORT}/api/health`, 'GET');
  } catch {
    console.log(`Starting internal test server on port ${TEST_PORT}...`);
    serverInstance = app.listen(TEST_PORT);
    await new Promise((r) => setTimeout(r, 500));
  }

  const validToken = await setupDatabase();

  try {
    // Test 1: Authentication required
    const resAuth = await requestData(`http://localhost:${TEST_PORT}/api/calendar?start=2026-10-01&end=2026-10-31`, 'GET');
    recordResult(1, 'Authentication required for Calendar API', resAuth.statusCode === 401);

    // Test 2: Valid request returns 200 and JSON
    const resValid = await requestData(`http://localhost:${TEST_PORT}/api/calendar?start=2026-10-01&end=2026-10-31`, 'GET', validToken);
    recordResult(2, 'Valid request returns 200 OK', resValid.statusCode === 200, resValid.body);

    const parsed = JSON.parse(resValid.body);
    recordResult(3, 'Response indicates success', parsed.success === true);
    
    // Test 4: Contains events
    const events = parsed.data || [];
    const hasTask = events.some(e => e.sourceType === 'task' && e.title === 'Cal Task');
    const hasLearning = events.some(e => e.sourceType === 'learning');
    
    recordResult(4, 'Calendar returns normalized events', events.length >= 2);
    recordResult(5, 'Task event maps correctly', hasTask);
    recordResult(6, 'Learning event maps correctly', hasLearning);

    // Test 7: Max date range exceeded
    const resOob = await requestData(`http://localhost:${TEST_PORT}/api/calendar?start=2026-01-01&end=2026-12-31`, 'GET', validToken);
    recordResult(7, 'Rejects date range exceeding max limit', resOob.statusCode === 400);

    // Test 8: End before start
    const resBackwards = await requestData(`http://localhost:${TEST_PORT}/api/calendar?start=2026-10-31&end=2026-10-01`, 'GET', validToken);
    recordResult(8, 'Rejects end date before start date', resBackwards.statusCode === 400);

    // Test 9: Type filtering
    const resFilter = await requestData(`http://localhost:${TEST_PORT}/api/calendar?start=2026-10-01&end=2026-10-31&types=tasks`, 'GET', validToken);
    const parsedFilter = JSON.parse(resFilter.body);
    const filterHasTask = parsedFilter.data.some(e => e.sourceType === 'task');
    const filterHasLearning = parsedFilter.data.some(e => e.sourceType === 'learning');
    
    recordResult(9, 'Type filtering works', filterHasTask && !filterHasLearning);

  } catch (error) {
    console.error('Test suite failed:', error);
  } finally {
    await cleanupDatabase();
    
    if (serverInstance) {
      serverInstance.close();
    }
  }

  console.log('\n====================================================');
  console.log(` RESULTS: ${passedCount} PASSED | ${failedCount} FAILED`);
  console.log('====================================================\n');
  
  if (failedCount > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

runCalendarTestSuite();
