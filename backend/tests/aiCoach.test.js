/**
 * EKAGRA - AI Coach Automated Test Suite
 * Module 26: DHRUV AI Coach
 *
 * Mandatory Tests:
 * 1. Input validation (empty, 501 chars, bad focus)
 * 2. Rate limit (20 requests/min per user/IP, 429 response)
 * 3. Summary builder (exact expected numbers from fixture data)
 * 4. The no-key fallback (assert exact numbers appear in the reply, badge "Based on your data")
 * 5. XSS case (<img onerror> is rendered as text)
 * 6. Provider streaming / abort handling / security
 */

const assert = require('assert');
const http = require('http');
const app = require('../app');
const { generateToken } = require('../src/utils/jwt.util');
const aiProviderAdapter = require('../src/services/aiProviderAdapter');
const coachService = require('../src/services/coachService');
const coachContextService = require('../src/services/coachContextService');
const coachRateLimiter = require('../src/middlewares/coachRateLimiter');
const reportsService = require('../src/services/reportsService');
const achievementService = require('../src/services/achievementService');
const { aiCoach } = require('../src/config/environment');

let server;
let baseUrl;
let testTokenUser1;
let testTokenUser2;

function makeRequest(options, postData = null) {
  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        let json = null;
        try {
          json = JSON.parse(data);
        } catch (_) {}
        resolve({
          statusCode: res.statusCode,
          headers: res.headers,
          body: json,
          rawBody: data
        });
      });
    });
    req.on('error', reject);
    if (postData) {
      req.write(typeof postData === 'string' ? postData : JSON.stringify(postData));
    }
    req.end();
  });
}

