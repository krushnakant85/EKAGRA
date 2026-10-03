const assert = require('assert');
const pool = require('../src/config/database');
const jwt = require('jsonwebtoken');
const http = require('http');

function requestJson(path, method, payload = null, token = null) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: 'localhost',
      port: 5001,
      path: path,
      method: method,
      headers: {}
    };

    if (payload) {
      options.headers['Content-Type'] = 'application/json';
    }
    if (token) {
      options.headers['Authorization'] = `Bearer ${token}`;
    }

    const req = http.request(options, (res) => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, body: body ? JSON.parse(body) : null });
        } catch(e) { resolve({ status: res.statusCode, body }); }
      });
    });

    req.on('error', reject);
    if (payload) req.write(JSON.stringify(payload));
    req.end();
  });
}

let passed = 0;
let failed = 0;

function recordResult(testId, name, condition, extra = '') {
  if (condition) {
    passed++;
    console.log(`PASS [Test ${testId}]: ${name}`);
  } else {
    failed++;
    console.error(`FAIL [Test ${testId}]: ${name}${extra ? ` - ${extra}` : ''}`);
  }
}

async function runTests() {
  console.log('\n====================================================');
  console.log(' STARTING SETTINGS API TEST SUITE');
  console.log('====================================================\n');

  let userId;
  let token;
  try {
    const registerRes = await requestJson('/api/auth/register', 'POST', {
      email: `settings_test_${Date.now()}@example.com`,
      password: 'Password123!',
      full_name: 'Settings Test User'
    });
    token = registerRes.body.data.token;
    userId = registerRes.body.data.user.id;

    const res1 = await requestJson('/api/settings', 'GET');
    recordResult(1, 'Returns 401 for unauthenticated GET request', res1.status === 401);

    const res2 = await requestJson('/api/settings', 'GET', null, token);
    if (res2.status !== 200 || !res2.body.data || res2.body.data.theme !== 'system') {
      console.error('Test 2 Failed:', res2.status, res2.body);
    }
    recordResult(2, 'Gets default settings for authenticated user', res2.status === 200 && res2.body.data && res2.body.data.theme === 'system');

    const res3 = await requestJson('/api/settings', 'PATCH', { theme: 'dark', learning_default_session_minutes: 50 }, token);
    if (res3.status !== 200) {
      console.error('Test 3 Failed:', res3.status, res3.body);
    }
    recordResult(3, 'Successfully updates partial settings', res3.status === 200 && res3.body.data.theme === 'dark' && res3.body.data.learning_default_session_minutes === 50);

    const res4 = await requestJson('/api/settings', 'PATCH', { theme: 'invalid' }, token);
    recordResult(4, 'Rejects invalid theme value', res4.status === 400);

  } catch (err) {
    console.error('Test script crashed:', err);
    failed++;
  } finally {
    if (userId) await pool.query('DELETE FROM users WHERE id = ?', [userId]);
    await pool.end();

    console.log('\n====================================================');
    console.log(` RESULTS: ${passed} PASSED, ${failed} FAILED (TOTAL ${passed + failed})`);
    console.log('====================================================\n');
    
    if (failed > 0) {
      process.exit(1);
    }
  }
}

runTests();
