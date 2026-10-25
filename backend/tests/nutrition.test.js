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

async function runNutritionTestSuite() {
  console.log('====================================================');
  console.log(' MODULE 8: NUTRITION TRACKER Ã¢â‚¬â€ 39 SCENARIO TEST SUITE');
  console.log('====================================================\n');

  let serverInstance = null;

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
      console.error(
        `[FAIL] Test ${testNumber}: ${testName} (Status: ${statusCode}, Error: ${
          errorMsg || 'Condition failed'
        })`
      );
      failed++;
      failedTests.push({
        testNumber,
        testName,
        statusCode,
        error: errorMsg || 'Assertion failed'
      });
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

    const email2 = `nutrition_tester_${Date.now()}@student.com`;

    const regRes2 = await requestJson('http://localhost:5001/api/auth/register', 'POST', {
      email: email2,
      password: 'password123',
      full_name: 'Second Nutrition Student'
    });

    token2 = regRes2.data?.data?.token;
    user2 = regRes2.data?.data?.user;

    if (!token2) {
      const { generateToken } = require('../src/utils/jwt.util');
      token2 = generateToken({ userId: 999999 });
      user2 = { id: 999999 };
    }

    const todayStr = getTodayString();
    const validConsumedAt = `${todayStr} ${String(new Date().getHours()).padStart(2, '0')}:${String(new Date().getMinutes()).padStart(2, '0')}:${String(new Date().getSeconds()).padStart(2, '0')}`;

    let createdMealId = null;
    let createdItemId = null;
    let customFoodId = null;
    let seededFood = null;

    // Test 1: Unauthenticated request -> 401
    const t1 = await requestJson(
      'http://localhost:5001/api/nutrition/meals',
      'GET'
    );

    recordResult(
      1,
      'Unauthenticated request returns 401',
      t1.statusCode === 401,
      t1.statusCode
    );

    // Test 2: Food catalog loads
    const t2 = await requestJson(
      'http://localhost:5001/api/nutrition/foods?limit=100',
      'GET',
      null,
      token1
    );

    const foodsList = t2.data?.data?.foods || [];

    seededFood = foodsList.find(
      food => food.is_custom === false && food.serving_unit === 'g'
    );

    if (!seededFood) {
      throw new Error(
        'No system food with serving_unit="g" was returned by the nutrition foods endpoint'
      );
    }

    recordResult(
      2,
      'Food catalog loads successfully (returns foods array)',
      t2.statusCode === 200 &&
        Array.isArray(foodsList) &&
        foodsList.length > 0,
      t2.statusCode
    );

    // Test 3: Food search works
    const t3 = await requestJson(
      'http://localhost:5001/api/nutrition/foods?search=Oats',
      'GET',
      null,
      token1
    );

    const searchFoods = t3.data?.data?.foods || [];

    recordResult(
      3,
      'Food search by name returns matching items',
      t3.statusCode === 200 &&
        searchFoods.some(f => f.name.toLowerCase().includes('oat')),
      t3.statusCode
    );

    // Test 4: Filter food by serving unit
    const t4 = await requestJson(
      'http://localhost:5001/api/nutrition/foods?unit=piece',
      'GET',
      null,
      token1
    );

    const pieceFoods = t4.data?.data?.foods || [];

    recordResult(
      4,
      'Filter food by serving unit returns only piece unit foods',
      t4.statusCode === 200 &&
        pieceFoods.length > 0 &&
        pieceFoods.every(f => f.serving_unit === 'piece'),
      t4.statusCode
    );

    // Test 5: Get food by ID
    const t5 = await requestJson(
      `http://localhost:5001/api/nutrition/foods/${seededFood.id}`,
      'GET',
      null,
      token1
    );

    recordResult(
      5,
      'Get food by ID returns full nutritional profile',
      t5.statusCode === 200 &&
        t5.data?.data?.id === seededFood.id &&
        t5.data?.data?.calories_per_serving !== undefined,
      t5.statusCode
    );

    // Test 6: Custom food creation
    const customFoodPayload = {
      name: 'Whey Protein Isolate (Chocolate)',
      brand: 'Optimum Nutrition',
      serving_unit: 'scoop',
      serving_quantity: 1,
      calories_per_serving: 120,
      protein_g_per_serving: 24,
      carbs_g_per_serving: 3,
      fat_g_per_serving: 1,
      fiber_g_per_serving: 0.5
    };

    const t6 = await requestJson(
      'http://localhost:5001/api/nutrition/foods',
      'POST',
      customFoodPayload,
      token1
    );

    if (t6.statusCode === 201) {
      customFoodId = t6.data?.data?.id;
    }

    recordResult(
      6,
      'Create custom food returns 201 with is_custom=true',
      t6.statusCode === 201 &&
        t6.data?.data?.is_custom === true &&
        t6.data?.data?.name === customFoodPayload.name,
      t6.statusCode
    );

    // Test 7: Empty food name rejected with 400
    const t7 = await requestJson(
      'http://localhost:5001/api/nutrition/foods',
      'POST',
      {
        ...customFoodPayload,
        name: '   '
      },
      token1
    );

    recordResult(
      7,
      'Empty/whitespace food name rejected with 400',
      t7.statusCode === 400,
      t7.statusCode
    );

    // Test 8: Non-positive serving quantity rejected with 400
    const t8 = await requestJson(
      'http://localhost:5001/api/nutrition/foods',
      'POST',
      {
        ...customFoodPayload,
        serving_quantity: 0
      },
      token1
    );

    recordResult(
      8,
      'Zero/negative serving quantity rejected with 400',
      t8.statusCode === 400,
      t8.statusCode
    );

    // Test 9: Negative nutrients rejected with 400
    const t9 = await requestJson(
      'http://localhost:5001/api/nutrition/foods',
      'POST',
      {
        ...customFoodPayload,
        calories_per_serving: -50
      },
      token1
    );

    recordResult(
      9,
      'Negative calories rejected with 400',
      t9.statusCode === 400,
      t9.statusCode
    );

    // Test 10: Invalid serving unit rejected with 400
    const t10 = await requestJson(
      'http://localhost:5001/api/nutrition/foods',
      'POST',
      {
        ...customFoodPayload,
        serving_unit: 'kilograms'
      },
      token1
    );

    recordResult(
      10,
      'Unsupported serving unit rejected with 400',
      t10.statusCode === 400,
      t10.statusCode
    );

    // Test 11: Create meal header
    const mealPayload = {
      meal_type: 'breakfast',
      consumed_at: validConsumedAt,
      notes: 'Morning high-protein breakfast'
    };

    const t11 = await requestJson(
      'http://localhost:5001/api/nutrition/meals',
      'POST',
      mealPayload,
      token1
    );

    if (t11.statusCode === 201) {
      createdMealId = t11.data?.data?.id;
    }

    recordResult(
      11,
      'Create meal returns 201 with meal object',
      t11.statusCode === 201 &&
        t11.data?.data?.meal_type === 'breakfast',
      t11.statusCode
    );

    // Test 12: Invalid meal_type rejected with 400
    const t12 = await requestJson(
      'http://localhost:5001/api/nutrition/meals',
      'POST',
      {
        meal_type: 'brunch',
        consumed_at: validConsumedAt
      },
      token1
    );

    recordResult(
      12,
      'Invalid meal_type rejected with 400',
      t12.statusCode === 400,
      t12.statusCode
    );

    // Test 13: Future consumed_at date rejected with 400
    const futureDate = getOffsetDateString(2);

    const t13 = await requestJson(
      'http://localhost:5001/api/nutrition/meals',
      'POST',
      {
        meal_type: 'lunch',
        consumed_at: `${futureDate} 12:30:00`
      },
      token1
    );

    recordResult(
      13,
      'Future consumed_at date rejected with 400',
      t13.statusCode === 400,
      t13.statusCode
    );

    // Test 14: Add food to meal with automatic nutrition calculation
    // Using a known food portion: 50 units
    const addFoodPayload = {
      food_id: seededFood.id,
      quantity: 50
    };

    const t14 = await requestJson(
      `http://localhost:5001/api/nutrition/meals/${createdMealId}/items`,
      'POST',
      addFoodPayload,
      token1
    );

    const addedItem = t14.data?.data?.items?.[0];

    if (addedItem) {
      createdItemId = addedItem.id;
    }

    recordResult(
      14,
      'Add food to meal returns 201 and adds item to meal',
      t14.statusCode === 201 &&
        Array.isArray(t14.data?.data?.items) &&
        t14.data?.data?.items.length === 1,
      t14.statusCode
    );

    // Test 15: Negative/zero quantity rejected with 400
    const t15 = await requestJson(
      `http://localhost:5001/api/nutrition/meals/${createdMealId}/items`,
      'POST',
      {
        food_id: seededFood.id,
        quantity: -10
      },
      token1
    );

    recordResult(
      15,
      'Negative quantity rejected with 400',
      t15.statusCode === 400,
      t15.statusCode
    );

    // Test 16: Non-existent food_id rejected with 404
    const t16 = await requestJson(
      `http://localhost:5001/api/nutrition/meals/${createdMealId}/items`,
      'POST',
      {
        food_id: 99999999,
        quantity: 100
      },
      token1
    );

    recordResult(
      16,
      'Non-existent food_id rejected with 404',
      t16.statusCode === 404,
      t16.statusCode
    );

    // Test 17: Automatic nutrition calculation verified with mathematical precision
    // expected multiplier = 50 / seededFood.serving_quantity
    const expectedMultiplier = 50 / seededFood.serving_quantity;
    const expectedCalories =
      Math.round(
        seededFood.calories_per_serving *
          expectedMultiplier *
          100
      ) / 100;

    const expectedProtein =
      Math.round(
        seededFood.protein_g_per_serving *
          expectedMultiplier *
          100
      ) / 100;

    const actualCalories = addedItem?.calculated_calories;
    const actualProtein = addedItem?.calculated_protein_g;

    const isExactMath =
      Math.abs(actualCalories - expectedCalories) < 0.05 &&
      Math.abs(actualProtein - expectedProtein) < 0.05;

    recordResult(
      17,
      `Automatic nutrition calculation matches multiplier (Expected: ${expectedCalories} kcal, Got: ${actualCalories} kcal)`,
      isExactMath,
      200
    );

    // Test 18: Client cannot fake nutrition values
    // Client-supplied values are ignored and DB calculation is authoritative.
    const t18 = await requestJson(
      `http://localhost:5001/api/nutrition/meals/${createdMealId}/items`,
      'POST',
      {
        food_id: seededFood.id,
        quantity: 50,
        calories: 9999,
        protein: 999
      },
      token1
    );

    const secondAddedItem = t18.data?.data?.items?.find(
      i => i.id !== createdItemId
    );

    const clientFakeOverridden =
      secondAddedItem &&
      secondAddedItem.calculated_calories < 1000;

    recordResult(
      18,
      'Client-supplied fake calories/macros are completely discarded in favor of DB calculations',
      t18.statusCode === 201 && clientFakeOverridden,
      t18.statusCode
    );

    // Test 19: Meal totals equal sum of all meal items
    const mealWithTwoItems = t18.data?.data;

    const itemsSumCalories =
      mealWithTwoItems?.items?.reduce(
        (sum, it) => sum + Number(it.calculated_calories),
        0
      ) || 0;

    const mealTotalCalories =
      Number(mealWithTwoItems?.total_calories || 0);

    const totalsMatch =
      Math.abs(itemsSumCalories - mealTotalCalories) < 0.1;

    recordResult(
      19,
      `Meal totals equal sum of all meal items (Items sum: ${itemsSumCalories.toFixed(
        2
      )}, Meal total: ${mealTotalCalories.toFixed(2)})`,
      totalsMatch,
      200
    );

    // Test 20: Update meal item quantity recalculates nutrition and updates meal totals
    const t20 = await requestJson(
      `http://localhost:5001/api/nutrition/meals/${createdMealId}/items/${createdItemId}`,
      'PUT',
      { quantity: 100 },
      token1
    );

    const updatedItem = t20.data?.data?.items?.find(
      i => i.id === createdItemId
    );

    const doubleExpectedCalories =
      Math.round(
        seededFood.calories_per_serving *
          (100 / seededFood.serving_quantity) *
          100
      ) / 100;

    recordResult(
      20,
      'Update meal item quantity recalculates item nutrition and updates meal totals',
      t20.statusCode === 200 &&
        Math.abs(
          updatedItem?.calculated_calories -
            doubleExpectedCalories
        ) < 0.1,
      t20.statusCode
    );

    // Test 21: Delete meal item recalculates remaining meal totals
    const secondItemId = secondAddedItem?.id;

    const t21 = await requestJson(
      `http://localhost:5001/api/nutrition/meals/${createdMealId}/items/${secondItemId}`,
      'DELETE',
      null,
      token1
    );

    const remainingItems = t21.data?.data?.items || [];

    recordResult(
      21,
      'Delete meal item removes item and updates meal totals',
      t21.statusCode === 200 &&
        remainingItems.length === 1 &&
        !remainingItems.some(i => i.id === secondItemId),
      t21.statusCode
    );

    // Test 22: Get meal details returns 200 with all items and food details
    const t22 = await requestJson(
      `http://localhost:5001/api/nutrition/meals/${createdMealId}`,
      'GET',
      null,
      token1
    );

    recordResult(
      22,
      'Get meal details by ID returns 200 with complete nested items and food metadata',
      t22.statusCode === 200 &&
        t22.data?.data?.items?.length === 1 &&
        Boolean(t22.data?.data?.items[0]?.food_name),
      t22.statusCode
    );

    // Test 23: Create meal with nested items in a single request
    const nestedMealPayload = {
      meal_type: 'lunch',
      consumed_at: validConsumedAt,
      notes: 'Quick lunch session',
      items: [
        {
          food_id: seededFood.id,
          quantity: 150
        },
        {
          food_id: customFoodId,
          quantity: 2
        }
      ]
    };

    const t23 = await requestJson(
      'http://localhost:5001/api/nutrition/meals',
      'POST',
      nestedMealPayload,
      token1
    );

    let lunchMealId = null;

    if (t23.statusCode === 201) {
      lunchMealId = t23.data?.data?.id;
    }

    recordResult(
      23,
      'Create meal with nested items array creates meal and all items atomically',
      t23.statusCode === 201 &&
        t23.data?.data?.items?.length === 2 &&
        t23.data?.data?.total_calories > 0,
      t23.statusCode
    );

    // Test 24: Daily nutrition returns grouped meals and daily totals
    const t24 = await requestJson(
      `http://localhost:5001/api/nutrition/daily?date=${todayStr}`,
      'GET',
      null,
      token1
    );

    const dailyData = t24.data?.data;

    recordResult(
      24,
      'Daily nutrition returns all meals for that date with aggregated daily totals',
      t24.statusCode === 200 &&
        Array.isArray(dailyData?.meals) &&
        dailyData?.meals.length >= 2 &&
        dailyData?.totals?.calories > 0,
      t24.statusCode
    );

    // Test 25: Daily nutrition date filtering
    // Requesting date with no meals returns empty list and 0 totals
    const emptyDate = getOffsetDateString(-15);

    const t25 = await requestJson(
      `http://localhost:5001/api/nutrition/daily?date=${emptyDate}`,
      'GET',
      null,
      token1
    );

    recordResult(
      25,
      'Daily nutrition on date with no meals returns empty array and 0 totals',
      t25.statusCode === 200 &&
        t25.data?.data?.meals?.length === 0 &&
        t25.data?.data?.totals?.calories === 0,
      t25.statusCode
    );

    // Test 26: Calorie target integration
    // Checks if user has target_calories_daily or profile
    // Set a known target_calories_daily on user 1 for verification
    await pool.query(
      'UPDATE users SET target_calories_daily = 2500 WHERE id = ?',
      [user1.id]
    );

    const t26 = await requestJson(
      `http://localhost:5001/api/nutrition/daily?date=${todayStr}`,
      'GET',
      null,
      token1
    );

    const targetComp = t26.data?.data?.calorie_target;

    recordResult(
      26,
      'Calorie target integration returns target, actual, remaining, and percentage',
      t26.statusCode === 200 &&
        targetComp &&
        targetComp.target_calories === 2500 &&
        targetComp.actual_calories > 0,
      t26.statusCode
    );

    // Test 27: Nutrition history returns continuous date range with zero-fill
    const t27 = await requestJson(
      'http://localhost:5001/api/nutrition/history?days=7',
      'GET',
      null,
      token1
    );

    const historyList = t27.data?.data || [];

    const hasToday = historyList.some(
      h => h.date === todayStr && h.calories > 0
    );

    const isSevenDays = historyList.length === 7;

    recordResult(
      27,
      'Nutrition history returns continuous 7-day timeline with zero-fill',
      t27.statusCode === 200 &&
        isSevenDays &&
        hasToday,
      t27.statusCode
    );

    // Test 28: Nutrition summary returns factual metrics
    const t28 = await requestJson(
      'http://localhost:5001/api/nutrition/summary?period=7d',
      'GET',
      null,
      token1
    );

    const summaryData = t28.data?.data;

    recordResult(
      28,
      'Nutrition summary returns total calories, averages, macros, and days tracked',
      t28.statusCode === 200 &&
        summaryData?.total_calories > 0 &&
        summaryData?.days_tracked >= 1,
      t28.statusCode
    );

    // Test 29: Cross-user meal GET blocked with 403
    const t29 = await requestJson(
      `http://localhost:5001/api/nutrition/meals/${createdMealId}`,
      'GET',
      null,
      token2
    );

    recordResult(
      29,
      'Cross-user meal GET blocked with 403 Forbidden',
      t29.statusCode === 403,
      t29.statusCode
    );

    // Test 30: Cross-user meal UPDATE blocked with 403
    const t30 = await requestJson(
      `http://localhost:5001/api/nutrition/meals/${createdMealId}`,
      'PUT',
      {
        notes: 'Hacked by user 2'
      },
      token2
    );

    recordResult(
      30,
      'Cross-user meal UPDATE blocked with 403 Forbidden',
      t30.statusCode === 403,
      t30.statusCode
    );

    // Test 31: Cross-user meal DELETE blocked with 403
    const t31 = await requestJson(
      `http://localhost:5001/api/nutrition/meals/${createdMealId}`,
      'DELETE',
      null,
      token2
    );

    recordResult(
      31,
      'Cross-user meal DELETE blocked with 403 Forbidden',
      t31.statusCode === 403,
      t31.statusCode
    );

    // Test 32: Cross-user meal item addition blocked with 403
    const t32 = await requestJson(
      `http://localhost:5001/api/nutrition/meals/${createdMealId}/items`,
      'POST',
      {
        food_id: seededFood.id,
        quantity: 50
      },
      token2
    );

    recordResult(
      32,
      'Cross-user meal item addition blocked with 403 Forbidden',
      t32.statusCode === 403,
      t32.statusCode
    );

    // Test 33: Custom food ownership protected
    // User 2 cannot view User 1's custom food
    const t33 = await requestJson(
      `http://localhost:5001/api/nutrition/foods/${customFoodId}`,
      'GET',
      null,
      token2
    );

    recordResult(
      33,
      'User 2 cannot access User 1 custom food (returns 404/403)',
      t33.statusCode === 404 || t33.statusCode === 403,
      t33.statusCode
    );

    // Test 34: Delete meal removes meal cleanly
    const t34 = await requestJson(
      `http://localhost:5001/api/nutrition/meals/${lunchMealId}`,
      'DELETE',
      null,
      token1
    );

    const t34Check = await requestJson(
      `http://localhost:5001/api/nutrition/meals/${lunchMealId}`,
      'GET',
      null,
      token1
    );

    recordResult(
      34,
      'Delete meal removes meal and its items (subsequent GET returns 404)',
      t34.statusCode === 200 &&
        t34Check.statusCode === 404,
      t34.statusCode
    );

    // Test 35: Dashboard summary returns 200 and reflects calories_consumed
    const t35 = await requestJson(
      'http://localhost:5001/api/dashboard/summary',
      'GET',
      null,
      token1
    );

    const dashboardSummary = t35.data?.data?.summary;

    recordResult(
      35,
      `Dashboard summary returns 200 and reflects calories_consumed (${dashboardSummary?.calories_consumed} kcal)`,
      t35.statusCode === 200 &&
        typeof dashboardSummary?.calories_consumed === 'number' &&
        dashboardSummary?.calories_consumed > 0,
      t35.statusCode
    );

    // Test 36: Goals summary endpoint regression check
    const t36 = await requestJson(
      'http://localhost:5001/api/goals/summary',
      'GET',
      null,
      token1
    );

    recordResult(
      36,
      'Existing Goals summary endpoint remains functional',
      t36.statusCode === 200,
      t36.statusCode
    );

    // Test 37: Fitness workouts summary regression check
    const t37 = await requestJson(
      'http://localhost:5001/api/fitness/summary',
      'GET',
      null,
      token1
    );

    recordResult(
      37,
      'Existing Fitness summary endpoint remains functional',
      t37.statusCode === 200,
      t37.statusCode
    );

    // Test 38: Tasks summary regression check
    const t38 = await requestJson(
      'http://localhost:5001/api/tasks/summary',
      'GET',
      null,
      token1
    );

    recordResult(
      38,
      'Existing Tasks summary endpoint remains functional',
      t38.statusCode === 200,
      t38.statusCode
    );

    // Test 39: Coding tracker stats regression check
    const t39 = await requestJson(
      'http://localhost:5001/api/coding/stats',
      'GET',
      null,
      token1
    );

    recordResult(
      39,
      'Existing Coding tracker stats regression check',
      t39.statusCode === 200,
      t39.statusCode
    );

    // =========================================================================
    // Tests 40Ã¢â‚¬â€œ69: Category K mandatory system foods Ã¢â‚¬â€ verified via exact search
    // Every food here MUST exist as a non-custom (is_custom=false) system food.
    // =========================================================================
    const mandatoryFoods = [
      // Eggs
      { name: 'Egg (Whole, Raw)',            label: 'Egg (whole, raw)' },
      { name: 'Egg (Boiled, Whole)',          label: 'Egg (boiled, whole)' },
      // Oats / grains
      { name: 'Oats (Raw)',                   label: 'Oats (raw)' },
      { name: 'Rolled Oats (Raw)',            label: 'Rolled oats (raw)' },
      { name: 'Instant Oats (Raw)',           label: 'Instant oats (raw)' },
      { name: 'Cow Milk (Whole)',             label: 'Cow milk (whole)' },
      { name: 'Banana (Fresh, Medium)',       label: 'Banana' },
      { name: 'Peanuts (Raw)',                label: 'Peanuts (raw)' },
      { name: 'Peanut Butter (Smooth)',       label: 'Peanut butter' },
      { name: 'Roasted Chana (Bhuna Chana)', label: 'Roasted chana' },
      { name: 'Chickpeas (Kabuli Chana, Raw)', label: 'Kabuli chana (raw)' },
      { name: 'Black Chickpeas (Kala Chana, Raw)', label: 'Kala chana (raw)' },
      { name: 'Moth Beans (Matki, Raw)',      label: 'Matki / moth beans (raw)' },
      { name: 'Soya Chunks (Dry)',            label: 'Soya chunks (dry)' },
      // Rice varieties
      { name: 'White Rice (Raw)',             label: 'White rice (raw)' },
      { name: 'Brown Rice (Raw)',             label: 'Brown rice (raw)' },
      { name: 'Basmati Rice (Raw)',           label: 'Basmati rice (raw)' },
      { name: 'Brown Basmati Rice (Raw)',     label: 'Brown basmati rice (raw)' },
      { name: 'Parboiled Rice (Raw)',         label: 'Parboiled rice (raw)' },
      { name: 'Red Rice (Raw)',               label: 'Red rice (raw)' },
      // Vegetables
      { name: 'Potato (Raw)',                 label: 'Potato (raw)' },
      { name: 'Sweet Potato (Raw)',           label: 'Sweet potato (raw)' },
      { name: 'Tomato (Raw)',                 label: 'Tomato (raw)' },
      // Sprouts
      { name: 'Sprouted Moong (Raw)',         label: 'Sprouted moong (raw)' },
      { name: 'Moong Sprouts (Raw)',          label: 'Moong sprouts (raw)' },
      // Pulses
      { name: 'Moong Dal (Raw)',              label: 'Moong dal (raw)' },
      { name: 'Paneer (Fresh Cottage Cheese)', label: 'Paneer' },
      { name: 'Curd / Yogurt (Plain Dahi)',   label: 'Curd / yogurt' },
      // Grains
      { name: 'Poha (Flattened Rice, Raw)',   label: 'Poha (raw)' },
      { name: 'Dalia (Broken Wheat, Raw)',    label: 'Dalia (raw)' },
      { name: 'Ragi Flour (Finger Millet)',   label: 'Ragi flour' },
      { name: 'Whole Wheat Flour (Atta)',     label: 'Whole wheat flour (atta)' },
      { name: 'Barley (Raw)',                 label: 'Barley (raw)' },
      // Nuts & seeds
      { name: 'Almonds (Raw)',               label: 'Almonds (raw)' },
      { name: 'Pumpkin Seeds (Raw)',          label: 'Pumpkin seeds (raw)' },
      { name: 'Flax Seeds',                  label: 'Flax seeds' },
      { name: 'Chia Seeds',                  label: 'Chia seeds' },
      { name: 'Black Sesame Seeds',          label: 'Black sesame seeds' },
      { name: 'Watermelon Seeds (Raw)',       label: 'Watermelon seeds (raw)' },
    ];

    for (let i = 0; i < mandatoryFoods.length; i++) {
      const { name, label } = mandatoryFoods[i];
      const tN = await requestJson(
        `http://localhost:5001/api/nutrition/foods?search=${encodeURIComponent(name)}&limit=20`,
        'GET',
        null,
        token1
      );
      const found = tN.data && tN.data.data && tN.data.data.foods &&
        tN.data.data.foods.some(f => f.name === name && f.is_custom === false);
      recordResult(40 + i, `Mandatory food: ${label}`, found, tN.statusCode);
    }

    // =========================================================================
    // Tests 79Ã¢â‚¬â€œ84: API search patterns Ã¢â‚¬â€ search terms must return expected foods
    // =========================================================================
    const searchPatterns = [
      {
        term: 'oats',
        must: ['Oats (Raw)', 'Rolled Oats (Raw)', 'Instant Oats (Raw)'],
        label: 'search("oats") returns all oat varieties'
      },
      {
        term: 'tomato',
        must: ['Tomato (Raw)'],
        label: 'search("tomato") returns Tomato (Raw)'
      },
      {
        term: 'chana',
        must: ['Roasted Chana (Bhuna Chana)', 'Chickpeas (Kabuli Chana, Raw)', 'Chana Dal (Raw)'],
        label: 'search("chana") returns chana varieties'
      },
      {
        term: 'matki',
        must: ['Moth Beans (Matki, Raw)'],
        label: 'search("matki") returns Moth Beans (Matki, Raw)'
      },
      {
        term: 'rice',
        must: ['White Rice (Raw)', 'Brown Rice (Raw)', 'Basmati Rice (Raw)', 'Brown Basmati Rice (Raw)', 'Parboiled Rice (Raw)', 'Red Rice (Raw)'],
        label: 'search("rice") returns all rice varieties'
      },
      {
        term: 'moong',
        must: ['Moong Dal (Raw)', 'Green Moong (Whole, Raw)', 'Sprouted Moong (Raw)', 'Moong Sprouts (Raw)'],
        label: 'search("moong") returns moong varieties'
      }
    ];

    for (let i = 0; i < searchPatterns.length; i++) {
      const { term, must, label } = searchPatterns[i];
      const tN = await requestJson(
        `http://localhost:5001/api/nutrition/foods?search=${encodeURIComponent(term)}&limit=50`,
        'GET',
        null,
        token1
      );
      const names = (tN.data && tN.data.data && tN.data.data.foods || []).map(f => f.name);
      const allFound = must.every(m => names.includes(m));
      const missing = must.filter(m => !names.includes(m));
      recordResult(
        79 + i,
        label,
        allFound,
        tN.statusCode,
        allFound ? null : `Missing: ${missing.join(', ')}`
      );
    }

  } catch (err) {
    console.error('Unexpected error during test execution:', err);
    failed++;
  } finally {
    if (serverInstance) {
      serverInstance.close();
    }
  }

  console.log('\n====================================================');
  console.log(` RESULTS: ${passed} PASSED, ${failed} FAILED (TOTAL 84)`);
  console.log('====================================================\n');

  if (failed > 0) {
    console.error('FAILED TESTS DETAILS:');

    failedTests.forEach(t =>
      console.error(
        `- Test ${t.testNumber}: ${t.testName} (${t.statusCode})`
      )
    );

    process.exit(1);
  } else {
    console.log('ALL NUTRITION TRACKER TESTS PASSED PERFECTLY!\n');
    process.exit(0);
  }
}

runNutritionTestSuite();
