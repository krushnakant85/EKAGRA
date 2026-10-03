/**
 * Insights Automated Test Suite
 */

const http = require('http');
const pool = require('../src/config/database');
const app = require('../app');
const { generateToken } = require('../src/utils/jwt.util');

function requestJson(url, method, payload = null, token = null) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const headers = {};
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
        hostname: u.hostname,
        port: u.port,
        path: u.pathname + u.search,
        method: method,
        headers: headers
      },
      (res) => {
        let body = '';
        res.on('data', chunk => body += chunk);
        res.on('end', () => {
          try {
            const parsed = body ? JSON.parse(body) : null;
            resolve({ statusCode: res.statusCode, body: parsed });
          } catch (e) {
            resolve({ statusCode: res.statusCode, body });
          }
        });
      }
    );

    req.on('error', reject);
    if (data) {
      req.write(data);
    }
    req.end();
  });
}

const TEST_PORT = 5025;
const BASE_URL = `http://localhost:${TEST_PORT}/api`;

async function runInsightsTestSuite() {
  console.log('\n====================================================');
  console.log(' MODULE 19: INSIGHTS & ANALYTICS — TEST SUITE');
  console.log('====================================================\n');

  let serverInstance;
  let passed = 0;
  let failed = 0;
  const user1Id = 8810;
  const user2Id = 8811;

  try {
    serverInstance = app.listen(TEST_PORT);

    // Seed Data
    await pool.query('DELETE FROM users WHERE id IN (?, ?)', [user1Id, user2Id]);
    await pool.query(
      `INSERT INTO users (id, full_name, email, password_hash) VALUES 
       (?, 'I User 1', 'i1@test.com', 'h'),
       (?, 'I User 2', 'i2@test.com', 'h')`, 
       [user1Id, user2Id]
    );

    const token1 = generateToken({ userId: user1Id });
    const token2 = generateToken({ userId: user2Id });
    const today = new Date().toISOString().slice(0, 10);

    // Seed Tasks
    await pool.query(`
      INSERT INTO tasks (user_id, title, category, priority, status, created_at, completed_at)
      VALUES (?, 'T1', 'personal', 'high', 'completed', ?, ?)
    `, [user1Id, `${today} 10:00:00`, `${today} 11:00:00`]);

    await pool.query(`
      INSERT INTO activity_timeline (user_id, activity_type, event_action, title, timestamp)
      VALUES (?, 'task', 'completed', 'T1', ?)
    `, [user1Id, `${today} 11:00:00`]);

    const tests = [
      {
        name: '1. Unauthenticated request returns 401',
        run: async () => {
          const res = await requestJson(`${BASE_URL}/insights`, 'GET');
          if (res.statusCode !== 401) throw new Error(`Expected 401, got ${res.statusCode}`);
        }
      },
      {
        name: '2. Default insights period evaluates correctly',
        run: async () => {
          const res = await requestJson(`${BASE_URL}/insights`, 'GET', null, token1);
          if (res.statusCode !== 200) throw new Error(`Expected 200, got ${res.statusCode}: ${JSON.stringify(res.body)}`);
          if (!res.body.success) throw new Error('Expected success=true');
          if (res.body.data.period.days !== 7) throw new Error(`Expected 7 days, got ${res.body.data.period.days}`);
          if (res.body.data.overview.tasks.completedCount < 1) throw new Error('Missing completed tasks');
        }
      },
      {
        name: '3. Explicit date range returns correctly',
        run: async () => {
          const res = await requestJson(`${BASE_URL}/insights?start=${today}&end=${today}`, 'GET', null, token1);
          if (res.statusCode !== 200) throw new Error(`Expected 200, got ${res.statusCode}`);
          if (res.body.data.period.days !== 1) throw new Error('Expected 1 day');
        }
      },
      {
        name: '4. Cross-user isolation enforced',
        run: async () => {
          const res = await requestJson(`${BASE_URL}/insights?start=${today}&end=${today}`, 'GET', null, token2);
          if (res.statusCode !== 200) throw new Error(`Expected 200, got ${res.statusCode}`);
          if (res.body.data.overview.tasks.completedCount !== 0) throw new Error('Expected 0 completed tasks for user 2');
        }
      },
      {
        name: '5. Reject malformed dates',
        run: async () => {
          const res = await requestJson(`${BASE_URL}/insights?start=10-05-2023`, 'GET', null, token1);
          if (res.statusCode !== 400) throw new Error(`Expected 400, got ${res.statusCode}`);
        }
      }
    ];

    for (const test of tests) {
      try {
        await test.run();
        console.log(`[PASS] ${test.name}`);
        passed++;
      } catch (err) {
        console.error(`[FAIL] ${test.name}`);
        console.error(`  -> ${err.message}`);
        failed++;
      }
    }
  } catch (err) {
    console.error('Test framework crash:', err);
    failed++;
  } finally {
    await pool.query('DELETE FROM users WHERE id IN (?, ?)', [user1Id, user2Id]);
    await pool.query('DELETE FROM tasks WHERE user_id IN (?, ?)', [user1Id, user2Id]);
    await pool.query('DELETE FROM activity_timeline WHERE user_id IN (?, ?)', [user1Id, user2Id]);
    
    if (serverInstance) serverInstance.close();
    
    // Check if run from command line directly vs runAllTests wrapper
    if (require.main === module) {
      await pool.end();
      process.exit(failed > 0 ? 1 : 0);
    }
  }
}

// Enable direct execution
if (require.main === module) {
  runInsightsTestSuite();
}

module.exports = runInsightsTestSuite;
