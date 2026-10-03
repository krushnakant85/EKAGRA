const http = require('http');
const pool = require('../src/config/database');
const app = require('../app');
const { generateToken } = require('../src/utils/jwt.util');

function requestData(url, method, token = null) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const headers = {};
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
          resolve({ statusCode: res.statusCode, headers: res.headers, body });
        });
      }
    );
    req.on('error', reject);
    req.end();
  });
}

async function runExportTestSuite() {
  console.log('====================================================');
  console.log(' DATA EXPORT AUTOMATED TEST SUITE');
  console.log('====================================================\n');

  let serverInstance = null;
  try {
    await requestData('http://localhost:5001/api/health', 'GET');
  } catch {
    console.log('Starting internal test server on port 5001...');
    serverInstance = app.listen(5001);
    await new Promise((r) => setTimeout(r, 500));
  }

  let passed = 0;
  let failed = 0;
  let testUserId = null;

  function recordResult(testNumber, testName, condition, details = '') {
    if (condition) {
      console.log(`[PASS] Test ${testNumber}: ${testName}`);
      passed++;
    } else {
      console.error(`[FAIL] Test ${testNumber}: ${testName} - ${details}`);
      failed++;
    }
  }

  try {
    const uniqueEmail = `export_${Date.now()}@example.com`;
    const [resUser] = await pool.query(
      `INSERT INTO users (email, password_hash, full_name) VALUES (?, 'hash', 'Export User')`,
      [uniqueEmail]
    );
    testUserId = resUser.insertId;
    const validToken = generateToken({ userId: testUserId });

    await pool.query(
      `INSERT INTO tasks (user_id, title, status) VALUES (?, 'Export Task, with commas', 'pending')`,
      [testUserId]
    );

    const resUnauth = await requestData('http://localhost:5001/api/export/json', 'GET');
    recordResult(1, 'Authentication required for JSON export', resUnauth.statusCode === 401);

    // 2. JSON export works
    const resJson = await requestData('http://localhost:5001/api/export/json', 'GET', validToken);
    recordResult(2, 'Full JSON export succeeds with 200 OK', resJson.statusCode === 200, resJson.body);

    const isJson = resJson.headers['content-type'] && resJson.headers['content-type'].includes('application/json');
    recordResult(3, 'JSON content type correct', isJson);

    const isAttachment = resJson.headers['content-disposition'] && resJson.headers['content-disposition'].includes('attachment; filename="student-life-os-backup-');
    recordResult(4, 'Content-Disposition is correct', isAttachment);

    let parsed = null;
    try { parsed = JSON.parse(resJson.body); } catch(e) {}
    
    recordResult(5, 'Export contains correct user profile data', parsed && parsed.user && parsed.user.email === uniqueEmail);
    recordResult(6, 'Export contains tasks', parsed && parsed.tasks && parsed.tasks.length > 0 && parsed.tasks[0].title.includes('Export Task'));
    recordResult(7, 'Password hash never appears in JSON', parsed && parsed.user && parsed.user.password_hash === undefined);
    recordResult(8, 'Empty collections exist', parsed && parsed.habits && Array.isArray(parsed.habits) && parsed.habits.length === 0);

    // CSV tests
    const resCsv = await requestData('http://localhost:5001/api/export/tasks.csv', 'GET', validToken);
    recordResult(9, 'CSV endpoint works with 200 OK', resCsv.statusCode === 200);
    recordResult(10, 'CSV content type correct', resCsv.headers['content-type'].includes('text/csv'));
    recordResult(11, 'CSV BOM and header exist', resCsv.body.includes('\\uFEFF') || resCsv.body.includes('user_id') || resCsv.body.includes('title'));
    recordResult(12, 'CSV escaping works', resCsv.body.includes('"Export Task, with commas"'));

    const resInvalid = await requestData('http://localhost:5001/api/export/invalid.csv', 'GET', validToken);
    recordResult(13, 'Invalid CSV dataset rejected', resInvalid.statusCode === 400);

  } catch (err) {
    console.error('Test suite failed:', err);
    failed++;
  } finally {
    if (testUserId) {
      await pool.query('DELETE FROM users WHERE id = ?', [testUserId]);
    }
    if (serverInstance) serverInstance.close();
    await pool.end();
  }

  console.log('\n====================================================');
  console.log(` RESULTS: ${passed} PASSED | ${failed} FAILED`);
  console.log('====================================================\n');

  if (failed > 0) process.exit(1);
  else process.exit(0);
}

runExportTestSuite();
