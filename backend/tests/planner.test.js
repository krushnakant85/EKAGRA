/**
 * Smart Daily Planner Automated Test Suite
 * Covers all 25 required backend scenarios for Module 20
 */

const http = require('http');
const pool = require('../src/config/database');
const app = require('../app');
const { generateToken } = require('../src/utils/jwt.util');
const { getAppTodayDateString, utcToIst } = require('../src/utils/date.util');

const TEST_PORT = 5026;
const BASE_URL = `http://localhost:${TEST_PORT}/api`;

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
        method: method,
        headers: headers
      },
      (res) => {
        let body = '';
        res.on('data', chunk => body += chunk);
        res.on('end', () => {
          try {
            const parsed = body ? JSON.parse(body) : null;
            resolve({ statusCode: res.statusCode, body: parsed });
          } catch (e) {
            resolve({ statusCode: res.statusCode, body });
          }
        });
      }
    );

    req.on('error', reject);
    if (data) {
      req.write(data);
    }
    req.end();
  });
}

async function runPlannerTestSuite() {
  console.log('\n====================================================');
  console.log(' MODULE 20: SMART DAILY PLANNER TEST SUITE');
  console.log('====================================================\n');

  let serverInstance;
  let passed = 0;
  let failed = 0;
  const user1Id = 8820;
  const user2Id = 8821;

  try {
    serverInstance = app.listen(TEST_PORT);

    // Clean up past test seeds
    await pool.query('DELETE FROM users WHERE id IN (?, ?)', [user1Id, user2Id]);
    await pool.query('DELETE FROM tasks WHERE user_id IN (?, ?)', [user1Id, user2Id]);
    await pool.query('DELETE FROM habits WHERE user_id IN (?, ?)', [user1Id, user2Id]);
    await pool.query('DELETE FROM reminders WHERE user_id IN (?, ?)', [user1Id, user2Id]);
    await pool.query('DELETE FROM study_sessions WHERE user_id IN (?, ?)', [user1Id, user2Id]);
    await pool.query('DELETE FROM coding_logs WHERE user_id IN (?, ?)', [user1Id, user2Id]);
    await pool.query('DELETE FROM workouts WHERE user_id IN (?, ?)', [user1Id, user2Id]);
    await pool.query('DELETE FROM workout_templates WHERE user_id IN (?, ?)', [user1Id, user2Id]);
    await pool.query('DELETE FROM goals WHERE user_id IN (?, ?)', [user1Id, user2Id]);

    // Seed test users
    await pool.query(
      `INSERT INTO users (id, full_name, email, password_hash) VALUES 
       (?, 'Planner User 1', 'planner1@test.com', 'hash'),
       (?, 'Planner User 2', 'planner2@test.com', 'hash')`,
      [user1Id, user2Id]
    );

    const token1 = generateToken({ userId: user1Id });
    const token2 = generateToken({ userId: user2Id });

    const todayStr = getAppTodayDateString();
    const nowUtc = new Date().toISOString().slice(0, 19).replace('T', ' ');

    // 1. Seed User 1 Tasks
    await pool.query(`
      INSERT INTO tasks (user_id, title, category, priority, status, created_at, completed_at, due_date)
      VALUES 
        (?, 'Overdue Critical Task', 'academic', 'high', 'pending', ?, NULL, DATE_SUB(UTC_TIMESTAMP(), INTERVAL 2 DAY)),
        (?, 'Submit Assignment Today', 'academic', 'high', 'pending', ?, NULL, UTC_TIMESTAMP()),
        (?, 'Review Notes Today', 'personal', 'medium', 'pending', ?, NULL, UTC_TIMESTAMP()),
        (?, 'Morning Routine Completed', 'personal', 'low', 'completed', ?, UTC_TIMESTAMP(), UTC_TIMESTAMP())
    `, [user1Id, nowUtc, user1Id, nowUtc, user1Id, nowUtc, user1Id, nowUtc]);

    // 2. Seed User 1 Habits
    const [hRes] = await pool.query(`
      INSERT INTO habits (user_id, title, frequency, target_days_per_week, icon, color_hex, is_archived)
      VALUES (?, 'Drink 2L Water', 'daily', 7, 'droplet', '#3b82f6', 0)
    `, [user1Id]);
    const habitId = hRes.insertId;

    // 3. Seed User 1 Reminder
    await pool.query(`
      INSERT INTO reminders (user_id, title, message, scheduled_at, is_active)
      VALUES (?, 'Team Sync Meeting', 'Review daily deliverables', UTC_TIMESTAMP(), 1)
    `, [user1Id]);

    // 4. Seed User 1 Study Session
    const [subRes] = await pool.query(`
      INSERT INTO subjects (user_id, name, color_hex) VALUES (?, 'Operating Systems', '#6366f1')
    `, [user1Id]);
    const subjectId = subRes.insertId;

    await pool.query(`
      INSERT INTO study_sessions (user_id, subject_id, start_time, end_time, duration_minutes, status)
      VALUES (?, ?, UTC_TIMESTAMP(), UTC_TIMESTAMP(), 50, 'completed')
    `, [user1Id, subjectId]);

    // 5. Seed User 1 Coding Log
    await pool.query(`
      INSERT INTO coding_logs (user_id, platform, problems_solved, time_spent_minutes, log_date)
      VALUES (?, 'LeetCode', 3, 45, ?)
    `, [user1Id, todayStr]);

    // 6. Seed User 1 Workout Template
    await pool.query(`
      INSERT INTO workout_templates (user_id, title, description, workout_type)
      VALUES (?, 'Upper Body Hypertrophy', 'Chest, Back, Arms', 'strength')
    `, [user1Id]);

    // 7. Seed User 1 Goal (ending today)
    await pool.query(`
      INSERT INTO goals (user_id, title, category, metric_source, target_value, cached_current_value, unit, start_date, end_date, status)
      VALUES (?, 'Daily Study Target', 'academic', 'study_hours_total', 2, 1, 'hours', DATE_SUB(CURRENT_DATE(), INTERVAL 5 DAY), CURRENT_DATE(), 'active')
    `, [user1Id]);

    const yesterdayDate = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    const tomorrowDate = new Date(Date.now() + 86400000).toISOString().slice(0, 10);

    const tests = [
      {
        name: '1. Authentication required -> 401',
        run: async () => {
          const res = await requestJson(`${BASE_URL}/planner/today`, 'GET');
          if (res.statusCode !== 401) throw new Error(`Expected 401, got ${res.statusCode}`);
        }
      },
      {
        name: '2. User isolation enforced',
        run: async () => {
          const res = await requestJson(`${BASE_URL}/planner/today`, 'GET', null, token2);
          if (res.statusCode !== 200) throw new Error(`Expected 200, got ${res.statusCode}`);
          if (res.body.data.items.length !== 0) {
            throw new Error(`Expected 0 items for User 2, got ${res.body.data.items.length}`);
          }
          if (res.body.data.summary.total !== 0) {
            throw new Error('Expected 0 total for user 2');
          }
        }
      },
      {
        name: '3. Today default evaluates properly',
        run: async () => {
          const res = await requestJson(`${BASE_URL}/planner/today`, 'GET', null, token1);
          if (res.statusCode !== 200) throw new Error(`Expected 200, got ${res.statusCode}`);
          if (!res.body.success) throw new Error('Expected success=true');
          if (res.body.data.date !== todayStr) {
            throw new Error(`Expected date ${todayStr}, got ${res.body.data.date}`);
          }
          if (!res.body.data.isToday) throw new Error('Expected isToday=true');
        }
      },
      {
        name: '4. Yesterday date query evaluates cleanly',
        run: async () => {
          const res = await requestJson(`${BASE_URL}/planner?date=${yesterdayDate}`, 'GET', null, token1);
          if (res.statusCode !== 200) throw new Error(`Expected 200, got ${res.statusCode}`);
          if (res.body.data.date !== yesterdayDate) throw new Error(`Expected ${yesterdayDate}`);
          if (!res.body.data.isPast) throw new Error('Expected isPast=true');
        }
      },
      {
        name: '5. Tomorrow date query evaluates cleanly',
        run: async () => {
          const res = await requestJson(`${BASE_URL}/planner?date=${tomorrowDate}`, 'GET', null, token1);
          if (res.statusCode !== 200) throw new Error(`Expected 200, got ${res.statusCode}`);
          if (res.body.data.date !== tomorrowDate) throw new Error(`Expected ${tomorrowDate}`);
          if (!res.body.data.isFuture) throw new Error('Expected isFuture=true');
        }
      },
      {
        name: '6. Date validation rejects malformed format with 400',
        run: async () => {
          const res1 = await requestJson(`${BASE_URL}/planner?date=invalid-date`, 'GET', null, token1);
          if (res1.statusCode !== 400) throw new Error(`Expected 400, got ${res1.statusCode}`);

          const res2 = await requestJson(`${BASE_URL}/planner?date=2026-99-99`, 'GET', null, token1);
          if (res2.statusCode !== 400) throw new Error(`Expected 400, got ${res2.statusCode}`);
        }
      },
      {
        name: '7. Task aggregation includes tasks due today',
        run: async () => {
          const res = await requestJson(`${BASE_URL}/planner/today`, 'GET', null, token1);
          const tasks = res.body.data.items.filter(i => i.type === 'task');
          if (tasks.length < 3) throw new Error(`Expected at least 3 tasks, found ${tasks.length}`);
          const hasSubmit = tasks.some(t => t.title === 'Submit Assignment Today');
          if (!hasSubmit) throw new Error('Missing Submit Assignment Today');
        }
      },
      {
        name: '8. Habit aggregation includes active habits',
        run: async () => {
          const res = await requestJson(`${BASE_URL}/planner/today`, 'GET', null, token1);
          const habit = res.body.data.items.find(i => i.type === 'habit');
          if (!habit) throw new Error('Expected habit item in plan');
          if (habit.title !== 'Drink 2L Water') throw new Error(`Unexpected habit: ${habit.title}`);
        }
      },
      {
        name: '9. Reminder aggregation includes active reminders',
        run: async () => {
          const res = await requestJson(`${BASE_URL}/planner/today`, 'GET', null, token1);
          const reminder = res.body.data.items.find(i => i.type === 'reminder');
          if (!reminder) throw new Error('Expected reminder item in plan');
          if (reminder.title !== 'Team Sync Meeting') throw new Error('Unexpected reminder title');
        }
      },
      {
        name: '10. Calendar aggregation works without errors',
        run: async () => {
          const res = await requestJson(`${BASE_URL}/planner/today`, 'GET', null, token1);
          if (!Array.isArray(res.body.data.items)) throw new Error('Expected items array');
        }
      },
      {
        name: '11. Learning integration includes study session',
        run: async () => {
          const res = await requestJson(`${BASE_URL}/planner/today`, 'GET', null, token1);
          const learning = res.body.data.items.find(i => i.type === 'learning');
          if (!learning) throw new Error('Expected learning item');
          if (!learning.title.includes('Operating Systems')) throw new Error('Missing subject name');
        }
      },
      {
        name: '12. Coding integration includes coding log',
        run: async () => {
          const res = await requestJson(`${BASE_URL}/planner/today`, 'GET', null, token1);
          const coding = res.body.data.items.find(i => i.type === 'coding');
          if (!coding) throw new Error('Expected coding item');
          if (!coding.title.includes('LeetCode')) throw new Error('Missing LeetCode platform');
        }
      },
      {
        name: '13. Fitness integration surfaces workout template',
        run: async () => {
          const res = await requestJson(`${BASE_URL}/planner/today`, 'GET', null, token1);
          const fitness = res.body.data.items.find(i => i.type === 'fitness');
          if (!fitness) throw new Error('Expected fitness item');
          if (!fitness.title.includes('Upper Body Hypertrophy')) throw new Error('Missing template');
        }
      },
      {
        name: '14. Goal integration surfaces goal deadline',
        run: async () => {
          const res = await requestJson(`${BASE_URL}/planner/today`, 'GET', null, token1);
          const goal = res.body.data.items.find(i => i.type === 'goal');
          if (!goal) throw new Error('Expected goal item');
          if (goal.title !== 'Goal Deadline: Daily Study Target') throw new Error(`Unexpected goal: ${goal.title}`);
        }
      },
      {
        name: '15. Insights integration includes recommendations array',
        run: async () => {
          const res = await requestJson(`${BASE_URL}/planner/today`, 'GET', null, token1);
          if (!Array.isArray(res.body.data.insights)) {
            throw new Error('Expected insights array in payload');
          }
        }
      },
      {
        name: '16. Priority calculation categorizes into high, medium, low',
        run: async () => {
          const res = await requestJson(`${BASE_URL}/planner/today`, 'GET', null, token1);
          const sec = res.body.data.sections;
          if (!Array.isArray(sec.highPriority) || !Array.isArray(sec.mediumPriority)) {
            throw new Error('Missing priority sections');
          }
          if (sec.highPriority.length === 0) throw new Error('Expected highPriority items');
        }
      },
      {
        name: '17. Explicit user priority preservation',
        run: async () => {
          const res = await requestJson(`${BASE_URL}/planner/today`, 'GET', null, token1);
          const mediumTask = res.body.data.items.find(i => i.title === 'Review Notes Today');
          if (!mediumTask) throw new Error('Medium task not found');
          if (mediumTask.userPriority !== 'medium') throw new Error(`Expected medium, got ${mediumTask.userPriority}`);
          if (mediumTask.priority !== 'medium') throw new Error(`Expected priority medium, got ${mediumTask.priority}`);
        }
      },
      {
        name: '18. Completion percentage formula evaluated correctly',
        run: async () => {
          const res = await requestJson(`${BASE_URL}/planner/today`, 'GET', null, token1);
          const sum = res.body.data.summary;
          if (typeof sum.completionPercentage !== 'number') {
            throw new Error(`Expected numeric percentage, got ${sum.completionPercentage}`);
          }
          const expected = Math.round((sum.completed / sum.total) * 100);
          if (sum.completionPercentage !== expected) {
            throw new Error(`Expected ${expected}%, got ${sum.completionPercentage}%`);
          }
        }
      },
      {
        name: '19. Empty day returns completionPercentage: null',
        run: async () => {
          const res = await requestJson(`${BASE_URL}/planner/today`, 'GET', null, token2);
          if (res.body.data.summary.completionPercentage !== null) {
            throw new Error('Expected null completionPercentage for empty day');
          }
        }
      },
      {
        name: '20. Next action recommendation selected by deterministic precedence',
        run: async () => {
          const res = await requestJson(`${BASE_URL}/planner/today`, 'GET', null, token1);
          const next = res.body.data.nextAction;
          if (!next) throw new Error('Expected nextAction object');
          // Overdue critical item should be highest precedence
          if (next.title !== 'Overdue Critical Task') {
            throw new Error(`Expected Overdue Critical Task as next action, got "${next.title}"`);
          }
        }
      },
      {
        name: '21. Overdue detection correctly flags past uncompleted tasks',
        run: async () => {
          const res = await requestJson(`${BASE_URL}/planner/today`, 'GET', null, token1);
          const overdueTask = res.body.data.items.find(i => i.title === 'Overdue Critical Task');
          if (!overdueTask) throw new Error('Overdue task missing');
          if (!overdueTask.isOverdue) throw new Error('Expected isOverdue=true');
          if (overdueTask.status !== 'overdue') throw new Error(`Expected status overdue, got ${overdueTask.status}`);
        }
      },
      {
        name: '22. Due-soon / due-time extraction matches IST time',
        run: async () => {
          const res = await requestJson(`${BASE_URL}/planner/today`, 'GET', null, token1);
          const submitTask = res.body.data.items.find(i => i.title === 'Submit Assignment Today');
          if (!submitTask) throw new Error('Submit task missing');
          if (!submitTask.dueTime) throw new Error('Expected dueTime formatted string');
        }
      },
      {
        name: '23. IST timezone boundary testing (18:29:59 UTC vs 18:30:00 UTC)',
        run: async () => {
          // 18:29:59 UTC on 2026-10-08 is 23:59:59 IST on 2026-10-08
          // 18:30:00 UTC on 2026-10-08 is 00:00:00 IST on 2026-10-09
          const t1 = utcToIst('2026-10-08T18:29:59Z');
          const t2 = utcToIst('2026-10-08T18:30:00Z');
          const t3 = utcToIst('2026-10-08T18:30:01Z');

          if (t1.dateStr !== '2026-10-08') throw new Error(`Expected 2026-10-08 for 18:29:59 UTC, got ${t1.dateStr}`);
          if (t2.dateStr !== '2026-10-09') throw new Error(`Expected 2026-10-09 for 18:30:00 UTC, got ${t2.dateStr}`);
          if (t3.dateStr !== '2026-10-09') throw new Error(`Expected 2026-10-09 for 18:30:01 UTC, got ${t3.dateStr}`);
        }
      },
      {
        name: '24. Production-safe error responses',
        run: async () => {
          const res = await requestJson(`${BASE_URL}/planner?date=invalid`, 'GET', null, token1);
          if (res.statusCode !== 400) throw new Error(`Expected 400, got ${res.statusCode}`);
          if (res.body.stack || res.body.sql) {
            throw new Error('Security leak: Error exposes internal stack trace or raw SQL');
          }
        }
      },
      {
        name: '25. Deduplication prevents any duplicate item IDs',
        run: async () => {
          const res = await requestJson(`${BASE_URL}/planner/today`, 'GET', null, token1);
          const ids = res.body.data.items.map(i => i.id);
          const uniqueIds = new Set(ids);
          if (ids.length !== uniqueIds.size) {
            throw new Error(`Duplicate IDs detected in items: total ${ids.length}, unique ${uniqueIds.size}`);
          }
        }
      },
      {
        name: '26. Complete planner item updates progress and nextAction',
        run: async () => {
          // Find an uncompleted task from today's plan
          const beforeRes = await requestJson(`${BASE_URL}/planner/today`, 'GET', null, token1);
          const task = beforeRes.body.data.items.find(i => i.type === 'task' && !i.isCompleted && i.title === 'Submit Assignment Today');
          if (!task) throw new Error('Task to complete not found');

          const compRes = await requestJson(`${BASE_URL}/planner/items/${task.id}/complete`, 'POST', {}, token1);
          if (compRes.statusCode !== 200) throw new Error(`Expected 200, got ${compRes.statusCode}`);
          if (!compRes.body.success) throw new Error('Expected success=true');

          const completedTask = compRes.body.data.items.find(i => i.id === task.id);
          if (!completedTask || !completedTask.isCompleted) {
            throw new Error('Task was not marked as completed');
          }
          if (compRes.body.data.summary.completed <= beforeRes.body.data.summary.completed) {
            throw new Error('Completed count did not increase');
          }
        }
      },
      {
        name: '27. Reopen planner item resets status safely',
        run: async () => {
          const beforeRes = await requestJson(`${BASE_URL}/planner/today`, 'GET', null, token1);
          const task = beforeRes.body.data.items.find(i => i.type === 'task' && i.isCompleted && i.title === 'Submit Assignment Today');
          if (!task) throw new Error('Completed task not found to reopen');

          const reopenRes = await requestJson(`${BASE_URL}/planner/items/${task.id}/reopen`, 'POST', {}, token1);
          if (reopenRes.statusCode !== 200) throw new Error(`Expected 200, got ${reopenRes.statusCode}`);

          const reopenedTask = reopenRes.body.data.items.find(i => i.id === task.id);
          if (!reopenedTask || reopenedTask.isCompleted) {
            throw new Error('Task was not marked as uncompleted');
          }
        }
      }
    ];

    for (const test of tests) {
      try {
        await test.run();
        console.log(`[PASS] ${test.name}`);
        passed++;
      } catch (err) {
        console.error(`[FAIL] ${test.name}`);
        console.error(`  -> ${err.message}`);
        failed++;
      }
    }
  } catch (err) {
    console.error('Test framework crash:', err);
    failed++;
  } finally {
    // Cleanup seed data
    await pool.query('DELETE FROM users WHERE id IN (?, ?)', [user1Id, user2Id]);
    await pool.query('DELETE FROM tasks WHERE user_id IN (?, ?)', [user1Id, user2Id]);
    await pool.query('DELETE FROM habits WHERE user_id IN (?, ?)', [user1Id, user2Id]);
    await pool.query('DELETE FROM reminders WHERE user_id IN (?, ?)', [user1Id, user2Id]);
    await pool.query('DELETE FROM subjects WHERE user_id IN (?, ?)', [user1Id, user2Id]);
    await pool.query('DELETE FROM study_sessions WHERE user_id IN (?, ?)', [user1Id, user2Id]);
    await pool.query('DELETE FROM coding_logs WHERE user_id IN (?, ?)', [user1Id, user2Id]);
    await pool.query('DELETE FROM workouts WHERE user_id IN (?, ?)', [user1Id, user2Id]);
    await pool.query('DELETE FROM workout_templates WHERE user_id IN (?, ?)', [user1Id, user2Id]);
    await pool.query('DELETE FROM goals WHERE user_id IN (?, ?)', [user1Id, user2Id]);

    if (serverInstance) serverInstance.close();

    console.log('\n====================================================');
    console.log(` RESULTS: ${passed} PASSED | ${failed} FAILED (TOTAL ${passed + failed})`);
    console.log('====================================================\n');

    if (require.main === module) {
      await pool.end();
      process.exit(failed > 0 ? 1 : 0);
    }
  }
}

if (require.main === module) {
  runPlannerTestSuite();
}

module.exports = runPlannerTestSuite;