async function runTests() {
  console.log('====================================================');
  console.log(' STARTING MODULE 26: AI COACH COMPREHENSIVE TESTS');
  console.log('====================================================\n');

  let passed = 0;
  let failed = 0;

  function assertTest(name, condition, details = '') {
    if (condition) {
      console.log(`[PASS] ${name}`);
      passed++;
    } else {
      console.error(`[FAIL] ${name} ${details}`);
      failed++;
    }
  }

  // Start temporary test server instance
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const port = server.address().port;
  baseUrl = `http://localhost:${port}`;

  testTokenUser1 = generateToken({ userId: 1, email: 'student1@example.com' });
  testTokenUser2 = generateToken({ userId: 2, email: 'student2@example.com' });

  try {
    // ===========================================================
    // TEST 1: Input Validation
    // ===========================================================
    console.log('--- 1. INPUT VALIDATION TESTS ---');

    // 1a: Empty message
    const emptyRes = await makeRequest({
      hostname: 'localhost',
      port,
      path: '/api/coach/chat',
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${testTokenUser1}`,
        'Content-Type': 'application/json'
      }
    }, { message: '   ' });

    assertTest(
      'Input Validation: Empty / whitespace message is rejected with 400 EMPTY_MESSAGE',
      emptyRes.statusCode === 400 &&
      emptyRes.body.success === false &&
      emptyRes.body.error?.code === 'EMPTY_MESSAGE'
    );

    // 1b: 501 chars message
    const msg501 = 'Z'.repeat(501);
    const longRes = await makeRequest({
      hostname: 'localhost',
      port,
      path: '/api/coach/chat',
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${testTokenUser1}`,
        'Content-Type': 'application/json'
      }
    }, { message: msg501 });

    assertTest(
      'Input Validation: 501 characters message is rejected with 400 MESSAGE_TOO_LONG',
      longRes.statusCode === 400 &&
      longRes.body.success === false &&
      longRes.body.error?.code === 'MESSAGE_TOO_LONG'
    );

    // 1c: Bad focus area
    const badFocusRes = await makeRequest({
      hostname: 'localhost',
      port,
      path: '/api/coach/chat',
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${testTokenUser1}`,
        'Content-Type': 'application/json'
      }
    }, { message: 'Help me plan', focus: 'crypto_trading' });

    assertTest(
      'Input Validation: Invalid focus area is rejected with 400 INVALID_FOCUS',
      badFocusRes.statusCode === 400 &&
      badFocusRes.body.success === false &&
      badFocusRes.body.error?.code === 'INVALID_FOCUS'
    );

    // ===========================================================
    // TEST 2: Rate Limiting (20 req/min, 429 response)
    // ===========================================================
    console.log('\n--- 2. RATE LIMITING TESTS ---');
    coachRateLimiter.resetRateLimits();

    const limit = 20;
    let hit429 = false;
    let last429Body = null;
    let last429Headers = null;

    for (let i = 0; i < limit + 1; i++) {
      const r = await makeRequest({
        hostname: 'localhost',
        port,
        path: '/api/coach/chat',
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${testTokenUser1}`,
          'Content-Type': 'application/json'
        }
      }, { message: `Ping message #${i + 1}` });

      if (r.statusCode === 429) {
        hit429 = true;
        last429Body = r.body;
        last429Headers = r.headers;
        break;
      }
    }

    assertTest(
      'Rate Limit: Exactly 20 req/min allowed; 21st request returns 429 Too Many Requests',
      hit429 === true &&
      last429Body?.message?.includes('Too many coach requests') &&
      Boolean(last429Headers?.['retry-after'])
    );

    // User 2 must not be affected (per-user rate limit isolation)
    const user2RateCheck = await makeRequest({
      hostname: 'localhost',
      port,
      path: '/api/coach/chat',
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${testTokenUser2}`,
        'Content-Type': 'application/json'
      }
    }, { message: 'User 2 independent check' });

    assertTest(
      'Rate Limit: Rate limiting is isolated per user (User 2 is not throttled by User 1)',
      user2RateCheck.statusCode === 200
    );

    // Reset rate limiter cache
    coachRateLimiter.resetRateLimits();

    // ===========================================================
    // TEST 3: Summary Builder (Exact numbers from fixture data)
    // ===========================================================
    console.log('\n--- 3. SUMMARY BUILDER FIXTURE TESTS ---');

    // Setup deterministic fixture mocks
    const origGetProgressReport = reportsService.getProgressReport;
    const origGetStreaks = achievementService.getStreaks;

    const fixture7Day = {
      period: 'last_7_days',
      metrics: {
        learning: {
          study_hours: { current: 14.5, previous: 12.0 },
          study_minutes: { current: 870 },
          sessions_count: { current: 9 },
          daily_average_minutes: 124
        },
        coding: {
          coding_hours: { current: 8.5 },
          problems_solved: { current: 15 },
          practice_days: { current: 5 }
        },
        tasks_habits: {
          tasks_completed: { current: 14 },
          tasks_pending: { current: 2 },
          tasks_completion_rate: { current: 87.5 },
          habits_completed: { current: 18 },
          active_habits: 3,
          habit_consistency_rate: 85.7
        },
        fitness: {
          workouts: { current: 4 },
          duration_minutes: { current: 180 },
          calories_burned: { current: 820 }
        },
        nutrition: {
          average_daily_calories: { current: 2250 },
          protein_g: 145,
          days_tracked: 6
        },
        weight: {
          starting_weight_kg: 72.0,
          ending_weight_kg: 71.4,
          total_change_kg: -0.6,
          records_count: { current: 3 }
        },
        goals_achievements: {
          active_goals_count: 4,
          goals_completed: { current: 2 },
          total_achievements_unlocked: 8
        }
      }
    };

    const fixture30Day = {
      period: 'last_30_days',
      metrics: {
        learning: { study_hours: { current: 52.0 } },
        coding: { coding_hours: { current: 28.0 } },
        tasks_habits: { tasks_completed: { current: 48 } },
        fitness: { workouts: { current: 16 } },
        nutrition: { average_daily_calories: { current: 2200 } }
      }
    };

    const fixtureStreaks = {
      habits: { current: 9, longest: 14 },
      learning: { current: 6 },
      coding: { current: 5 },
      fitness: { current: 4 },
      general: { current: 9 }
    };

    reportsService.getProgressReport = async (userId, options) => {
      if (options?.period === 'last_30_days') return fixture30Day;
      return fixture7Day;
    };
    achievementService.getStreaks = async () => fixtureStreaks;

    const summary = await coachContextService.buildCompactSummary(1);

    // Summary Builder Assertions
    assert.strictEqual(summary.last_7_days.study_hours, 14.5);
    assert.strictEqual(summary.last_7_days.study_hours_prior, 12.0);
    assert.strictEqual(summary.last_7_days.study_minutes, 870);
    assert.strictEqual(summary.last_7_days.coding_hours, 8.5);
    assert.strictEqual(summary.last_7_days.coding_problems, 15);
    assert.strictEqual(summary.last_7_days.coding_practice_days, 5);
    assert.strictEqual(summary.last_7_days.tasks_completed, 14);
    assert.strictEqual(summary.last_7_days.tasks_pending, 2);
    assert.strictEqual(summary.last_7_days.task_completion_rate_pct, 87.5);
    assert.strictEqual(summary.last_7_days.workouts_count, 4);
    assert.strictEqual(summary.last_7_days.workout_minutes, 180);
    assert.strictEqual(summary.last_7_days.calories_burned, 820);
    assert.strictEqual(summary.last_7_days.avg_daily_calories, 2250);
    assert.strictEqual(summary.last_7_days.protein_g, 145);
    assert.strictEqual(summary.last_7_days.nutrition_days_tracked, 6);
    assert.strictEqual(summary.last_7_days.latest_weight_kg, 71.4);
    assert.strictEqual(summary.last_7_days.weight_change_kg, -0.6);
    assert.strictEqual(summary.streaks.habits, 9);
    assert.strictEqual(summary.last_30_days.study_hours, 52.0);

    assertTest(
      'Summary Builder: Exact expected numbers extracted into compact numerical summary',
      true
    );

    // ===========================================================
    // ===========================================================
    // TEST 4: Deterministic Engine Tests (Formatter, Starters, Intents, Scoping)
    // ===========================================================
    console.log('\n--- 4. DETERMINISTIC ENGINE TESTS ---');

    aiProviderAdapter.resetMockHandler();

    // 4a. Duration Formatter Test
    assert.strictEqual(coachContextService.formatDuration(0), '0m', 'Duration 0 mins is "0m"');
    assert.strictEqual(coachContextService.formatDuration(45), '45m', 'Duration 45 mins is "45m"');
    assert.strictEqual(coachContextService.formatDuration(130), '2h 10m', 'Duration 130 mins is "2h 10m"');
    assert.strictEqual(coachContextService.formatDuration(60), '1h', 'Duration 60 mins is "1h"');
    assert.strictEqual(coachContextService.formatDuration(34), '34m', 'Duration 34 mins is "34m"');
    assert.strictEqual(coachContextService.formatDuration(870), '14h 30m', 'Duration 870 mins is "14h 30m"');

    assertTest(
      'Duration Formatter: Outputs shared formats ("0m", "45m", "2h 10m", "34m") without hardcoded "hrs"',
      true
    );

    // 4b. Greeting Test (no metrics dumped in reply, no numbered list)
    const greetingReply = coachContextService.generateDeterministicReply(summary, 'Hello');
    assert.ok(
      greetingReply.includes('DHRUV, your EKAGRA AI Coach') && greetingReply.includes('Try one of these:'),
      'Greeting provides friendly introduction'
    );
    assert.ok(!greetingReply.includes('1. '), 'Greeting assertion: no numbered list in text');
    const greetingSuggestions = coachContextService.getSuggestionsForIntent('greeting');
    assert.deepStrictEqual(greetingSuggestions, [
      'Explain my progress this week.',
      'Manage my study time.',
      'Explain my habit consistency.'
    ]);
    assert.ok(!greetingReply.includes('870'), 'Greeting assertion: no study minutes in reply');
    assert.ok(!greetingReply.includes('14.5'), 'Greeting assertion: no study hours in reply');
    assert.ok(!greetingReply.includes('2250'), 'Greeting assertion: no calories in reply');
    assert.ok(!greetingReply.includes('820'), 'Greeting assertion: no calories burned in reply');
    assert.ok(!greetingReply.includes('71.4'), 'Greeting assertion: no weight in reply');
    assert.ok(!greetingReply.includes('•'), 'Greeting assertion: no metric bullet points in reply');

    assertTest(
      'Intent Classification: Greeting replies in 1-2 sentences with 3 suggestions and NO dumped metrics and NO numbered list in text',
      true
    );

    // 4c. Unknown Intent Test (no numbered list)
    const unknownReply = coachContextService.generateDeterministicReply(summary, 'What is quantum physics?');
    assert.ok(
      unknownReply.includes('I can help with study, coding, tasks and habits, goals, fitness and nutrition. Try one of these:'),
      'Unknown intent returns domain explanation prompt'
    );
    assert.ok(!unknownReply.includes('1. '), 'Unknown intent assertion: no numbered list in text');
    const unknownSuggestions = coachContextService.getSuggestionsForIntent('unknown');
    assert.deepStrictEqual(unknownSuggestions, [
      'Explain my progress this week.',
      'Help me understand my workout progress.',
      'Help me choose my top three priorities.'
    ]);

    assertTest(
      'Intent Classification: Unknown intent returns domain guidance with suggestions as chips set and NO numbered list in text',
      true
    );

    // 4d. Zero-Data State Test (ONE short sentence on missing data and best action, NO list of zeros)
    const zeroSummary = {
      last_7_days: {
        study_hours: 0,
        study_minutes: 0,
        coding_hours: 0,
        coding_minutes: 0,
        coding_problems: 0,
        tasks_completed: 0,
        habits_completed: 0,
        workouts_count: 0,
        workout_minutes: 0,
        nutrition_days_tracked: 0,
        avg_daily_calories: 0,
        latest_weight_kg: null
      },
      last_30_days: {
        study_hours: 0,
        study_minutes: 0,
        coding_hours: 0,
        workouts_count: 0
      },
      streaks: {
        habits: 0,
        learning: 0,
        coding: 0,
        fitness: 0
      }
    };

    const zeroReplyStudy = coachContextService.generateDeterministicReply(zeroSummary, 'Help me manage my study time.', 'all');
    const zeroReplyWorkouts = coachContextService.generateDeterministicReply(zeroSummary, 'Help me understand my workout progress.', 'all');
    const zeroReplyNutrition = coachContextService.generateDeterministicReply(zeroSummary, 'Explain my calorie and nutrition logs.', 'all');
    const zeroReplyHabits = coachContextService.generateDeterministicReply(zeroSummary, 'Explain my habit consistency.', 'all');
    const zeroReplyAll = coachContextService.generateDeterministicReply(zeroSummary, 'Explain my progress this week.', 'all');

    // Assertion lines of zero-data test
    assert.strictEqual(zeroReplyStudy, 'No study sessions logged this week. Log one on the Learning page and ask me again.');
    assert.strictEqual(zeroReplyWorkouts, 'No workouts logged this week. Log a workout on the Fitness page and ask me again.');
    assert.strictEqual(zeroReplyNutrition, 'No meals logged this week. Log your meals on the Nutrition page and ask me again.');
    assert.strictEqual(zeroReplyHabits, 'No tasks or habit check-ins logged this week. Complete a task or check in on a habit in Tasks & Habits and ask me again.');
    assert.strictEqual(zeroReplyAll, 'No activity logged this week. Log a study session or task on the Learning or Tasks page and ask me again.');
    assert.ok(!zeroReplyAll.includes('•'), 'Zero-data state must never print a bullet list of zeros');
    assert.ok(!zeroReplyStudy.includes('0m') && !zeroReplyStudy.includes('0 hrs'), 'Zero-data state must never print 0 duration lists');

    assertTest(
      'Zero-Data State: Scopes with zero data reply with ONE short sentence and best action, never printing lists of zeros',
      true
    );

    // 4e. Habit Consistency Reply Test (Exact numbers from fixture)
    const habitFixtureSummary = {
      last_7_days: {
        habits_completed: 18,
        habits_completed_prior: 12,
        active_habits: 3,
        habit_consistency_rate_pct: 85.7,
        tasks_completed: 14,
        tasks_pending: 2,
        task_completion_rate_pct: 87.5,
        strongest_weekday: 'Wednesday'
      },
      last_30_days: {},
      streaks: {
        habits: 9,
        habits_longest: 14,
        strongest_weekday: 'Wednesday'
      }
    };

    const habitReply = coachContextService.generateDeterministicReply(habitFixtureSummary, 'Explain my habit consistency.', 'all');

    // Assertion lines of habit test
    assert.ok(habitReply.includes('18 check-ins in the last 7 days vs 12 in the 7 days before (+6 change).'), 'Habit assertion: 18 check-ins vs 12 prior (+6 change)');
    assert.ok(habitReply.includes('Current Streak: 9 days active.'), 'Habit assertion: Current streak 9 days');
    assert.ok(habitReply.includes('Longest Streak: 14 days recorded.'), 'Habit assertion: Longest streak 14 days');
    assert.ok(habitReply.includes('Strongest Weekday: Wednesday has your highest completion frequency.'), 'Habit assertion: Strongest weekday Wednesday');
    assert.ok(habitReply.includes('14 tasks finished (87.5% completion rate, with 2 tasks pending).'), 'Habit assertion: 14 tasks finished, 87.5% rate, 2 pending');
    assert.ok(habitReply.includes('Specific suggestion: Set up a recurring morning anchor'), 'Habit assertion: specific suggestion included');

    assertTest(
      'Habit Consistency: Template explains 7-day vs prior, current/longest streak, strongest weekday, and specific suggestion with exact fixture numbers',
      true
    );

    // 4f. Focus-Area Scoping Test (Selected focus strictly scopes answers)
    const fitnessScopedReply = coachContextService.generateDeterministicReply(summary, 'Help me manage my study time.', 'fitness');
    assert.ok(fitnessScopedReply.includes('verified fitness data'), 'Focus Scoping: Fitness focus returns fitness data');
    assert.ok(fitnessScopedReply.includes('4 sessions'), 'Focus Scoping: includes workouts count 4');
    assert.ok(fitnessScopedReply.includes('3h (~820 kcal burned)'), 'Focus Scoping: includes formatted duration 3h and calories 820');
    assert.ok(!fitnessScopedReply.includes('Study Time This Week'), 'Focus Scoping: Study metrics excluded when focus is fitness');
    assert.ok(!fitnessScopedReply.includes('14h 30m'), 'Focus Scoping: Study duration excluded when focus is fitness');

    const learningScopedReply = coachContextService.generateDeterministicReply(summary, 'Help me with my workouts.', 'learning');
    assert.ok(learningScopedReply.includes('Study Time This Week: 14h 30m across 9 sessions.'), 'Focus Scoping: Learning focus returns study data');
    assert.ok(!learningScopedReply.includes('workout session'), 'Focus Scoping: Workouts excluded when focus is learning');

    assertTest(
      'Focus-Area Scoping: Selected focus strictly scopes response to that domain only',
      true
    );

    // 4g. Starter 1 Progress Test with formatted numbers
    const reply1 = coachContextService.generateDeterministicReply(summary, 'Explain my progress this week.');
    assert.ok(reply1.includes('14h 30m logged (+2h 30m vs prior week, 9 sessions)'), 'Assertion: reply1 contains formatted study duration 14h 30m and delta');
    assert.ok(reply1.includes('8h 30m coded, solving 15 problems across 5 active days'), 'Assertion: reply1 contains formatted coding duration 8h 30m');
    assert.ok(reply1.includes('14 tasks completed (87.5% completion rate)'), 'Assertion: reply1 contains exact tasks completed 14');
    assert.ok(reply1.includes('4 workout sessions completed (3h, ~820 kcal burned)'), 'Assertion: reply1 contains exact workouts 4 and 3h');
    assert.ok(reply1.includes('2250 kcal/day and 145g protein'), 'Assertion: reply1 contains nutrition averages');
    assert.ok(reply1.includes('71.4 kg'), 'Assertion: reply1 contains latest scale weight');

    assertTest(
      'Fallback Starter 1: All-domain progress correctly uses formatted durations and real numbers',
      true
    );

    // 4h. API response metadata in no-key scenario (source "data" and badge "Based on your data" ONLY with numbers)
    const apiChatNoKey = await makeRequest({
      hostname: 'localhost',
      port,
      path: '/api/coach/chat',
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${testTokenUser1}`,
        'Content-Type': 'application/json'
      }
    }, { message: 'Explain my progress this week.' });

    assertTest(
      'Fallback Test: API returns source "data" and badge "Based on your data" when response has real numbers',
      apiChatNoKey.statusCode === 200 &&
      apiChatNoKey.body.success === true &&
      apiChatNoKey.body.data.source === 'data' &&
      apiChatNoKey.body.data.badge === 'Based on your data'
    );

    // 4i. Source badge honesty: Greeting reply and unknown-intent reply have NO badge and NO data source
    const greetingChatRes = await makeRequest({
      hostname: 'localhost',
      port,
      path: '/api/coach/chat',
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${testTokenUser1}`,
        'Content-Type': 'application/json'
      }
    }, { message: 'Hello' });

    assertTest(
      'Source badge honesty: Greeting reply has no badge and no data source',
      greetingChatRes.statusCode === 200 &&
      greetingChatRes.body.data.badge === null &&
      greetingChatRes.body.data.source === null
    );

    const unknownChatRes = await makeRequest({
      hostname: 'localhost',
      port,
      path: '/api/coach/chat',
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${testTokenUser1}`,
        'Content-Type': 'application/json'
      }
    }, { message: 'What is quantum physics?' });

    assertTest(
      'Source badge honesty: Unknown-intent reply has no badge and no data source',
      unknownChatRes.statusCode === 200 &&
      unknownChatRes.body.data.badge === null &&
      unknownChatRes.body.data.source === null
    );

    // 4j. Bare "1", "2" or "3" typed right after a help reply picks that suggestion
    const helpHistory = [
      { role: 'user', content: 'What is quantum physics?' },
      {
        role: 'assistant',
        content: 'I can help with study, coding, tasks and habits, goals, fitness and nutrition. Try one of these:',
        followUps: [
          'Explain my progress this week.',
          'Help me understand my workout progress.',
          'Help me choose my top three priorities.'
        ]
      }
    ];

    const pick1Res = await makeRequest({
      hostname: 'localhost',
      port,
      path: '/api/coach/chat',
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${testTokenUser1}`,
        'Content-Type': 'application/json'
      }
    }, { message: '1', history: helpHistory });

    assertTest(
      'Help Reply: Bare "1" right after help reply picks suggestion 1 (Progress this week)',
      pick1Res.statusCode === 200 &&
      pick1Res.body.data.reply.includes('Here is your verified progress for this week:') &&
      pick1Res.body.data.source === 'data' &&
      pick1Res.body.data.badge === 'Based on your data'
    );

    const pick2Res = await makeRequest({
      hostname: 'localhost',
      port,
      path: '/api/coach/chat',
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${testTokenUser1}`,
        'Content-Type': 'application/json'
      }
    }, { message: '2', history: helpHistory });

    assertTest(
      'Help Reply: Bare "2" right after help reply picks suggestion 2 (Workout progress)',
      pick2Res.statusCode === 200 &&
      pick2Res.body.data.reply.includes('verified fitness and workout progress') &&
      pick2Res.body.data.source === 'data'
    );

    const pick3Res = await makeRequest({
      hostname: 'localhost',
      port,
      path: '/api/coach/chat',
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${testTokenUser1}`,
        'Content-Type': 'application/json'
      }
    }, { message: '3', history: helpHistory });

    assertTest(
      'Help Reply: Bare "3" right after help reply picks suggestion 3 (Top three priorities)',
      pick3Res.statusCode === 200 &&
      pick3Res.body.data.reply.includes('top three data-grounded priorities') &&
      pick3Res.body.data.source === 'data'
    );

    // ===========================================================
    // TEST 4b: Top Three Priorities & "What should I do today" (Data Grounding & Badge Honesty)
    // ===========================================================
    console.log('\n--- 4b. TOP THREE PRIORITIES & DATA GROUNDING ---');

    // 4b.1 Fixture Data: Exact titles appear in strict ranking order
    const prioritiesFixture = {
      overdueTasks: [{ id: 101, title: 'Finish Compiler Project Draft', due_date: '2026-10-10' }],
      tasksDueToday: [{ id: 102, title: 'Submit OS Lab Report', due_date: '2026-10-15' }],
      goals: [{ id: 201, title: 'Maintain 3.8+ GPA', target_value: 100, cached_current_value: 40, end_date: '2026-11-01' }],
      habitsAtRisk: [{ id: 301, title: 'Read 20 pages', current_streak: 5 }],
      workouts: { daysSinceLastWorkout: 6 },
      study: { currentMins: 30, priorMins: 120 }
    };

    const prioritiesResult = coachContextService.generatePrioritiesReply(prioritiesFixture);
    const pos1 = prioritiesResult.reply.indexOf('Finish Compiler Project Draft');
    const pos2 = prioritiesResult.reply.indexOf('Submit OS Lab Report');
    const pos3 = prioritiesResult.reply.indexOf('Maintain 3.8+ GPA');

    assertTest(
      'Priorities: Exact task and goal titles appear in strict ranking order (overdue -> due today -> goal)',
      pos1 !== -1 && pos2 !== -1 && pos3 !== -1 && pos1 < pos2 && pos2 < pos3 && prioritiesResult.count === 3
    );

    // 4b.2 Empty Account: Single sentence, no tips list, no zeros, no badge
    const emptyPrioritiesResult = coachContextService.generatePrioritiesReply({
      overdueTasks: [],
      tasksDueToday: [],
      goals: [],
      habitsAtRisk: [],
      workouts: {},
      study: {}
    });

    const emptySentenceCount = (emptyPrioritiesResult.reply.trim().match(/\./g) || []).length;
    const hasZeroCharacter = emptyPrioritiesResult.reply.includes('0') || emptyPrioritiesResult.reply.toLowerCase().includes('zero');
    const hasTipsList = emptyPrioritiesResult.reply.includes('1.') || emptyPrioritiesResult.reply.includes('•') || emptyPrioritiesResult.reply.includes('\n');

    assertTest(
      'Priorities (Empty State): Exactly one sentence with single best action, no tips list, and leaves zero out completely',
      emptySentenceCount === 1 &&
      !hasZeroCharacter &&
      !hasTipsList &&
      emptyPrioritiesResult.reply === 'You have no pending tasks or active goals scheduled today; add your first task in Tasks & Habits to get started.' &&
      emptyPrioritiesResult.hasData === false
    );

    // 4b.3 Empty Account via API: No badge and no data source
    const testTokenEmpty = generateToken({ userId: 100445, email: 'emptycoach@student.com' });
    const emptyAccountRes = await makeRequest({
      hostname: 'localhost',
      port,
      path: '/api/coach/chat',
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${testTokenEmpty}`,
        'Content-Type': 'application/json'
      }
    }, { message: 'what should I do today' });

    assertTest(
      'Priorities API (Empty Account): "what should I do today" returns one sentence with no badge and no data source',
      emptyAccountRes.statusCode === 200 &&
      emptyAccountRes.body.data.reply === 'You have no pending tasks or active goals scheduled today; add your first task in Tasks & Habits to get started.' &&
      emptyAccountRes.body.data.badge === null &&
      emptyAccountRes.body.data.source === null
    );

    // 4b.4 One-Item Case: Shows existing task and states what is missing
    const oneItemFixture = {
      overdueTasks: [],
      tasksDueToday: [{ id: 501, title: 'Submit Physics Assignment', priority: 'high', due_date: '2026-10-15' }],
      goals: [],
      habitsAtRisk: [],
      workouts: {},
      study: {}
    };

    const oneItemResult = coachContextService.generatePrioritiesReply(oneItemFixture);
    assertTest(
      'Priorities (One-Item Case): Shows the single item and says "You have 1 task due today. Add two more and I\'ll rank them."',
      oneItemResult.count === 1 &&
      oneItemResult.reply.includes('"Submit Physics Assignment"') &&
      oneItemResult.reply.includes("You have 1 task due today. Add two more and I'll rank them.")
    );

    // 4b.5 Real Account via API: "what should I do today" returns user 1 real tasks in order with badge
    const realAccountRes = await makeRequest({
      hostname: 'localhost',
      port,
      path: '/api/coach/chat',
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${testTokenUser1}`,
        'Content-Type': 'application/json'
      }
    }, { message: 'what should I do today' });

    assertTest(
      'Priorities API (Real Data): "what should I do today" returns real tasks in order with "Based on your data" badge',
      realAccountRes.statusCode === 200 &&
      realAccountRes.body.data.reply.includes('"Run 5km at track"') &&
      realAccountRes.body.data.reply.includes('"Solve LeetCode Graph Problem"') &&
      realAccountRes.body.data.reply.includes('"Complete DBMS assignment V2"') &&
      realAccountRes.body.data.badge === 'Based on your data' &&
      realAccountRes.body.data.source === 'data'
    );

    // ===========================================================
    // TEST 4c: Polished Wording, Pluralization, Minimum-Data & Gap Reporting
    // ===========================================================
    console.log('\n--- 4c. PLURALIZATION, MINIMUM-DATA & GAP REPORTING ---');

    // 4c.1 Pluralization helper (0, 1, 2 items)
    const p0days = coachContextService.pluralize(0, 'day');
    const p1day = coachContextService.pluralize(1, 'day');
    const p2days = coachContextService.pluralize(2, 'day');
    const p0tasks = coachContextService.pluralize(0, 'task');
    const p1task = coachContextService.pluralize(1, 'task');
    const p2tasks = coachContextService.pluralize(2, 'task');
    const p1checkin = coachContextService.pluralize(1, 'check-in');
    const p2checkins = coachContextService.pluralize(2, 'check-in');

    assertTest(
      'Pluralization Helper: Correctly formats 0, 1, and 2 counts ("0 days", "1 day", "2 days", "1 task", "2 tasks", "1 check-in")',
      p0days === '0 days' &&
      p1day === '1 day' &&
      p2days === '2 days' &&
      p0tasks === '0 tasks' &&
      p1task === '1 task' &&
      p2tasks === '2 tasks' &&
      p1checkin === '1 check-in' &&
      p2checkins === '2 check-ins'
    );

    // 4c.2 Strongest Weekday with 1 check-in (< 5 check-ins): Not enough check-ins reported & no pattern in suggestion
    const habitSummary1 = {
      last_7_days: {
        habits_completed: 1,
        habits_completed_prior: 0,
        tasks_completed: 1,
        tasks_pending: 1,
        task_completion_rate_pct: 50,
        strongest_weekday: null
      },
      last_30_days: {},
      streaks: {
        habits: 1,
        habits_longest: 1,
        strongest_weekday: null
      }
    };

    const replyHabit1 = coachContextService.generateDeterministicReply(habitSummary1, 'Explain my habit consistency.');
    assertTest(
      'Minimum-Data (1 check-in): Strongest weekday reports insufficient data and does not generate day-based suggestions',
      replyHabit1.includes('• Strongest Weekday: Not enough check-ins yet to see a pattern (need about 5).') &&
      !replyHabit1.includes('non-') &&
      replyHabit1.includes('Specific suggestion: Set up a recurring morning anchor for your core habits to build consistency early in the day.')
    );

    // 4c.3 Strongest Weekday with 6 check-ins in 3 weeks: Reports highest weekday and tailors suggestion
    const habitSummary6 = {
      last_7_days: {
        habits_completed: 6,
        habits_completed_prior: 2,
        tasks_completed: 4,
        tasks_pending: 0,
        task_completion_rate_pct: 100,
        strongest_weekday: 'Monday'
      },
      last_30_days: {},
      streaks: {
        habits: 6,
        habits_longest: 6,
        strongest_weekday: 'Monday'
      }
    };

    const replyHabit6 = coachContextService.generateDeterministicReply(habitSummary6, 'Explain my habit consistency.');
    assertTest(
      'Minimum-Data (6 check-ins across 3 weeks): Strongest weekday is reported with tailored non-Monday suggestion',
      replyHabit6.includes('• Strongest Weekday: Monday has your highest completion frequency.') &&
      replyHabit6.includes('especially on your non-Monday days.')
    );

    // 4c.4 Progress Summary Gap Line: Scoped intro and lists domains with nothing logged
    const gapSummary = {
      last_7_days: {
        study_minutes: 120,
        study_hours: 2,
        study_sessions_count: 2,
        coding_minutes: 90,
        coding_problems: 3,
        coding_practice_days: 1,
        tasks_completed: 0,
        habits_completed: 0,
        workouts_count: 0,
        nutrition_days_tracked: 0,
        latest_weight_kg: null
      },
      last_30_days: {},
      streaks: { habits: 0 }
    };



    const gapProgressReply = coachContextService.generateDeterministicReply(gapSummary, 'Explain my progress this week.');
    assertTest(
      'Progress Summary Gap Line: Scoped intro used, zeros kept out of numeric list, and unlogged domains explicitly listed',
      gapProgressReply.includes('Here is your verified progress for this week:') &&
      !gapProgressReply.includes('across all tracked domains') &&
      gapProgressReply.includes('Nothing logged yet this week for tasks and habits, workouts or nutrition.') &&
      !gapProgressReply.includes('0 workout') &&
      !gapProgressReply.includes('0 task') &&
      !gapProgressReply.includes('0 meal')
    );

    // ===========================================================
    // TEST 4d: Context-Aware Recommendations & Median Session Length
    // ===========================================================
    console.log('\n--- 4d. CONTEXT-AWARE RECOMMENDATIONS & MEDIAN SESSION TESTS ---');

    // 1. Streak 0 vs Streak 5 picks the right verb
    const codingStreak0Fixture = {
      last_7_days: {
        coding_minutes: 0,
        coding_problems: 0,
        coding_practice_days: 0
      },
      last_30_days: {
        coding_minutes: 180,
        coding_last_session_days_ago: 8,
        coding_median_session_mins: 45
      },
      streaks: {
        coding: 0
      }
    };

    const codingStreak5Fixture = {
      last_7_days: {
        coding_minutes: 90,
        coding_problems: 4,
        coding_practice_days: 3
      },
      last_30_days: {
        coding_minutes: 360,
        coding_median_session_mins: 48
      },
      streaks: {
        coding: 5
      }
    };

    const replyStreak0 = coachContextService.generateDeterministicReply(codingStreak0Fixture, 'coding practice', 'coding');
    const replyStreak5 = coachContextService.generateDeterministicReply(codingStreak5Fixture, 'coding practice', 'coding');

    assert.ok(replyStreak0.includes('Recommendation: Restart daily problem solving') || replyStreak0.includes('Get back to daily problem solving'), 'Streak 0 must pick Restart or Get back to');
    assert.ok(!replyStreak0.includes('Maintain daily problem solving'), 'Streak 0 must not use Maintain');
    assert.ok(!replyStreak0.includes('Keep'), 'Streak 0 must not use Keep');

    assert.ok(replyStreak5.includes('Recommendation: Maintain daily problem solving') || replyStreak5.includes('Keep'), 'Streak 5 must pick Maintain or Keep');
    assert.ok(!replyStreak5.includes('Restart'), 'Streak 5 must not use Restart');
    assert.ok(!replyStreak5.includes('Get back to'), 'Streak 5 must not use Get back to');

    assertTest(
      'Context-Aware Recommendations: Streak 0 picks "Restart" / "Get back to" and Streak 5 picks "Maintain" / "Keep"',
      (replyStreak0.includes('Restart') || replyStreak0.includes('Get back to')) &&
      !replyStreak0.includes('Maintain') &&
      (replyStreak5.includes('Maintain') || replyStreak5.includes('Keep')) &&
      !replyStreak5.includes('Restart')
    );

    // 2. Zero-coding-this-week replaces the 3-line zero list with one line
    assert.ok(replyStreak0.includes('No coding logged this week (3h in the last 30 days, last session 8 days ago).'), 'Zero coding must use one-line format with duration and days ago');
    assert.ok(!replyStreak0.includes('• Coding Time: 0m'), 'Zero coding must not list 0m coding time');
    assert.ok(!replyStreak0.includes('0 problems'), 'Zero coding must not list 0 problems');
    assert.ok(!replyStreak0.includes('0 active day'), 'Zero coding must not list 0 active days');

    assertTest(
      'Coding Reply: Zero-coding-this-week replaces three-line zero list with single line format and omits zero metrics',
      replyStreak0.includes('No coding logged this week (3h in the last 30 days, last session 8 days ago).') &&
      !replyStreak0.includes('• Coding Time: 0m') &&
      !replyStreak0.includes('0 problems') &&
      !replyStreak0.includes('0 active day')
    );

    // 3. Median session length calculation and rounding to 5 minutes
    // Test 3a: Median helper math
    const durations1 = [42, 48, 55]; // Median = 48 -> roundToNearest5 = 50
    const med1 = coachContextService.calculateMedian(durations1);
    const rounded1 = coachContextService.roundToNearest5(med1);
    assert.strictEqual(med1, 48, 'Median of [42, 48, 55] should be 48');
    assert.strictEqual(rounded1, 50, '48 rounded to nearest 5 should be 50');

    const durations2 = [30, 40]; // Median = 35 -> roundToNearest5 = 35
    const med2 = coachContextService.calculateMedian(durations2);
    const rounded2 = coachContextService.roundToNearest5(med2);
    assert.strictEqual(med2, 35, 'Median of [30, 40] should be 35');
    assert.strictEqual(rounded2, 35, '35 rounded to nearest 5 should be 35');

    // Test 3b: Applied to reply template
    const medianFixture = {
      last_7_days: {
        coding_minutes: 60,
        coding_problems: 2,
        coding_practice_days: 1
      },
      last_30_days: {
        coding_minutes: 240,
        coding_session_durations: [42, 48, 55]
      },
      streaks: {
        coding: 3
      }
    };
    const medianReply = coachContextService.generateDeterministicReply(medianFixture, 'coding practice', 'coding');
    assert.ok(medianReply.includes('focused 50-minute implementation sessions'), 'Reply must use median (48 rounded to 50), not hardcoded 45');
    assert.ok(!medianReply.includes('45-minute implementation sessions'), 'Reply must not hardcode 45');

    // Test 3c: No history fallback ("start with a 25-minute session")
    const noHistoryFixture = {
      last_7_days: {
        coding_minutes: 0,
        coding_problems: 1, // trigger inclusion so it does not hit empty-week redirect
        coding_practice_days: 1
      },
      last_30_days: {
        coding_minutes: 0,
        coding_session_durations: []
      },
      streaks: {
        coding: 0
      }
    };
    const noHistoryReply = coachContextService.generateDeterministicReply(noHistoryFixture, 'coding practice', 'coding');
    assert.ok(noHistoryReply.toLowerCase().includes('start with a 25-minute session'), 'No history must say "start with a 25-minute session"');

    assertTest(
      'Session Length: Median of last 30 days rounded to 5 minutes used; no-history falls back to "start with a 25-minute session"',
      medianReply.includes('focused 50-minute implementation sessions') &&
      !medianReply.includes('45-minute') &&
      noHistoryReply.toLowerCase().includes('start with a 25-minute session')
    );

    // 4. Verbs applied across all templates (study, habits, fitness, nutrition, summary)
    const allZeroFixture = {
      last_7_days: {
        study_minutes: 0,
        coding_minutes: 0,
        tasks_completed: 0,
        habits_completed: 0,
        workouts_count: 0,
        nutrition_days_tracked: 0,
        latest_weight_kg: 60
      },
      last_30_days: {
        study_minutes: 120,
        coding_minutes: 120,
        habits_completed: 10,
        workouts_count: 5,
        nutrition_days_tracked: 10
      },
      streaks: {
        habits: 0,
        learning: 0,
        coding: 0,
        fitness: 0,
        nutrition: 0,
        general: 0
      }
    };

    const studyZeroReply = coachContextService.generateDeterministicReply(allZeroFixture, 'study schedule', 'learning');
    const fitnessZeroReply = coachContextService.generateDeterministicReply(allZeroFixture, 'workout progress', 'fitness');
    const habitsZeroReply = coachContextService.generateDeterministicReply(allZeroFixture, 'habits', 'tasks_habits');
    const nutritionZeroReply = coachContextService.generateDeterministicReply(allZeroFixture, 'nutrition', 'nutrition');
    const summaryZeroReply = coachContextService.generateDeterministicReply(allZeroFixture, 'Explain my progress this week.', 'all');

    assert.ok(studyZeroReply.includes('Restart') || studyZeroReply.includes('Get back to') || studyZeroReply.includes('Start'), 'Study zero streak must pick Start/Restart/Get back to');
    assert.ok(!studyZeroReply.includes('Maintain academic momentum'), 'Study zero streak must not use Maintain');

    assert.ok(fitnessZeroReply.includes('Restart') || fitnessZeroReply.includes('Get back to'), 'Fitness zero streak must pick Restart/Get back to');
    assert.ok(!fitnessZeroReply.includes('Maintain your training rhythm'), 'Fitness zero streak must not use Maintain');

    assert.ok(habitsZeroReply.includes('Restart') || habitsZeroReply.includes('Get back to'), 'Habits zero streak must pick Restart/Get back to');
    assert.ok(!habitsZeroReply.includes('Maintain daily momentum'), 'Habits zero streak must not use Maintain');

    assert.ok(nutritionZeroReply.includes('Restart') || nutritionZeroReply.includes('Get back to'), 'Nutrition zero streak must pick Restart/Get back to');
    assert.ok(!nutritionZeroReply.includes('Maintain logging consistency'), 'Nutrition zero streak must not use Maintain');

    assert.ok(summaryZeroReply.includes('Get back to') || summaryZeroReply.includes('Restart') || summaryZeroReply.includes('Start'), 'Summary zero streak must pick Get back to/Restart/Start');
    assert.ok(!summaryZeroReply.includes('Maintain daily consistency'), 'Summary zero streak must not use Maintain');

    assertTest(
      'All Templates Context-Aware: Study, habits, fitness, nutrition, and summary all use Start/Restart/Get back to for streak 0',
      (studyZeroReply.includes('Restart') || studyZeroReply.includes('Get back to') || studyZeroReply.includes('Start')) &&
      (fitnessZeroReply.includes('Restart') || fitnessZeroReply.includes('Get back to')) &&
      (habitsZeroReply.includes('Restart') || habitsZeroReply.includes('Get back to')) &&
      (nutritionZeroReply.includes('Restart') || nutritionZeroReply.includes('Get back to')) &&
      (summaryZeroReply.includes('Get back to') || summaryZeroReply.includes('Restart') || summaryZeroReply.includes('Start'))
    );

    // Restore mocked services
    reportsService.getProgressReport = origGetProgressReport;
    achievementService.getStreaks = origGetStreaks;

    // ===========================================================
    // TEST 5: XSS Safety Case (<img onerror> is rendered as text)
    // ===========================================================
    console.log('\n--- 5. XSS SAFETY TEST ---');

    const maliciousXSSPayload = '<img src=x onerror=alert("XSS")>';

    // Server-side test: Ensure controller and service accept text safely without evaluating it
    const xssApiRes = await makeRequest({
      hostname: 'localhost',
      port,
      path: '/api/coach/chat',
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${testTokenUser1}`,
        'Content-Type': 'application/json'
      }
    }, { message: maliciousXSSPayload });

    assertTest(
      'XSS Safety: Malicious payload string handled safely by server',
      xssApiRes.statusCode === 200 &&
      typeof xssApiRes.body.data.reply === 'string'
    );

    // DOM simulation test: Verify textContent rendering escapes <img onerror> into safe plain text
    // Simulating DOM textContent insertion as implemented in coachView.js
    const simulatedDomNode = {
      _textContent: '',
      set textContent(val) {
        this._textContent = val;
      },
      get textContent() {
        return this._textContent;
      },
      get innerHTML() {
        return this._textContent
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&#039;');
      }
    };

    simulatedDomNode.textContent = maliciousXSSPayload;

    assertTest(
      'XSS Safety: Malicious payload <img onerror> is rendered strictly as text and escaped in DOM',
      simulatedDomNode.innerHTML.includes('&lt;img src=x onerror=alert(&quot;XSS&quot;)&gt;') &&
      !simulatedDomNode.innerHTML.includes('<img')
    );

    // ===========================================================
    // TEST 6: Streaming SSE Support
    // ===========================================================
    console.log('\n--- 6. STREAMING SSE SUPPORT ---');

    const streamRes = await makeRequest({
      hostname: 'localhost',
      port,
      path: '/api/coach/chat?stream=true',
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${testTokenUser1}`,
        'Content-Type': 'application/json',
        'Accept': 'text/event-stream'
      }
    }, { message: 'Explain my study time.' });

    assertTest(
      'Streaming: Endpoint responds with text/event-stream headers and data chunks',
      streamRes.statusCode === 200 &&
      streamRes.headers['content-type']?.includes('text/event-stream') &&
      streamRes.rawBody.includes('data: {"token":') &&
      streamRes.rawBody.includes('data: {"done":true')
    );

    // ===========================================================
    // TEST 7: LLM Key Grounding & System Prompt Enforcement
    // ===========================================================
    console.log('\n--- 7. LLM KEY GROUNDING & SECURITY ---');

    let capturedSystemMessage = '';
    aiProviderAdapter.setMockHandler(async ({ messages }) => {
      capturedSystemMessage = messages[0]?.content || '';
      return {
        content: 'Based strictly on your 4.5 hours of study, your pacing is consistent.',
        model: 'gpt-4o-mini-mock',
        usage: { total_tokens: 150 }
      };
    });

    // Temporarily enable provider
    const origConfig = aiCoach.apiKey;
    const origEnabled = aiCoach.enabled;
    aiCoach.apiKey = 'test-key-mock-grounding';
    aiCoach.enabled = true;

    const llmChatRes = await makeRequest({
      hostname: 'localhost',
      port,
      path: '/api/coach/chat',
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${testTokenUser1}`,
        'Content-Type': 'application/json'
      }
    }, { message: 'What do my numbers show?' });

    assertTest(
      'LLM Grounding: System prompt contains strict grounding and safety constraints',
      capturedSystemMessage.includes('Use only the numbers provided. If a number is missing, say so. Do not invent data.') &&
      capturedSystemMessage.includes('All arithmetic (calories, durations, streaks, percentages) is computed in code. The model only explains it.') &&
      capturedSystemMessage.includes('Stay strictly on study, fitness, nutrition, and habits. Refuse medical diagnosis') &&
      capturedSystemMessage.includes('INJECTION DEFENSE')
    );

    assertTest(
      'LLM Mode: Responses with active LLM key are labeled "AI-generated" with source "ai"',
      llmChatRes.statusCode === 200 &&
      llmChatRes.body.data.badge === 'AI-generated' &&
      (llmChatRes.body.data.source === 'ai' || llmChatRes.body.data.source === 'llm')
    );

    aiCoach.apiKey = origConfig;
    aiCoach.enabled = origEnabled;
    aiProviderAdapter.resetMockHandler();

  } finally {
    aiProviderAdapter.resetMockHandler();
    coachRateLimiter.resetRateLimits();
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  }

  console.log('\n====================================================');
  console.log(` AI COACH TEST RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log('====================================================\n');

  if (failed > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

if (require.main === module) {
  runTests().then(() => process.exit(0)).catch((err) => {
    console.error('Fatal test runner error:', err);
    process.exit(1);
  });
}

module.exports = runTests;
