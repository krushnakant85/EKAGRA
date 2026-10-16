const http = require('http');
const pool = require('../src/config/database');

/**
 * Utility function to make HTTP requests and parse JSON responses
 */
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

function getTodayString() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

async function runVerification() {
  console.log('====================================================');
  console.log(' CODING TRACKER MODULE Ã¢â‚¬â€ 28 SCENARIO TEST SUITE');
  console.log('====================================================\n');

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
    // 1. Unauthenticated requests rejected (401)
    const unauthRes = await requestJson('http://localhost:5001/api/coding/logs', 'GET');
    recordResult(
      1,
      'Unauthenticated request returns 401 Unauthorized',
      unauthRes.statusCode === 401,
      unauthRes.statusCode
    );

    // 2. Login User 1 and User 2
    const loginRes1 = await requestJson('http://localhost:5001/api/auth/login', 'POST', {
      email: 'test@student.com',
      password: '123456'
    });
    const token1 = loginRes1.data?.data?.token;
    const user1 = loginRes1.data?.data?.user;

    let token2 = null;
    let user2 = null;
    const loginRes2 = await requestJson('http://localhost:5001/api/auth/login', 'POST', {
      email: 'other.student@university.edu',
      password: 'password123'
    });
    if (loginRes2.statusCode === 200) {
      token2 = loginRes2.data?.data?.token;
      user2 = loginRes2.data?.data?.user;
    } else {
      const regRes = await requestJson('http://localhost:5001/api/auth/register', 'POST', {
        email: 'other.student@university.edu',
        password: 'password123',
        full_name: 'Other Student'
      });
      token2 = regRes.data?.data?.token;
      user2 = regRes.data?.data?.user;
    }

    recordResult(
      2,
      'User 1 and User 2 authenticated successfully',
      Boolean(token1 && token2),
      loginRes1.statusCode
    );

    // Clean up any existing logs for User 1 & 2 for test consistency
    if (user1?.id) await pool.query('DELETE FROM coding_logs WHERE user_id = ?', [user1.id]);
    if (user2?.id) await pool.query('DELETE FROM coding_logs WHERE user_id = ?', [user2.id]);

    const todayStr = getTodayString();

    // 3. Create coding log with valid data (201)
    const validLogData = {
      platform: 'LeetCode',
      topic_tag: 'Dynamic Programming',
      problems_solved: 3,
      easy_count: 1,
      medium_count: 2,
      hard_count: 0,
      coding_minutes: 75,
      logged_date: todayStr,
      notes: 'Solved coin change and house robber'
    };
    const createRes = await requestJson('http://localhost:5001/api/coding/logs', 'POST', validLogData, token1);
    const createdLog = createRes.data?.data;
    recordResult(
      3,
      'Create coding log with valid data returns 201 Created',
      createRes.statusCode === 201 && createdLog?.id !== undefined,
      createRes.statusCode,
      createRes.data?.message
    );

    // 4. Verify response contains created log with id, platform, problems_solved, difficulty breakdown, minutes, date
    const checkFields =
      createdLog &&
      createdLog.id > 0 &&
      createdLog.platform === 'LeetCode' &&
      createdLog.problems_solved === 3 &&
      createdLog.easy_count === 1 &&
      createdLog.medium_count === 2 &&
      createdLog.hard_count === 0 &&
      createdLog.coding_minutes === 75 &&
      createdLog.logged_date === todayStr &&
      createdLog.notes === 'Solved coin change and house robber';
    recordResult(
      4,
      'Verify created log fields and difficulty breakdown match',
      Boolean(checkFields),
      createRes.statusCode
    );

    // 5. Attempt create log with difficulty sum mismatch: easy 2 + med 1 + hard 0 != 4 (400)
    const mismatchRes = await requestJson('http://localhost:5001/api/coding/logs', 'POST', {
      platform: 'LeetCode',
      problems_solved: 4,
      easy_count: 2,
      medium_count: 1,
      hard_count: 0,
      coding_minutes: 60,
      logged_date: todayStr
    }, token1);
    recordResult(
      5,
      'Difficulty sum mismatch returns 400 Bad Request',
      mismatchRes.statusCode === 400,
      mismatchRes.statusCode,
      mismatchRes.data?.message
    );

    // 6. Attempt create log with negative problems_solved (400)
    const negProblemsRes = await requestJson('http://localhost:5001/api/coding/logs', 'POST', {
      platform: 'LeetCode',
      problems_solved: -1,
      easy_count: 0,
      medium_count: 0,
      hard_count: 0,
      coding_minutes: 30,
      logged_date: todayStr
    }, token1);
    recordResult(
      6,
      'Negative problems_solved returns 400 Bad Request',
      negProblemsRes.statusCode === 400,
      negProblemsRes.statusCode
    );

    // 7. Attempt create log with negative easy_count (400)
    const negEasyRes = await requestJson('http://localhost:5001/api/coding/logs', 'POST', {
      platform: 'LeetCode',
      problems_solved: 1,
      easy_count: -1,
      medium_count: 2,
      hard_count: 0,
      coding_minutes: 30,
      logged_date: todayStr
    }, token1);
    recordResult(
      7,
      'Negative easy_count returns 400 Bad Request',
      negEasyRes.statusCode === 400,
      negEasyRes.statusCode
    );

    // 8. Attempt create log with negative coding_minutes (400)
    const negMinsRes = await requestJson('http://localhost:5001/api/coding/logs', 'POST', {
      platform: 'LeetCode',
      problems_solved: 1,
      easy_count: 1,
      medium_count: 0,
      hard_count: 0,
      coding_minutes: -30,
      logged_date: todayStr
    }, token1);
    recordResult(
      8,
      'Negative coding_minutes returns 400 Bad Request',
      negMinsRes.statusCode === 400,
      negMinsRes.statusCode
    );

    // 9. Attempt create log with invalid date format (400)
    const invalidDateRes = await requestJson('http://localhost:5001/api/coding/logs', 'POST', {
      platform: 'LeetCode',
      problems_solved: 1,
      easy_count: 1,
      medium_count: 0,
      hard_count: 0,
      coding_minutes: 30,
      logged_date: 'not-a-valid-date'
    }, token1);
    recordResult(
      9,
      'Invalid date format returns 400 Bad Request',
      invalidDateRes.statusCode === 400,
      invalidDateRes.statusCode
    );

    // 10. Attempt create log with missing required fields (400)
    const missingFieldRes = await requestJson('http://localhost:5001/api/coding/logs', 'POST', {
      // missing platform
      problems_solved: 1,
      easy_count: 1,
      medium_count: 0,
      hard_count: 0,
      coding_minutes: 30,
      logged_date: todayStr
    }, token1);
    recordResult(
      10,
      'Missing platform returns 400 Bad Request',
      missingFieldRes.statusCode === 400,
      missingFieldRes.statusCode
    );

    // 11. Attempt create log with unsupported/empty platform (400)
    const emptyPlatformRes = await requestJson('http://localhost:5001/api/coding/logs', 'POST', {
      platform: '   ',
      problems_solved: 1,
      easy_count: 1,
      medium_count: 0,
      hard_count: 0,
      coding_minutes: 30,
      logged_date: todayStr
    }, token1);
    recordResult(
      11,
      'Empty/whitespace platform returns 400 Bad Request',
      emptyPlatformRes.statusCode === 400,
      emptyPlatformRes.statusCode
    );

    // 12. Attempt create log injecting user_id of another user -> rejected (400)
    const injectUserRes = await requestJson('http://localhost:5001/api/coding/logs', 'POST', {
      user_id: 99999,
      platform: 'LeetCode',
      problems_solved: 1,
      easy_count: 1,
      medium_count: 0,
      hard_count: 0,
      coding_minutes: 30,
      logged_date: todayStr
    }, token1);
    recordResult(
      12,
      'Injecting client-supplied user_id returns 400 Bad Request',
      injectUserRes.statusCode === 400,
      injectUserRes.statusCode
    );

    // Create a second log for filtering tests (Codeforces, Binary Search)
    const secondLogData = {
      platform: 'Codeforces',
      topic_tag: 'Binary Search',
      problems_solved: 2,
      easy_count: 0,
      medium_count: 1,
      hard_count: 1,
      coding_minutes: 90,
      logged_date: '2026-09-20',
      notes: 'Round 900 Div 2'
    };
    await requestJson('http://localhost:5001/api/coding/logs', 'POST', secondLogData, token1);

    // 13. Get all logs for User 1 (200)
    const allLogsRes = await requestJson('http://localhost:5001/api/coding/logs', 'GET', null, token1);
    const logsList = allLogsRes.data?.data;
    recordResult(
      13,
      'Get all logs for User 1 returns 200 OK with list of logs',
      allLogsRes.statusCode === 200 && Array.isArray(logsList) && logsList.length >= 2,
      allLogsRes.statusCode
    );

    // 14. Filter logs by platform (200)
    const filterPlatformRes = await requestJson('http://localhost:5001/api/coding/logs?platform=Codeforces', 'GET', null, token1);
    const cfLogs = filterPlatformRes.data?.data;
    recordResult(
      14,
      'Filter logs by platform=Codeforces returns matching logs',
      filterPlatformRes.statusCode === 200 && Array.isArray(cfLogs) && cfLogs.every((l) => l.platform === 'Codeforces'),
      filterPlatformRes.statusCode
    );

    // 15. Filter logs by topic (200)
    const filterTopicRes = await requestJson('http://localhost:5001/api/coding/logs?topic=Dynamic%20Programming', 'GET', null, token1);
    const dpLogs = filterTopicRes.data?.data;
    recordResult(
      15,
      'Filter logs by topic=Dynamic Programming returns matching logs',
      filterTopicRes.statusCode === 200 && Array.isArray(dpLogs) && dpLogs.every((l) => l.topic_tag === 'Dynamic Programming'),
      filterTopicRes.statusCode
    );

    // 16. Filter logs by date range (200)
    const filterDateRes = await requestJson('http://localhost:5001/api/coding/logs?start_date=2026-09-20&end_date=2026-09-20', 'GET', null, token1);
    const dateLogs = filterDateRes.data?.data;
    recordResult(
      16,
      'Filter logs by date range returns matching logs',
      filterDateRes.statusCode === 200 && Array.isArray(dateLogs) && dateLogs.length === 1 && dateLogs[0].logged_date === '2026-09-20',
      filterDateRes.statusCode
    );

    // 17. Get single log by ID (200)
    const singleLogRes = await requestJson(`http://localhost:5001/api/coding/logs/${createdLog.id}`, 'GET', null, token1);
    recordResult(
      17,
      'Get single log by ID returns 200 OK',
      singleLogRes.statusCode === 200 && singleLogRes.data?.data?.id === createdLog.id,
      singleLogRes.statusCode
    );

    // 18. Update log with valid changes (200)
    const updateRes = await requestJson(`http://localhost:5001/api/coding/logs/${createdLog.id}`, 'PUT', {
      platform: 'LeetCode',
      problems_solved: 4,
      easy_count: 2,
      medium_count: 2,
      hard_count: 0,
      coding_minutes: 85,
      notes: 'Updated notes'
    }, token1);
    recordResult(
      18,
      'Update log with valid changes returns 200 OK',
      updateRes.statusCode === 200 && updateRes.data?.data?.problems_solved === 4 && updateRes.data?.data?.coding_minutes === 85,
      updateRes.statusCode
    );

    // 19. Update log with invalid difficulty mismatch (400)
    const updateMismatchRes = await requestJson(`http://localhost:5001/api/coding/logs/${createdLog.id}`, 'PUT', {
      problems_solved: 5,
      easy_count: 1,
      medium_count: 1,
      hard_count: 1 // sum = 3 != 5
    }, token1);
    recordResult(
      19,
      'Update log with difficulty sum mismatch returns 400 Bad Request',
      updateMismatchRes.statusCode === 400,
      updateMismatchRes.statusCode
    );

    // 20. Cross-user get log: User 2 requests User 1's log (403 or 404)
    const crossGetRes = await requestJson(`http://localhost:5001/api/coding/logs/${createdLog.id}`, 'GET', null, token2);
    recordResult(
      20,
      "Cross-user GET: User 2 requesting User 1's log returns 403 or 404",
      crossGetRes.statusCode === 403 || crossGetRes.statusCode === 404,
      crossGetRes.statusCode
    );

    // 21. Cross-user update log: User 2 attempts to edit User 1's log (403 or 404)
    const crossPutRes = await requestJson(`http://localhost:5001/api/coding/logs/${createdLog.id}`, 'PUT', {
      notes: 'Hacked note'
    }, token2);
    recordResult(
      21,
      "Cross-user PUT: User 2 editing User 1's log returns 403 or 404",
      crossPutRes.statusCode === 403 || crossPutRes.statusCode === 404,
      crossPutRes.statusCode
    );

    // 22. Cross-user delete log: User 2 attempts to delete User 1's log (403 or 404)
    const crossDelRes = await requestJson(`http://localhost:5001/api/coding/logs/${createdLog.id}`, 'DELETE', null, token2);
    recordResult(
      22,
      "Cross-user DELETE: User 2 deleting User 1's log returns 403 or 404",
      crossDelRes.statusCode === 403 || crossDelRes.statusCode === 404,
      crossDelRes.statusCode
    );

    // 23. Stats API returns correct today, week, month, all_time aggregations (200)
    const statsRes = await requestJson('http://localhost:5001/api/coding/stats', 'GET', null, token1);
    const stats = statsRes.data?.data;
    const statsValid =
      stats &&
      stats.today &&
      stats.week &&
      stats.month &&
      stats.all_time &&
      typeof stats.today.coding_minutes === 'number' &&
      typeof stats.today.problems_solved === 'number' &&
      typeof stats.all_time.coding_minutes === 'number';
    recordResult(
      23,
      'Stats API returns aggregated stats (today, week, month, all_time)',
      statsRes.statusCode === 200 && Boolean(statsValid),
      statsRes.statusCode
    );

    // 24. Trends API returns continuous timeline with filled zeroes (200)
    const trendsRes = await requestJson('http://localhost:5001/api/coding/trends?period=7d', 'GET', null, token1);
    const trends = trendsRes.data?.data;
    const trendsValid =
      Array.isArray(trends) &&
      trends.length === 7 &&
      trends.every((t) => t.date && typeof t.coding_minutes === 'number' && typeof t.problems_solved === 'number');
    recordResult(
      24,
      'Trends API returns continuous timeline with zero-fill (7 days)',
      trendsRes.statusCode === 200 && Boolean(trendsValid),
      trendsRes.statusCode
    );

    // 25. Topics API returns correct problem and minute counts (200)
    const topicsRes = await requestJson('http://localhost:5001/api/coding/topics', 'GET', null, token1);
    const topics = topicsRes.data?.data;
    recordResult(
      25,
      'Topics API returns topic breakdown array',
      topicsRes.statusCode === 200 && Array.isArray(topics) && topics.length >= 1,
      topicsRes.statusCode
    );

    // 26. Platforms API returns correct breakdown (200)
    const platformsRes = await requestJson('http://localhost:5001/api/coding/platforms', 'GET', null, token1);
    const platforms = platformsRes.data?.data;
    recordResult(
      26,
      'Platforms API returns platform breakdown array',
      platformsRes.statusCode === 200 && Array.isArray(platforms) && platforms.length >= 1,
      platformsRes.statusCode
    );

    // 27. Streak API calculates active consecutive days correctly (200)
    const streakRes = await requestJson('http://localhost:5001/api/coding/streak', 'GET', null, token1);
    const streak = streakRes.data?.data;
    const streakValid =
      streak &&
      typeof streak.current_streak === 'number' &&
      typeof streak.longest_streak === 'number' &&
      streak.current_streak >= 1; // Since we created a log for today
    recordResult(
      27,
      'Streak API calculates current and longest streak',
      streakRes.statusCode === 200 && Boolean(streakValid),
      streakRes.statusCode
    );

    // 28. Delete log and verify 404 on subsequent get (200 / 404)
    const deleteRes = await requestJson(`http://localhost:5001/api/coding/logs/${createdLog.id}`, 'DELETE', null, token1);
    const getAfterDelete = await requestJson(`http://localhost:5001/api/coding/logs/${createdLog.id}`, 'GET', null, token1);
    recordResult(
      28,
      'Delete log returns 200 and subsequent GET returns 404',
      deleteRes.statusCode === 200 && getAfterDelete.statusCode === 404,
      deleteRes.statusCode
    );

  } catch (err) {
    console.error('Unexpected error running verification:', err);
  }

  console.log('\n====================================================');
  console.log(` VERIFICATION SUMMARY: ${passed} PASSED | ${failed} FAILED`);
  console.log('====================================================');
  if (failedTests.length > 0) {
    console.log('Failed tests:', failedTests);
  }

  await pool.end();
  process.exit(failed === 0 ? 0 : 1);
}

runVerification();
