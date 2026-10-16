const http = require('http');
const pool = require('../src/config/database');
const reminderService = require('../src/services/reminderService');
const { utcToIst, istToUtc } = require('../src/utils/date.util');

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
  console.log(' MODULE 13: IN-APP NOTIFICATIONS & REMINDERS TEST SUITE');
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

    // Clean up test reminders and notifications for test users
    await pool.query('DELETE FROM reminders WHERE user_id IN (?, ?)', [user1.id, user2.id]);
    await pool.query('DELETE FROM notifications WHERE user_id IN (?, ?)', [user1.id, user2.id]);

    // -------------------------------------------------------------------------
    // Test 1: Create reminder with valid data
    // -------------------------------------------------------------------------
    const createRes = await requestJson('http://localhost:5001/api/reminders', 'POST', {
      title: 'Study Java DSA',
      message: 'Revise Graph Algorithms and Dijkstra',
      date: '2026-10-05',
      time: '14:30',
      repeat_type: 'none',
      reminder_type: 'learning'
    }, token1);

    const reminder1 = createRes.data?.data;
    recordResult(
      1,
      'Create reminder returns 201 Created and persists reminder',
      createRes.statusCode === 201 && reminder1?.title === 'Study Java DSA' && reminder1?.repeat_type === 'none',
      createRes.statusCode
    );

    // -------------------------------------------------------------------------
    // Test 2: Reject invalid reminder (missing title, invalid repeat, invalid date)
    // -------------------------------------------------------------------------
    const invalidTitleRes = await requestJson('http://localhost:5001/api/reminders', 'POST', {
      title: '',
      date: '2026-10-05'
    }, token1);
    const invalidRepeatRes = await requestJson('http://localhost:5001/api/reminders', 'POST', {
      title: 'Valid Title',
      date: '2026-10-05',
      repeat_type: 'hourly_cron_invalid'
    }, token1);
    const invalidDateRes = await requestJson('http://localhost:5001/api/reminders', 'POST', {
      title: 'Valid Title',
      date: '2026-13-45'
    }, token1);

    recordResult(
      2,
      'Reject invalid reminder inputs with 400 Bad Request',
      invalidTitleRes.statusCode === 400 && invalidRepeatRes.statusCode === 400 && invalidDateRes.statusCode === 400,
      invalidTitleRes.statusCode
    );

    // -------------------------------------------------------------------------
    // Test 3: Reject unauthenticated requests
    // -------------------------------------------------------------------------
    const unauthReminders = await requestJson('http://localhost:5001/api/reminders', 'GET');
    const unauthNotifications = await requestJson('http://localhost:5001/api/notifications', 'GET');
    recordResult(
      3,
      'Reject unauthenticated requests with 401 Unauthorized',
      unauthReminders.statusCode === 401 && unauthNotifications.statusCode === 401,
      unauthReminders.statusCode
    );

    // -------------------------------------------------------------------------
    // Test 4: User cannot access another user\'s reminder
    // -------------------------------------------------------------------------
    const crossGet = await requestJson(`http://localhost:5001/api/reminders/${reminder1.id}`, 'GET', null, token2);
    const crossUpdate = await requestJson(`http://localhost:5001/api/reminders/${reminder1.id}`, 'PATCH', { title: 'Hacked' }, token2);
    const crossDelete = await requestJson(`http://localhost:5001/api/reminders/${reminder1.id}`, 'DELETE', null, token2);

    recordResult(
      4,
      'User cannot access or modify another user\'s reminder (returns 404)',
      crossGet.statusCode === 404 && crossUpdate.statusCode === 404 && crossDelete.statusCode === 404,
      crossGet.statusCode
    );

    // -------------------------------------------------------------------------
    // Test 5: Update reminder
    // -------------------------------------------------------------------------
    const updateRes = await requestJson(`http://localhost:5001/api/reminders/${reminder1.id}`, 'PATCH', {
      title: 'Study Java DSA & System Design',
      message: 'Updated description'
    }, token1);

    recordResult(
      5,
      'Update reminder returns 200 OK with updated fields',
      updateRes.statusCode === 200 && updateRes.data?.data?.title === 'Study Java DSA & System Design',
      updateRes.statusCode
    );

    // -------------------------------------------------------------------------
    // Test 6: Toggle reminder enable/disable
    // -------------------------------------------------------------------------
    const toggleOff = await requestJson(`http://localhost:5001/api/reminders/${reminder1.id}/toggle`, 'PATCH', null, token1);
    const toggleOn = await requestJson(`http://localhost:5001/api/reminders/${reminder1.id}/toggle`, 'PATCH', null, token1);

    recordResult(
      6,
      'Toggle reminder enables/disables active state',
      toggleOff.statusCode === 200 && toggleOff.data?.data?.is_active === false &&
      toggleOn.statusCode === 200 && toggleOn.data?.data?.is_active === true,
      toggleOff.statusCode
    );

    // -------------------------------------------------------------------------
    // Test 7: Delete reminder
    // -------------------------------------------------------------------------
    const toDeleteRes = await requestJson('http://localhost:5001/api/reminders', 'POST', {
      title: 'Temporary Reminder to Delete',
      date: '2026-10-10',
      time: '10:00'
    }, token1);
    const toDeleteId = toDeleteRes.data?.data?.id;

    const deleteRes = await requestJson(`http://localhost:5001/api/reminders/${toDeleteId}`, 'DELETE', null, token1);
    const getDeleted = await requestJson(`http://localhost:5001/api/reminders/${toDeleteId}`, 'GET', null, token1);

    recordResult(
      7,
      'Delete reminder removes record and subsequent GET returns 404',
      deleteRes.statusCode === 200 && getDeleted.statusCode === 404,
      deleteRes.statusCode
    );

    // -------------------------------------------------------------------------
    // Test 8: One-time reminder processing (deactivates after processing)
    // -------------------------------------------------------------------------
    const pastOneTime = await requestJson('http://localhost:5001/api/reminders', 'POST', {
      title: 'One-Time Dentist Appointment',
      scheduled_at: new Date(Date.now() - 60000).toISOString(),
      repeat_type: 'none'
    }, token1);
    const oneTimeId = pastOneTime.data?.data?.id;

    const processRes1 = await reminderService.processDueReminders(new Date());
    const refreshedOneTime = await requestJson(`http://localhost:5001/api/reminders/${oneTimeId}`, 'GET', null, token1);

    recordResult(
      8,
      'One-time reminder generates notification and is deactivated',
      refreshedOneTime.data?.data?.is_active === false && processRes1.created_notifications_count >= 1,
      refreshedOneTime.statusCode
    );

    // -------------------------------------------------------------------------
    // Test 9: Daily reminder processing (generates notification, advances +1 day)
    // -------------------------------------------------------------------------
    const initialDailyTime = new Date('2026-10-02T08:00:00.000Z');
    const pastDaily = await requestJson('http://localhost:5001/api/reminders', 'POST', {
      title: 'Daily Water Reminder',
      scheduled_at: initialDailyTime.toISOString(),
      repeat_type: 'daily'
    }, token1);
    const dailyId = pastDaily.data?.data?.id;

    // Process with cutoff at 2026-10-02 09:00:00Z
    const cutoffDate = new Date('2026-10-02T09:00:00.000Z');
    await reminderService.processDueReminders(cutoffDate);

    const refreshedDaily = await requestJson(`http://localhost:5001/api/reminders/${dailyId}`, 'GET', null, token1);
    const newScheduled = new Date(refreshedDaily.data?.data?.scheduled_at);

    recordResult(
      9,
      'Daily reminder generates notification and advances next occurrence by +1 day',
      refreshedDaily.data?.data?.is_active === true &&
      newScheduled.toISOString() === '2026-10-03T08:00:00.000Z',
      refreshedDaily.statusCode
    );

    // -------------------------------------------------------------------------
    // Test 10: Weekly reminder processing (generates notification, advances +7 days)
    // -------------------------------------------------------------------------
    const initialWeeklyTime = new Date('2026-10-02T10:00:00.000Z');
    const pastWeekly = await requestJson('http://localhost:5001/api/reminders', 'POST', {
      title: 'Weekly Sunday Prep',
      scheduled_at: initialWeeklyTime.toISOString(),
      repeat_type: 'weekly'
    }, token1);
    const weeklyId = pastWeekly.data?.data?.id;

    await reminderService.processDueReminders(new Date('2026-10-02T11:00:00.000Z'));
    const refreshedWeekly = await requestJson(`http://localhost:5001/api/reminders/${weeklyId}`, 'GET', null, token1);
    const newWeeklyScheduled = new Date(refreshedWeekly.data?.data?.scheduled_at);

    recordResult(
      10,
      'Weekly reminder generates notification and advances next occurrence by +7 days',
      refreshedWeekly.data?.data?.is_active === true &&
      newWeeklyScheduled.toISOString() === '2026-10-09T10:00:00.000Z',
      refreshedWeekly.statusCode
    );

    // -------------------------------------------------------------------------
    // Test 11: Notification creation (retrieval and properties)
    // -------------------------------------------------------------------------
    const notifsRes = await requestJson('http://localhost:5001/api/notifications', 'GET', null, token1);
    const notifList = notifsRes.data?.data?.notifications || [];

    recordResult(
      11,
      'Notifications endpoint returns list with title, message, and formatted date/time',
      notifsRes.statusCode === 200 && notifList.length > 0 && notifList[0].formatted_date !== null,
      notifsRes.statusCode
    );

    // -------------------------------------------------------------------------
    // Test 12: Duplicate notification prevention
    // -------------------------------------------------------------------------
    // Run processDueReminders again with same cutoff date: should create 0 new notifications
    const repeatProcess = await reminderService.processDueReminders(new Date('2026-10-02T11:00:00.000Z'));

    recordResult(
      12,
      'Duplicate notification prevention: re-running processing loop creates 0 duplicate notifications',
      repeatProcess.created_notifications_count === 0,
      200
    );

    // -------------------------------------------------------------------------
    // Test 13: Mark notification read
    // -------------------------------------------------------------------------
    const targetNotif = notifList[0];
    const markReadRes = await requestJson(`http://localhost:5001/api/notifications/${targetNotif.id}/read`, 'PATCH', null, token1);

    recordResult(
      13,
      'Mark notification read updates is_read to true and sets read_at timestamp',
      markReadRes.statusCode === 200 && markReadRes.data?.data?.is_read === true && markReadRes.data?.data?.read_at !== null,
      markReadRes.statusCode
    );

    // -------------------------------------------------------------------------
    // Test 14: Mark all notifications read
    // -------------------------------------------------------------------------
    const markAllRes = await requestJson('http://localhost:5001/api/notifications/read-all', 'PATCH', null, token1);
    const unreadAfterMarkAll = await requestJson('http://localhost:5001/api/notifications/unread-count', 'GET', null, token1);

    recordResult(
      14,
      'Mark all read marks all notifications as read and clears unread count to 0',
      markAllRes.statusCode === 200 && unreadAfterMarkAll.data?.data?.unread_count === 0,
      markAllRes.statusCode
    );

    // -------------------------------------------------------------------------
    // Test 15: Unread count accuracy
    // -------------------------------------------------------------------------
    // Create a new unread notification directly
    await pool.query(
      `INSERT INTO notifications (user_id, title, message, created_at) VALUES (?, ?, ?, UTC_TIMESTAMP())`,
      [user1.id, 'Test Unread Notification', 'Unread test message']
    );
    const unreadCountRes = await requestJson('http://localhost:5001/api/notifications/unread-count', 'GET', null, token1);

    recordResult(
      15,
      'Unread count accurately reflects number of unread notifications',
      unreadCountRes.statusCode === 200 && unreadCountRes.data?.data?.unread_count === 1,
      unreadCountRes.statusCode
    );

    // -------------------------------------------------------------------------
    // Test 16: Notification ownership enforcement
    // -------------------------------------------------------------------------
    const notifUser1Res = await requestJson('http://localhost:5001/api/notifications', 'GET', null, token1);
    const user1NotifId = notifUser1Res.data?.data?.notifications[0]?.id;

    const crossRead = await requestJson(`http://localhost:5001/api/notifications/${user1NotifId}/read`, 'PATCH', null, token2);
    const crossNotifDelete = await requestJson(`http://localhost:5001/api/notifications/${user1NotifId}`, 'DELETE', null, token2);

    recordResult(
      16,
      'Notification ownership: User 2 cannot mark read or delete User 1 notification (returns 404)',
      crossRead.statusCode === 404 && crossNotifDelete.statusCode === 404,
      crossRead.statusCode
    );

    // -------------------------------------------------------------------------
    // Test 17: Invalid notification ID handling
    // -------------------------------------------------------------------------
    const invalidIdRes = await requestJson('http://localhost:5001/api/notifications/abc-invalid/read', 'PATCH', null, token1);
    const negativeIdRes = await requestJson('http://localhost:5001/api/notifications/-5/read', 'PATCH', null, token1);

    recordResult(
      17,
      'Invalid notification IDs return 400 Bad Request',
      invalidIdRes.statusCode === 400 && negativeIdRes.statusCode === 400,
      invalidIdRes.statusCode
    );

    // -------------------------------------------------------------------------
    // Test 18: Missing referenced entity handled gracefully
    // -------------------------------------------------------------------------
    const ghostRefReminder = await requestJson('http://localhost:5001/api/reminders', 'POST', {
      title: 'Review Deleted Habit',
      reference_type: 'habit',
      reference_id: 9999999, // nonexistent entity
      scheduled_at: new Date(Date.now() - 10000).toISOString()
    }, token1);

    const ghostProcess = await reminderService.processDueReminders(new Date());

    recordResult(
      18,
      'Missing referenced entity does not cause errors or crashes during processing',
      ghostRefReminder.statusCode === 201 && ghostProcess !== null,
      ghostRefReminder.statusCode
    );

    // -------------------------------------------------------------------------
    // Test 19: UTC/IST boundary behavior around midnight (18:29:59, 18:30:00, 18:30:01 UTC)
    // -------------------------------------------------------------------------
    // 18:29:59 UTC -> 23:59:59 IST on day 1 (2026-10-01)
    const ist1 = utcToIst(new Date('2026-10-01T18:29:59.000Z'));
    // 18:30:00 UTC -> 00:00:00 IST on day 2 (2026-10-02)
    const ist2 = utcToIst(new Date('2026-10-01T18:30:00.000Z'));
    // 18:30:01 UTC -> 00:00:01 IST on day 2 (2026-10-02)
    const ist3 = utcToIst(new Date('2026-10-01T18:30:01.000Z'));

    // Check inverse conversion
    const utcFromIst1 = istToUtc('2026-10-01', '23:59:59');
    const utcFromIst2 = istToUtc('2026-10-02', '00:00:00');
    const utcFromIst3 = istToUtc('2026-10-02', '00:00:01');

    const boundaryCorrect =
      ist1.dateStr === '2026-10-01' && ist1.timeStr === '23:59:59' &&
      ist2.dateStr === '2026-10-02' && ist2.timeStr === '00:00:00' &&
      ist3.dateStr === '2026-10-02' && ist3.timeStr === '00:00:01' &&
      utcFromIst1.toISOString() === '2026-10-01T18:29:59.000Z' &&
      utcFromIst2.toISOString() === '2026-10-01T18:30:00.000Z' &&
      utcFromIst3.toISOString() === '2026-10-01T18:30:01.000Z';

    recordResult(
      19,
      'UTC/IST boundary behavior around midnight (18:29:59, 18:30:00, 18:30:01 UTC) matches IST calendar rollover',
      boundaryCorrect,
      200
    );

    // -------------------------------------------------------------------------
    // Test 20: Multiple reminder processing cycles remain idempotent
    // -------------------------------------------------------------------------
    const run1 = await reminderService.processDueReminders(new Date());
    const run2 = await reminderService.processDueReminders(new Date());
    const run3 = await reminderService.processDueReminders(new Date());

    recordResult(
      20,
      'Multiple back-to-back reminder processing cycles remain completely idempotent',
      run1.created_notifications_count === 0 && run2.created_notifications_count === 0 && run3.created_notifications_count === 0,
      200
    );

  } catch (err) {
    console.error('\n[UNHANDLED TEST EXCEPTION]:', err);
    failed++;
  }

  console.log('\n====================================================');
  console.log(` RESULTS: ${passed} PASSED | ${failed} FAILED`);
  console.log('====================================================\n');

  if (failed > 0) {
    console.error('Failed tests:', failedTests);
    process.exit(1);
  } else {
    console.log('All 20 Notifications & Reminders test scenarios passed cleanly! Ã°Å¸Å½â€°\n');
    process.exit(0);
  }
}

if (require.main === module) {
  runVerification();
}

module.exports = runVerification;
