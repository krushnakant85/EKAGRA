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

async function runVerification() {
  console.log('====================================================');
  console.log(' MODULE 14: GLOBAL SEARCH & QUICK ACTIONS TEST SUITE');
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
    // -------------------------------------------------------------------------
    // Setup: Authenticate User 1 and User 2
    // -------------------------------------------------------------------------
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

    if (!token1 || !token2) {
      throw new Error('Failed to acquire test authentication tokens');
    }

    // -------------------------------------------------------------------------
    // Seed test data for User 1
    // -------------------------------------------------------------------------
    // Clean prior test fixtures
    await pool.query('DELETE FROM tasks WHERE user_id = ? AND title LIKE ?', [user1.id, 'TestSearch%']);
    await pool.query('DELETE FROM habits WHERE user_id = ? AND title LIKE ?', [user1.id, 'TestSearch%']);
    await pool.query('DELETE FROM goals WHERE user_id = ? AND title LIKE ?', [user1.id, 'TestSearch%']);
    await pool.query('DELETE FROM subjects WHERE user_id = ? AND name LIKE ?', [user1.id, 'TestSearch%']);
    await pool.query('DELETE FROM coding_logs WHERE user_id = ? AND topic_tag = ?', [user1.id, 'TestSearchTopic']);
    await pool.query('DELETE FROM reminders WHERE user_id = ? AND title LIKE ?', [user1.id, 'TestSearch%']);
    await pool.query('DELETE FROM notifications WHERE user_id = ? AND title LIKE ?', [user1.id, 'TestSearch%']);
    await pool.query('DELETE FROM workouts WHERE user_id = ? AND title LIKE ?', [user1.id, 'TestSearch%']);

    // Clean prior test fixtures for User 2
    await pool.query('DELETE FROM tasks WHERE user_id = ? AND title LIKE ?', [user2.id, 'SecretUser2%']);
    await pool.query('DELETE FROM habits WHERE user_id = ? AND title LIKE ?', [user2.id, 'SecretUser2%']);
    await pool.query('DELETE FROM goals WHERE user_id = ? AND title LIKE ?', [user2.id, 'SecretUser2%']);
    await pool.query('DELETE FROM reminders WHERE user_id = ? AND title LIKE ?', [user2.id, 'SecretUser2%']);
    await pool.query('DELETE FROM notifications WHERE user_id = ? AND title LIKE ?', [user2.id, 'SecretUser2%']);

    // Insert User 1 items
    const [taskRes] = await pool.query(
      `INSERT INTO tasks (user_id, title, description, category, priority, status)
       VALUES (?, 'TestSearch Complete Algorithm Assignment', 'Binary Search Trees and Graph traversals', 'academic', 'high', 'pending')`,
      [user1.id]
    );
    const seededTaskId = taskRes.insertId;

    const [habitRes] = await pool.query(
      `INSERT INTO habits (user_id, title, frequency, target_days_per_week)
       VALUES (?, 'TestSearch Morning Meditation Habit', 'daily', 7)`,
      [user1.id]
    );
    const seededHabitId = habitRes.insertId;

    const [goalRes] = await pool.query(
      `INSERT INTO goals (user_id, title, category, tracking_type, metric_source, target_value, unit, start_date, end_date, status)
       VALUES (?, 'TestSearch Master Java Concurrency', 'coding', 'manual', 'coding_hours_total', 50, 'hours', CURDATE(), DATE_ADD(CURDATE(), INTERVAL 30 DAY), 'active')`,
      [user1.id]
    );
    const seededGoalId = goalRes.insertId;

    const [subjRes] = await pool.query(
      `INSERT INTO subjects (user_id, name, code, target_hours_per_week)
       VALUES (?, 'TestSearch Software Architecture', 'CS401', 6.0)`,
      [user1.id]
    );
    const seededSubjId = subjRes.insertId;

    const [studyRes] = await pool.query(
      `INSERT INTO study_sessions (user_id, subject_id, session_type, start_time, end_time, duration_minutes, notes, status)
       VALUES (?, ?, 'quick_entry', NOW() - INTERVAL 1 HOUR, NOW(), 60, 'TestSearch Reviewed microservices design patterns', 'completed')`,
      [user1.id, seededSubjId]
    );
    const seededSessionId = studyRes.insertId;

    const [codingRes] = await pool.query(
      `INSERT INTO coding_logs (user_id, platform, topic_tag, problems_solved, time_spent_minutes, notes, log_date)
       VALUES (?, 'LeetCode', 'TestSearchTopic', 4, 90, 'TestSearch Solved 0/1 knapsack problem', CURDATE())`,
      [user1.id]
    );
    const seededCodingId = codingRes.insertId;

    const [remRes] = await pool.query(
      `INSERT INTO reminders (user_id, title, message, reminder_type, repeat_type, is_active, scheduled_at)
       VALUES (?, 'TestSearch Team Sync Meeting Reminder', 'Discuss sprint velocity and roadblocks', 'custom', 'none', 1, NOW() + INTERVAL 2 HOUR)`,
      [user1.id]
    );
    const seededRemId = remRes.insertId;

    const [notifRes] = await pool.query(
      `INSERT INTO notifications (user_id, title, message, notification_type, read_at)
       VALUES (?, 'TestSearch System Alert Notification', 'Automated database backup completed', 'system', NULL)`,
      [user1.id]
    );
    const seededNotifId = notifRes.insertId;

    const [workoutRes] = await pool.query(
      `INSERT INTO workouts (user_id, title, workout_type, duration_minutes, notes, performed_at)
       VALUES (?, 'TestSearch Morning Cardio Run', 'cardio', 45, 'Outdoor running 5km', NOW())`,
      [user1.id]
    );
    const seededWorkoutId = workoutRes.insertId;

    // Insert User 2 items (cross-user isolation test)
    await pool.query(
      `INSERT INTO tasks (user_id, title, description, category, priority, status)
       VALUES (?, 'SecretUser2 Private Confidential Task', 'Top secret info', 'personal', 'high', 'pending')`,
      [user2.id]
    );
    await pool.query(
      `INSERT INTO habits (user_id, title, frequency, target_days_per_week)
       VALUES (?, 'SecretUser2 Private Secret Habit', 'daily', 5)`,
      [user2.id]
    );
    await pool.query(
      `INSERT INTO goals (user_id, title, category, tracking_type, metric_source, target_value, unit, start_date, end_date, status)
       VALUES (?, 'SecretUser2 Private Secret Goal', 'general', 'manual', 'study_hours_total', 10, 'hours', CURDATE(), DATE_ADD(CURDATE(), INTERVAL 30 DAY), 'active')`,
      [user2.id]
    );
    await pool.query(
      `INSERT INTO reminders (user_id, title, message, reminder_type, repeat_type, is_active, scheduled_at)
       VALUES (?, 'SecretUser2 Private Secret Reminder', 'Secret message', 'custom', 'none', 1, NOW())`,
      [user2.id]
    );

    // =========================================================================
    // Test 1: Authentication required
    // =========================================================================
    const unauthRes = await requestJson('http://localhost:5001/api/search?q=Algorithm', 'GET');
    recordResult(
      1,
      'Auth required: unauthenticated request returns 401 Unauthorized',
      unauthRes.statusCode === 401 && unauthRes.data?.success === false,
      unauthRes.statusCode
    );

    // =========================================================================
    // Test 2: Search tasks
    // =========================================================================
    const taskSearchRes = await requestJson(
      'http://localhost:5001/api/search?q=Algorithm&type=tasks',
      'GET',
      null,
      token1
    );
    const taskItems = taskSearchRes.data?.data?.results || [];
    const taskPassed =
      taskSearchRes.statusCode === 200 &&
      taskItems.length >= 1 &&
      taskItems[0].type === 'tasks' &&
      taskItems[0].id === seededTaskId &&
      taskItems[0].title === 'TestSearch Complete Algorithm Assignment' &&
      taskItems[0].url === '/tasks-habits';
    recordResult(2, 'Search tasks returns matching task entity with exact structure', taskPassed, taskSearchRes.statusCode);

    // =========================================================================
    // Test 3: Search habits
    // =========================================================================
    const habitSearchRes = await requestJson(
      'http://localhost:5001/api/search?q=Meditation&type=habits',
      'GET',
      null,
      token1
    );
    const habitItems = habitSearchRes.data?.data?.results || [];
    const habitPassed =
      habitSearchRes.statusCode === 200 &&
      habitItems.length >= 1 &&
      habitItems[0].type === 'habits' &&
      habitItems[0].id === seededHabitId &&
      habitItems[0].title === 'TestSearch Morning Meditation Habit' &&
      habitItems[0].url === '/tasks-habits';
    recordResult(3, 'Search habits returns matching habit entity', habitPassed, habitSearchRes.statusCode);

    // =========================================================================
    // Test 4: Search goals
    // =========================================================================
    const goalSearchRes = await requestJson(
      'http://localhost:5001/api/search?q=Concurrency&type=goals',
      'GET',
      null,
      token1
    );
    const goalItems = goalSearchRes.data?.data?.results || [];
    const goalPassed =
      goalSearchRes.statusCode === 200 &&
      goalItems.length >= 1 &&
      goalItems[0].type === 'goals' &&
      goalItems[0].id === seededGoalId &&
      goalItems[0].title === 'TestSearch Master Java Concurrency' &&
      goalItems[0].url === '/goals';
    recordResult(4, 'Search goals returns matching goal entity', goalPassed, goalSearchRes.statusCode);

    // =========================================================================
    // Test 5: Search learning (subjects and study sessions)
    // =========================================================================
    const learningSearchRes = await requestJson(
      'http://localhost:5001/api/search?q=Architecture&type=learning',
      'GET',
      null,
      token1
    );
    const learningItems = learningSearchRes.data?.data?.results || [];
    const learningPassed =
      learningSearchRes.statusCode === 200 &&
      learningItems.length >= 1 &&
      learningItems[0].type === 'learning' &&
      learningItems[0].title === 'TestSearch Software Architecture (CS401)' &&
      learningItems[0].url === '/learning';
    recordResult(5, 'Search learning returns matching subject entity', learningPassed, learningSearchRes.statusCode);

    // =========================================================================
    // Test 6: Search coding
    // =========================================================================
    const codingSearchRes = await requestJson(
      'http://localhost:5001/api/search?q=knapsack&type=coding',
      'GET',
      null,
      token1
    );
    const codingItems = codingSearchRes.data?.data?.results || [];
    const codingPassed =
      codingSearchRes.statusCode === 200 &&
      codingItems.length >= 1 &&
      codingItems[0].type === 'coding' &&
      codingItems[0].id === seededCodingId &&
      codingItems[0].title === 'LeetCode - TestSearchTopic' &&
      codingItems[0].description.includes('knapsack') &&
      codingItems[0].url === '/coding';
    recordResult(6, 'Search coding returns matching coding log entity', codingPassed, codingSearchRes.statusCode);

    // =========================================================================
    // Test 7: Search reminders
    // =========================================================================
    const remSearchRes = await requestJson(
      'http://localhost:5001/api/search?q=velocity&type=reminders',
      'GET',
      null,
      token1
    );
    const remItems = remSearchRes.data?.data?.results || [];
    const remPassed =
      remSearchRes.statusCode === 200 &&
      remItems.length >= 1 &&
      remItems[0].type === 'reminders' &&
      remItems[0].id === seededRemId &&
      remItems[0].title === 'TestSearch Team Sync Meeting Reminder';
    recordResult(7, 'Search reminders returns matching reminder entity', remPassed, remSearchRes.statusCode);

    // =========================================================================
    // Test 8: Search notifications
    // =========================================================================
    const notifSearchRes = await requestJson(
      'http://localhost:5001/api/search?q=backup&type=notifications',
      'GET',
      null,
      token1
    );
    const notifItems = notifSearchRes.data?.data?.results || [];
    const notifPassed =
      notifSearchRes.statusCode === 200 &&
      notifItems.length >= 1 &&
      notifItems[0].type === 'notifications' &&
      notifItems[0].id === seededNotifId &&
      notifItems[0].title === 'TestSearch System Alert Notification';
    recordResult(8, 'Search notifications returns matching notification entity', notifPassed, notifSearchRes.statusCode);

    // =========================================================================
    // Test 9: Search all (multi-entity aggregation)
    // =========================================================================
    const allSearchRes = await requestJson(
      'http://localhost:5001/api/search?q=TestSearch&type=all',
      'GET',
      null,
      token1
    );
    const allData = allSearchRes.data?.data;
    const allResults = allData?.results || [];
    const entityTypesFound = new Set(allResults.map((r) => r.type));
    const allPassed =
      allSearchRes.statusCode === 200 &&
      allData.pagination.total >= 7 &&
      entityTypesFound.has('tasks') &&
      entityTypesFound.has('habits') &&
      entityTypesFound.has('goals');
    recordResult(9, 'Search all aggregates results across multiple entities with unified schema', allPassed, allSearchRes.statusCode);

    // =========================================================================
    // Test 10: Partial matching
    // =========================================================================
    const partialRes = await requestJson(
      'http://localhost:5001/api/search?q=Algo&type=tasks',
      'GET',
      null,
      token1
    );
    const partialItems = partialRes.data?.data?.results || [];
    const partialPassed =
      partialRes.statusCode === 200 &&
      partialItems.length >= 1 &&
      partialItems[0].title.includes('Algorithm');
    recordResult(10, 'Partial matching finds prefix/substring matches', partialPassed, partialRes.statusCode);

    // =========================================================================
    // Test 11: Case-insensitive matching
    // =========================================================================
    const lowerRes = await requestJson('http://localhost:5001/api/search?q=concurrency&type=goals', 'GET', null, token1);
    const upperRes = await requestJson('http://localhost:5001/api/search?q=CONCURRENCY&type=goals', 'GET', null, token1);
    const casePassed =
      lowerRes.statusCode === 200 &&
      upperRes.statusCode === 200 &&
      lowerRes.data?.data?.results?.length === upperRes.data?.data?.results?.length &&
      lowerRes.data?.data?.results?.[0]?.title === 'TestSearch Master Java Concurrency' &&
      upperRes.data?.data?.results?.[0]?.title === 'TestSearch Master Java Concurrency';
    recordResult(11, 'Case-insensitive matching returns identical results regardless of query casing', casePassed, lowerRes.statusCode);

    // =========================================================================
    // Test 12: Pagination
    // =========================================================================
    const page1Res = await requestJson('http://localhost:5001/api/search?q=TestSearch&type=all&page=1&limit=2', 'GET', null, token1);
    const page2Res = await requestJson('http://localhost:5001/api/search?q=TestSearch&type=all&page=2&limit=2', 'GET', null, token1);
    const p1Items = page1Res.data?.data?.results || [];
    const p2Items = page2Res.data?.data?.results || [];
    const p1Pag = page1Res.data?.data?.pagination;
    const p2Pag = page2Res.data?.data?.pagination;
    const paginationPassed =
      page1Res.statusCode === 200 &&
      page2Res.statusCode === 200 &&
      p1Items.length === 2 &&
      p2Items.length === 2 &&
      p1Items[0].id !== p2Items[0].id &&
      p1Pag.page === 1 &&
      p1Pag.limit === 2 &&
      p2Pag.page === 2 &&
      p2Pag.limit === 2 &&
      p1Pag.total === p2Pag.total;
    recordResult(12, 'Pagination correctly offsets and bounds slices across pages', paginationPassed, page1Res.statusCode);

    // =========================================================================
    // Test 13: Limit enforcement
    // =========================================================================
    const limitRes = await requestJson('http://localhost:5001/api/search?q=TestSearch&type=all&limit=3', 'GET', null, token1);
    const limitPassed =
      limitRes.statusCode === 200 &&
      limitRes.data?.data?.results?.length === 3 &&
      limitRes.data?.data?.pagination?.limit === 3;
    recordResult(13, 'Limit parameter accurately caps result array size', limitPassed, limitRes.statusCode);

    // =========================================================================
    // Test 14: Invalid type returns 400
    // =========================================================================
    const invalidTypeRes = await requestJson('http://localhost:5001/api/search?q=TestSearch&type=unknown_type_xyz', 'GET', null, token1);
    const invalidTypePassed =
      invalidTypeRes.statusCode === 400 &&
      invalidTypeRes.data?.success === false &&
      invalidTypeRes.data?.message?.includes('Invalid search type');
    recordResult(14, 'Invalid type returns 400 Bad Request with helpful error message', invalidTypePassed, invalidTypeRes.statusCode);

    // =========================================================================
    // Test 15: Empty query returns 400
    // =========================================================================
    const emptyQRes = await requestJson('http://localhost:5001/api/search?q=%20%20', 'GET', null, token1);
    const emptyQPassed =
      emptyQRes.statusCode === 400 &&
      emptyQRes.data?.success === false &&
      emptyQRes.data?.message?.includes('cannot be empty');
    recordResult(15, 'Empty query (spaces only) returns 400 Bad Request', emptyQPassed, emptyQRes.statusCode);

    // =========================================================================
    // Test 16: Missing query returns 400
    // =========================================================================
    const missingQRes = await requestJson('http://localhost:5001/api/search', 'GET', null, token1);
    const missingQPassed =
      missingQRes.statusCode === 400 &&
      missingQRes.data?.success === false &&
      missingQRes.data?.message?.includes('is required');
    recordResult(16, 'Missing query parameter returns 400 Bad Request', missingQPassed, missingQRes.statusCode);

    // =========================================================================
    // Test 17: Long query (> 100 chars) returns 400
    // =========================================================================
    const longQueryStr = 'a'.repeat(105);
    const longQRes = await requestJson(`http://localhost:5001/api/search?q=${longQueryStr}`, 'GET', null, token1);
    const longQPassed =
      longQRes.statusCode === 400 &&
      longQRes.data?.success === false &&
      longQRes.data?.message?.includes('cannot exceed 100 characters');
    recordResult(17, 'Excessively long query (> 100 characters) returns 400 Bad Request', longQPassed, longQRes.statusCode);

    // =========================================================================
    // Test 18: Special characters handled safely
    // =========================================================================
    const specialCharsRes = await requestJson('http://localhost:5001/api/search?q=!%40%23%24%25%5E%26*()_%2B', 'GET', null, token1);
    const specialCharsPassed =
      specialCharsRes.statusCode === 200 &&
      specialCharsRes.data?.success === true &&
      Array.isArray(specialCharsRes.data?.data?.results) &&
      specialCharsRes.data?.data?.pagination?.total === 0;
    recordResult(18, 'Special characters are safely parameterized without syntax errors or crashes', specialCharsPassed, specialCharsRes.statusCode);

    // =========================================================================
    // Test 19: SQL injection-like input handled safely
    // =========================================================================
    const sqli1 = await requestJson("http://localhost:5001/api/search?q=' OR '1'='1", 'GET', null, token1);
    const sqli2 = await requestJson('http://localhost:5001/api/search?q=UNION SELECT 1,2,3--', 'GET', null, token1);
    const sqliPassed =
      sqli1.statusCode === 200 &&
      sqli2.statusCode === 200 &&
      sqli1.data?.data?.results?.length === 0 &&
      sqli2.data?.data?.results?.length === 0;
    recordResult(19, 'SQL injection strings are safely treated as literal search terms', sqliPassed, sqli1.statusCode);

    // =========================================================================
    // Test 20: Cross-user isolation
    // =========================================================================
    // User 1 searches for User 2's secret keyword "SecretUser2"
    const crossUserRes1 = await requestJson('http://localhost:5001/api/search?q=SecretUser2&type=all', 'GET', null, token1);
    // User 2 searches for their own secret keyword "SecretUser2"
    const crossUserRes2 = await requestJson('http://localhost:5001/api/search?q=SecretUser2&type=all', 'GET', null, token2);
    const crossUserPassed =
      crossUserRes1.statusCode === 200 &&
      crossUserRes2.statusCode === 200 &&
      crossUserRes1.data?.data?.pagination?.total === 0 &&
      crossUserRes1.data?.data?.results?.length === 0 &&
      crossUserRes2.data?.data?.pagination?.total >= 3 &&
      crossUserRes2.data?.data?.results?.length >= 3;
    recordResult(20, 'Cross-user data isolation: User 1 cannot discover User 2 records under any circumstance', crossUserPassed, crossUserRes1.statusCode);

    // =========================================================================
    // Test 21: No-result behavior returns empty array with 200 OK
    // =========================================================================
    const noResultRes = await requestJson('http://localhost:5001/api/search?q=NonExistentEntityTerm987654321', 'GET', null, token1);
    const noResultPassed =
      noResultRes.statusCode === 200 &&
      noResultRes.data?.success === true &&
      Array.isArray(noResultRes.data?.data?.results) &&
      noResultRes.data?.data?.results?.length === 0 &&
      noResultRes.data?.data?.pagination?.total === 0 &&
      noResultRes.data?.data?.pagination?.page === 1;
    recordResult(21, 'No-result search returns 200 OK with empty array and total=0', noResultPassed, noResultRes.statusCode);

    // =========================================================================
    // Test 22: Result normalization adheres strictly to unified schema
    // =========================================================================
    const normRes = await requestJson('http://localhost:5001/api/search?q=TestSearch&type=all&limit=10', 'GET', null, token1);
    const normItems = normRes.data?.data?.results || [];
    const schemaValid = normItems.every(
      (item) =>
        typeof item.type === 'string' &&
        typeof item.id === 'number' &&
        typeof item.title === 'string' &&
        item.title.length > 0 &&
        typeof item.description === 'string' &&
        typeof item.url === 'string' &&
        item.url.startsWith('/')
    );
    recordResult(22, 'Result normalization verifies all output items comply with required contract', schemaValid && normItems.length > 0, normRes.statusCode);

    // =========================================================================
    // Test 23: Result type correctness under specific type filter
    // =========================================================================
    const typeFilterRes = await requestJson('http://localhost:5001/api/search?q=TestSearch&type=goals', 'GET', null, token1);
    const goalOnlyItems = typeFilterRes.data?.data?.results || [];
    const typeCorrect =
      typeFilterRes.statusCode === 200 &&
      goalOnlyItems.length >= 1 &&
      goalOnlyItems.every((item) => item.type === 'goals');
    recordResult(23, 'Type filter strictly returns only items belonging to specified entity type', typeCorrect, typeFilterRes.statusCode);

    // =========================================================================
    // Test 24: Maximum result limit enforcement
    // =========================================================================
    const maxLimitRes = await requestJson('http://localhost:5001/api/search?q=TestSearch&limit=500', 'GET', null, token1);
    const maxLimitPassed =
      maxLimitRes.statusCode === 400 &&
      maxLimitRes.data?.success === false &&
      maxLimitRes.data?.message?.includes('Limit cannot exceed 100');
    recordResult(24, 'Maximum result limit (exceeding 100) safely rejected with 400 Bad Request', maxLimitPassed, maxLimitRes.statusCode);

  } catch (err) {
    console.error('Unexpected test error:', err);
    failed++;
  } finally {
    // Clean up test records
    try {
      await pool.query('DELETE FROM tasks WHERE title LIKE ?', ['%TestSearch%']);
      await pool.query('DELETE FROM habits WHERE title LIKE ?', ['%TestSearch%']);
      await pool.query('DELETE FROM goals WHERE title LIKE ?', ['%TestSearch%']);
      await pool.query('DELETE FROM subjects WHERE name LIKE ?', ['%TestSearch%']);
      await pool.query('DELETE FROM coding_logs WHERE topic_tag = ?', ['TestSearchTopic']);
      await pool.query('DELETE FROM reminders WHERE title LIKE ?', ['%TestSearch%']);
      await pool.query('DELETE FROM notifications WHERE title LIKE ?', ['%TestSearch%']);
      await pool.query('DELETE FROM workouts WHERE title LIKE ?', ['%TestSearch%']);
      await pool.query('DELETE FROM tasks WHERE title LIKE ?', ['SecretUser2%']);
      await pool.query('DELETE FROM habits WHERE title LIKE ?', ['SecretUser2%']);
      await pool.query('DELETE FROM goals WHERE title LIKE ?', ['SecretUser2%']);
      await pool.query('DELETE FROM reminders WHERE title LIKE ?', ['SecretUser2%']);
    } catch {}
    await pool.end();
  }

  console.log('\n====================================================');
  console.log(` RESULTS: ${passed} PASSED | ${failed} FAILED`);
  console.log('====================================================');

  if (failed > 0) {
    console.error('Failed test details:', JSON.stringify(failedTests, null, 2));
    process.exit(1);
  } else {
    console.log('\nAll 24 Global Search test scenarios passed cleanly! Ã°Å¸Å½â€°\n');
    process.exit(0);
  }
}

runVerification();
