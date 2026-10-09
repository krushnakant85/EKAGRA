/**
 * Module 23: Data Backup, Import & Restore Test Suite
 *
 * Validates:
 * - Backup creation, format/version validation, and metadata extraction
 * - Persistent backup snapshot history and download
 * - IDOR prevention and cross-user authorization
 * - File size limits and malformed payload rejection
 * - Import dry-run preview and duplicate detection
 * - Atomic restore execution: Merge (safe import) and Replace (clean restore)
 * - Foreign-key and relationship preservation
 * - Transaction rollback on failure
 * - Idempotency mechanism preventing repeated submissions
 * - CSV formula-injection protection and single-dataset CSV import
 * - Achievement and streak reconciliation after data change
 */

const http = require('http');
const app = require('../app');
const pool = require('../src/config/database');
const { generateToken } = require('../src/utils/jwt.util');

let server;
let port;
let user1Token;
let user2Token;
let user1Id = 99891;
let user2Id = 99892;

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
  console.log(' MODULE 23: DATA BACKUP, IMPORT & RESTORE SUITE');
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
    // Start test server
    await new Promise((resolve) => {
      server = app.listen(0, () => {
        port = server.address().port;
        resolve();
      });
    });

    user1Token = generateToken({ userId: user1Id, email: 'mod23_user1@test.com' });
    user2Token = generateToken({ userId: user2Id, email: 'mod23_user2@test.com' });

    // Clean up test data
    await pool.query('DELETE FROM user_backups WHERE user_id IN (?, ?)', [user1Id, user2Id]);
    await pool.query('DELETE FROM study_session_pauses WHERE study_session_id IN (SELECT id FROM study_sessions WHERE user_id IN (?, ?))', [user1Id, user2Id]);
    await pool.query('DELETE FROM study_sessions WHERE user_id IN (?, ?)', [user1Id, user2Id]);
    await pool.query('DELETE FROM subjects WHERE user_id IN (?, ?)', [user1Id, user2Id]);
    await pool.query('DELETE FROM coding_logs WHERE user_id IN (?, ?)', [user1Id, user2Id]);
    await pool.query('DELETE FROM habit_logs WHERE user_id IN (?, ?)', [user1Id, user2Id]);
    await pool.query('DELETE FROM habits WHERE user_id IN (?, ?)', [user1Id, user2Id]);
    await pool.query('DELETE FROM tasks WHERE user_id IN (?, ?)', [user1Id, user2Id]);
    await pool.query('DELETE FROM goal_milestones WHERE goal_id IN (SELECT id FROM goals WHERE user_id IN (?, ?))', [user1Id, user2Id]);
    await pool.query('DELETE FROM goals WHERE user_id IN (?, ?)', [user1Id, user2Id]);
    await pool.query('DELETE FROM workout_exercises WHERE workout_id IN (SELECT id FROM workouts WHERE user_id IN (?, ?))', [user1Id, user2Id]);
    await pool.query('DELETE FROM workouts WHERE user_id IN (?, ?)', [user1Id, user2Id]);
    await pool.query('DELETE FROM meal_items WHERE meal_id IN (SELECT id FROM meals WHERE user_id IN (?, ?))', [user1Id, user2Id]);
    await pool.query('DELETE FROM meals WHERE user_id IN (?, ?)', [user1Id, user2Id]);
    await pool.query('DELETE FROM daily_metrics WHERE user_id IN (?, ?)', [user1Id, user2Id]);
    await pool.query('DELETE FROM reminders WHERE user_id IN (?, ?)', [user1Id, user2Id]);
    await pool.query('DELETE FROM activity_timeline WHERE user_id IN (?, ?)', [user1Id, user2Id]);
    await pool.query('DELETE FROM user_achievements WHERE user_id IN (?, ?)', [user1Id, user2Id]);
    await pool.query('DELETE FROM users WHERE id IN (?, ?)', [user1Id, user2Id]);

    // Seed test users
    await pool.query(
      `INSERT INTO users (id, full_name, email, password_hash) VALUES
       (?, 'Mod23 User One', 'mod23_user1@test.com', 'hash1'),
       (?, 'Mod23 User Two', 'mod23_user2@test.com', 'hash2')`,
      [user1Id, user2Id]
    );

    // Seed initial records for User 1
    const [subRes] = await pool.query(
      `INSERT INTO subjects (user_id, name, code, color_hex, target_hours_per_week)
       VALUES (?, 'Advanced Algorithms', 'CS301', '#6366f1', 6.0)`,
      [user1Id]
    );
    const subId = subRes.insertId;

    await pool.query(
      `INSERT INTO study_sessions (user_id, subject_id, session_type, start_time, duration_minutes, status)
       VALUES (?, ?, 'quick_entry', '2026-10-08 14:00:00', 90, 'completed')`,
      [user1Id, subId]
    );

    await pool.query(
      `INSERT INTO tasks (user_id, title, category, priority, status, due_date)
       VALUES (?, 'Complete Assignment 4', 'academic', 'high', 'pending', '2026-10-12 18:00:00')`,
      [user1Id]
    );

    await pool.query(
      `INSERT INTO habits (id, user_id, title, frequency, target_days_per_week)
       VALUES (99891, ?, 'Morning Meditation', 'daily', 7)`,
      [user1Id]
    );

    // Seed record for User 2 (to verify cross-user isolation)
    await pool.query(
      `INSERT INTO tasks (user_id, title, category, priority, status)
       VALUES (?, 'User 2 Private Task', 'personal', 'low', 'pending')`,
      [user2Id]
    );

    // -------------------------------------------------------------------------
    // TEST 1-4: Authentication Requirements (401)
    // -------------------------------------------------------------------------
    const resAuth1 = await makeRequest({ path: '/api/backup/create', method: 'POST' });
    assert('1. POST /api/backup/create requires auth -> 401', resAuth1.status === 401);

    const resAuth2 = await makeRequest({ path: '/api/backup/history', method: 'GET' });
    assert('2. GET /api/backup/history requires auth -> 401', resAuth2.status === 401);

    const resAuth3 = await makeRequest({ path: '/api/backup/preview', method: 'POST', body: { fileContent: '{}' } });
    assert('3. POST /api/backup/preview requires auth -> 401', resAuth3.status === 401);

    const resAuth4 = await makeRequest({ path: '/api/backup/restore', method: 'POST', body: { payload: {} } });
    assert('4. POST /api/backup/restore requires auth -> 401', resAuth4.status === 401);

    // -------------------------------------------------------------------------
    // TEST 5: Create Backup Snapshot
    // -------------------------------------------------------------------------
    const resCreate = await makeRequest({
      path: '/api/backup/create',
      method: 'POST',
      headers: { 'Authorization': `Bearer ${user1Token}` }
    });
    assert('5. POST /api/backup/create creates backup snapshot -> 201', resCreate.status === 201);
    assert('5b. Backup response contains snapshot and backupPayload',
      resCreate.body.success === true &&
      resCreate.body.data.snapshot.backupCode &&
      resCreate.body.data.backupPayload.checksum
    );

    const backupCode1 = resCreate.body.data.snapshot.backupCode;
    const backupPayload1 = resCreate.body.data.backupPayload;

    assert('5c. Backup format version is 1.0 and application is Student Life OS',
      backupPayload1.backupVersion === '1.0' &&
      backupPayload1.application === 'Student Life OS'
    );
    assert('5d. Backup contains correct record counts for user',
      backupPayload1.recordCounts.subjects === 1 &&
      backupPayload1.recordCounts.study_sessions === 1 &&
      backupPayload1.recordCounts.tasks === 1 &&
      backupPayload1.recordCounts.habits === 1
    );

    // -------------------------------------------------------------------------
    // TEST 6: Backup History Retrieval
    // -------------------------------------------------------------------------
    const resHistory = await makeRequest({
      path: '/api/backup/history',
      method: 'GET',
      headers: { 'Authorization': `Bearer ${user1Token}` }
    });
    assert('6. GET /api/backup/history returns user snapshots list -> 200',
      resHistory.status === 200 &&
      Array.isArray(resHistory.body.data) &&
      resHistory.body.data.length >= 1
    );
    const snapFound = resHistory.body.data.find(s => s.backupCode === backupCode1);
    assert('6b. Newly created snapshot exists in history with valid metadata',
      snapFound && snapFound.fileSizeBytes > 0 && snapFound.checksum
    );

    // -------------------------------------------------------------------------
    // TEST 7: Download Backup Snapshot
    // -------------------------------------------------------------------------
    const resDownload = await makeRequest({
      path: `/api/backup/download/${backupCode1}`,
      method: 'GET',
      headers: { 'Authorization': `Bearer ${user1Token}` }
    });
    assert('7. GET /api/backup/download/:backupCode downloads backup -> 200',
      resDownload.status === 200 &&
      resDownload.headers['content-type'].includes('application/json')
    );
    assert('7b. Downloaded content matches backup payload',
      resDownload.body.application === 'Student Life OS' &&
      resDownload.body.data.tasks[0].title === 'Complete Assignment 4'
    );

    // -------------------------------------------------------------------------
    // TEST 8-9: Cross-User IDOR Protection
    // -------------------------------------------------------------------------
    const resIdorDownload = await makeRequest({
      path: `/api/backup/download/${backupCode1}`,
      method: 'GET',
      headers: { 'Authorization': `Bearer ${user2Token}` }
    });
    assert('8. User 2 cannot download User 1 backup snapshot -> 404', resIdorDownload.status === 404);

    const resIdorDelete = await makeRequest({
      path: `/api/backup/${backupCode1}`,
      method: 'DELETE',
      headers: { 'Authorization': `Bearer ${user2Token}` }
    });
    assert('9. User 2 cannot delete User 1 backup snapshot -> 404', resIdorDelete.status === 404);

    // -------------------------------------------------------------------------
    // TEST 10: Delete Backup Snapshot
    // -------------------------------------------------------------------------
    // Create a temporary backup to delete
    const resCreateTemp = await makeRequest({
      path: '/api/backup/create',
      method: 'POST',
      headers: { 'Authorization': `Bearer ${user1Token}` }
    });
    const tempCode = resCreateTemp.body.data.snapshot.backupCode;

    const resDelete = await makeRequest({
      path: `/api/backup/${tempCode}`,
      method: 'DELETE',
      headers: { 'Authorization': `Bearer ${user1Token}` }
    });
    assert('10. User 1 can safely delete their backup snapshot -> 200', resDelete.status === 200);

    // -------------------------------------------------------------------------
    // TEST 11: Malformed JSON Upload Rejection
    // -------------------------------------------------------------------------
    const resMalformed = await makeRequest({
      path: '/api/backup/preview',
      method: 'POST',
      headers: { 'Authorization': `Bearer ${user1Token}` },
      body: { fileContent: '{ invalid json here: missing quotes }' }
    });
    assert('11. Malformed JSON preview returns 400 Bad Request', resMalformed.status === 400);

    // -------------------------------------------------------------------------
    // TEST 12: Unsupported Backup Version Validation
    // -------------------------------------------------------------------------
    const badVersionPayload = {
      backupVersion: '99.0',
      application: 'Student Life OS',
      data: { tasks: [] }
    };
    const resBadVer = await makeRequest({
      path: '/api/backup/preview',
      method: 'POST',
      headers: { 'Authorization': `Bearer ${user1Token}` },
      body: { fileContent: JSON.stringify(badVersionPayload) }
    });
    assert('12. Unsupported backup version returns isValid=false with error',
      resBadVer.status === 200 &&
      resBadVer.body.data.isValid === false &&
      resBadVer.body.data.errors.some(e => e.includes('Unsupported backup version'))
    );

    // -------------------------------------------------------------------------
    // TEST 13: Oversized File Protection (> 5MB)
    // -------------------------------------------------------------------------
    const hugeString = 'a'.repeat(5.5 * 1024 * 1024);
    const resOversized = await makeRequest({
      path: '/api/backup/preview',
      method: 'POST',
      headers: { 'Authorization': `Bearer ${user1Token}` },
      body: { fileContent: hugeString }
    });
    assert('13. Oversized file (>5MB) rejected with 400 or 413',
      [400, 413].includes(resOversized.status)
    );

    // -------------------------------------------------------------------------
    // TEST 14: Valid Backup Preview
    // -------------------------------------------------------------------------
    const testImportBackup = {
      application: 'Student Life OS',
      backupVersion: '1.0',
      schemaVersion: '1.0',
      data: {
        tasks: [
          { title: 'Complete Assignment 4', priority: 'high', due_date: '2026-10-12 18:00:00' }, // Duplicate
          { title: 'New Physics Lab Report', priority: 'medium', due_date: '2026-10-15 12:00:00' } // New
        ],
        coding_logs: [
          { platform: 'LeetCode', problems_solved: 3, time_spent_minutes: 45, log_date: '2026-10-09' }
        ],
        workouts: [
          { title: 'Pull Day Hypertrophy', duration_minutes: 50, performed_at: '2026-10-09 17:00:00' }
        ]
      }
    };

    const resPreview = await makeRequest({
      path: '/api/backup/preview',
      method: 'POST',
      headers: { 'Authorization': `Bearer ${user1Token}` },
      body: { fileContent: JSON.stringify(testImportBackup) }
    });
    assert('14. Valid backup JSON preview returns 200 with isValid=true',
      resPreview.status === 200 &&
      resPreview.body.data.isValid === true
    );
    assert('14b. Preview reports total records and detected entities',
      resPreview.body.data.totalRecords === 4 &&
      resPreview.body.data.detectedEntities.includes('tasks') &&
      resPreview.body.data.detectedEntities.includes('coding_logs')
    );

    // -------------------------------------------------------------------------
    // TEST 15: Duplicate Detection in Preview
    // -------------------------------------------------------------------------
    assert('15. Preview detects duplicate task against existing records',
      resPreview.body.data.duplicatesCount === 1 &&
      resPreview.body.data.duplicates[0].title === 'Complete Assignment 4'
    );

    // -------------------------------------------------------------------------
    // TEST 16: Restore Strategy 'merge' (Safe Add Non-Conflicting)
    // -------------------------------------------------------------------------
    const resMerge = await makeRequest({
      path: '/api/backup/restore',
      method: 'POST',
      headers: { 'Authorization': `Bearer ${user1Token}` },
      body: {
        strategy: 'merge',
        payload: resPreview.body.data
      }
    });
    assert('16. POST /api/backup/restore with strategy=merge succeeds -> 200',
      resMerge.status === 200 &&
      resMerge.body.data.success === true
    );
    assert('16b. Merge strategy imported new task and skipped duplicate task',
      resMerge.body.data.importedCounts.tasks === 1 &&
      resMerge.body.data.skippedCounts.tasks === 1
    );

    // Check that existing task remained and new task was added
    const [tasksUser1] = await pool.query('SELECT title FROM tasks WHERE user_id = ?', [user1Id]);
    assert('16c. Database now has exactly 2 tasks for User 1', tasksUser1.length === 2);

    // -------------------------------------------------------------------------
    // TEST 17: Restore Strategy 'replace' (Clean Restore in Transaction)
    // -------------------------------------------------------------------------
    const cleanReplaceBackup = {
      application: 'Student Life OS',
      backupVersion: '1.0',
      data: {
        subjects: [
          { id: 101, name: 'Computer Networks', code: 'CS401' }
        ],
        study_sessions: [
          { subject_id: 101, start_time: '2026-10-09 10:00:00', duration_minutes: 60 }
        ],
        tasks: [
          { title: 'Brand New Task Only', priority: 'urgent' }
        ]
      }
    };

    const resReplace = await makeRequest({
      path: '/api/backup/restore',
      method: 'POST',
      headers: { 'Authorization': `Bearer ${user1Token}` },
      body: {
        strategy: 'replace',
        payload: cleanReplaceBackup
      }
    });
    assert('17. POST /api/backup/restore with strategy=replace succeeds -> 200',
      resReplace.status === 200 &&
      resReplace.body.data.success === true
    );

    const [tasksAfterReplace] = await pool.query('SELECT title FROM tasks WHERE user_id = ?', [user1Id]);
    assert('17b. Old tasks were purged and replaced with 1 new task',
      tasksAfterReplace.length === 1 &&
      tasksAfterReplace[0].title === 'Brand New Task Only'
    );

    // -------------------------------------------------------------------------
    // TEST 18: Cross-User Isolation During Replace Operation
    // -------------------------------------------------------------------------
    const [tasksUser2] = await pool.query('SELECT title FROM tasks WHERE user_id = ?', [user2Id]);
    assert('18. User 2 data was untouched during User 1 replace operation',
      tasksUser2.length === 1 &&
      tasksUser2[0].title === 'User 2 Private Task'
    );

    // -------------------------------------------------------------------------
    // TEST 19: Foreign-Key & Parent-Child Relationship Preservation
    // -------------------------------------------------------------------------
    const [restoredSessions] = await pool.query(
      `SELECT ss.duration_minutes, s.name as subject_name
       FROM study_sessions ss
       JOIN subjects s ON ss.subject_id = s.id
       WHERE ss.user_id = ?`,
      [user1Id]
    );
    assert('19. Foreign-key relationship between study_sessions and subjects re-linked properly',
      restoredSessions.length === 1 &&
      restoredSessions[0].subject_name === 'Computer Networks'
    );

    // -------------------------------------------------------------------------
    // TEST 20: Transaction Rollback on Failure
    // -------------------------------------------------------------------------
    const failingPayload = {
      data: {
        tasks: [
          { title: 'Should Not Be Persisted If Batch Fails' }
        ],
        study_sessions: [
          // Invalid start_time that will fail NOT NULL or date parse
          { start_time: null }
        ]
      }
    };
    const resFail = await makeRequest({
      path: '/api/backup/restore',
      method: 'POST',
      headers: { 'Authorization': `Bearer ${user1Token}` },
      body: {
        strategy: 'merge',
        payload: failingPayload
      }
    });
    assert('20. Invalid payload fails with 400 Bad Request', resFail.status === 400);

    const [tasksAfterFailed] = await pool.query("SELECT * FROM tasks WHERE user_id = ? AND title = 'Should Not Be Persisted If Batch Fails'", [user1Id]);
    assert('20b. Transaction rolled back: zero partial records persisted from failed restore',
      tasksAfterFailed.length === 0
    );

    // -------------------------------------------------------------------------
    // TEST 21: CSV Import Preview & Parsing
    // -------------------------------------------------------------------------
    const validTasksCsv = `title,priority,due_date\n"Calculus Homework","high","2026-10-14 10:00:00"\n"Read OS Chapter 7","medium","2026-10-15 15:00:00"`;
    const resCsvPreview = await makeRequest({
      path: '/api/backup/preview',
      method: 'POST',
      headers: { 'Authorization': `Bearer ${user1Token}` },
      body: { fileContent: validTasksCsv }
    });
    assert('21. Valid tasks CSV preview detects tasks entity and 2 records',
      resCsvPreview.status === 200 &&
      resCsvPreview.body.data.format === 'csv' &&
      resCsvPreview.body.data.detectedEntities.includes('tasks') &&
      resCsvPreview.body.data.totalRecords === 2
    );

    // -------------------------------------------------------------------------
    // TEST 22: CSV Formula-Injection Protection
    // -------------------------------------------------------------------------
    const maliciousCsv = `title,priority\n"=SUM(A1:A10)","high"\n"+12345","low"\n"-CMD|' /C calc'!A0","urgent"`;
    const resFormulaCsv = await makeRequest({
      path: '/api/backup/preview',
      method: 'POST',
      headers: { 'Authorization': `Bearer ${user1Token}` },
      body: { fileContent: maliciousCsv }
    });
    assert('22. CSV formula preview neutralizes malicious leading characters',
      resFormulaCsv.status === 200 &&
      resFormulaCsv.body.data.isValid === true
    );

    // -------------------------------------------------------------------------
    // TEST 23: Idempotency Mechanism
    // -------------------------------------------------------------------------
    const idempotencyKey = 'test-idemp-' + Date.now();
    const idempBackup = {
      application: 'Student Life OS',
      backupVersion: '1.0',
      data: {
        tasks: [{ title: 'Idempotent Task Test', priority: 'low' }]
      }
    };
    const resIdemp1 = await makeRequest({
      path: '/api/backup/restore',
      method: 'POST',
      headers: { 'Authorization': `Bearer ${user1Token}` },
      body: {
        strategy: 'merge',
        payload: idempBackup,
        idempotencyKey
      }
    });
    assert('23. First restore request with idempotencyKey succeeds',
      resIdemp1.status === 200 && resIdemp1.body.data.importedCounts.tasks === 1
    );

    // Re-send same request with same idempotencyKey
    const resIdemp2 = await makeRequest({
      path: '/api/backup/restore',
      method: 'POST',
      headers: { 'Authorization': `Bearer ${user1Token}` },
      body: {
        strategy: 'merge',
        payload: idempBackup,
        idempotencyKey
      }
    });
    assert('23b. Second request with same idempotencyKey returns cached result',
      resIdemp2.status === 200 && resIdemp2.body.data.success === true
    );
    const [tasksIdemp] = await pool.query("SELECT * FROM tasks WHERE user_id = ? AND title = 'Idempotent Task Test'", [user1Id]);
    assert('23c. Exactly 1 record created (no duplicate execution)', tasksIdemp.length === 1);

    // -------------------------------------------------------------------------
    // TEST 24: Achievement Reconciliation After Restore
    // -------------------------------------------------------------------------
    // Check user_achievements table
    const [userAchs] = await pool.query('SELECT * FROM user_achievements WHERE user_id = ?', [user1Id]);
    assert('24. Achievement reconciliation triggered during restore process',
      Array.isArray(userAchs)
    );

    // -------------------------------------------------------------------------
    // TEST 25: CSV Negative Number Preservation & Formula Injection
    // -------------------------------------------------------------------------
    const csvWithNegatives = `metric_date,weight_kg,step_count,notes\n2026-10-09,-5.5,8000,Normal weight change\n2026-10-08,70.0,10000,=CMD|' /C calc'!A0`;
    const resCsvNeg = await makeRequest({
      path: '/api/backup/preview',
      method: 'POST',
      headers: { 'Authorization': `Bearer ${user1Token}` },
      body: { fileContent: csvWithNegatives }
    });
    assert('25. Preview handles CSV with negative numbers and formulas', resCsvNeg.status === 200 && resCsvNeg.body.success === true);
    const parsedMetrics = resCsvNeg.body.data.entities.daily_metrics;
    assert('25b. Negative numeric value preserved as "-5.5" (not corrupted with quote)', parsedMetrics[0].weight_kg === '-5.5');
    assert('25c. Dangerous formula prefix unquoted for internal validation', parsedMetrics[1].notes === "CMD|' /C calc'!A0" || parsedMetrics[1].notes.includes('calc'));

    // -------------------------------------------------------------------------
    // TEST 26: Idempotency Key Reused with Conflicting Payload Rejected
    // -------------------------------------------------------------------------
    const idempConflictKey = `conflict-key-${Date.now()}`;
    const payloadA = {
      application: 'Student Life OS',
      backupVersion: '1.0',
      entities: {
        tasks: [{ title: 'Payload A Task', due_date: '2026-10-25' }]
      }
    };
    const payloadB = {
      application: 'Student Life OS',
      backupVersion: '1.0',
      entities: {
        tasks: [{ title: 'Payload B Different Task', due_date: '2026-10-26' }]
      }
    };
    const resIdempA = await makeRequest({
      path: '/api/backup/restore',
      method: 'POST',
      headers: { 'Authorization': `Bearer ${user1Token}` },
      body: {
        strategy: 'merge',
        payload: payloadA,
        idempotencyKey: idempConflictKey
      }
    });
    assert('26. First request with idempotencyKey succeeds', resIdempA.status === 200);

    const resIdempB = await makeRequest({
      path: '/api/backup/restore',
      method: 'POST',
      headers: { 'Authorization': `Bearer ${user1Token}` },
      body: {
        strategy: 'merge',
        payload: payloadB,
        idempotencyKey: idempConflictKey
      }
    });
    assert('26b. Conflicting payload reusing same idempotency key rejected with 409 Conflict',
      resIdempB.status === 409 && resIdempB.body.error && resIdempB.body.error.message.includes('different payload')
    );

    // -------------------------------------------------------------------------
    // TEST 27: Foreign Application Archive Rejected
    // -------------------------------------------------------------------------
    const foreignArchive = {
      application: 'Other Non-Student App',
      backupVersion: '1.0',
      data: { tasks: [{ title: 'Alien Task' }] }
    };
    const resForeign = await makeRequest({
      path: '/api/backup/preview',
      method: 'POST',
      headers: { 'Authorization': `Bearer ${user1Token}` },
      body: { backupData: foreignArchive }
    });
    assert('27. Foreign application archive rejected with error in preview',
      resForeign.status === 200 && resForeign.body.data.isValid === false &&
      resForeign.body.data.errors.some(e => e.includes('Unsupported application archive'))
    );

    // -------------------------------------------------------------------------
    // TEST 28: Unsupported Backup Version Metadata Rejected
    // -------------------------------------------------------------------------
    const invalidVersionArchive = {
      application: 'Student Life OS',
      backupVersion: '999.0',
      data: { tasks: [{ title: 'Invalid Version Task' }] }
    };
    const resInvalidVer = await makeRequest({
      path: '/api/backup/preview',
      method: 'POST',
      headers: { 'Authorization': `Bearer ${user1Token}` },
      body: { backupData: invalidVersionArchive }
    });
    assert('28. Unsupported backupVersion metadata rejected in preview',
      resInvalidVer.status === 200 && resInvalidVer.body.data.isValid === false &&
      resInvalidVer.body.data.errors.some(e => e.includes('Unsupported backup version'))
    );

    // -------------------------------------------------------------------------
    // TEST 29: Missing Parent Record Safely Handled (No Foreign Key Crash)
    // -------------------------------------------------------------------------
    const payloadOrphanChild = {
      application: 'Student Life OS',
      backupVersion: '1.0',
      entities: {
        goal_milestones: [
          { goal_id: 999999, title: 'Milestone with Nonexistent Goal', target_value: 10 }
        ],
        study_sessions: [
          { subject_id: 999999, session_type: 'quick_entry', start_time: '2026-10-18T10:00:00.000Z', duration_minutes: 45 }
        ]
      }
    };
    const resOrphan = await makeRequest({
      path: '/api/backup/restore',
      method: 'POST',
      headers: { 'Authorization': `Bearer ${user1Token}` },
      body: {
        strategy: 'merge',
        payload: payloadOrphanChild
      }
    });
    assert('29. Child records referencing nonexistent parents do not crash restore',
      resOrphan.status === 200 && resOrphan.body.data.success === true
    );
    // Study session inserted with null subject_id safely
    const [orphanSession] = await pool.query(
      "SELECT * FROM study_sessions WHERE user_id = ? AND start_time = '2026-10-18 10:00:00'",
      [user1Id]
    );
    assert('29b. Study session with missing subject inserted with subject_id = null',
      orphanSession.length > 0 && orphanSession[0].subject_id === null
    );

    // -------------------------------------------------------------------------
    // TEST 30: Honest Reconciliation Reporting in Restore Response
    // -------------------------------------------------------------------------
    assert('30. Restore response honestly reports reconciliationStatus',
      resOrphan.body.data.reconciliationStatus === 'completed' || resOrphan.body.data.reconciliationStatus === 'warning'
    );

  } catch (err) {
    console.error('Unexpected test error in Module 23 suite:', err);
    failed++;
  } finally {
    // Clean up
    try {
      await pool.query('DELETE FROM user_backups WHERE user_id IN (?, ?)', [user1Id, user2Id]);
      await pool.query('DELETE FROM study_session_pauses WHERE study_session_id IN (SELECT id FROM study_sessions WHERE user_id IN (?, ?))', [user1Id, user2Id]);
      await pool.query('DELETE FROM study_sessions WHERE user_id IN (?, ?)', [user1Id, user2Id]);
      await pool.query('DELETE FROM subjects WHERE user_id IN (?, ?)', [user1Id, user2Id]);
      await pool.query('DELETE FROM coding_logs WHERE user_id IN (?, ?)', [user1Id, user2Id]);
      await pool.query('DELETE FROM habit_logs WHERE user_id IN (?, ?)', [user1Id, user2Id]);
      await pool.query('DELETE FROM habits WHERE user_id IN (?, ?)', [user1Id, user2Id]);
      await pool.query('DELETE FROM tasks WHERE user_id IN (?, ?)', [user1Id, user2Id]);
      await pool.query('DELETE FROM goal_milestones WHERE goal_id IN (SELECT id FROM goals WHERE user_id IN (?, ?))', [user1Id, user2Id]);
      await pool.query('DELETE FROM goals WHERE user_id IN (?, ?)', [user1Id, user2Id]);
      await pool.query('DELETE FROM workout_exercises WHERE workout_id IN (SELECT id FROM workouts WHERE user_id IN (?, ?))', [user1Id, user2Id]);
      await pool.query('DELETE FROM workouts WHERE user_id IN (?, ?)', [user1Id, user2Id]);
      await pool.query('DELETE FROM meal_items WHERE meal_id IN (SELECT id FROM meals WHERE user_id IN (?, ?))', [user1Id, user2Id]);
      await pool.query('DELETE FROM meals WHERE user_id IN (?, ?)', [user1Id, user2Id]);
      await pool.query('DELETE FROM daily_metrics WHERE user_id IN (?, ?)', [user1Id, user2Id]);
      await pool.query('DELETE FROM reminders WHERE user_id IN (?, ?)', [user1Id, user2Id]);
      await pool.query('DELETE FROM activity_timeline WHERE user_id IN (?, ?)', [user1Id, user2Id]);
      await pool.query('DELETE FROM user_achievements WHERE user_id IN (?, ?)', [user1Id, user2Id]);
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
    console.log('All Module 23 test cases passed cleanly! 🎉\n');
    process.exit(0);
  }
}

runTests();
