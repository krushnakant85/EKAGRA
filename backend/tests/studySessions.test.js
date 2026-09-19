const http = require('http');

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
  console.log(' STEP 7.2 STUDY SESSION TRACKING VERIFICATION SUITE');
  console.log('====================================================\n');

  let passed = 0;
  let failed = 0;
  const failedTests = [];

  function recordResult(testName, passedCondition, statusCode = null, errorMsg = null) {
    if (passedCondition) {
      console.log(`[PASS] ${testName}`);
      passed++;
    } else {
      console.error(`[FAIL] ${testName} (Status: ${statusCode}, Error: ${errorMsg || 'Condition failed'})`);
      failed++;
      failedTests.push({ testName, statusCode, error: errorMsg || 'Assertion failed' });
    }
  }

  try {
    // 1. Unauthenticated request returns 401
    const unauthRes = await requestJson('http://localhost:5001/api/learning/study-sessions', 'GET');
    recordResult(
      'Unauthenticated request returns 401',
      unauthRes.statusCode === 401 && unauthRes.data?.success === false,
      unauthRes.statusCode,
      unauthRes.data?.message
    );

    // 2. User login works
    const loginRes1 = await requestJson('http://localhost:5001/api/auth/login', 'POST', {
      email: 'test@student.com',
      password: '123456'
    });
    const token1 = loginRes1.data?.data?.token;
    const user1 = loginRes1.data?.data?.user;
    recordResult(
      'User login works (test@student.com)',
      loginRes1.statusCode === 200 && Boolean(token1) && Boolean(user1),
      loginRes1.statusCode,
      loginRes1.data?.message
    );

    // Login or Register User 2 for authorization tests
    let token2 = null;
    let user2 = null;
    const loginRes2 = await requestJson('http://localhost:5001/api/auth/login', 'POST', {
      email: 'test.student@university.edu',
      password: 'password123'
    });

    if (loginRes2.statusCode === 200 && loginRes2.data?.data?.token) {
      token2 = loginRes2.data.data.token;
      user2 = loginRes2.data.data.user;
    } else {
      const regRes2 = await requestJson('http://localhost:5001/api/auth/register', 'POST', {
        email: 'user2_step72_verify@university.edu',
        password: 'Password123!',
        full_name: 'User Two Verification'
      });
      if (regRes2.statusCode === 201) {
        token2 = regRes2.data?.data?.token;
        user2 = regRes2.data?.data?.user;
      }
    }

    // 3. Create subject for User 1
    const createSubRes1 = await requestJson(
      'http://localhost:5001/api/learning/subjects',
      'POST',
      {
        name: 'Algorithms ' + Date.now(),
        code: 'CS202',
        color: '#6366f1',
        weekly_target_hours: 5
      },
      token1
    );
    const user1SubjectId = createSubRes1.data?.data?.id;
    recordResult(
      'Create subject for authenticated user',
      createSubRes1.statusCode === 201 && typeof user1SubjectId === 'number',
      createSubRes1.statusCode,
      createSubRes1.data?.message
    );

    // Create subject for User 2
    const createSubRes2 = await requestJson(
      'http://localhost:5001/api/learning/subjects',
      'POST',
      {
        name: 'User 2 Linear Algebra ' + Date.now(),
        code: 'MATH204',
        color: '#10b981',
        weekly_target_hours: 4
      },
      token2
    );
    const user2SubjectId = createSubRes2.data?.data?.id;

    // 4. Create study session with subject
    const startIso1 = '2026-09-19T08:00:00.000Z';
    const endIso1 = '2026-09-19T09:45:00.000Z'; // 1 hour 45 minutes = 105 minutes
    const createSession1Res = await requestJson(
      'http://localhost:5001/api/learning/study-sessions',
      'POST',
      {
        subject_id: user1SubjectId,
        session_type: 'pomodoro',
        started_at: startIso1,
        ended_at: endIso1,
        duration_minutes: 8888, // Intentional fake duration to verify override
        notes: 'Studied dynamic programming graphs',
        rating: 5
      },
      token1
    );
    const session1 = createSession1Res.data?.data;
    recordResult(
      'Create study session with subject',
      createSession1Res.statusCode === 201 &&
        session1?.id &&
        session1?.subject_id === user1SubjectId &&
        session1?.session_type === 'pomodoro',
      createSession1Res.statusCode,
      createSession1Res.data?.message
    );

    // 5. Duration is calculated from started_at/ended_at
    recordResult(
      'Duration is calculated from started_at/ended_at (105 minutes)',
      session1?.duration_minutes === 105,
      createSession1Res.statusCode,
      `Calculated duration: ${session1?.duration_minutes}`
    );

    // 6. Client-supplied duration is ignored
    recordResult(
      'Client-supplied duration is ignored (client 8888 replaced by 105)',
      session1?.duration_minutes === 105,
      createSession1Res.statusCode,
      `Received duration: ${session1?.duration_minutes}`
    );

    // 7. Create active session without ended_at
    const startIso2 = '2026-09-19T10:00:00.000Z';
    const createSession2Res = await requestJson(
      'http://localhost:5001/api/learning/study-sessions',
      'POST',
      {
        session_type: 'manual_timer',
        started_at: startIso2,
        notes: 'Active study session in progress'
      },
      token1
    );
    const session2 = createSession2Res.data?.data;
    recordResult(
      'Create active session without ended_at',
      createSession2Res.statusCode === 201 &&
        session2?.id &&
        session2?.ended_at === null &&
        session2?.duration_minutes === null &&
        session2?.subject_id === null,
      createSession2Res.statusCode,
      createSession2Res.data?.message
    );

    // Create another session on a previous date for date range testing
    const pastStart = '2026-09-15T14:00:00.000Z';
    const pastEnd = '2026-09-15T15:30:00.000Z'; // 90 minutes
    const createPastRes = await requestJson(
      'http://localhost:5001/api/learning/study-sessions',
      'POST',
      {
        subject_id: user1SubjectId,
        session_type: 'quick_entry',
        started_at: pastStart,
        ended_at: pastEnd,
        notes: 'Past study session for date filtering',
        rating: 4
      },
      token1
    );
    const pastSession = createPastRes.data?.data;

    // 8. Get all sessions
    const getAllRes = await requestJson('http://localhost:5001/api/learning/study-sessions', 'GET', null, token1);
    const allSessions = getAllRes.data?.data;
    const allBelongToUser1 = Array.isArray(allSessions) && allSessions.every((s) => s.user_id === user1.id);
    recordResult(
      'Get all sessions for authenticated user',
      getAllRes.statusCode === 200 && Array.isArray(allSessions) && allSessions.length >= 3 && allBelongToUser1,
      getAllRes.statusCode,
      getAllRes.data?.message
    );

    // 9. Get session by ID
    const getByIdRes = await requestJson(
      `http://localhost:5001/api/learning/study-sessions/${session1?.id}`,
      'GET',
      null,
      token1
    );
    const fetchedSession = getByIdRes.data?.data;
    recordResult(
      'Get session by ID',
      getByIdRes.statusCode === 200 &&
        fetchedSession?.id === session1?.id &&
        fetchedSession?.subject_id === user1SubjectId &&
        typeof fetchedSession?.subject_name === 'string',
      getByIdRes.statusCode,
      getByIdRes.data?.message
    );

    // 10. Filter by subject
    const filterSubRes = await requestJson(
      `http://localhost:5001/api/learning/study-sessions?subject_id=${user1SubjectId}`,
      'GET',
      null,
      token1
    );
    const subSessions = filterSubRes.data?.data;
    const allFilteredMatchSubject =
      Array.isArray(subSessions) &&
      subSessions.length >= 2 &&
      subSessions.every((s) => s.subject_id === user1SubjectId);
    recordResult(
      'Filter by subject',
      filterSubRes.statusCode === 200 && allFilteredMatchSubject,
      filterSubRes.statusCode,
      filterSubRes.data?.message
    );

    // 11. Filter by exact date
    const filterDateRes = await requestJson(
      'http://localhost:5001/api/learning/study-sessions?date=2026-09-19',
      'GET',
      null,
      token1
    );
    const dateSessions = filterDateRes.data?.data;
    recordResult(
      'Filter by exact date',
      filterDateRes.statusCode === 200 && Array.isArray(dateSessions) && dateSessions.length >= 2,
      filterDateRes.statusCode,
      filterDateRes.data?.message
    );

    // 12. Filter by date range
    const filterRangeRes = await requestJson(
      'http://localhost:5001/api/learning/study-sessions?start_date=2026-09-14&end_date=2026-09-16',
      'GET',
      null,
      token1
    );
    const rangeSessions = filterRangeRes.data?.data;
    const includesPastExcludesToday =
      Array.isArray(rangeSessions) &&
      rangeSessions.some((s) => s.id === pastSession?.id) &&
      !rangeSessions.some((s) => s.id === session1?.id);
    recordResult(
      'Filter by date range',
      filterRangeRes.statusCode === 200 && includesPastExcludesToday,
      filterRangeRes.statusCode,
      filterRangeRes.data?.message
    );

    // 13. Update active session and calculate duration
    // Active session started at 10:00, ending at 11:15 -> 75 minutes
    const updateEndIso = '2026-09-19T11:15:00.000Z';
    const updateRes = await requestJson(
      `http://localhost:5001/api/learning/study-sessions/${session2?.id}`,
      'PUT',
      {
        ended_at: updateEndIso,
        notes: 'Finished active session in 75 mins',
        rating: 4
      },
      token1
    );
    const updatedSession = updateRes.data?.data;
    recordResult(
      'Update active session and calculate duration (75 minutes)',
      updateRes.statusCode === 200 &&
        updatedSession?.duration_minutes === 75 &&
        updatedSession?.rating === 4 &&
        updatedSession?.notes === 'Finished active session in 75 mins',
      updateRes.statusCode,
      updateRes.data?.message || `Got duration: ${updatedSession?.duration_minutes}`
    );

    // 14. Delete session
    const deleteRes = await requestJson(
      `http://localhost:5001/api/learning/study-sessions/${pastSession?.id}`,
      'DELETE',
      null,
      token1
    );
    recordResult(
      'Delete session',
      deleteRes.statusCode === 200 && deleteRes.data?.success === true,
      deleteRes.statusCode,
      deleteRes.data?.message
    );

    // 15. Deleted session returns 404
    const getDeletedRes = await requestJson(
      `http://localhost:5001/api/learning/study-sessions/${pastSession?.id}`,
      'GET',
      null,
      token1
    );
    recordResult(
      'Deleted session returns 404',
      getDeletedRes.statusCode === 404 && getDeletedRes.data?.success === false,
      getDeletedRes.statusCode,
      getDeletedRes.data?.message
    );

    // 16. Cross-user GET/PUT/DELETE protection
    const crossGet = await requestJson(
      `http://localhost:5001/api/learning/study-sessions/${session1?.id}`,
      'GET',
      null,
      token2
    );
    const crossPut = await requestJson(
      `http://localhost:5001/api/learning/study-sessions/${session1?.id}`,
      'PUT',
      { notes: 'Cross user attempt' },
      token2
    );
    const crossDel = await requestJson(
      `http://localhost:5001/api/learning/study-sessions/${session1?.id}`,
      'DELETE',
      null,
      token2
    );
    recordResult(
      'Cross-user GET/PUT/DELETE protection (returns 403 Forbidden)',
      crossGet.statusCode === 403 && crossPut.statusCode === 403 && crossDel.statusCode === 403,
      `GET:${crossGet.statusCode}, PUT:${crossPut.statusCode}, DEL:${crossDel.statusCode}`,
      crossGet.data?.message
    );

    // 17. Cross-user subject attachment rejected
    const crossSub = await requestJson(
      'http://localhost:5001/api/learning/study-sessions',
      'POST',
      {
        subject_id: user1SubjectId, // User 2 trying to use User 1's subject
        started_at: '2026-09-19T13:00:00.000Z'
      },
      token2
    );
    recordResult(
      'Cross-user subject attachment rejected',
      crossSub.statusCode === 403 || crossSub.statusCode === 400,
      crossSub.statusCode,
      crossSub.data?.message
    );

    // 18. Invalid timestamps rejected (ended_at earlier than started_at)
    const invalidTime = await requestJson(
      'http://localhost:5001/api/learning/study-sessions',
      'POST',
      {
        started_at: '2026-09-19T16:00:00.000Z',
        ended_at: '2026-09-19T15:00:00.000Z' // Earlier
      },
      token1
    );
    recordResult(
      'Invalid timestamps rejected (ended_at earlier than started_at returns 400)',
      invalidTime.statusCode === 400 && invalidTime.data?.success === false,
      invalidTime.statusCode,
      invalidTime.data?.message
    );

    // 19. Invalid session_type rejected
    const invalidType = await requestJson(
      'http://localhost:5001/api/learning/study-sessions',
      'POST',
      {
        session_type: 'invalid_marathon_type',
        started_at: '2026-09-19T16:00:00.000Z'
      },
      token1
    );
    recordResult(
      'Invalid session_type rejected (returns 400)',
      invalidType.statusCode === 400 && invalidType.data?.success === false,
      invalidType.statusCode,
      invalidType.data?.message
    );

    // 20. Invalid rating rejected (> 5 or < 1)
    const invalidRating = await requestJson(
      'http://localhost:5001/api/learning/study-sessions',
      'POST',
      {
        rating: 6,
        started_at: '2026-09-19T16:00:00.000Z'
      },
      token1
    );
    recordResult(
      'Invalid rating rejected (rating > 5 returns 400)',
      invalidRating.statusCode === 400 && invalidRating.data?.success === false,
      invalidRating.statusCode,
      invalidRating.data?.message
    );

    // 21. Missing started_at rejected
    const missingStart = await requestJson(
      'http://localhost:5001/api/learning/study-sessions',
      'POST',
      {
        notes: 'Session missing started_at'
      },
      token1
    );
    recordResult(
      'Missing started_at rejected (returns 400)',
      missingStart.statusCode === 400 && missingStart.data?.success === false,
      missingStart.statusCode,
      missingStart.data?.message
    );

    // 22. Non-existent session returns 404
    const notFoundRes = await requestJson(
      'http://localhost:5001/api/learning/study-sessions/99999999',
      'GET',
      null,
      token1
    );
    recordResult(
      'Non-existent session returns 404',
      notFoundRes.statusCode === 404 && notFoundRes.data?.success === false,
      notFoundRes.statusCode,
      notFoundRes.data?.message
    );

    // 23. No unexpected 500 errors across all operations
    const allStatusCodes = [
      unauthRes.statusCode,
      loginRes1.statusCode,
      createSubRes1.statusCode,
      createSession1Res.statusCode,
      createSession2Res.statusCode,
      createPastRes.statusCode,
      getAllRes.statusCode,
      getByIdRes.statusCode,
      filterSubRes.statusCode,
      filterDateRes.statusCode,
      filterRangeRes.statusCode,
      updateRes.statusCode,
      deleteRes.statusCode,
      getDeletedRes.statusCode,
      crossGet.statusCode,
      crossPut.statusCode,
      crossDel.statusCode,
      crossSub.statusCode,
      invalidTime.statusCode,
      invalidType.statusCode,
      invalidRating.statusCode,
      missingStart.statusCode,
      notFoundRes.statusCode
    ];
    const has500Error = allStatusCodes.some((code) => code >= 500);
    recordResult(
      'No unexpected 500 errors',
      !has500Error,
      has500Error ? 500 : 200,
      has500Error ? 'Server returned 500' : 'Clean responses'
    );
  } catch (err) {
    console.error('Fatal execution error:', err);
    failed++;
    failedTests.push({ testName: 'Fatal execution error', statusCode: 500, error: err.message });
  }

  console.log('\n====================================================');
  console.log(`PASSED: ${passed}`);
  console.log(`FAILED: ${failed}`);
  console.log('====================================================');

  if (failedTests.length > 0) {
    console.log('\nFailed tests detail:');
    failedTests.forEach((f) => console.log(`- ${f.testName} (Status: ${f.statusCode}, Error: ${f.error})`));
    process.exit(1);
  } else {
    process.exit(0);
  }
}

runVerification();
