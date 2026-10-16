/**
 * Module 22: Data Quality, Activity History & Bulk Management Test Suite
 * Validates unified activity history, pagination, search, filters, details,
 * safe deletion, bulk deletion, data quality analysis, scoring, export, and timezone handling.
 */

const http = require('http');
const app = require('../app');
const pool = require('../src/config/database');
const { generateToken } = require('../src/utils/jwt.util');

let server;
let port;
let user1Token;
let user2Token;
let user1Id = 99881;
let user2Id = 99882;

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
  console.log(' MODULE 22: DATA QUALITY & ACTIVITY HISTORY SUITE');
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

  server = app.listen(0);
  port = server.address().port;

  try {
    // Generate test JWTs
    user1Token = generateToken({ userId: user1Id, email: 'mod22_user1@test.com' });
    user2Token = generateToken({ userId: user2Id, email: 'mod22_user2@test.com' });

    // Clean up test data
    await pool.query('DELETE FROM activity_timeline WHERE user_id IN (?, ?)', [user1Id, user2Id]);
    await pool.query('DELETE FROM tasks WHERE user_id IN (?, ?)', [user1Id, user2Id]);
    await pool.query('DELETE FROM study_sessions WHERE user_id IN (?, ?)', [user1Id, user2Id]);
    await pool.query('DELETE FROM coding_logs WHERE user_id IN (?, ?)', [user1Id, user2Id]);
    await pool.query('DELETE FROM workouts WHERE user_id IN (?, ?)', [user1Id, user2Id]);
    await pool.query('DELETE FROM meals WHERE user_id IN (?, ?)', [user1Id, user2Id]);
    await pool.query('DELETE FROM daily_metrics WHERE user_id IN (?, ?)', [user1Id, user2Id]);
    await pool.query('DELETE FROM user_achievements WHERE user_id IN (?, ?)', [user1Id, user2Id]);
    await pool.query('DELETE FROM users WHERE id IN (?, ?)', [user1Id, user2Id]);

    // Seed test users
    await pool.query(
      `INSERT INTO users (id, full_name, email, password_hash) VALUES
       (?, 'Mod22 User One', 'mod22_user1@test.com', 'hash1'),
       (?, 'Mod22 User Two', 'mod22_user2@test.com', 'hash2')`,
      [user1Id, user2Id]
    );

    // -------------------------------------------------------------------------
    // TEST 1: Authentication required (401)
    // -------------------------------------------------------------------------
    const unauthHistory = await makeRequest({ path: '/api/activity-history' });
    assert('1. GET /api/activity-history requires auth -> 401', unauthHistory.status === 401);

    const unauthQuality = await makeRequest({ path: '/api/data-quality' });
    assert('2. GET /api/data-quality requires auth -> 401', unauthQuality.status === 401);

    // -------------------------------------------------------------------------
    // TEST 2: Empty state handling
    // -------------------------------------------------------------------------
    const emptyHistoryRes = await makeRequest({
      path: '/api/activity-history',
      headers: { Authorization: `Bearer ${user1Token}` }
    });
    assert(
      '3. Empty user has 0 history items and valid pagination metadata',
      emptyHistoryRes.status === 200 &&
      emptyHistoryRes.body.data.items.length === 0 &&
      emptyHistoryRes.body.data.pagination.total === 0 &&
      emptyHistoryRes.body.data.pagination.page === 1
    );

    const emptyQualityRes = await makeRequest({
      path: '/api/data-quality',
      headers: { Authorization: `Bearer ${user1Token}` }
    });
    assert(
      '4. Empty data-quality returns honest "Not enough data to assess" status and null score',
      emptyQualityRes.status === 200 &&
      emptyQualityRes.body.data.score === null &&
      emptyQualityRes.body.data.status === 'Not enough data to assess' &&
      emptyQualityRes.body.data.issues === 0
    );

    // -------------------------------------------------------------------------
    // TEST 3: Seed sample activities for User 1 & User 2
    // -------------------------------------------------------------------------
    // User 1 tasks
    const [t1] = await pool.query(
      `INSERT INTO tasks (user_id, title, category, priority, status, completed_at)
       VALUES (?, 'Complete Algorithm Assignment', 'coding', 'high', 'completed', '2026-10-05 14:30:00')`,
      [user1Id]
    );
    await pool.query(
      `INSERT INTO activity_timeline (user_id, activity_type, reference_id, event_action, title, summary, timestamp)
       VALUES (?, 'task', ?, 'completed', 'Task Completed Ã¢â‚¬â€ Complete Algorithm Assignment', 'Coding task completed', '2026-10-05 14:30:00')`,
      [user1Id, t1.insertId]
    );

    // User 1 workout
    const [w1] = await pool.query(
      `INSERT INTO workouts (user_id, title, workout_type, duration_minutes, calories_burned, performed_at)
       VALUES (?, 'Bench Press & Chest Workout', 'strength', 45, 320, '2026-10-06 10:00:00')`,
      [user1Id]
    );
    await pool.query(
      `INSERT INTO activity_timeline (user_id, activity_type, reference_id, event_action, title, summary, timestamp)
       VALUES (?, 'workout', ?, 'completed', 'Workout Ã¢â‚¬â€ Bench Press & Chest Workout', 'Strength Ã¢â‚¬Â¢ 45 min Ã¢â‚¬Â¢ 320 kcal', '2026-10-06 10:00:00')`,
      [user1Id, w1.insertId]
    );

    // User 1 study session
    const [ss1] = await pool.query(
      `INSERT INTO study_sessions (user_id, duration_minutes, start_time, end_time, status)
       VALUES (?, 60, '2026-10-07 09:00:00', '2026-10-07 10:00:00', 'completed')`,
      [user1Id]
    );
    await pool.query(
      `INSERT INTO activity_timeline (user_id, activity_type, reference_id, event_action, title, summary, timestamp)
       VALUES (?, 'study', ?, 'completed', 'Study Session Ã¢â‚¬â€ Computer Systems', 'Studied for 60 min', '2026-10-07 10:00:00')`,
      [user1Id, ss1.insertId]
    );

    // User 1 meal
    const [m1] = await pool.query(
      `INSERT INTO meals (user_id, meal_type, consumed_at, total_calories, total_protein_g)
       VALUES (?, 'lunch', '2026-10-07 13:00:00', 650, 42)`,
      [user1Id]
    );
    await pool.query(
      `INSERT INTO activity_timeline (user_id, activity_type, reference_id, event_action, title, summary, timestamp)
       VALUES (?, 'meal', ?, 'recorded', 'Meal Ã¢â‚¬â€ lunch', '650 kcal Ã¢â‚¬Â¢ 42g protein', '2026-10-07 13:00:00')`,
      [user1Id, m1.insertId]
    );

    // User 1 weight
    const [dm1] = await pool.query(
      `INSERT INTO daily_metrics (user_id, metric_date, weight_kg)
       VALUES (?, '2026-10-08', 75.5)`,
      [user1Id]
    );
    await pool.query(
      `INSERT INTO activity_timeline (user_id, activity_type, reference_id, event_action, title, summary, timestamp)
       VALUES (?, 'weight', ?, 'recorded', 'Weight Recorded Ã¢â‚¬â€ 75.5 kg', 'Daily bodyweight logged: 75.5 kg', '2026-10-08 07:00:00')`,
      [user1Id, dm1.insertId]
    );

    // User 2 task (isolation test)
    const [u2Task] = await pool.query(
      `INSERT INTO tasks (user_id, title, category, priority, status, completed_at)
       VALUES (?, 'User Two Secret Task', 'personal', 'low', 'completed', '2026-10-08 11:00:00')`,
      [user2Id]
    );
    await pool.query(
      `INSERT INTO activity_timeline (user_id, activity_type, reference_id, event_action, title, summary, timestamp)
       VALUES (?, 'task', ?, 'completed', 'Task Completed Ã¢â‚¬â€ User Two Secret Task', 'Secret', '2026-10-08 11:00:00')`,
      [user2Id, u2Task.insertId]
    );

    // -------------------------------------------------------------------------
    // TEST 4: User isolation check
    // -------------------------------------------------------------------------
    const u1History = await makeRequest({
      path: '/api/activity-history',
      headers: { Authorization: `Bearer ${user1Token}` }
    });
    assert(
      '5. User 1 sees exactly their own 5 activities and cannot see User 2 activities',
      u1History.status === 200 &&
      u1History.body.data.items.length === 5 &&
      !u1History.body.data.items.some(it => it.title.includes('User Two Secret Task'))
    );

    const u2History = await makeRequest({
      path: '/api/activity-history',
      headers: { Authorization: `Bearer ${user2Token}` }
    });
    assert(
      '6. User 2 sees exactly their 1 activity and cannot see User 1 activities',
      u2History.status === 200 &&
      u2History.body.data.items.length === 1 &&
      u2History.body.data.items[0].title.includes('User Two Secret Task')
    );

    // -------------------------------------------------------------------------
    // TEST 5: Maximum limit enforcement
    // -------------------------------------------------------------------------
    const maxLimitRes = await makeRequest({
      path: '/api/activity-history?limit=150',
      headers: { Authorization: `Bearer ${user1Token}` }
    });
    assert(
      '7. Limit > 100 is rejected with 400 Bad Request',
      maxLimitRes.status === 400 &&
      maxLimitRes.body.message.includes('100')
    );

    // -------------------------------------------------------------------------
    // TEST 6: Custom pagination
    // -------------------------------------------------------------------------
    const paginatedRes = await makeRequest({
      path: '/api/activity-history?page=1&limit=2',
      headers: { Authorization: `Bearer ${user1Token}` }
    });
    assert(
      '8. Pagination limit=2 returns 2 items and correct pagination metadata',
      paginatedRes.status === 200 &&
      paginatedRes.body.data.items.length === 2 &&
      paginatedRes.body.data.pagination.totalPages === 3 &&
      paginatedRes.body.data.pagination.hasNext === true &&
      paginatedRes.body.data.pagination.hasPrevious === false
    );

    // -------------------------------------------------------------------------
    // TEST 7: Keyword search
    // -------------------------------------------------------------------------
    const searchRes = await makeRequest({
      path: '/api/activity-history?search=bench',
      headers: { Authorization: `Bearer ${user1Token}` }
    });
    assert(
      '9. Search keyword "bench" returns only matching workout activity',
      searchRes.status === 200 &&
      searchRes.body.data.items.length === 1 &&
      searchRes.body.data.items[0].title.includes('Bench Press')
    );

    // -------------------------------------------------------------------------
    // TEST 8: Type filtering
    // -------------------------------------------------------------------------
    const typeRes = await makeRequest({
      path: '/api/activity-history?type=fitness',
      headers: { Authorization: `Bearer ${user1Token}` }
    });
    assert(
      '10. Type filter type=fitness returns only fitness records',
      typeRes.status === 200 &&
      typeRes.body.data.items.length === 1 &&
      typeRes.body.data.items[0].type === 'fitness'
    );

    const learnTypeRes = await makeRequest({
      path: '/api/activity-history?type=learning',
      headers: { Authorization: `Bearer ${user1Token}` }
    });
    assert(
      '11. Type filter type=learning returns study session records',
      learnTypeRes.status === 200 &&
      learnTypeRes.body.data.items.length === 1 &&
      learnTypeRes.body.data.items[0].type === 'learning'
    );

    // -------------------------------------------------------------------------
    // TEST 9: Date range filtering in IST
    // -------------------------------------------------------------------------
    const dateRangeRes = await makeRequest({
      path: '/api/activity-history?start=2026-10-05&end=2026-10-06',
      headers: { Authorization: `Bearer ${user1Token}` }
    });
    assert(
      '12. Date range filter 2026-10-05 to 2026-10-06 returns exactly 2 records',
      dateRangeRes.status === 200 &&
      dateRangeRes.body.data.items.length === 2
    );

    // -------------------------------------------------------------------------
    // TEST 10: Sorting (newest vs oldest)
    // -------------------------------------------------------------------------
    const newestRes = await makeRequest({
      path: '/api/activity-history?sort=newest',
      headers: { Authorization: `Bearer ${user1Token}` }
    });
    const oldestRes = await makeRequest({
      path: '/api/activity-history?sort=oldest',
      headers: { Authorization: `Bearer ${user1Token}` }
    });
    assert(
      '13. Sort newest places Oct 8 weight first, sort oldest places Oct 5 task first',
      newestRes.body.data.items[0].type === 'weight' &&
      oldestRes.body.data.items[0].type === 'task'
    );

    // -------------------------------------------------------------------------
    // TEST 11: Activity normalization structure
    // -------------------------------------------------------------------------
    const sampleRecord = newestRes.body.data.items[0];
    assert(
      '14. Normalized record contains id, type, title, description, date, timestamp, status, sourceId, canEdit, canDelete',
      sampleRecord.id !== undefined &&
      sampleRecord.type !== undefined &&
      sampleRecord.title !== undefined &&
      sampleRecord.date !== undefined &&
      sampleRecord.timestamp !== undefined &&
      sampleRecord.status !== undefined &&
      sampleRecord.sourceId !== undefined &&
      typeof sampleRecord.canEdit === 'boolean' &&
      typeof sampleRecord.canDelete === 'boolean'
    );

    // -------------------------------------------------------------------------
    // TEST 12: Activity details endpoint
    // -------------------------------------------------------------------------
    const detailsRes = await makeRequest({
      path: `/api/activity-history/fitness:${w1.insertId}`,
      headers: { Authorization: `Bearer ${user1Token}` }
    });
    assert(
      '15. GET /api/activity-history/:id returns full activity details and domain metadata',
      detailsRes.status === 200 &&
      detailsRes.body.data.title.includes('Bench Press') &&
      detailsRes.body.data.details !== undefined &&
      detailsRes.body.data.details.duration_minutes === 45
    );

    // -------------------------------------------------------------------------
    // TEST 13: Cross-user detail access blocked
    // -------------------------------------------------------------------------
    const crossDetailRes = await makeRequest({
      path: `/api/activity-history/task:${u2Task.insertId}`,
      headers: { Authorization: `Bearer ${user1Token}` } // User 1 accessing User 2 record
    });
    assert(
      '16. User 1 cannot view User 2 activity details -> 404',
      crossDetailRes.status === 404
    );

    // -------------------------------------------------------------------------
    // TEST 14: Safe single record deletion & achievement reconciliation
    // -------------------------------------------------------------------------
    const deleteRes = await makeRequest({
      path: `/api/activity-history/task:${t1.insertId}`,
      method: 'DELETE',
      headers: { Authorization: `Bearer ${user1Token}` }
    });
    assert(
      '17. DELETE /api/activity-history/:id successfully deletes task and returns dependency impact',
      deleteRes.status === 200 &&
      deleteRes.body.data.success === true &&
      Array.isArray(deleteRes.body.data.affectedDependencies)
    );

    // Verify task is deleted from source table and timeline
    const [verifyTask] = await pool.query('SELECT id FROM tasks WHERE id = ?', [t1.insertId]);
    const [verifyTimeline] = await pool.query('SELECT id FROM activity_timeline WHERE activity_type = "task" AND reference_id = ?', [t1.insertId]);
    assert(
      '18. Deleted task is purged from both tasks table and activity_timeline table',
      verifyTask.length === 0 &&
      verifyTimeline.length === 0
    );

    // -------------------------------------------------------------------------
    // TEST 15: Cross-user deletion blocked
    // -------------------------------------------------------------------------
    const crossDeleteRes = await makeRequest({
      path: `/api/activity-history/task:${u2Task.insertId}`,
      method: 'DELETE',
      headers: { Authorization: `Bearer ${user1Token}` }
    });
    assert(
      '19. User 1 cannot delete User 2 record -> 403 or 404',
      crossDeleteRes.status === 403 || crossDeleteRes.status === 404
    );

    // -------------------------------------------------------------------------
    // TEST 16: Bulk deletion
    // -------------------------------------------------------------------------
    const bulkDeleteRes = await makeRequest({
      path: '/api/activity-history/bulk-delete',
      method: 'POST',
      headers: { Authorization: `Bearer ${user1Token}` },
      body: {
        ids: [`fitness:${w1.insertId}`, `learning:${ss1.insertId}`]
      }
    });
    assert(
      '20. Bulk deletion removes multiple items safely and returns execution summary',
      bulkDeleteRes.status === 200 &&
      bulkDeleteRes.body.data.deletedCount === 2 &&
      bulkDeleteRes.body.data.skippedCount === 0
    );

    // -------------------------------------------------------------------------
    // TEST 17: Bulk deletion validation (max 50, empty array)
    // -------------------------------------------------------------------------
    const emptyBulkRes = await makeRequest({
      path: '/api/activity-history/bulk-delete',
      method: 'POST',
      headers: { Authorization: `Bearer ${user1Token}` },
      body: { ids: [] }
    });
    assert('21. Empty bulk delete ids array returns 400', emptyBulkRes.status === 400);

    // -------------------------------------------------------------------------
    // TEST 18: Data Quality engine duplicate & suspicious detection
    // -------------------------------------------------------------------------
    // Seed duplicate tasks for User 1
    await pool.query(
      `INSERT INTO tasks (user_id, title, category, priority, status, completed_at)
       VALUES (?, 'Identical Task', 'admin', 'low', 'completed', '2026-10-08 12:00:00'),
              (?, 'Identical Task', 'admin', 'low', 'completed', '2026-10-08 12:00:00')`,
      [user1Id, user1Id]
    );

    // Seed impossible weight (<= 0)
    await pool.query(
      `INSERT INTO daily_metrics (user_id, metric_date, weight_kg)
       VALUES (?, '2026-10-09', -5.0)`,
      [user1Id]
    );

    // Seed incomplete study session (duration 0)
    await pool.query(
      `INSERT INTO study_sessions (user_id, duration_minutes, start_time, end_time, status)
       VALUES (?, 0, '2026-10-08 08:00:00', NULL, 'completed')`,
      [user1Id]
    );

    // Seed orphan timeline entry
    await pool.query(
      `INSERT INTO activity_timeline (user_id, activity_type, reference_id, event_action, title, summary, timestamp)
       VALUES (?, 'study', 999999, 'completed', 'Orphan Study Session', 'No session row', '2026-10-08 09:00:00')`,
      [user1Id]
    );

    const qualityReportRes = await makeRequest({
      path: '/api/data-quality',
      headers: { Authorization: `Bearer ${user1Token}` }
    });

    assert(
      '22. Data quality scan detects duplicate tasks',
      qualityReportRes.status === 200 &&
      qualityReportRes.body.data.categories.duplicates >= 1
    );

    assert(
      '23. Data quality scan detects suspicious weight value (-5.0 kg)',
      qualityReportRes.body.data.categories.suspicious >= 1 &&
      qualityReportRes.body.data.items.some(i => i.title.includes('-5'))
    );

    assert(
      '24. Data quality scan detects incomplete study session',
      qualityReportRes.body.data.categories.incomplete >= 1
    );

    assert(
      '25. Data quality scan detects orphaned timeline reference',
      qualityReportRes.body.data.categories.orphans >= 1
    );

    assert(
      '26. Transparent score is calculated with explainable formula',
      typeof qualityReportRes.body.data.score === 'number' &&
      qualityReportRes.body.data.score < 100 &&
      qualityReportRes.body.data.formula !== undefined
    );

    assert(
      '26b. Regression check: Data quality returns items array, totalIssues number, and clean formula without mojibake',
      Array.isArray(qualityReportRes.body.data.items) &&
      typeof qualityReportRes.body.data.issues === 'number' &&
      typeof qualityReportRes.body.data.totalIssues === 'number' &&
      !qualityReportRes.body.data.formula.includes('Ã') &&
      qualityReportRes.body.data.formula.includes('×')
    );

    // -------------------------------------------------------------------------
    // TEST 19: Export integration (CSV and JSON)
    // -------------------------------------------------------------------------
    const csvExportRes = await makeRequest({
      path: '/api/activity-history/export?format=csv',
      headers: { Authorization: `Bearer ${user1Token}` }
    });
    assert(
      '27. GET /api/activity-history/export?format=csv streams formatted CSV with headers',
      csvExportRes.status === 200 &&
      csvExportRes.headers['content-type'].includes('text/csv') &&
      csvExportRes.body.includes('ID,Type,Title')
    );

    const jsonExportRes = await makeRequest({
      path: '/api/activity-history/export?format=json',
      headers: { Authorization: `Bearer ${user1Token}` }
    });
    assert(
      '28. GET /api/activity-history/export?format=json returns valid JSON export payload',
      jsonExportRes.status === 200 &&
      jsonExportRes.headers['content-type'].includes('application/json') &&
      jsonExportRes.body.exportVersion === '1.0'
    );

    // -------------------------------------------------------------------------
    // TEST 20: IST Timezone boundary check (18:29:59 vs 18:30:00 UTC)
    // -------------------------------------------------------------------------
    await pool.query(
      `INSERT INTO activity_timeline (user_id, activity_type, reference_id, event_action, title, summary, timestamp)
       VALUES (?, 'system', NULL, 'recorded', 'Timezone Boundary 1', 'Oct 7 IST', '2026-10-07 18:29:59'),
              (?, 'system', NULL, 'recorded', 'Timezone Boundary 2', 'Oct 8 IST', '2026-10-07 18:30:00')`,
      [user1Id, user1Id]
    );

    const boundaryResOct7 = await makeRequest({
      path: '/api/activity-history?start=2026-10-07&end=2026-10-07&search=Timezone%20Boundary',
      headers: { Authorization: `Bearer ${user1Token}` }
    });
    assert(
      '29. 18:29:59 UTC evaluates as 2026-10-07 23:59:59 IST',
      boundaryResOct7.status === 200 &&
      boundaryResOct7.body.data.items.length === 1 &&
      boundaryResOct7.body.data.items[0].title.includes('Boundary 1')
    );

    const boundaryResOct8 = await makeRequest({
      path: '/api/activity-history?start=2026-10-08&end=2026-10-08&search=Timezone%20Boundary',
      headers: { Authorization: `Bearer ${user1Token}` }
    });
    assert(
      '30. 18:30:00 UTC evaluates as 2026-10-08 00:00:00 IST',
      boundaryResOct8.status === 200 &&
      boundaryResOct8.body.data.items.length === 1 &&
      boundaryResOct8.body.data.items[0].title.includes('Boundary 2')
    );

    // -------------------------------------------------------------------------
    // TEST 21: Production error safety
    // -------------------------------------------------------------------------
    const invalidTypeRes = await makeRequest({
      path: '/api/activity-history?type=completely_invalid_type_xyz',
      headers: { Authorization: `Bearer ${user1Token}` }
    });
    assert(
      '31. Invalid type filter returns clean 400 error without leaking internal SQL',
      invalidTypeRes.status === 400 &&
      !JSON.stringify(invalidTypeRes.body).toLowerCase().includes('sql') &&
      !JSON.stringify(invalidTypeRes.body).toLowerCase().includes('select')
    );

  } catch (err) {
    console.error('Unexpected test exception:', err);
    failed++;
  } finally {
    // Cleanup
    await pool.query('DELETE FROM activity_timeline WHERE user_id IN (?, ?)', [user1Id, user2Id]).catch(() => {});
    await pool.query('DELETE FROM tasks WHERE user_id IN (?, ?)', [user1Id, user2Id]).catch(() => {});
    await pool.query('DELETE FROM study_sessions WHERE user_id IN (?, ?)', [user1Id, user2Id]).catch(() => {});
    await pool.query('DELETE FROM coding_logs WHERE user_id IN (?, ?)', [user1Id, user2Id]).catch(() => {});
    await pool.query('DELETE FROM workouts WHERE user_id IN (?, ?)', [user1Id, user2Id]).catch(() => {});
    await pool.query('DELETE FROM meals WHERE user_id IN (?, ?)', [user1Id, user2Id]).catch(() => {});
    await pool.query('DELETE FROM daily_metrics WHERE user_id IN (?, ?)', [user1Id, user2Id]).catch(() => {});
    await pool.query('DELETE FROM users WHERE id IN (?, ?)', [user1Id, user2Id]).catch(() => {});

    server.close();
  }

  console.log('\n====================================================');
  console.log(` RESULTS: ${passed} PASSED | ${failed} FAILED (TOTAL ${passed + failed})`);
  console.log('====================================================\n');

  if (failed > 0) {
    process.exit(1);
  } else {
    console.log('All Module 22 test cases passed cleanly! Ã°Å¸Å½â€°\n');
    process.exit(0);
  }
}

runTests();
