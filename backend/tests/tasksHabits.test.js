const http = require('http');
const pool = require('../src/config/database');
const app = require('../app');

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

function formatDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getTodayString() {
  return formatDate(new Date());
}

function getOffsetDateString(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return formatDate(d);
}

async function runTasksHabitsTestSuite() {
  console.log('====================================================');
  console.log(' MODULE 5: TASKS & HABITS — 40 SCENARIO TEST SUITE');
  console.log('====================================================\n');

  let serverInstance = null;
  // Ensure server is accessible on 5001
  try {
    await requestJson('http://localhost:5001/api/test', 'GET');
  } catch {
    console.log('Starting internal test server on port 5001...');
    serverInstance = app.listen(5001);
    await new Promise((r) => setTimeout(r, 500));
  }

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
    // 0. Authenticate User 1 and User 2
    let token1 = null;
    let user1 = null;
    let token2 = null;
    let user2 = null;

    const loginRes1 = await requestJson('http://localhost:5001/api/auth/login', 'POST', {
      email: 'test@student.com',
      password: '123456'
    });
    if (loginRes1.statusCode === 200) {
      token1 = loginRes1.data?.data?.token;
      user1 = loginRes1.data?.data?.user;
    } else {
      const regRes1 = await requestJson('http://localhost:5001/api/auth/register', 'POST', {
        email: 'test@student.com',
        password: 'password123',
        full_name: 'Test Student'
      });
      token1 = regRes1.data?.data?.token;
      user1 = regRes1.data?.data?.user;
    }

    const loginRes2 = await requestJson('http://localhost:5001/api/auth/login', 'POST', {
      email: 'other.student@university.edu',
      password: 'password123'
    });
    if (loginRes2.statusCode === 200) {
      token2 = loginRes2.data?.data?.token;
      user2 = loginRes2.data?.data?.user;
    } else {
      const regRes2 = await requestJson('http://localhost:5001/api/auth/register', 'POST', {
        email: 'other.student@university.edu',
        password: 'password123',
        full_name: 'Other Student'
      });
      token2 = regRes2.data?.data?.token;
      user2 = regRes2.data?.data?.user;
    }

    // Clean test data for test users
    await pool.query('DELETE FROM tasks WHERE user_id IN (?, ?)', [user1.id, user2.id]);
    await pool.query('DELETE FROM habits WHERE user_id IN (?, ?)', [user1.id, user2.id]);

    const todayStr = getTodayString();
    const yesterdayStr = getOffsetDateString(-1);
    const tomorrowStr = getOffsetDateString(1);

    // ============================================================
    // TASKS TESTS (1 - 16)
    // ============================================================

    // 1. Unauthenticated task request -> 401
    const unauthRes = await requestJson('http://localhost:5001/api/tasks', 'GET');
    recordResult(1, 'Unauthenticated task request returns 401', unauthRes.statusCode === 401, unauthRes.statusCode);

    // 2. Create task
    const createRes = await requestJson('http://localhost:5001/api/tasks', 'POST', {
      title: 'Complete DBMS assignment',
      description: 'Finish normalization questions 1 to 5',
      category: 'academic',
      priority: 'high',
      due_date: `${todayStr} 23:59:59`
    }, token1);
    const createdTask = createRes.data?.data;
    recordResult(
      2,
      'Create task returns 201 with correct fields and status pending',
      createRes.statusCode === 201 && createdTask?.title === 'Complete DBMS assignment' && createdTask?.status === 'pending' && createdTask?.priority === 'high',
      createRes.statusCode
    );

    // 3. Get tasks
    const getTasksRes = await requestJson('http://localhost:5001/api/tasks', 'GET', null, token1);
    recordResult(
      3,
      'Get tasks returns 200 with list containing created task',
      getTasksRes.statusCode === 200 && Array.isArray(getTasksRes.data?.data) && getTasksRes.data?.data.length >= 1,
      getTasksRes.statusCode
    );

    // 4. Get task by ID
    const getTaskByIdRes = await requestJson(`http://localhost:5001/api/tasks/${createdTask.id}`, 'GET', null, token1);
    recordResult(
      4,
      'Get task by ID returns 200 with task object',
      getTaskByIdRes.statusCode === 200 && getTaskByIdRes.data?.data?.id === createdTask.id,
      getTaskByIdRes.statusCode
    );

    // 5. Update task
    const updateTaskRes = await requestJson(`http://localhost:5001/api/tasks/${createdTask.id}`, 'PUT', {
      title: 'Complete DBMS assignment V2',
      priority: 'medium'
    }, token1);
    recordResult(
      5,
      'Update task returns 200 with updated fields',
      updateTaskRes.statusCode === 200 && updateTaskRes.data?.data?.title === 'Complete DBMS assignment V2' && updateTaskRes.data?.data?.priority === 'medium',
      updateTaskRes.statusCode
    );

    // 6. Complete task
    const completeTaskRes = await requestJson(`http://localhost:5001/api/tasks/${createdTask.id}/complete`, 'POST', null, token1);
    recordResult(
      6,
      'Complete task returns 200 with status completed and non-null completed_at',
      completeTaskRes.statusCode === 200 && completeTaskRes.data?.data?.status === 'completed' && Boolean(completeTaskRes.data?.data?.completed_at),
      completeTaskRes.statusCode
    );

    // 7. Reopen task
    const reopenTaskRes = await requestJson(`http://localhost:5001/api/tasks/${createdTask.id}/reopen`, 'POST', null, token1);
    recordResult(
      7,
      'Reopen task returns 200 with status pending and null completed_at',
      reopenTaskRes.statusCode === 200 && reopenTaskRes.data?.data?.status === 'pending' && reopenTaskRes.data?.data?.completed_at === null,
      reopenTaskRes.statusCode
    );

    // 8. Delete task
    const tempTaskRes = await requestJson('http://localhost:5001/api/tasks', 'POST', {
      title: 'Temporary Task to Delete',
      category: 'personal',
      priority: 'low'
    }, token1);
    const tempTaskId = tempTaskRes.data?.data?.id;
    const deleteTaskRes = await requestJson(`http://localhost:5001/api/tasks/${tempTaskId}`, 'DELETE', null, token1);
    const getDeletedRes = await requestJson(`http://localhost:5001/api/tasks/${tempTaskId}`, 'GET', null, token1);
    recordResult(
      8,
      'Delete task returns 200 and subsequent GET returns 404',
      deleteTaskRes.statusCode === 200 && getDeletedRes.statusCode === 404,
      deleteTaskRes.statusCode
    );

    // Create extra tasks for filtering and summary
    // Task A: coding, high, due today
    await requestJson('http://localhost:5001/api/tasks', 'POST', {
      title: 'Solve LeetCode Graph Problem',
      category: 'coding',
      priority: 'high',
      due_date: `${todayStr} 18:00:00`
    }, token1);

    // Task B: fitness, low, overdue (due yesterday)
    const overdueTaskRes = await requestJson('http://localhost:5001/api/tasks', 'POST', {
      title: 'Run 5km at track',
      category: 'fitness',
      priority: 'low',
      due_date: `${yesterdayStr} 08:00:00`
    }, token1);

    // Task C: admin, completed
    const completedTaskRes = await requestJson('http://localhost:5001/api/tasks', 'POST', {
      title: 'Submit college scholarship form',
      category: 'admin',
      priority: 'medium',
      due_date: `${todayStr} 12:00:00`
    }, token1);
    await requestJson(`http://localhost:5001/api/tasks/${completedTaskRes.data?.data?.id}/complete`, 'POST', null, token1);

    // 9. Filter by status
    const filterPendingRes = await requestJson('http://localhost:5001/api/tasks?status=pending', 'GET', null, token1);
    const allArePending = filterPendingRes.data?.data?.every(t => t.status === 'pending');
    recordResult(
      9,
      'Filter by status=pending returns only pending tasks',
      filterPendingRes.statusCode === 200 && allArePending && filterPendingRes.data?.data?.length >= 2,
      filterPendingRes.statusCode
    );

    // 10. Filter by priority
    const filterHighRes = await requestJson('http://localhost:5001/api/tasks?priority=high', 'GET', null, token1);
    const allAreHigh = filterHighRes.data?.data?.every(t => t.priority === 'high');
    recordResult(
      10,
      'Filter by priority=high returns only high priority tasks',
      filterHighRes.statusCode === 200 && allAreHigh && filterHighRes.data?.data?.length >= 1,
      filterHighRes.statusCode
    );

    // 11. Filter by category
    const filterCodingRes = await requestJson('http://localhost:5001/api/tasks?category=coding', 'GET', null, token1);
    const allAreCoding = filterCodingRes.data?.data?.every(t => t.category === 'coding');
    recordResult(
      11,
      'Filter by category=coding returns only coding tasks',
      filterCodingRes.statusCode === 200 && allAreCoding && filterCodingRes.data?.data?.length >= 1,
      filterCodingRes.statusCode
    );

    // 12. Date filtering (start_date, end_date)
    const filterDateRes = await requestJson(`http://localhost:5001/api/tasks?start_date=${todayStr}&end_date=${todayStr}`, 'GET', null, token1);
    recordResult(
      12,
      'Date range filter returns tasks due within range',
      filterDateRes.statusCode === 200 && filterDateRes.data?.data?.length >= 2,
      filterDateRes.statusCode
    );

    // 13. Task summary
    const summaryRes = await requestJson('http://localhost:5001/api/tasks/summary', 'GET', null, token1);
    const summaryData = summaryRes.data?.data;
    recordResult(
      13,
      'Task summary returns today_total, today_completed, today_pending, overdue, high_priority_pending',
      summaryRes.statusCode === 200 &&
        typeof summaryData?.today_total === 'number' &&
        typeof summaryData?.today_completed === 'number' &&
        typeof summaryData?.today_pending === 'number' &&
        typeof summaryData?.overdue === 'number' &&
        typeof summaryData?.high_priority_pending === 'number',
      summaryRes.statusCode
    );

    // 14. Overdue calculation
    recordResult(
      14,
      'Task summary correctly detects overdue tasks',
      summaryData?.overdue >= 1,
      summaryData?.overdue
    );

    // 15. Invalid priority rejected (including 'urgent')
    const invalidPriorityRes = await requestJson('http://localhost:5001/api/tasks', 'POST', {
      title: 'Invalid priority task',
      priority: 'urgent'
    }, token1);
    recordResult(
      15,
      'Invalid priority "urgent" rejected with 400',
      invalidPriorityRes.statusCode === 400,
      invalidPriorityRes.statusCode
    );

    // 16. Invalid title rejected
    const invalidTitleRes = await requestJson('http://localhost:5001/api/tasks', 'POST', {
      title: '   ',
      priority: 'medium'
    }, token1);
    recordResult(
      16,
      'Empty/whitespace title rejected with 400',
      invalidTitleRes.statusCode === 400,
      invalidTitleRes.statusCode
    );

    // 16B. Task status transitions: pending -> cancelled and cancelled -> pending
    const transTaskRes = await requestJson('http://localhost:5001/api/tasks', 'POST', {
      title: 'Task for Transition Tests',
      priority: 'low'
    }, token1);
    const transTaskId = transTaskRes.data?.data?.id;

    // Transition pending -> cancelled
    const cancelRes = await requestJson(`http://localhost:5001/api/tasks/${transTaskId}`, 'PUT', { status: 'cancelled' }, token1);
    const isCancelled = cancelRes.statusCode === 200 && cancelRes.data?.data?.status === 'cancelled';

    // Transition cancelled -> pending (reopen)
    const reopenCancelledRes = await requestJson(`http://localhost:5001/api/tasks/${transTaskId}/reopen`, 'POST', null, token1);
    const isReopened = reopenCancelledRes.statusCode === 200 && reopenCancelledRes.data?.data?.status === 'pending';

    // Disallowed transition: complete then attempt to cancel directly (completed -> cancelled)
    await requestJson(`http://localhost:5001/api/tasks/${transTaskId}/complete`, 'POST', null, token1);
    const invalidTransitionRes = await requestJson(`http://localhost:5001/api/tasks/${transTaskId}`, 'PUT', { status: 'cancelled' }, token1);
    const isDisallowedRejected = invalidTransitionRes.statusCode === 400;

    // Rejecting legacy/unsupported statuses: todo and in_progress
    const rejectTodoRes = await requestJson(`http://localhost:5001/api/tasks`, 'POST', { title: 'Todo task', status: 'todo' }, token1);
    const rejectProgressRes = await requestJson(`http://localhost:5001/api/tasks`, 'POST', { title: 'In progress task', status: 'in_progress' }, token1);

    recordResult(
      '16-Transitions',
      'Status transitions enforced (pending->cancelled, cancelled->pending, completed->cancelled rejected, todo/in_progress rejected)',
      Boolean(isCancelled && isReopened && isDisallowedRejected && rejectTodoRes.statusCode === 400 && rejectProgressRes.statusCode === 400),
      invalidTransitionRes.statusCode
    );

    // 16C. Non-existent IDs return 404
    const nonExistentTaskRes = await requestJson('http://localhost:5001/api/tasks/99999999', 'GET', null, token1);
    const nonExistentHabitRes = await requestJson('http://localhost:5001/api/habits/99999999', 'GET', null, token1);
    recordResult(
      '16-InvalidIDs',
      'Non-existent task and habit IDs return 404 Not Found',
      nonExistentTaskRes.statusCode === 404 && nonExistentHabitRes.statusCode === 404,
      nonExistentTaskRes.statusCode
    );

    // ============================================================
    // HABITS TESTS (17 - 30)
    // ============================================================

    // 17. Create habit
    const createHabitRes = await requestJson('http://localhost:5001/api/habits', 'POST', {
      title: 'Study DSA 1 Hour',
      frequency: 'daily',
      target_days_per_week: 7,
      icon: 'code',
      color: '#6366f1'
    }, token1);
    const createdHabit = createHabitRes.data?.data;
    recordResult(
      17,
      'Create habit returns 201 with target_days_per_week and frequency',
      createHabitRes.statusCode === 201 && createdHabit?.title === 'Study DSA 1 Hour' && createdHabit?.target_days_per_week === 7,
      createHabitRes.statusCode
    );

    // 18. Get habits
    const getHabitsRes = await requestJson('http://localhost:5001/api/habits', 'GET', null, token1);
    recordResult(
      18,
      'Get habits returns 200 with list of active habits including computed fields',
      getHabitsRes.statusCode === 200 && Array.isArray(getHabitsRes.data?.data) && getHabitsRes.data?.data.length >= 1 && 'current_streak' in getHabitsRes.data?.data[0],
      getHabitsRes.statusCode
    );

    // 19. Get habit by ID
    const getHabitByIdRes = await requestJson(`http://localhost:5001/api/habits/${createdHabit.id}`, 'GET', null, token1);
    recordResult(
      19,
      'Get habit by ID returns 200 with habit details',
      getHabitByIdRes.statusCode === 200 && getHabitByIdRes.data?.data?.id === createdHabit.id,
      getHabitByIdRes.statusCode
    );

    // 20. Update habit
    const updateHabitRes = await requestJson(`http://localhost:5001/api/habits/${createdHabit.id}`, 'PUT', {
      title: 'Study Advanced DSA',
      target_days_per_week: 6
    }, token1);
    recordResult(
      20,
      'Update habit returns 200 with updated title and target_days_per_week',
      updateHabitRes.statusCode === 200 && updateHabitRes.data?.data?.title === 'Study Advanced DSA' && updateHabitRes.data?.data?.target_days_per_week === 6,
      updateHabitRes.statusCode
    );

    // 21. Archive habit
    const archiveHabitRes = await requestJson(`http://localhost:5001/api/habits/${createdHabit.id}/archive`, 'POST', null, token1);
    const getArchivedListRes = await requestJson('http://localhost:5001/api/habits?archived=true', 'GET', null, token1);
    recordResult(
      21,
      'Archive habit returns 200 and habit appears in archived list',
      archiveHabitRes.statusCode === 200 && archiveHabitRes.data?.data?.archived === true && getArchivedListRes.data?.data?.some(h => h.id === createdHabit.id),
      archiveHabitRes.statusCode
    );

    // 22. Unarchive habit
    const unarchiveHabitRes = await requestJson(`http://localhost:5001/api/habits/${createdHabit.id}/unarchive`, 'POST', null, token1);
    recordResult(
      22,
      'Unarchive habit returns 200 with archived=false',
      unarchiveHabitRes.statusCode === 200 && unarchiveHabitRes.data?.data?.archived === false,
      unarchiveHabitRes.statusCode
    );

    // 23. Log habit
    const logHabitRes = await requestJson(`http://localhost:5001/api/habits/${createdHabit.id}/log`, 'POST', {
      log_date: todayStr
    }, token1);
    recordResult(
      23,
      'Log habit returns 200 with logged status completed',
      logHabitRes.statusCode === 200 && logHabitRes.data?.data?.status === 'completed',
      logHabitRes.statusCode
    );

    // 24. Duplicate habit log handled correctly
    const dupLogRes = await requestJson(`http://localhost:5001/api/habits/${createdHabit.id}/log`, 'POST', {
      log_date: todayStr
    }, token1);
    recordResult(
      24,
      'Duplicate same-day habit log returns 409 Conflict',
      dupLogRes.statusCode === 409,
      dupLogRes.statusCode
    );

    // 25. Unlog habit
    const unlogRes = await requestJson(`http://localhost:5001/api/habits/${createdHabit.id}/unlog`, 'POST', {
      log_date: todayStr
    }, token1);
    const getAfterUnlog = await requestJson(`http://localhost:5001/api/habits/${createdHabit.id}`, 'GET', null, token1);
    recordResult(
      25,
      'Unlog habit returns 200 and completed_today becomes false',
      unlogRes.statusCode === 200 && getAfterUnlog.data?.data?.completed_today === false,
      unlogRes.statusCode
    );

    // Re-log today and insert logs for consecutive streak calculation
    await requestJson(`http://localhost:5001/api/habits/${createdHabit.id}/log`, 'POST', { log_date: todayStr }, token1);
    // Directly insert yesterday and day before yesterday logs to test consecutive streak
    const twoDaysAgoStr = getOffsetDateString(-2);
    const threeDaysAgoStr = getOffsetDateString(-3);
    await pool.query('INSERT IGNORE INTO habit_logs (habit_id, user_id, log_date, status) VALUES (?, ?, ?, "completed"), (?, ?, ?, "completed"), (?, ?, ?, "completed")', [
      createdHabit.id, user1.id, yesterdayStr,
      createdHabit.id, user1.id, twoDaysAgoStr,
      createdHabit.id, user1.id, threeDaysAgoStr
    ]);

    // 26. Habit streak calculation
    const streakRes = await requestJson(`http://localhost:5001/api/habits/${createdHabit.id}/streak`, 'GET', null, token1);
    const streakData = streakRes.data?.data;
    recordResult(
      26,
      'Habit streak calculation correctly counts consecutive completed days (4 days)',
      streakRes.statusCode === 200 && streakData?.current_streak === 4,
      streakData?.current_streak
    );

    // 27. Longest streak calculation
    recordResult(
      27,
      'Longest streak is at least equal to current streak',
      streakRes.statusCode === 200 && streakData?.longest_streak >= 4,
      streakData?.longest_streak
    );

    // 28. Weekly progress
    const progressRes = await requestJson(`http://localhost:5001/api/habits/${createdHabit.id}/progress`, 'GET', null, token1);
    const progressList = progressRes.data?.data;
    recordResult(
      28,
      'Weekly progress returns 7 calendar days with completed flags',
      progressRes.statusCode === 200 && Array.isArray(progressList) && progressList.length === 7 && progressList[6].is_today === true && progressList[6].completed === true,
      progressRes.statusCode
    );

    // 29. Habit summary
    const habitSummaryRes = await requestJson('http://localhost:5001/api/habits/summary', 'GET', null, token1);
    const habitSummary = habitSummaryRes.data?.data;
    recordResult(
      29,
      'Habit summary returns active_habits, completed_today, total_today, completion_rate_today, best_current_streak',
      habitSummaryRes.statusCode === 200 &&
        habitSummary?.active_habits >= 1 &&
        habitSummary?.completed_today >= 1 &&
        typeof habitSummary?.best_current_streak === 'number',
      habitSummaryRes.statusCode
    );

    // 30. Future habit log rejected
    const futureLogRes = await requestJson(`http://localhost:5001/api/habits/${createdHabit.id}/log`, 'POST', {
      log_date: tomorrowStr
    }, token1);
    recordResult(
      30,
      'Future habit log rejected with 400',
      futureLogRes.statusCode === 400,
      futureLogRes.statusCode
    );

    // ============================================================
    // SECURITY & CROSS-USER ISOLATION (31 - 37)
    // ============================================================

    // 31. Cross-user task read blocked
    const crossReadTaskRes = await requestJson(`http://localhost:5001/api/tasks/${createdTask.id}`, 'GET', null, token2);
    recordResult(
      31,
      'Cross-user task read blocked (403)',
      crossReadTaskRes.statusCode === 403,
      crossReadTaskRes.statusCode
    );

    // 32. Cross-user task update blocked
    const crossUpdateTaskRes = await requestJson(`http://localhost:5001/api/tasks/${createdTask.id}`, 'PUT', {
      title: 'Hacked task'
    }, token2);
    recordResult(
      32,
      'Cross-user task update blocked (403)',
      crossUpdateTaskRes.statusCode === 403,
      crossUpdateTaskRes.statusCode
    );

    // 33. Cross-user task delete blocked
    const crossDeleteTaskRes = await requestJson(`http://localhost:5001/api/tasks/${createdTask.id}`, 'DELETE', null, token2);
    recordResult(
      33,
      'Cross-user task delete blocked (403)',
      crossDeleteTaskRes.statusCode === 403,
      crossDeleteTaskRes.statusCode
    );

    // 34. Cross-user task completion blocked
    const crossCompleteTaskRes = await requestJson(`http://localhost:5001/api/tasks/${createdTask.id}/complete`, 'POST', null, token2);
    recordResult(
      34,
      'Cross-user task completion blocked (403)',
      crossCompleteTaskRes.statusCode === 403,
      crossCompleteTaskRes.statusCode
    );

    // 35. Cross-user habit read blocked
    const crossReadHabitRes = await requestJson(`http://localhost:5001/api/habits/${createdHabit.id}`, 'GET', null, token2);
    recordResult(
      35,
      'Cross-user habit read blocked (403)',
      crossReadHabitRes.statusCode === 403,
      crossReadHabitRes.statusCode
    );

    // 36. Cross-user habit update blocked
    const crossUpdateHabitRes = await requestJson(`http://localhost:5001/api/habits/${createdHabit.id}`, 'PUT', {
      title: 'Hacked habit'
    }, token2);
    recordResult(
      36,
      'Cross-user habit update blocked (403)',
      crossUpdateHabitRes.statusCode === 403,
      crossUpdateHabitRes.statusCode
    );

    // 37. Cross-user habit logging blocked
    const crossLogHabitRes = await requestJson(`http://localhost:5001/api/habits/${createdHabit.id}/log`, 'POST', {
      log_date: todayStr
    }, token2);
    recordResult(
      37,
      'Cross-user habit logging blocked (403)',
      crossLogHabitRes.statusCode === 403,
      crossLogHabitRes.statusCode
    );

    // ============================================================
    // REGRESSION TESTS (38 - 40)
    // ============================================================

    // 38. Existing Learning Tracker endpoint regression (subjects & dashboard summary)
    const learningSubjectsRes = await requestJson('http://localhost:5001/api/learning/subjects', 'GET', null, token1);
    recordResult(
      38,
      'Existing Learning Tracker subjects endpoint remains functional',
      learningSubjectsRes.statusCode === 200,
      learningSubjectsRes.statusCode
    );

    // 39. Existing Coding Tracker endpoint regression
    const codingStatsRes = await requestJson('http://localhost:5001/api/coding/stats', 'GET', null, token1);
    recordResult(
      39,
      'Existing Coding Tracker stats endpoint remains functional',
      codingStatsRes.statusCode === 200,
      codingStatsRes.statusCode
    );

    // 40. Dashboard summary remains functional and reflects tasks/habits
    const dashboardSummaryRes = await requestJson('http://localhost:5001/api/dashboard/summary', 'GET', null, token1);
    const dashSummaryData = dashboardSummaryRes.data?.data?.summary;
    recordResult(
      40,
      'Dashboard summary returns 200 with completed_tasks and completed_habits metrics without 500 errors',
      dashboardSummaryRes.statusCode === 200 &&
        typeof dashSummaryData?.completed_tasks === 'number' &&
        typeof dashSummaryData?.completed_habits === 'number',
      dashboardSummaryRes.statusCode
    );

  } catch (err) {
    console.error('Fatal error running verification:', err);
  }

  console.log('\n====================================================');
  console.log(` VERIFICATION SUMMARY: ${passed} PASSED | ${failed} FAILED`);
  console.log('====================================================');
  if (failedTests.length > 0) {
    console.log('Failed tests:', failedTests);
  }

  if (serverInstance) {
    serverInstance.close();
  }
  await pool.end();
  process.exit(failed === 0 ? 0 : 1);
}

runTasksHabitsTestSuite();
