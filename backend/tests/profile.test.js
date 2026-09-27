/**
 * Profile Automated Test Suite
 * Comprehensive regression coverage for Get Profile, Update Profile, Field Validation,
 * Current Weight tracking, User Isolation, and Security.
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

async function runProfileTestSuite() {
  console.log('====================================================');
  console.log(' PROFILE AUTOMATED TEST SUITE');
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
  const emailA = `test_profile_a_${uniqueSuffix}@example.com`;
  const emailB = `test_profile_b_${uniqueSuffix}@example.com`;

  let userAId = null;
  let tokenA = null;
  let userBId = null;
  let tokenB = null;

  try {
    // Bootstrap test users in DB
    const [resA] = await pool.query(
      `INSERT INTO users (email, password_hash, full_name, university, major, current_semester, target_study_hours_daily, target_steps_daily, target_calories_daily)
       VALUES (?, '$2a$10$abcdefghijklmnopqrstuv', 'Original Alice', 'First University', 'Undeclared', 1, 4.0, 8000, 2200)`,
      [emailA]
    );
    userAId = resA.insertId;
    createdUserIds.push(userAId);
    tokenA = generateToken({ userId: userAId });

    const [resB] = await pool.query(
      `INSERT INTO users (email, password_hash, full_name, university, major, current_semester)
       VALUES (?, '$2a$10$abcdefghijklmnopqrstuv', 'Original Bob', 'Second University', 'History', 2)`,
      [emailB]
    );
    userBId = resB.insertId;
    createdUserIds.push(userBId);
    tokenB = generateToken({ userId: userBId });

    // ----------------------------------------------------
    // GET PROFILE
    // ----------------------------------------------------

    // 1. Authenticated user can retrieve profile
    const getResA = await requestJson('http://localhost:5001/api/profile', 'GET', null, tokenA);
    recordResult(
      1,
      'Authenticated user can retrieve profile with 200 OK',
      getResA.statusCode === 200 && getResA.data?.success === true,
      `Status: ${getResA.statusCode}`
    );

    // 2. Profile belongs to authenticated user
    const profileA = getResA.data?.data;
    recordResult(
      2,
      'Profile payload corresponds to authenticated user',
      profileA?.id === userAId && profileA?.email === emailA,
      `Expected ID ${userAId}, got ${profileA?.id}`
    );

    // 3. Password hash is absent
    recordResult(
      3,
      'Password hash is absent from profile response',
      profileA?.password_hash === undefined,
      'password_hash found in profile object'
    );

    // 4. Sensitive authentication fields are absent
    recordResult(
      4,
      'Sensitive authentication credentials are absent from profile',
      profileA?.password === undefined && profileA?.token === undefined,
      'Authentication secrets exposed'
    );

    // 5. Unauthenticated request is rejected
    const unauthGetRes = await requestJson('http://localhost:5001/api/profile', 'GET');
    recordResult(
      5,
      'Unauthenticated profile request is rejected with 401 Unauthorized',
      unauthGetRes.statusCode === 401,
      `Status: ${unauthGetRes.statusCode}`
    );

    // ----------------------------------------------------
    // UPDATE PROFILE
    // ----------------------------------------------------

    // 6. Valid profile update succeeds
    const updatePayload = {
      full_name: 'Alice Cooper',
      university: 'Tech Institute',
      major: 'Computer Science',
      current_semester: 4,
      age: 21,
      gender: 'female',
      height_cm: 168.5,
      target_weight_kg: 62.0,
      activity_level: 'moderate',
      target_study_hours: 5.5,
      target_steps: 10000
    };
    const updateRes = await requestJson('http://localhost:5001/api/profile', 'PUT', updatePayload, tokenA);
    recordResult(
      6,
      'Valid profile update succeeds with 200 OK',
      updateRes.statusCode === 200 && updateRes.data?.success === true,
      `Status: ${updateRes.statusCode}`
    );

    const updated = updateRes.data?.data;

    // 7. Name updates correctly
    recordResult(7, 'full_name updates correctly', updated?.full_name === 'Alice Cooper', `Got: ${updated?.full_name}`);

    // 8. University updates correctly
    recordResult(8, 'university updates correctly', updated?.university === 'Tech Institute', `Got: ${updated?.university}`);

    // 9. Major updates correctly
    recordResult(9, 'major updates correctly', updated?.major === 'Computer Science', `Got: ${updated?.major}`);

    // 10. Semester updates correctly
    recordResult(10, 'current_semester updates correctly', Number(updated?.current_semester) === 4, `Got: ${updated?.current_semester}`);

    // 11. Age updates correctly
    recordResult(11, 'age updates correctly', Number(updated?.age) === 21, `Got: ${updated?.age}`);

    // 12. Gender updates correctly
    recordResult(12, 'gender updates correctly', updated?.gender === 'female', `Got: ${updated?.gender}`);

    // 13. Height updates correctly
    recordResult(13, 'height_cm updates correctly', Number(updated?.height_cm) === 168.5, `Got: ${updated?.height_cm}`);

    // 14. Target weight updates correctly
    recordResult(14, 'target_weight_kg updates correctly', Number(updated?.target_weight_kg) === 62.0, `Got: ${updated?.target_weight_kg}`);

    // 15. Activity level updates correctly
    recordResult(15, 'activity_level updates correctly', updated?.activity_level === 'moderate', `Got: ${updated?.activity_level}`);

    // 16. Target study hours updates correctly
    recordResult(16, 'target_study_hours updates correctly', Number(updated?.target_study_hours) === 5.5, `Got: ${updated?.target_study_hours}`);

    // 17. Target steps updates correctly
    recordResult(17, 'target_steps updates correctly', Number(updated?.target_steps) === 10000, `Got: ${updated?.target_steps}`);

    // ----------------------------------------------------
    // VALIDATION
    // ----------------------------------------------------

    // 18. Invalid age is rejected
    const badAgeRes = await requestJson('http://localhost:5001/api/profile', 'PUT', { age: 11 }, tokenA);
    recordResult(
      18,
      'Invalid age (< 13) is rejected with 400 Bad Request',
      badAgeRes.statusCode === 400 && badAgeRes.data?.message?.includes('Age must be'),
      `Status: ${badAgeRes.statusCode}, Msg: ${badAgeRes.data?.message}`
    );

    // 19. Invalid height is rejected
    const badHeightRes = await requestJson('http://localhost:5001/api/profile', 'PUT', { height_cm: 320 }, tokenA);
    recordResult(
      19,
      'Invalid height (> 250 cm) is rejected with 400 Bad Request',
      badHeightRes.statusCode === 400 && badHeightRes.data?.message?.includes('Height must be'),
      `Status: ${badHeightRes.statusCode}, Msg: ${badHeightRes.data?.message}`
    );

    // 20. Invalid target weight is rejected
    const badWeightRes = await requestJson('http://localhost:5001/api/profile', 'PUT', { target_weight_kg: 12 }, tokenA);
    recordResult(
      20,
      'Invalid target weight (< 20 kg) is rejected with 400 Bad Request',
      badWeightRes.statusCode === 400 && badWeightRes.data?.message?.includes('Target weight must be'),
      `Status: ${badWeightRes.statusCode}, Msg: ${badWeightRes.data?.message}`
    );

    // 21. Invalid activity level is rejected
    const badActRes = await requestJson('http://localhost:5001/api/profile', 'PUT', { activity_level: 'olympic_athlete' }, tokenA);
    recordResult(
      21,
      'Invalid activity level is rejected with 400 Bad Request',
      badActRes.statusCode === 400 && badActRes.data?.message?.includes('Activity level must be one of'),
      `Status: ${badActRes.statusCode}, Msg: ${badActRes.data?.message}`
    );

    // 22. Invalid numeric values are rejected
    const badSemRes = await requestJson('http://localhost:5001/api/profile', 'PUT', { current_semester: 40 }, tokenA);
    recordResult(
      22,
      'Out-of-bounds semester (> 20) is rejected with 400 Bad Request',
      badSemRes.statusCode === 400 && badSemRes.data?.message?.includes('Current semester must be'),
      `Status: ${badSemRes.statusCode}`
    );

    // 23. Malformed input does not crash server (protected field attempt)
    const badFieldRes = await requestJson('http://localhost:5001/api/profile', 'PUT', { email: 'newemail@example.com' }, tokenA);
    recordResult(
      23,
      'Attempt to update protected field email is rejected with 400 Bad Request',
      badFieldRes.statusCode === 400 && badFieldRes.data?.message?.includes('Email cannot be updated'),
      `Status: ${badFieldRes.statusCode}, Msg: ${badFieldRes.data?.message}`
    );

    // ----------------------------------------------------
    // CURRENT WEIGHT
    // ----------------------------------------------------

    // 24. Current weight is updated in daily_metrics for today
    const weightRes = await requestJson('http://localhost:5001/api/profile/weight', 'PUT', { current_weight_kg: 64.5 }, tokenA);
    recordResult(
      24,
      'PUT /api/profile/weight records today weight and returns updated profile',
      weightRes.statusCode === 200 && Number(weightRes.data?.data?.current_weight_kg) === 64.5,
      `Status: ${weightRes.statusCode}, Weight: ${weightRes.data?.data?.current_weight_kg}`
    );

    // 25. Historical daily_metrics records are preserved
    await pool.query(
      `INSERT INTO daily_metrics (user_id, metric_date, weight_kg)
       VALUES (?, DATE_SUB(CURRENT_DATE(), INTERVAL 3 DAY), 66.0)`,
      [userAId]
    );
    // Perform general profile update without changing historical metric
    await requestJson('http://localhost:5001/api/profile', 'PUT', { university: 'Updated University' }, tokenA);

    const [historyRows] = await pool.query(
      `SELECT weight_kg FROM daily_metrics WHERE user_id = ? AND metric_date = DATE_SUB(CURRENT_DATE(), INTERVAL 3 DAY)`,
      [userAId]
    );
    recordResult(
      25,
      'Historical daily_metrics records remain untouched by profile updates',
      historyRows.length > 0 && Number(historyRows[0].weight_kg) === 66.0,
      `Rows found: ${historyRows.length}`
    );

    // 26. Latest valid weight is reflected correctly in profile
    const refetchA = await requestJson('http://localhost:5001/api/profile', 'GET', null, tokenA);
    recordResult(
      26,
      'GET /api/profile reflects latest valid current_weight_kg (64.5)',
      Number(refetchA.data?.data?.current_weight_kg) === 64.5,
      `Got: ${refetchA.data?.data?.current_weight_kg}`
    );

    // ----------------------------------------------------
    // USER ISOLATION
    // ----------------------------------------------------

    // 27. User A cannot read User B's profile
    const getResB = await requestJson('http://localhost:5001/api/profile', 'GET', null, tokenB);
    recordResult(
      27,
      'User A token cannot read User B profile (User B request strictly returns User B data)',
      getResB.data?.data?.id === userBId &&
        getResB.data?.data?.email === emailB &&
        getResB.data?.data?.id !== userAId,
      `User B ID: ${getResB.data?.data?.id}, User A ID: ${userAId}`
    );

    // 28. User A cannot modify User B's profile
    await requestJson('http://localhost:5001/api/profile', 'PUT', { full_name: 'Modified By Alice' }, tokenA);
    const verifyB = await requestJson('http://localhost:5001/api/profile', 'GET', null, tokenB);
    recordResult(
      28,
      "User A updates do not alter User B's profile data",
      verifyB.data?.data?.full_name === 'Original Bob',
      `User B name was altered to: ${verifyB.data?.data?.full_name}`
    );

    // ----------------------------------------------------
    // SECURITY
    // ----------------------------------------------------

    // 29. SQL injection attempt is handled safely as literal value
    const sqlInjectionPayload = {
      full_name: "Robert'; DROP TABLE dummy_table; --"
    };
    const sqlInjRes = await requestJson('http://localhost:5001/api/profile', 'PUT', sqlInjectionPayload, tokenA);
    const sqlInjCheck = await requestJson('http://localhost:5001/api/profile', 'GET', null, tokenA);
    recordResult(
      29,
      'SQL injection input is safely treated as literal string value',
      sqlInjRes.statusCode === 200 &&
        sqlInjCheck.data?.data?.full_name === "Robert'; DROP TABLE dummy_table; --",
      `Got: ${sqlInjCheck.data?.data?.full_name}`
    );

    // 30. Database errors are not leaked to the client
    const [malformedRes] = await Promise.all([
      requestJson('http://localhost:5001/api/profile', 'PUT', { target_study_hours: 'abc' }, tokenA)
    ]);
    const malformedBody = JSON.stringify(malformedRes.data).toLowerCase();
    const noDbLeak =
      !malformedBody.includes('sql') &&
      !malformedBody.includes('syntax') &&
      !malformedBody.includes('database');
    recordResult(
      30,
      'Validation/database errors do not leak internal SQL details to client',
      malformedRes.statusCode === 400 && noDbLeak,
      `Status: ${malformedRes.statusCode}, Body: ${JSON.stringify(malformedRes.data)}`
    );

  } catch (error) {
    console.error('Unexpected exception during Profile test suite:', error);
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

runProfileTestSuite();
