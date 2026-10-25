const http = require('http');
const pool = require('../src/config/database');
const app = require('../app');
const nutritionService = require('../src/services/nutritionService');

function requestJson(url, method, payload = null, token = null, extraHeaders = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const headers = { ...extraHeaders };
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

async function runTimezoneMealTestSuite() {
  console.log('====================================================');
  console.log(' NUTRITION TRACKER TIMEZONE & IDEMPOTENCY TEST SUITE');
  console.log('====================================================\n');

  let serverInstance = null;
  try {
    await requestJson('http://localhost:5001/api/test', 'GET');
  } catch {
    serverInstance = app.listen(5001);
    await new Promise((r) => setTimeout(r, 500));
  }

  let passed = 0;
  let failed = 0;
  const failedTests = [];

  function recordResult(testNum, testName, condition, statusCode = null, errorMsg = null) {
    if (condition) {
      console.log(`[PASS] Test ${testNum}: ${testName}`);
      passed++;
    } else {
      console.error(`[FAIL] Test ${testNum}: ${testName} (Status: ${statusCode}, Error: ${errorMsg || 'Failed'})`);
      failed++;
      failedTests.push({ testNum, testName, statusCode, error: errorMsg || 'Condition failed' });
    }
  }

  try {
    // 0. Authenticate test user
    const email = `nutrition_tz_${Date.now()}@student.com`;
    const regRes = await requestJson('http://localhost:5001/api/auth/register', 'POST', {
      email,
      password: 'password123',
      full_name: 'Timezone Nutrition Student'
    });
    let token = regRes.data?.data?.token;
    let userId = regRes.data?.data?.user?.id;

    if (!token) {
      const loginRes = await requestJson('http://localhost:5001/api/auth/login', 'POST', {
        email: 'test@student.com',
        password: '123456'
      });
      token = loginRes.data?.data?.token;
      userId = loginRes.data?.data?.user?.id;
    }

    if (!token) {
      const { generateToken } = require('../src/utils/jwt.util');
      token = generateToken({ userId: 1 });
      userId = 1;
    }

    // Fetch food catalog to find Peanuts and a secondary food
    const foodsRes = await requestJson('http://localhost:5001/api/nutrition/foods?limit=100', 'GET', null, token);
    const foods = foodsRes.data?.data?.foods || [];
    let peanutFood = foods.find(f => f.name.toLowerCase().includes('peanut'));
    if (!peanutFood) peanutFood = foods[0];

    let secondFood = foods.find(f => f.id !== peanutFood.id && f.name.toLowerCase().includes('banana'));
    if (!secondFood) secondFood = foods.find(f => f.id !== peanutFood.id) || foods[1];

    const todayDate = new Date();
    const pad = n => String(n).padStart(2, '0');
    const todayStr = formatDate(todayDate);
    const curHour = todayDate.getHours();
    const curMinute = todayDate.getMinutes();

    // -------------------------------------------------------------------------
    // TEST 1: Saving a meal for the CURRENT DAY in IST (+05:30)
    // -------------------------------------------------------------------------
    const istOffset = '+05:30';
    const currentIstConsumedAt = `${todayStr}T${pad(curHour)}:${pad(curMinute)}:00${istOffset}`;
    const qty = 50; // 50g peanuts

    const t1 = await requestJson('http://localhost:5001/api/nutrition/meals', 'POST', {
      meal_type: 'snack',
      consumed_at: currentIstConsumedAt,
      timezone_offset: -330,
      notes: 'Midday roasted peanuts snack',
      items: [{ food_id: peanutFood.id, quantity: qty }]
    }, token);

    const meal1 = t1.data?.data;
    const expectedCals = Math.round((peanutFood.calories_per_serving * (qty / peanutFood.serving_quantity)) * 100) / 100;

    recordResult(
      1,
      'Saving a meal for current day in IST succeeds without future error',
      t1.statusCode === 201 && meal1 && meal1.meal_type === 'snack' && meal1.items?.length === 1,
      t1.statusCode,
      t1.data?.message
    );

    // -------------------------------------------------------------------------
    // TEST 2: Calorie and macronutrient totals are correctly calculated & persisted
    // -------------------------------------------------------------------------
    const actualCals = Number(meal1?.total_calories || 0);
    const calsMatch = Math.abs(actualCals - expectedCals) < 1;

    recordResult(
      2,
      `Calculated calories match authoritative nutrition (${actualCals} vs ${expectedCals} kcal)`,
      calsMatch && actualCals > 0,
      t1.statusCode,
      `Expected ${expectedCals}, got ${actualCals}`
    );

    // -------------------------------------------------------------------------
    // TEST 3: Saving a meal for a PAST DAY preserves the selected date
    // -------------------------------------------------------------------------
    const pastDate = new Date();
    pastDate.setDate(pastDate.getDate() - 3);
    const pastDateStr = formatDate(pastDate);
    const pastConsumedAt = `${pastDateStr}T14:30:00${istOffset}`;

    const t3 = await requestJson('http://localhost:5001/api/nutrition/meals', 'POST', {
      meal_type: 'lunch',
      consumed_at: pastConsumedAt,
      timezone_offset: -330,
      notes: 'Past lunch from 3 days ago',
      items: [{ food_id: peanutFood.id, quantity: 30 }]
    }, token);

    const meal3 = t3.data?.data;
    const [dbRows] = await pool.query('SELECT consumed_at FROM meals WHERE id = ?', [meal3?.id || 0]);
    const dbConsumedStr = dbRows[0]?.consumed_at instanceof Date
      ? formatDate(dbRows[0].consumed_at)
      : String(dbRows[0]?.consumed_at || '').slice(0, 10);

    recordResult(
      3,
      `Saving meal for past day preserves calendar date in database (${dbConsumedStr} === ${pastDateStr})`,
      t3.statusCode === 201 && dbConsumedStr === pastDateStr,
      t3.statusCode,
      `DB has ${dbConsumedStr}, expected ${pastDateStr}`
    );

    // -------------------------------------------------------------------------
    // TEST 4: getDailyNutrition for past day returns the saved meal
    // -------------------------------------------------------------------------
    const t4 = await requestJson(`http://localhost:5001/api/nutrition/daily?date=${pastDateStr}`, 'GET', null, token);
    const dailyPastMeals = t4.data?.data?.meals || [];
    const foundPastMeal = dailyPastMeals.find(m => m.id === meal3?.id);

    recordResult(
      4,
      'getDailyNutrition for past day immediately returns saved meal and totals',
      t4.statusCode === 200 && Boolean(foundPastMeal) && t4.data?.data?.totals?.calories > 0,
      t4.statusCode
    );

    // -------------------------------------------------------------------------
    // TEST 5: Rejecting a genuinely future timestamp in IST (tomorrow)
    // -------------------------------------------------------------------------
    const tomorrowDate = new Date();
    tomorrowDate.setDate(tomorrowDate.getDate() + 1);
    const tomorrowDateStr = formatDate(tomorrowDate);
    const tomorrowConsumedAt = `${tomorrowDateStr}T12:00:00${istOffset}`;

    const t5 = await requestJson('http://localhost:5001/api/nutrition/meals', 'POST', {
      meal_type: 'lunch',
      consumed_at: tomorrowConsumedAt,
      timezone_offset: -330,
      items: [{ food_id: peanutFood.id, quantity: 50 }]
    }, token);

    recordResult(
      5,
      'Rejecting future date (tomorrow) returns 400 with future error message',
      t5.statusCode === 400 && String(t5.data?.message || '').includes('in the future'),
      t5.statusCode,
      t5.data?.message
    );

    // -------------------------------------------------------------------------
    // TEST 6: Rejecting a genuinely future timestamp in IST (+3 hours today)
    // -------------------------------------------------------------------------
    const futureEpochMs = Date.now() + 3 * 60 * 60 * 1000;
    const futIstMs = futureEpochMs + 5.5 * 60 * 60 * 1000;
    const futIstObj = new Date(futIstMs);
    const futTimeStr = `${futIstObj.getUTCFullYear()}-${pad(futIstObj.getUTCMonth() + 1)}-${pad(futIstObj.getUTCDate())}T${pad(futIstObj.getUTCHours())}:${pad(futIstObj.getUTCMinutes())}:00+05:30`;

    const t6 = await requestJson('http://localhost:5001/api/nutrition/meals', 'POST', {
      meal_type: 'dinner',
      consumed_at: futTimeStr,
      timezone_offset: -330,
      items: [{ food_id: peanutFood.id, quantity: 50 }]
    }, token);

    recordResult(
      6,
      'Rejecting genuinely future time today in IST (+3 hours) returns 400',
      t6.statusCode === 400 && String(t6.data?.message || '').includes('in the future'),
      t6.statusCode,
      t6.data?.message
    );

    // -------------------------------------------------------------------------
    // TEST 7: Correct behavior close to midnight IST (23:45 IST)
    // -------------------------------------------------------------------------
    const lateNightConsumedAt = `${pastDateStr}T23:45:00+05:30`;
    const t7 = await requestJson('http://localhost:5001/api/nutrition/meals', 'POST', {
      meal_type: 'dinner',
      consumed_at: lateNightConsumedAt,
      timezone_offset: -330,
      notes: 'Late dinner close to midnight IST',
      items: [{ food_id: peanutFood.id, quantity: 40 }]
    }, token);

    const [lateDbRows] = await pool.query('SELECT DATE_FORMAT(consumed_at, "%Y-%m-%d") as date_str FROM meals WHERE id = ?', [t7.data?.data?.id || 0]);
    const lateDbDate = lateDbRows[0]?.date_str;

    recordResult(
      7,
      `Late-night meal at 23:45 IST is preserved on calendar date ${pastDateStr}`,
      t7.statusCode === 201 && lateDbDate === pastDateStr,
      t7.statusCode,
      `DB has ${lateDbDate}, expected ${pastDateStr}`
    );

    // -------------------------------------------------------------------------
    // TEST 8: Timezone WEST OF UTC (EDT, UTC-04:00, offset +240 minutes)
    // -------------------------------------------------------------------------
    const nowUtcMs = Date.now();
    const edtOffsetMinutes = 240;
    const edtMs = nowUtcMs - edtOffsetMinutes * 60 * 1000;
    const edtDate = new Date(edtMs);
    const edtDateStr = `${edtDate.getUTCFullYear()}-${pad(edtDate.getUTCMonth() + 1)}-${pad(edtDate.getUTCDate())}`;
    const edtTimeStr = `${pad(edtDate.getUTCHours())}:${pad(edtDate.getUTCMinutes())}:00`;
    const edtConsumedAt = `${edtDateStr}T${edtTimeStr}-04:00`;

    const t8 = await requestJson('http://localhost:5001/api/nutrition/meals', 'POST', {
      meal_type: 'breakfast',
      consumed_at: edtConsumedAt,
      timezone_offset: edtOffsetMinutes,
      notes: 'New York EDT breakfast',
      items: [{ food_id: peanutFood.id, quantity: 35 }]
    }, token);

    const meal8 = t8.data?.data;
    const [dbRows8] = await pool.query('SELECT DATE_FORMAT(consumed_at, "%Y-%m-%d") as date_str FROM meals WHERE id = ?', [meal8?.id || 0]);
    const dbDate8 = dbRows8[0]?.date_str;

    recordResult(
      8,
      `Timezone west of UTC (EDT, UTC-04:00) saves current meal and preserves calendar date (${dbDate8} === ${edtDateStr})`,
      t8.statusCode === 201 && dbDate8 === edtDateStr,
      t8.statusCode,
      t8.data?.message
    );

    // -------------------------------------------------------------------------
    // TEST 9: Rejecting genuinely future timestamp in a timezone WEST OF UTC
    // -------------------------------------------------------------------------
    const futEdtUtc = Date.now() + 4 * 60 * 60 * 1000;
    const futEdtLocalMs = futEdtUtc - edtOffsetMinutes * 60 * 1000;
    const futEdtDate = new Date(futEdtLocalMs);
    const futEdtDateStr = `${futEdtDate.getUTCFullYear()}-${pad(futEdtDate.getUTCMonth() + 1)}-${pad(futEdtDate.getUTCDate())}`;
    const futEdtTime = `${pad(futEdtDate.getUTCHours())}:${pad(futEdtDate.getUTCMinutes())}:00`;
    const futEdtConsumedAt = `${futEdtDateStr}T${futEdtTime}-04:00`;

    const t9 = await requestJson('http://localhost:5001/api/nutrition/meals', 'POST', {
      meal_type: 'lunch',
      consumed_at: futEdtConsumedAt,
      timezone_offset: edtOffsetMinutes,
      items: [{ food_id: peanutFood.id, quantity: 50 }]
    }, token);

    recordResult(
      9,
      'Rejecting genuinely future timestamp in timezone west of UTC (EDT +4 hours) returns 400',
      t9.statusCode === 400 && String(t9.data?.message || '').includes('in the future'),
      t9.statusCode,
      t9.data?.message
    );

    // -------------------------------------------------------------------------
    // TEST 10: Durable Idempotency Key - Retrying identical request returns original meal
    // -------------------------------------------------------------------------
    const testIdempKey = `durable_idemp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const idempPayload = {
      meal_type: 'snack',
      consumed_at: currentIstConsumedAt,
      timezone_offset: -330,
      idempotency_key: testIdempKey,
      notes: 'Durable idempotency snack',
      items: [{ food_id: peanutFood.id, quantity: 45 }]
    };

    const t10a = await requestJson('http://localhost:5001/api/nutrition/meals', 'POST', idempPayload, token);
    const meal10aId = t10a.data?.data?.id;

    // Retry identical request with same key
    const t10b = await requestJson('http://localhost:5001/api/nutrition/meals', 'POST', idempPayload, token);
    const meal10bId = t10b.data?.data?.id;

    const [idempCountRows] = await pool.query(
      'SELECT COUNT(*) as cnt FROM meal_idempotency WHERE user_id = ? AND idempotency_key = ?',
      [userId, testIdempKey]
    );

    recordResult(
      10,
      'Retrying identical request with idempotency_key returns original meal and persists exactly 1 idempotency record',
      t10a.statusCode === 201 && (t10b.statusCode === 200 || t10b.statusCode === 201) &&
      meal10aId === meal10bId && Number(idempCountRows[0].cnt) === 1,
      t10b.statusCode,
      `Meal ID: ${meal10aId} vs ${meal10bId}, Idempotency rows: ${idempCountRows[0]?.cnt}`
    );

    // -------------------------------------------------------------------------
    // TEST 11: Repeated request after in-memory cache loss (simulating container restart)
    // -------------------------------------------------------------------------
    // Clear in-memory cache completely to simulate Render container restart / cold start
    nutritionService._idempotencyCache.clear();

    const t11 = await requestJson('http://localhost:5001/api/nutrition/meals', 'POST', idempPayload, token);
    const meal11Id = t11.data?.data?.id;

    recordResult(
      11,
      'Repeated request after in-memory cache loss durably retrieves existing meal from database without duplicate',
      (t11.statusCode === 200 || t11.statusCode === 201) && meal11Id === meal10aId,
      t11.statusCode,
      `Expected ${meal10aId}, got ${meal11Id}`
    );

    // -------------------------------------------------------------------------
    // TEST 12: Replaying same key with different payload is rejected with 409 Conflict
    // -------------------------------------------------------------------------
    const conflictingPayload = {
      meal_type: 'snack',
      consumed_at: currentIstConsumedAt,
      timezone_offset: -330,
      idempotency_key: testIdempKey,
      notes: 'Tampered / changed snack',
      items: [{ food_id: peanutFood.id, quantity: 60 }] // Different quantity!
    };

    const t12 = await requestJson('http://localhost:5001/api/nutrition/meals', 'POST', conflictingPayload, token);

    recordResult(
      12,
      'Replaying same idempotency key with different payload returns 409 Conflict',
      t12.statusCode === 409 && String(t12.data?.message || '').includes('already used with a different'),
      t12.statusCode,
      t12.data?.message
    );

    // -------------------------------------------------------------------------
    // TEST 13: Concurrent requests racing with the same idempotency key
    // -------------------------------------------------------------------------
    const raceKey = `race_key_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const racePayload = {
      meal_type: 'breakfast',
      consumed_at: `${todayStr}T08:00:00+05:30`,
      timezone_offset: -330,
      idempotency_key: raceKey,
      notes: 'Concurrent race breakfast',
      items: [{ food_id: peanutFood.id, quantity: 40 }]
    };

    // Fire 3 simultaneous concurrent HTTP requests
    const raceResults = await Promise.all([
      requestJson('http://localhost:5001/api/nutrition/meals', 'POST', racePayload, token),
      requestJson('http://localhost:5001/api/nutrition/meals', 'POST', racePayload, token),
      requestJson('http://localhost:5001/api/nutrition/meals', 'POST', racePayload, token)
    ]);

    const raceMealIds = raceResults.map(r => r.data?.data?.id).filter(Boolean);
    const allSameId = raceMealIds.length === 3 && raceMealIds.every(id => id === raceMealIds[0]);

    const [raceDbRows] = await pool.query(
      'SELECT COUNT(*) as cnt FROM meal_idempotency WHERE user_id = ? AND idempotency_key = ?',
      [userId, raceKey]
    );

    recordResult(
      13,
      'Concurrent requests with same key safely resolve via unique constraint to 1 meal without race duplicates',
      allSameId && Number(raceDbRows[0].cnt) === 1,
      raceResults[0].statusCode,
      `Returned IDs: ${raceMealIds.join(', ')}, DB count: ${raceDbRows[0]?.cnt}`
    );

    // -------------------------------------------------------------------------
    // TEST 14: No heuristic suppression for unkeyed requests (both legitimate meals saved)
    // -------------------------------------------------------------------------
    const unkeyedPayload = {
      meal_type: 'snack',
      consumed_at: `${todayStr}T08:30:00+05:30`,
      timezone_offset: -330,
      notes: 'Legitimate distinct portion',
      items: [{ food_id: peanutFood.id, quantity: 25 }]
    };

    const t14a = await requestJson('http://localhost:5001/api/nutrition/meals', 'POST', unkeyedPayload, token);
    const t14b = await requestJson('http://localhost:5001/api/nutrition/meals', 'POST', unkeyedPayload, token);

    const id14a = t14a.data?.data?.id;
    const id14b = t14b.data?.data?.id;

    const [unkeyedDbRows] = await pool.query(
      'SELECT COUNT(*) as cnt FROM meals WHERE user_id = ? AND notes = "Legitimate distinct portion"',
      [userId]
    );

    recordResult(
      14,
      'Unkeyed requests are not heuristically suppressed (both portions saved as distinct records)',
      t14a.statusCode === 201 && t14b.statusCode === 201 &&
      Boolean(id14a) && Boolean(id14b) && id14a !== id14b &&
      Number(unkeyedDbRows[0].cnt) === 2,
      t14b.statusCode,
      `IDs: ${id14a}, ${id14b}. Count: ${unkeyedDbRows[0]?.cnt}`
    );

    // -------------------------------------------------------------------------
    // TEST 15: Saving two DIFFERENT meals with SAME meal type and timestamp
    // -------------------------------------------------------------------------
    const courseTimestamp = `${todayStr}T09:15:00+05:30`;
    const mealCourse1 = await requestJson('http://localhost:5001/api/nutrition/meals', 'POST', {
      meal_type: 'lunch',
      consumed_at: courseTimestamp,
      timezone_offset: -330,
      notes: 'Course 1: Fresh Salad',
      items: [{ food_id: peanutFood.id, quantity: 20 }]
    }, token);

    const mealCourse2 = await requestJson('http://localhost:5001/api/nutrition/meals', 'POST', {
      meal_type: 'lunch',
      consumed_at: courseTimestamp,
      timezone_offset: -330,
      notes: 'Course 2: Main Bowl',
      items: [{ food_id: peanutFood.id, quantity: 20 }]
    }, token);

    const idCourse1 = mealCourse1.data?.data?.id;
    const idCourse2 = mealCourse2.data?.data?.id;

    const [courseCountRows] = await pool.query(
      'SELECT COUNT(*) as cnt FROM meals WHERE user_id = ? AND meal_type = "lunch" AND notes LIKE "Course %"',
      [userId]
    );

    recordResult(
      15,
      'Saving two different meals with same meal type and timestamp preserves BOTH records',
      mealCourse1.statusCode === 201 && mealCourse2.statusCode === 201 &&
      Boolean(idCourse1) && Boolean(idCourse2) && idCourse1 !== idCourse2 &&
      Number(courseCountRows[0].cnt) === 2,
      mealCourse2.statusCode,
      `Meals created: ${idCourse1}, ${idCourse2}. Count: ${courseCountRows[0]?.cnt}`
    );

    // -------------------------------------------------------------------------
    // TEST 16: Saving meals with DIFFERENT food items or quantities at the SAME timestamp
    // -------------------------------------------------------------------------
    const sameTime = `${todayStr}T10:20:00+05:30`;
    const mealQtyA = await requestJson('http://localhost:5001/api/nutrition/meals', 'POST', {
      meal_type: 'snack',
      consumed_at: sameTime,
      timezone_offset: -330,
      notes: 'Portion A',
      items: [{ food_id: peanutFood.id, quantity: 30 }]
    }, token);

    const mealQtyB = await requestJson('http://localhost:5001/api/nutrition/meals', 'POST', {
      meal_type: 'snack',
      consumed_at: sameTime,
      timezone_offset: -330,
      notes: 'Portion B',
      items: [{ food_id: peanutFood.id, quantity: 60 }]
    }, token);

    const mealDiffFood = await requestJson('http://localhost:5001/api/nutrition/meals', 'POST', {
      meal_type: 'snack',
      consumed_at: sameTime,
      timezone_offset: -330,
      notes: 'Different food item',
      items: [{ food_id: secondFood.id, quantity: secondFood.serving_quantity || 1 }]
    }, token);

    const idQtyA = mealQtyA.data?.data?.id;
    const idQtyB = mealQtyB.data?.data?.id;
    const idDiffFood = mealDiffFood.data?.data?.id;

    const allThreeDistinct = idQtyA && idQtyB && idDiffFood &&
      idQtyA !== idQtyB && idQtyB !== idDiffFood && idQtyA !== idDiffFood;

    recordResult(
      16,
      'Saving meals with different food items or quantities at same timestamp preserves all distinct meals',
      mealQtyA.statusCode === 201 && mealQtyB.statusCode === 201 && mealDiffFood.statusCode === 201 && allThreeDistinct,
      mealDiffFood.statusCode,
      `IDs: ${idQtyA}, ${idQtyB}, ${idDiffFood}`
    );

    // -------------------------------------------------------------------------
    // TEST 17: getDailyNutrition returns all meals and accurate totals
    // -------------------------------------------------------------------------
    const t17 = await requestJson(`http://localhost:5001/api/nutrition/daily?date=${todayStr}`, 'GET', null, token);
    const todayDaily = t17.data?.data;
    const todayMeals = todayDaily?.meals || [];
    const foundMeal1 = todayMeals.find(m => m.id === meal1?.id);

    recordResult(
      17,
      'Today daily nutrition summary reflects all saved meals with aggregated macronutrients',
      t17.statusCode === 200 && Boolean(foundMeal1) && todayDaily.totals.calories > 0 && todayDaily.totals.protein > 0,
      t17.statusCode
    );

  } catch (err) {
    console.error('Unexpected test error:', err);
    failed++;
  } finally {
    if (serverInstance) serverInstance.close();
  }

  console.log('\n====================================================');
  console.log(` TIMEZONE & IDEMPOTENCY RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log('====================================================\n');

  if (failed > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

runTimezoneMealTestSuite();
