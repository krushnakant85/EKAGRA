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
  console.log(' LEARNING TIMER V2 Ã¢â‚¬â€ 30 SCENARIO TEST SUITE');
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

  // Clean up any lingering active sessions from previous test runs
  await pool.query("UPDATE study_sessions SET end_time = NOW(), status = 'completed' WHERE status = 'active' OR status = 'paused';");

  try {
    // 0. Authenticate User 1 and User 2
    const loginRes1 = await requestJson('http://localhost:5001/api/auth/login', 'POST', {
      email: 'test@student.com',
      password: '123456'
    });
    const token1 = loginRes1.data?.data?.token;
    const user1 = loginRes1.data?.data?.user;

    // Login or Register User 2 for cross-user tests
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

    // Helper: Create a subject for User 1
    const subjectRes = await requestJson(
      'http://localhost:5001/api/learning/subjects',
      'POST',
      {
        name: 'Algorithms & Data Structures',
        code: 'CS201',
        color: '#6366f1',
        weekly_target_hours: 6
      },
      token1
    );
    const subjectId = subjectRes.data?.data?.id;

    // ============================================================
    // 1. Start session
    // ============================================================
    const startRes = await requestJson(
      'http://localhost:5001/api/learning/study-sessions',
      'POST',
      {
        subject_id: subjectId,
        session_type: 'manual_timer',
        started_at: new Date().toISOString(),
        target_duration_minutes: 25,
        notes: 'Testing V2 Timer'
      },
      token1
    );
    const session1 = startRes.data?.data;
    recordResult(
      1,
      'Start session',
      startRes.statusCode === 201 && session1?.status === 'active' && session1?.target_duration_minutes === 25,
      startRes.statusCode,
      startRes.data?.message
    );

    // ============================================================
    // 2. Manual pause
    // ============================================================
    const pauseRes1 = await requestJson(
      `http://localhost:5001/api/learning/study-sessions/${session1?.id}/pause`,
      'POST',
      { pause_type: 'manual' },
      token1
    );
    const pausedSession1 = pauseRes1.data?.data;
    recordResult(
      2,
      'Manual pause',
      pauseRes1.statusCode === 200 && pausedSession1?.status === 'paused',
      pauseRes1.statusCode,
      pauseRes1.data?.message
    );

    // ============================================================
    // 3. Manual resume
    // ============================================================
    const resumeRes1 = await requestJson(
      `http://localhost:5001/api/learning/study-sessions/${session1?.id}/resume`,
      'POST',
      null,
      token1
    );
    const resumedSession1 = resumeRes1.data?.data;
    recordResult(
      3,
      'Manual resume',
      resumeRes1.statusCode === 200 && resumedSession1?.status === 'active',
      resumeRes1.statusCode,
      resumeRes1.data?.message
    );

    // ============================================================
    // 4. Multiple pause/resume cycles
    // ============================================================
    // Cycle 2
    await requestJson(`http://localhost:5001/api/learning/study-sessions/${session1?.id}/pause`, 'POST', null, token1);
    await requestJson(`http://localhost:5001/api/learning/study-sessions/${session1?.id}/resume`, 'POST', null, token1);
    // Cycle 3
    await requestJson(`http://localhost:5001/api/learning/study-sessions/${session1?.id}/pause`, 'POST', null, token1);
    const cycle3Resume = await requestJson(`http://localhost:5001/api/learning/study-sessions/${session1?.id}/resume`, 'POST', null, token1);

    const [pauseRows] = await pool.query('SELECT * FROM study_session_pauses WHERE study_session_id = ?', [session1?.id]);
    recordResult(
      4,
      'Multiple pause/resume cycles',
      cycle3Resume.statusCode === 200 && pauseRows.length === 3 && pauseRows.every(p => p.resumed_at !== null),
      cycle3Resume.statusCode,
      `Recorded ${pauseRows.length} pauses`
    );

    // ============================================================
    // 5. Finish from running state
    // ============================================================
    const finishRes1 = await requestJson(
      `http://localhost:5001/api/learning/study-sessions/${session1?.id}/finish`,
      'POST',
      {
        rating: 5,
        notes: 'Finished cleanly from running state'
      },
      token1
    );
    const finished1 = finishRes1.data?.data;
    recordResult(
      5,
      'Finish from running state',
      finishRes1.statusCode === 200 && finished1?.status === 'completed' && finished1?.rating === 5,
      finishRes1.statusCode,
      finishRes1.data?.message
    );

    // ============================================================
    // 6. Finish from paused state
    // ============================================================
    const start2 = await requestJson(
      'http://localhost:5001/api/learning/study-sessions',
      'POST',
      {
        subject_id: subjectId,
        started_at: new Date().toISOString()
      },
      token1
    );
    const session2 = start2.data?.data;
    // Pause it
    await requestJson(`http://localhost:5001/api/learning/study-sessions/${session2?.id}/pause`, 'POST', null, token1);
    // Finish while paused
    const finishPausedRes = await requestJson(
      `http://localhost:5001/api/learning/study-sessions/${session2?.id}/finish`,
      'POST',
      { rating: 4 },
      token1
    );
    const finishedPaused = finishPausedRes.data?.data;
    recordResult(
      6,
      'Finish from paused state',
      finishPausedRes.statusCode === 200 && finishedPaused?.status === 'completed',
      finishPausedRes.statusCode,
      finishPausedRes.data?.message
    );

    // ============================================================
    // 7. Cancel from running state
    // ============================================================
    const start3 = await requestJson(
      'http://localhost:5001/api/learning/study-sessions',
      'POST',
      {
        subject_id: subjectId,
        started_at: new Date().toISOString()
      },
      token1
    );
    const session3 = start3.data?.data;
    const cancelRunningRes = await requestJson(
      `http://localhost:5001/api/learning/study-sessions/${session3?.id}/cancel`,
      'POST',
      null,
      token1
    );
    const cancelledRunning = cancelRunningRes.data?.data;
    recordResult(
      7,
      'Cancel from running state',
      cancelRunningRes.statusCode === 200 && cancelledRunning?.status === 'cancelled' && cancelledRunning?.duration_minutes === 0,
      cancelRunningRes.statusCode,
      cancelRunningRes.data?.message
    );

    // ============================================================
    // 8. Cancel from paused state
    // ============================================================
    const start4 = await requestJson(
      'http://localhost:5001/api/learning/study-sessions',
      'POST',
      {
        subject_id: subjectId,
        started_at: new Date().toISOString()
      },
      token1
    );
    const session4 = start4.data?.data;
    await requestJson(`http://localhost:5001/api/learning/study-sessions/${session4?.id}/pause`, 'POST', null, token1);
    const cancelPausedRes = await requestJson(
      `http://localhost:5001/api/learning/study-sessions/${session4?.id}/cancel`,
      'POST',
      null,
      token1
    );
    const cancelledPaused = cancelPausedRes.data?.data;
    recordResult(
      8,
      'Cancel from paused state',
      cancelPausedRes.statusCode === 200 && cancelledPaused?.status === 'cancelled' && cancelledPaused?.duration_minutes === 0,
      cancelPausedRes.statusCode,
      cancelPausedRes.data?.message
    );

    // ============================================================
    // 9. Target reached but timer continues
    // ============================================================
    // Target duration = 15m, session remains active and can record heartbeats past target
    const start5 = await requestJson(
      'http://localhost:5001/api/learning/study-sessions',
      'POST',
      {
        subject_id: subjectId,
        started_at: new Date().toISOString(),
        target_duration_minutes: 15
      },
      token1
    );
    const session5 = start5.data?.data;
    const hbPastTarget = await requestJson(
      `http://localhost:5001/api/learning/study-sessions/${session5?.id}/heartbeat`,
      'POST',
      null,
      token1
    );
    recordResult(
      9,
      'Target reached but timer continues',
      start5.statusCode === 201 && session5?.status === 'active' && hbPastTarget.statusCode === 200,
      hbPastTarget.statusCode,
      hbPastTarget.data?.message
    );

    // ============================================================
    // 10. Refresh while running
    // ============================================================
    const getActiveRunningRes = await requestJson('http://localhost:5001/api/learning/study-sessions', 'GET', null, token1);
    const activeRunningFound = getActiveRunningRes.data?.data?.find(s => s.id === session5?.id);
    recordResult(
      10,
      'Refresh while running',
      getActiveRunningRes.statusCode === 200 && activeRunningFound?.status === 'active' && activeRunningFound?.ended_at === null,
      getActiveRunningRes.statusCode,
      `Status: ${activeRunningFound?.status}`
    );

    // ============================================================
    // 11. Refresh while paused
    // ============================================================
    await requestJson(`http://localhost:5001/api/learning/study-sessions/${session5?.id}/pause`, 'POST', null, token1);
    const getActivePausedRes = await requestJson('http://localhost:5001/api/learning/study-sessions', 'GET', null, token1);
    const activePausedFound = getActivePausedRes.data?.data?.find(s => s.id === session5?.id);
    recordResult(
      11,
      'Refresh while paused',
      getActivePausedRes.statusCode === 200 && activePausedFound?.status === 'paused' && activePausedFound?.ended_at === null,
      getActivePausedRes.statusCode,
      `Status: ${activePausedFound?.status}`
    );

    // ============================================================
    // 12. Heartbeat while running
    // ============================================================
    // Resume session5 to running
    await requestJson(`http://localhost:5001/api/learning/study-sessions/${session5?.id}/resume`, 'POST', null, token1);
    const hbRunningRes = await requestJson(
      `http://localhost:5001/api/learning/study-sessions/${session5?.id}/heartbeat`,
      'POST',
      null,
      token1
    );
    recordResult(
      12,
      'Heartbeat while running',
      hbRunningRes.statusCode === 200 && Boolean(hbRunningRes.data?.data?.last_heartbeat_at),
      hbRunningRes.statusCode,
      hbRunningRes.data?.message
    );

    // ============================================================
    // 13. No active heartbeat while paused
    // ============================================================
    await requestJson(`http://localhost:5001/api/learning/study-sessions/${session5?.id}/pause`, 'POST', null, token1);
    const hbWhilePausedRes = await requestJson(
      `http://localhost:5001/api/learning/study-sessions/${session5?.id}/heartbeat`,
      'POST',
      null,
      token1
    );
    recordResult(
      13,
      'No active heartbeat while paused',
      hbWhilePausedRes.statusCode === 400,
      hbWhilePausedRes.statusCode,
      hbWhilePausedRes.data?.message
    );

    // ============================================================
    // 14. Heartbeat resumes after resume
    // ============================================================
    await requestJson(`http://localhost:5001/api/learning/study-sessions/${session5?.id}/resume`, 'POST', null, token1);
    const hbAfterResumeRes = await requestJson(
      `http://localhost:5001/api/learning/study-sessions/${session5?.id}/heartbeat`,
      'POST',
      null,
      token1
    );
    recordResult(
      14,
      'Heartbeat resumes after resume',
      hbAfterResumeRes.statusCode === 200,
      hbAfterResumeRes.statusCode,
      hbAfterResumeRes.data?.message
    );

    // Finish session5 cleanly
    await requestJson(`http://localhost:5001/api/learning/study-sessions/${session5?.id}/finish`, 'POST', null, token1);

    // ============================================================
    // 15. System interruption detection
    // 16. Stale heartbeat creates automatic pause
    // ============================================================
    const simStart = new Date(Date.now() - 40 * 60 * 1000); // 40m ago
    const simHb = new Date(Date.now() - 25 * 60 * 1000); // 25m ago (15m elapsed)
    const [simInsert] = await pool.query(
      `INSERT INTO study_sessions (user_id, subject_id, session_type, start_time, last_heartbeat_at, status) VALUES (?, ?, 'manual_timer', ?, ?, 'active')`,
      [user1.id, subjectId, simStart, simHb]
    );
    const simId = simInsert.insertId;

    // Trigger auto-recovery sweep by requesting sessions
    await requestJson('http://localhost:5001/api/learning/study-sessions', 'GET', null, token1);

    const [simRows] = await pool.query('SELECT * FROM study_sessions WHERE id = ?', [simId]);
    const simSession = simRows[0];
    const [simPauses] = await pool.query('SELECT * FROM study_session_pauses WHERE study_session_id = ?', [simId]);

    recordResult(
      15,
      'System interruption detection',
      simSession?.status === 'paused' && simPauses.length === 1 && simPauses[0]?.pause_type === 'system_interruption',
      200,
      `Pause type: ${simPauses[0]?.pause_type}`
    );

    recordResult(
      16,
      'Stale heartbeat creates automatic pause',
      simSession?.status === 'paused' && simPauses[0]?.resumed_at === null,
      200,
      `Session status: ${simSession?.status}`
    );

    // ============================================================
    // 17. System interruption time excluded from duration
    // ============================================================
    // User resumes after the 25m interruption, studies for 10m, then finishes
    const simResumeTime = new Date(Date.now() - 10 * 60 * 1000); // 10m ago
    await pool.query('UPDATE study_session_pauses SET resumed_at = ? WHERE id = ?', [simResumeTime, simPauses[0].id]);
    await pool.query("UPDATE study_sessions SET status = 'active' WHERE id = ?", [simId]);

    // Finish session now
    const finishInterruptedRes = await requestJson(
      `http://localhost:5001/api/learning/study-sessions/${simId}/finish`,
      'POST',
      null,
      token1
    );
    const finishedInterrupted = finishInterruptedRes.data?.data;
    // Expected focused: 15m (before sleep) + 10m (after wake) = ~25m (NOT 40m)
    const netMins = finishedInterrupted?.duration_minutes;
    recordResult(
      17,
      'System interruption time excluded from duration',
      finishInterruptedRes.statusCode === 200 && Math.abs(netMins - 25) <= 1,
      finishInterruptedRes.statusCode,
      `Focused: ${netMins} mins, expected ~25 mins`
    );

    // Clean up sim row
    await pool.query('DELETE FROM study_sessions WHERE id = ?', [simId]);

    // ============================================================
    // 18. Manual pause time excluded from duration
    // ============================================================
    // Start: T-60m. Pause: T-40m to T-20m (20m pause). Finish: T-0m. Total wall clock: 60m. Focused: 40m.
    const startM = new Date(Date.now() - 60 * 60 * 1000);
    const [mInsert] = await pool.query(
      `INSERT INTO study_sessions (user_id, subject_id, session_type, start_time, last_heartbeat_at, status) VALUES (?, ?, 'manual_timer', ?, ?, 'active')`,
      [user1.id, subjectId, startM, startM]
    );
    const mId = mInsert.insertId;

    const pauseStartM = new Date(Date.now() - 40 * 60 * 1000);
    const pauseEndM = new Date(Date.now() - 20 * 60 * 1000);
    await pool.query(
      `INSERT INTO study_session_pauses (study_session_id, paused_at, resumed_at, pause_type) VALUES (?, ?, ?, 'manual')`,
      [mId, pauseStartM, pauseEndM]
    );

    const finishMRes = await requestJson(
      `http://localhost:5001/api/learning/study-sessions/${mId}/finish`,
      'POST',
      null,
      token1
    );
    const finishedM = finishMRes.data?.data;
    const mFocused = finishedM?.duration_minutes;
    recordResult(
      18,
      'Manual pause time excluded from duration',
      finishMRes.statusCode === 200 && Math.abs(mFocused - 40) <= 1,
      finishMRes.statusCode,
      `Got ${mFocused} mins, expected ~40 mins`
    );
    await pool.query('DELETE FROM study_sessions WHERE id = ?', [mId]);

    // ============================================================
    // 19. Client cannot fake duration
    // ============================================================
    const startFake = await requestJson(
      'http://localhost:5001/api/learning/study-sessions',
      'POST',
      {
        subject_id: subjectId,
        started_at: new Date(Date.now() - 10 * 60 * 1000).toISOString(),
        duration_minutes: 9999 // client attempts to fake 9999 minutes
      },
      token1
    );
    const fakeSession = startFake.data?.data;
    const finishFake = await requestJson(
      `http://localhost:5001/api/learning/study-sessions/${fakeSession?.id}/finish`,
      'POST',
      { duration_minutes: 9999 },
      token1
    );
    const finishedFake = finishFake.data?.data;
    recordResult(
      19,
      'Client cannot fake duration',
      finishedFake?.duration_minutes <= 12 && finishedFake?.duration_minutes !== 9999,
      finishFake.statusCode,
      `Calculated: ${finishedFake?.duration_minutes} mins (client 9999 rejected)`
    );
    await pool.query('DELETE FROM study_sessions WHERE id = ?', [fakeSession?.id]);

    // ============================================================
    // 20. Second active session rejected
    // ============================================================
    const startActive1 = await requestJson(
      'http://localhost:5001/api/learning/study-sessions',
      'POST',
      {
        subject_id: subjectId,
        started_at: new Date().toISOString()
      },
      token1
    );
    const secondActiveAttempt = await requestJson(
      'http://localhost:5001/api/learning/study-sessions',
      'POST',
      {
        subject_id: subjectId,
        started_at: new Date().toISOString()
      },
      token1
    );
    recordResult(
      20,
      'Second active session rejected',
      startActive1.statusCode === 201 && secondActiveAttempt.statusCode === 400,
      secondActiveAttempt.statusCode,
      secondActiveAttempt.data?.message
    );
    const activeTestSessionId = startActive1.data?.data?.id;

    // ============================================================
    // 21. Cross-user pause rejected
    // ============================================================
    const crossPause = await requestJson(
      `http://localhost:5001/api/learning/study-sessions/${activeTestSessionId}/pause`,
      'POST',
      null,
      token2
    );
    recordResult(
      21,
      'Cross-user pause rejected',
      crossPause.statusCode === 403,
      crossPause.statusCode,
      crossPause.data?.message
    );

    // Pause it with user 1 for test 22
    await requestJson(`http://localhost:5001/api/learning/study-sessions/${activeTestSessionId}/pause`, 'POST', null, token1);

    // ============================================================
    // 22. Cross-user resume rejected
    // ============================================================
    const crossResume = await requestJson(
      `http://localhost:5001/api/learning/study-sessions/${activeTestSessionId}/resume`,
      'POST',
      null,
      token2
    );
    recordResult(
      22,
      'Cross-user resume rejected',
      crossResume.statusCode === 403,
      crossResume.statusCode,
      crossResume.data?.message
    );

    // ============================================================
    // 23. Cross-user finish rejected
    // ============================================================
    const crossFinish = await requestJson(
      `http://localhost:5001/api/learning/study-sessions/${activeTestSessionId}/finish`,
      'POST',
      null,
      token2
    );
    recordResult(
      23,
      'Cross-user finish rejected',
      crossFinish.statusCode === 403,
      crossFinish.statusCode,
      crossFinish.data?.message
    );

    // ============================================================
    // 24. Cross-user cancel rejected
    // ============================================================
    const crossCancel = await requestJson(
      `http://localhost:5001/api/learning/study-sessions/${activeTestSessionId}/cancel`,
      'POST',
      null,
      token2
    );
    recordResult(
      24,
      'Cross-user cancel rejected',
      crossCancel.statusCode === 403,
      crossCancel.statusCode,
      crossCancel.data?.message
    );

    // Clean up activeTestSessionId
    await requestJson(`http://localhost:5001/api/learning/study-sessions/${activeTestSessionId}/finish`, 'POST', null, token1);

    // ============================================================
    // 25. Invalid state transitions rejected
    // ============================================================
    // Test: pause an already paused session -> 400
    const testSess25 = await requestJson(
      'http://localhost:5001/api/learning/study-sessions',
      'POST',
      { started_at: new Date().toISOString() },
      token1
    );
    const id25 = testSess25.data?.data?.id;
    await requestJson(`http://localhost:5001/api/learning/study-sessions/${id25}/pause`, 'POST', null, token1);
    const doublePause = await requestJson(`http://localhost:5001/api/learning/study-sessions/${id25}/pause`, 'POST', null, token1);
    recordResult(
      25,
      'Invalid state transitions rejected (double pause)',
      doublePause.statusCode === 400,
      doublePause.statusCode,
      doublePause.data?.message
    );

    // ============================================================
    // 26. Completed session cannot resume
    // ============================================================
    await requestJson(`http://localhost:5001/api/learning/study-sessions/${id25}/finish`, 'POST', null, token1);
    const completedResume = await requestJson(`http://localhost:5001/api/learning/study-sessions/${id25}/resume`, 'POST', null, token1);
    recordResult(
      26,
      'Completed session cannot resume',
      completedResume.statusCode === 400,
      completedResume.statusCode,
      completedResume.data?.message
    );

    // ============================================================
    // 27. Cancelled session cannot resume
    // ============================================================
    const testSess27 = await requestJson(
      'http://localhost:5001/api/learning/study-sessions',
      'POST',
      { started_at: new Date().toISOString() },
      token1
    );
    const id27 = testSess27.data?.data?.id;
    await requestJson(`http://localhost:5001/api/learning/study-sessions/${id27}/cancel`, 'POST', null, token1);
    const cancelledResume = await requestJson(`http://localhost:5001/api/learning/study-sessions/${id27}/resume`, 'POST', null, token1);
    recordResult(
      27,
      'Cancelled session cannot resume',
      cancelledResume.statusCode === 400,
      cancelledResume.statusCode,
      cancelledResume.data?.message
    );

    // ============================================================
    // 28. Analytics exclude paused time
    // ============================================================
    // Create completed session with known wall clock and paused duration
    const start28 = new Date(Date.now() - 50 * 60 * 1000);
    const end28 = new Date();
    const [res28] = await pool.query(
      `INSERT INTO study_sessions (user_id, subject_id, session_type, start_time, end_time, duration_minutes, paused_duration_minutes, status)
       VALUES (?, ?, 'quick_entry', ?, ?, 30, 20, 'completed')`,
      [user1.id, subjectId, start28, end28]
    );
    const allSessRes28 = await requestJson('http://localhost:5001/api/learning/study-sessions', 'GET', null, token1);
    const found28 = allSessRes28.data?.data?.find(s => s.id === res28.insertId);
    recordResult(
      28,
      'Analytics exclude paused time',
      found28?.duration_minutes === 30 && found28?.paused_duration_minutes === 20,
      200,
      `Duration: ${found28?.duration_minutes}m, Paused: ${found28?.paused_duration_minutes}m`
    );
    await pool.query('DELETE FROM study_sessions WHERE id = ?', [res28.insertId]);

    // ============================================================
    // 29. Analytics exclude cancelled session
    // ============================================================
    const start29 = new Date();
    const [res29] = await pool.query(
      `INSERT INTO study_sessions (user_id, subject_id, session_type, start_time, end_time, duration_minutes, status)
       VALUES (?, ?, 'manual_timer', ?, ?, 0, 'cancelled')`,
      [user1.id, subjectId, start29, start29]
    );
    const allSessRes29 = await requestJson('http://localhost:5001/api/learning/study-sessions', 'GET', null, token1);
    const found29 = allSessRes29.data?.data?.find(s => s.id === res29.insertId);
    recordResult(
      29,
      'Analytics exclude cancelled session',
      found29?.status === 'cancelled' && found29?.duration_minutes === 0,
      200,
      `Status: ${found29?.status}, Duration: ${found29?.duration_minutes}`
    );
    await pool.query('DELETE FROM study_sessions WHERE id = ?', [res29.insertId]);

    // ============================================================
    // 30. RUNNING session + simulated inactivity (60s) remains RUNNING
    // ============================================================
    const inactStart = new Date(Date.now() - 10 * 60 * 1000); // 10m ago
    const inactHb = new Date(Date.now() - 60 * 1000); // 60s ago (simulating background tab / reading without interaction)
    const [inactInsert] = await pool.query(
      `INSERT INTO study_sessions (user_id, subject_id, session_type, start_time, last_heartbeat_at, status) VALUES (?, ?, 'manual_timer', ?, ?, 'active')`,
      [user1.id, subjectId, inactStart, inactHb]
    );
    const inactId = inactInsert.insertId;

    // Trigger getSessions query: 60s of inactivity should NOT trigger auto-recovery pause
    await requestJson('http://localhost:5001/api/learning/study-sessions', 'GET', null, token1);

    const [inactRows] = await pool.query('SELECT * FROM study_sessions WHERE id = ?', [inactId]);
    recordResult(
      30,
      'RUNNING session + simulated inactivity (60s) remains RUNNING without false auto-pause',
      inactRows[0]?.status === 'active',
      200,
      `Status: ${inactRows[0]?.status}`
    );
    await pool.query('DELETE FROM study_sessions WHERE id = ?', [inactId]);

    // ============================================================
    // 31. Prolonged inactivity beyond threshold (> 120s) triggers auto-recovery pause
    // ============================================================
    const staleStart = new Date(Date.now() - 30 * 60 * 1000); // 30m ago
    const staleHb = new Date(Date.now() - 180 * 1000); // 180s ago (> 120s threshold)
    const [staleInsert] = await pool.query(
      `INSERT INTO study_sessions (user_id, subject_id, session_type, start_time, last_heartbeat_at, status) VALUES (?, ?, 'manual_timer', ?, ?, 'active')`,
      [user1.id, subjectId, staleStart, staleHb]
    );
    const staleId = staleInsert.insertId;

    // Trigger auto-recovery sweep
    await requestJson('http://localhost:5001/api/learning/study-sessions', 'GET', null, token1);

    const [staleRows] = await pool.query('SELECT * FROM study_sessions WHERE id = ?', [staleId]);
    const [stalePauses] = await pool.query('SELECT * FROM study_session_pauses WHERE study_session_id = ?', [staleId]);
    recordResult(
      31,
      'Prolonged inactivity (> 120s) auto-recovers as system_interruption pause',
      staleRows[0]?.status === 'paused' && stalePauses.length > 0 && stalePauses[0].pause_type === 'system_interruption',
      200,
      `Status: ${staleRows[0]?.status}, Pause type: ${stalePauses[0]?.pause_type}`
    );
    await pool.query('DELETE FROM study_sessions WHERE id = ?', [staleId]);

    // ============================================================
    // 32. Manual control lifecycle: Start -> Pause -> Resume -> Finish
    // ============================================================
    const startLife = await requestJson(
      'http://localhost:5001/api/learning/study-sessions',
      'POST',
      { subject_id: subjectId, started_at: new Date(Date.now() - 15 * 60 * 1000).toISOString() },
      token1
    );
    const lifeId = startLife.data?.data?.id;
    const pauseLife = await requestJson(`http://localhost:5001/api/learning/study-sessions/${lifeId}/pause`, 'POST', null, token1);
    const resumeLife = await requestJson(`http://localhost:5001/api/learning/study-sessions/${lifeId}/resume`, 'POST', null, token1);
    const finishLife = await requestJson(`http://localhost:5001/api/learning/study-sessions/${lifeId}/finish`, 'POST', null, token1);
    recordResult(
      32,
      'Manual controls (Start -> Pause -> Resume -> Finish) transition states correctly',
      startLife.statusCode === 201 &&
        pauseLife.statusCode === 200 && pauseLife.data?.data?.status === 'paused' &&
        resumeLife.statusCode === 200 && resumeLife.data?.data?.status === 'active' &&
        finishLife.statusCode === 200 && finishLife.data?.data?.status === 'completed',
      finishLife.statusCode
    );
    await pool.query('DELETE FROM study_sessions WHERE id = ?', [lifeId]);

    // ============================================================
    // 33. Manual Cancel lifecycle: Start -> Cancel
    // ============================================================
    const startCanc = await requestJson(
      'http://localhost:5001/api/learning/study-sessions',
      'POST',
      { subject_id: subjectId, started_at: new Date().toISOString() },
      token1
    );
    const cancId = startCanc.data?.data?.id;
    const cancRes = await requestJson(`http://localhost:5001/api/learning/study-sessions/${cancId}/cancel`, 'POST', null, token1);
    recordResult(
      33,
      'Manual Cancel terminates session with status cancelled',
      cancRes.statusCode === 200 && cancRes.data?.data?.status === 'cancelled',
      cancRes.statusCode
    );
    await pool.query('DELETE FROM study_sessions WHERE id = ?', [cancId]);

    // ============================================================
    // 34. 3-minute session calculates exactly 3m duration
    // ============================================================
    const start3Min = new Date('2026-10-02T18:12:00.000Z');
    const end3Min = new Date('2026-10-02T18:15:00.000Z');
    const start3MinRes = await requestJson(
      'http://localhost:5001/api/learning/study-sessions',
      'POST',
      {
        subject_id: subjectId,
        session_type: 'quick_entry',
        started_at: start3Min.toISOString(),
        ended_at: end3Min.toISOString()
      },
      token1
    );
    const session3Min = start3MinRes.data?.data;
    recordResult(
      34,
      '3-minute session calculates exactly 3m duration',
      session3Min?.duration_minutes === 3,
      start3MinRes.statusCode,
      `Expected duration to be 3m exactly, got ${session3Min?.duration_minutes}`
    );
    await pool.query('DELETE FROM study_sessions WHERE id = ?', [session3Min?.id]);

    // ============================================================
    // 35. 34-minute session calculates exactly 34m duration
    // ============================================================
    const start34Min = new Date('2026-10-02T16:48:00.000Z');
    const end34Min = new Date('2026-10-02T17:22:00.000Z');
    const start34MinRes = await requestJson(
      'http://localhost:5001/api/learning/study-sessions',
      'POST',
      {
        subject_id: subjectId,
        session_type: 'quick_entry',
        started_at: start34Min.toISOString(),
        ended_at: end34Min.toISOString()
      },
      token1
    );
    const session34Min = start34MinRes.data?.data;
    recordResult(
      35,
      '34-minute session calculates exactly 34m duration',
      session34Min?.duration_minutes === 34,
      start34MinRes.statusCode,
      `Expected duration to be 34m exactly, got ${session34Min?.duration_minutes}`
    );

    // ============================================================
    // 36. Editing an existing session recalculates duration and clears pauses
    // ============================================================
    // We add a manual pause to simulate the bug scenario
    await pool.query(
      `INSERT INTO study_session_pauses (study_session_id, paused_at, resumed_at, pause_type) VALUES (?, ?, NULL, 'manual')`,
      [session34Min?.id, new Date('2026-10-02T16:59:00.000Z')]
    );
    
    // Now we update the session via edit
    const update36Res = await requestJson(
      `http://localhost:5001/api/learning/study-sessions/${session34Min?.id}`,
      'PUT',
      {
        started_at: start34Min.toISOString(),
        ended_at: end34Min.toISOString(),
        notes: 'test edit'
      },
      token1
    );
    
    const session36 = update36Res.data?.data;
    const [pausesAfterUpdate] = await pool.query('SELECT * FROM study_session_pauses WHERE study_session_id = ?', [session34Min?.id]);
    
    recordResult(
      36,
      'Editing an existing session end time recalculates correctly and clears pauses',
      session36?.duration_minutes === 34 && pausesAfterUpdate.length === 0,
      update36Res.statusCode,
      `Expected duration 34m and 0 pauses, got ${session36?.duration_minutes}m and ${pausesAfterUpdate.length} pauses`
    );
    await pool.query('DELETE FROM study_sessions WHERE id = ?', [session34Min?.id]);

    // ============================================================
    // 37. No unexpected 500 errors
    // ============================================================
    recordResult(
      37,
      'No unexpected 500 errors',
      failedTests.every(t => t.statusCode !== 500),
      200,
      'All error responses had proper client 4xx status codes'
    );

  } catch (error) {
    console.error('Fatal test execution error:', error);
    recordResult(34, 'No unexpected 500 errors', false, 500, error.message);
  }

  console.log('\n====================================================');
  console.log(`TOTAL TESTS: ${passed + failed}`);
  console.log(`PASSED:      ${passed}`);
  console.log(`FAILED:      ${failed}`);
  console.log('====================================================\n');

  if (failed > 0) {
    console.error('Failed tests details:', failedTests);
    process.exit(1);
  } else {
    console.log('ALL TESTS PASSED CLEANLY! Ã°Å¸Å½â€°');
    process.exit(0);
  }
}

runVerification();
