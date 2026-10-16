const http = require('http');
const app = require('../app');
const pool = require('../src/config/database');
const { generateToken } = require('../src/utils/jwt.util');

let server;
let port;
let user1Token;
let user2Token;
let user1Id = 99841;
let user2Id = 99842;

function makeRequest({ path, method = 'GET', headers = {}, body = null }) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
        path,
        method,
        headers: {
          'Content-Type': 'application/json',
          ...headers
        }
      },
      (res) => {
        let rawData = '';
        res.on('data', (chunk) => (rawData += chunk));
        res.on('end', () => {
          let parsed;
          try {
            parsed = JSON.parse(rawData);
          } catch {
            parsed = rawData;
          }
          resolve({
            status: res.statusCode,
            headers: res.headers,
            body: parsed
          });
        });
      }
    );
    req.on('error', reject);
    if (body) {
      req.write(typeof body === 'string' ? body : JSON.stringify(body));
    }
    req.end();
  });
}

async function runTests() {
  console.log('====================================================');
  console.log(' MODULE 24: ADVANCED SEARCH & SAVED VIEWS TEST SUITE');
  console.log('====================================================\n');

  let passed = 0;
  let failed = 0;

  function assert(name, condition, details = '') {
    if (condition) {
      console.log(`[PASS] ${name}`);
      passed++;
    } else {
      console.error(`[FAIL] ${name} ${details}`);
      failed++;
    }
  }

  try {
    // Start ephemeral server
    await new Promise((resolve) => {
      server = app.listen(0, () => {
        port = server.address().port;
        resolve();
      });
    });

    user1Token = generateToken({ userId: user1Id, email: 'mod24_user1@test.com' });
    user2Token = generateToken({ userId: user2Id, email: 'mod24_user2@test.com' });

    // Clean up test data
    await pool.query('DELETE FROM user_saved_views WHERE user_id IN (?, ?)', [user1Id, user2Id]);
    await pool.query('DELETE FROM tasks WHERE user_id IN (?, ?)', [user1Id, user2Id]);
    await pool.query('DELETE FROM coding_logs WHERE user_id IN (?, ?)', [user1Id, user2Id]);
    await pool.query('DELETE FROM meals WHERE user_id IN (?, ?)', [user1Id, user2Id]);
    await pool.query('DELETE FROM workouts WHERE user_id IN (?, ?)', [user1Id, user2Id]);
    await pool.query('DELETE FROM habits WHERE user_id IN (?, ?)', [user1Id, user2Id]);
    await pool.query('DELETE FROM goals WHERE user_id IN (?, ?)', [user1Id, user2Id]);
    await pool.query('DELETE FROM activity_timeline WHERE user_id IN (?, ?)', [user1Id, user2Id]);
    await pool.query('DELETE FROM users WHERE id IN (?, ?)', [user1Id, user2Id]);

    // Insert mock users
    await pool.query(
      `INSERT INTO users (id, email, password_hash, full_name)
       VALUES (?, 'mod24_user1@test.com', 'hash1', 'Search User One'),
              (?, 'mod24_user2@test.com', 'hash2', 'Search User Two')`,
      [user1Id, user2Id]
    );

    // Seed User 1 data
    await pool.query(
      `INSERT INTO tasks (user_id, title, description, category, priority, status, created_at)
       VALUES (?, 'Quantum Physics Assignment', 'Wave mechanics and Schrodinger equation', 'academic', 'high', 'pending', '2026-10-01 10:00:00'),
              (?, 'Algorithm Lab Report', 'Dynamic programming and graphs', 'academic', 'medium', 'completed', '2026-10-05 14:00:00')`,
      [user1Id, user1Id]
    );

    await pool.query(
      `INSERT INTO coding_logs (user_id, platform, topic_tag, problems_solved, time_spent_minutes, log_date, notes)
       VALUES (?, 'LeetCode', 'Graphs', 4, 90, '2026-10-06', 'Solved Dijkstra and Bellman-Ford'),
              (?, 'Codeforces', 'DP', 2, 60, '2026-10-08', 'Solved knapsack variants')`,
      [user1Id, user1Id]
    );

    await pool.query(
      `INSERT INTO meals (user_id, meal_type, consumed_at, total_calories, total_protein_g, total_carbs_g, total_fat_g, notes)
       VALUES (?, 'breakfast', '2026-10-08 08:30:00', 550.00, 35.00, 60.00, 15.00, 'Oatmeal with whey protein and almonds'),
              (?, 'dinner', '2026-10-08 20:00:00', 750.00, 50.00, 70.00, 20.00, 'Grilled chicken with quinoa')`,
      [user1Id, user1Id]
    );

    await pool.query(
      `INSERT INTO workouts (user_id, title, workout_type, duration_minutes, notes, performed_at)
       VALUES (?, 'Chest & Triceps Hypertrophy', 'strength', 60, 'Heavy bench press and dips', '2026-10-07 18:00:00')`,
      [user1Id]
    );

    await pool.query(
      `INSERT INTO habits (user_id, title, frequency, target_days_per_week, is_archived)
       VALUES (?, 'Morning Hydration', 'daily', 7, 0)`,
      [user1Id]
    );

    await pool.query(
      `INSERT INTO goals (user_id, title, category, tracking_type, metric_source, target_value, unit, start_date, end_date, status)
       VALUES (?, 'Pass Physics Exam', 'academic', 'manual', 'study_hours_total', 100, 'hours', '2026-10-01', '2026-11-01', 'active')`,
      [user1Id]
    );

    await pool.query(
      `INSERT INTO activity_timeline (user_id, activity_type, reference_id, event_action, title, summary, timestamp)
       VALUES (?, 'task', 1, 'completed', 'Completed Quantum Assignment', 'Marked task complete on timeline', '2026-10-08 12:00:00')`,
      [user1Id]
    );

    // Seed User 2 secret data (isolation testing)
    await pool.query(
      `INSERT INTO tasks (user_id, title, description, category, priority, status)
       VALUES (?, 'Secret Confidential User2 Mission', 'Top secret work', 'personal', 'high', 'pending')`,
      [user2Id]
    );

    // -------------------------------------------------------------------------
    // TEST 1: Authentication Requirements
    // -------------------------------------------------------------------------
    const resAuth1 = await makeRequest({ path: '/api/search?q=Physics' });
    assert('1. GET /api/search without token returns 401 Unauthorized', resAuth1.status === 401);

    const resAuth2 = await makeRequest({ path: '/api/search/saved-views' });
    assert('2. GET /api/search/saved-views without token returns 401', resAuth2.status === 401);

    const resAuth3 = await makeRequest({ path: '/api/search/saved-views', method: 'POST', body: { name: 'Test' } });
    assert('3. POST /api/search/saved-views without token returns 401', resAuth3.status === 401);

    // -------------------------------------------------------------------------
    // TEST 2: Domain-Specific Search with Advanced Filters
    // -------------------------------------------------------------------------
    const resTaskSearch = await makeRequest({
      path: '/api/search?type=tasks&priority=high&status=pending',
      headers: { 'Authorization': `Bearer ${user1Token}` }
    });
    assert('4. Filtered tasks search by priority and status succeeds -> 200',
      resTaskSearch.status === 200 && resTaskSearch.body.success === true
    );
    assert('4b. Exactly 1 high priority pending task returned',
      resTaskSearch.body.data.results.length === 1 &&
      resTaskSearch.body.data.results[0].title === 'Quantum Physics Assignment'
    );

    // Search meals
    const resMealSearch = await makeRequest({
      path: '/api/search?type=meals&q=Oatmeal',
      headers: { 'Authorization': `Bearer ${user1Token}` }
    });
    assert('5. Search meals by keyword succeeds -> 200',
      resMealSearch.status === 200 &&
      resMealSearch.body.data.results.length === 1 &&
      resMealSearch.body.data.results[0].meta.total_calories === '550.00'
    );

    // Search coding logs with platform filter
    const resCodingSearch = await makeRequest({
      path: '/api/search?type=coding&platform=LeetCode',
      headers: { 'Authorization': `Bearer ${user1Token}` }
    });
    assert('6. Search coding logs filtered by platform LeetCode returns matching record',
      resCodingSearch.status === 200 &&
      resCodingSearch.body.data.results.length === 1 &&
      resCodingSearch.body.data.results[0].meta.platform === 'LeetCode'
    );

    // Search activity history
    const resHistorySearch = await makeRequest({
      path: '/api/search?type=activity_history&q=Quantum',
      headers: { 'Authorization': `Bearer ${user1Token}` }
    });
    assert('7. Search activity history returns matching timeline entry',
      resHistorySearch.status === 200 &&
      resHistorySearch.body.data.results.length === 1 &&
      resHistorySearch.body.data.results[0].title === 'Completed Quantum Assignment'
    );

    // -------------------------------------------------------------------------
    // TEST 3: Multi-Domain Aggregate Search (type=all)
    // -------------------------------------------------------------------------
    const resAllSearch = await makeRequest({
      path: '/api/search?type=all&q=Physics',
      headers: { 'Authorization': `Bearer ${user1Token}` }
    });
    assert('8. Aggregate multi-domain search for "Physics" finds both task and goal',
      resAllSearch.status === 200 &&
      resAllSearch.body.data.results.some(r => r.type === 'tasks') &&
      resAllSearch.body.data.results.some(r => r.type === 'goals')
    );

    // -------------------------------------------------------------------------
    // TEST 4: Date Range Boundaries
    // -------------------------------------------------------------------------
    const resDateSearch = await makeRequest({
      path: '/api/search?type=tasks&startDate=2026-10-04&endDate=2026-10-06&allowEmpty=true',
      headers: { 'Authorization': `Bearer ${user1Token}` }
    });
    assert('9. Date range boundaries strictly filter tasks created within window',
      resDateSearch.status === 200 &&
      resDateSearch.body.data.results.length === 1 &&
      resDateSearch.body.data.results[0].title === 'Algorithm Lab Report'
    );

    // -------------------------------------------------------------------------
    // TEST 5: Pagination & Deterministic Sorting
    // -------------------------------------------------------------------------
    const resSortAsc = await makeRequest({
      path: '/api/search?type=tasks&sortBy=title&sortOrder=asc&allowEmpty=true',
      headers: { 'Authorization': `Bearer ${user1Token}` }
    });
    const resSortDesc = await makeRequest({
      path: '/api/search?type=tasks&sortBy=title&sortOrder=desc&allowEmpty=true',
      headers: { 'Authorization': `Bearer ${user1Token}` }
    });
    assert('10. Deterministic sorting by title ASC and DESC correctly orders results',
      resSortAsc.status === 200 && resSortDesc.status === 200 &&
      resSortAsc.body.data.results[0].title.startsWith('Algorithm') &&
      resSortDesc.body.data.results[0].title.startsWith('Quantum')
    );

    // -------------------------------------------------------------------------
    // TEST 6: Input Validation, Empty Queries & Length Limits
    // -------------------------------------------------------------------------
    const resEmptyNoFilters = await makeRequest({
      path: '/api/search',
      headers: { 'Authorization': `Bearer ${user1Token}` }
    });
    assert('11. Omitted search query without filters rejected with 400 Bad Request',
      resEmptyNoFilters.status === 400 && resEmptyNoFilters.body.success === false
    );

    const resExcessiveQuery = await makeRequest({
      path: `/api/search?q=${'x'.repeat(105)}`,
      headers: { 'Authorization': `Bearer ${user1Token}` }
    });
    assert('12. Excessively long search query (>100 chars) rejected with 400 Bad Request',
      resExcessiveQuery.status === 400 && resExcessiveQuery.body.message.includes('cannot exceed 100 characters')
    );

    const resInvalidSortCol = await makeRequest({
      path: '/api/search?type=tasks&sortBy=malicious_col&allowEmpty=true',
      headers: { 'Authorization': `Bearer ${user1Token}` }
    });
    assert('13. Unallowlisted sort column safely rejected with 400 Bad Request',
      resInvalidSortCol.status === 400 && resInvalidSortCol.body.message.includes('Invalid sortBy')
    );

    const resInvalidSortDir = await makeRequest({
      path: '/api/search?type=tasks&sortOrder=drop_table&allowEmpty=true',
      headers: { 'Authorization': `Bearer ${user1Token}` }
    });
    assert('14. Invalid sort order safely rejected with 400 Bad Request',
      resInvalidSortDir.status === 400 && resInvalidSortDir.body.message.includes('Invalid sortOrder')
    );

    // -------------------------------------------------------------------------
    // TEST 7: SQL Injection Safety
    // -------------------------------------------------------------------------
    const resSqli = await makeRequest({
      path: `/api/search?q=${encodeURIComponent("' OR '1'='1")}&type=tasks`,
      headers: { 'Authorization': `Bearer ${user1Token}` }
    });
    assert('15. SQL injection payload in query treated as literal string (no leak)',
      resSqli.status === 200 && resSqli.body.data.results.length === 0
    );

    // -------------------------------------------------------------------------
    // TEST 8: Cross-User Data Isolation
    // -------------------------------------------------------------------------
    const resIsolation = await makeRequest({
      path: '/api/search?q=Confidential&type=all',
      headers: { 'Authorization': `Bearer ${user1Token}` }
    });
    assert('16. User 1 cannot discover User 2 secret records under any filter',
      resIsolation.status === 200 && resIsolation.body.data.results.length === 0
    );

    // -------------------------------------------------------------------------
    // TEST 9: Saved Views CRUD Lifecycle
    // -------------------------------------------------------------------------
    // Create view
    const resCreateView = await makeRequest({
      path: '/api/search/saved-views',
      method: 'POST',
      headers: { 'Authorization': `Bearer ${user1Token}` },
      body: {
        name: 'Urgent Academic Tasks',
        description: 'High priority physics and lab tasks',
        searchQuery: 'Physics',
        entityType: 'tasks',
        filters: { priority: 'high', status: 'pending' },
        sortBy: 'due_date',
        sortOrder: 'asc',
        pageSize: 10
      }
    });
    assert('17. POST /api/search/saved-views creates saved view -> 201',
      resCreateView.status === 201 && resCreateView.body.success === true
    );
    const createdViewId = resCreateView.body.data.id;
    assert('17b. Created view has correct name and persisted filters',
      resCreateView.body.data.name === 'Urgent Academic Tasks' &&
      resCreateView.body.data.filters.priority === 'high' &&
      resCreateView.body.data.filters.status === 'pending'
    );

    // List views
    const resListViews = await makeRequest({
      path: '/api/search/saved-views',
      headers: { 'Authorization': `Bearer ${user1Token}` }
    });
    assert('18. GET /api/search/saved-views lists user views -> 200',
      resListViews.status === 200 &&
      Array.isArray(resListViews.body.data) &&
      resListViews.body.data.some(v => v.id === createdViewId)
    );

    // Get single view
    const resGetView = await makeRequest({
      path: `/api/search/saved-views/${createdViewId}`,
      headers: { 'Authorization': `Bearer ${user1Token}` }
    });
    assert('19. GET /api/search/saved-views/:id retrieves view -> 200',
      resGetView.status === 200 && resGetView.body.data.id === createdViewId
    );

    // Update / rename view
    const resUpdateView = await makeRequest({
      path: `/api/search/saved-views/${createdViewId}`,
      method: 'PUT',
      headers: { 'Authorization': `Bearer ${user1Token}` },
      body: {
        name: 'Urgent Quantum Tasks',
        description: 'Renamed description'
      }
    });
    assert('20. PUT /api/search/saved-views/:id updates and renames view -> 200',
      resUpdateView.status === 200 &&
      resUpdateView.body.data.name === 'Urgent Quantum Tasks' &&
      resUpdateView.body.data.description === 'Renamed description'
    );

    // Apply saved view
    const resApplyView = await makeRequest({
      path: `/api/search/saved-views/${createdViewId}/apply`,
      method: 'POST',
      headers: { 'Authorization': `Bearer ${user1Token}` }
    });
    assert('21. POST /api/search/saved-views/:id/apply executes search -> 200',
      resApplyView.status === 200 &&
      resApplyView.body.data.appliedView.id === createdViewId &&
      Array.isArray(resApplyView.body.data.results)
    );

    // -------------------------------------------------------------------------
    // TEST 10: Duplicate Name Rejection (409 Conflict)
    // -------------------------------------------------------------------------
    const resDupName = await makeRequest({
      path: '/api/search/saved-views',
      method: 'POST',
      headers: { 'Authorization': `Bearer ${user1Token}` },
      body: {
        name: 'Urgent Quantum Tasks', // Already exists
        entityType: 'tasks'
      }
    });
    assert('22. Duplicate saved view name rejected with 409 Conflict',
      resDupName.status === 409 && resDupName.body.message.includes('already exists')
    );

    // -------------------------------------------------------------------------
    // TEST 11: Cross-User Saved View Isolation
    // -------------------------------------------------------------------------
    const resUser2Get = await makeRequest({
      path: `/api/search/saved-views/${createdViewId}`,
      headers: { 'Authorization': `Bearer ${user2Token}` }
    });
    assert('23. User 2 cannot access User 1 saved view -> 404 Not Found', resUser2Get.status === 404);

    const resUser2Update = await makeRequest({
      path: `/api/search/saved-views/${createdViewId}`,
      method: 'PUT',
      headers: { 'Authorization': `Bearer ${user2Token}` },
      body: { name: 'Hacked Name' }
    });
    assert('24. User 2 cannot update User 1 saved view -> 404 Not Found', resUser2Update.status === 404);

    const resUser2Delete = await makeRequest({
      path: `/api/search/saved-views/${createdViewId}`,
      method: 'DELETE',
      headers: { 'Authorization': `Bearer ${user2Token}` }
    });
    assert('25. User 2 cannot delete User 1 saved view -> 404 Not Found', resUser2Delete.status === 404);

    // -------------------------------------------------------------------------
    // TEST 12: Delete Saved View
    // -------------------------------------------------------------------------
    const resDeleteView = await makeRequest({
      path: `/api/search/saved-views/${createdViewId}`,
      method: 'DELETE',
      headers: { 'Authorization': `Bearer ${user1Token}` }
    });
    assert('26. User 1 can delete their saved view -> 200 OK',
      resDeleteView.status === 200 && resDeleteView.body.success === true
    );

    const resGetAfterDelete = await makeRequest({
      path: `/api/search/saved-views/${createdViewId}`,
      headers: { 'Authorization': `Bearer ${user1Token}` }
    });
    assert('26b. View is truly removed from database -> 404 Not Found', resGetAfterDelete.status === 404);

    // -------------------------------------------------------------------------
    // TEST 13: Migration Tracking Compatibility
    // -------------------------------------------------------------------------
    const [migRows] = await pool.query(
      `SELECT migration_name FROM schema_migrations WHERE migration_name = '024_user_saved_views.sql'`
    );
    assert('27. Migration 024_user_saved_views.sql is recorded in schema_migrations',
      migRows.length === 1 && migRows[0].migration_name === '024_user_saved_views.sql'
    );

  } catch (err) {
    console.error('Unexpected test error in Module 24 suite:', err);
    failed++;
  } finally {
    try {
      await pool.query('DELETE FROM user_saved_views WHERE user_id IN (?, ?)', [user1Id, user2Id]);
      await pool.query('DELETE FROM tasks WHERE user_id IN (?, ?)', [user1Id, user2Id]);
      await pool.query('DELETE FROM coding_logs WHERE user_id IN (?, ?)', [user1Id, user2Id]);
      await pool.query('DELETE FROM meals WHERE user_id IN (?, ?)', [user1Id, user2Id]);
      await pool.query('DELETE FROM workouts WHERE user_id IN (?, ?)', [user1Id, user2Id]);
      await pool.query('DELETE FROM habits WHERE user_id IN (?, ?)', [user1Id, user2Id]);
      await pool.query('DELETE FROM goals WHERE user_id IN (?, ?)', [user1Id, user2Id]);
      await pool.query('DELETE FROM activity_timeline WHERE user_id IN (?, ?)', [user1Id, user2Id]);
      await pool.query('DELETE FROM users WHERE id IN (?, ?)', [user1Id, user2Id]);
    } catch {}

    if (server) server.close();
  }

  console.log('\n====================================================');
  console.log(` RESULTS: ${passed} PASSED | ${failed} FAILED (TOTAL ${passed + failed})`);
  console.log('====================================================\n');

  if (failed > 0) {
    process.exit(1);
  } else {
    console.log('All Module 24 test cases passed cleanly! Ã°Å¸Å½â€°\n');
    process.exit(0);
  }
}

runTests();
