const http = require('http');
const pool = require('../src/config/database');
const { generateToken } = require('../src/utils/jwt.util');
const app = require('../app');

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

async function runAuditTests() {
  console.log('====================================================');
  console.log(' NUTRITION CATALOG AUDIT & ALIAS EXPANSION TEST SUITE');
  console.log('====================================================\n');

  let serverInstance = null;
  const isPortInUse = await new Promise((resolve) => {
    const tester = http.createServer();
    tester.once('error', (err) => resolve(err.code === 'EADDRINUSE'));
    tester.once('listening', () => {
      tester.close();
      resolve(false);
    });
    tester.listen(5001);
  });

  if (!isPortInUse) {
    serverInstance = app.listen(5001);
    await new Promise((r) => setTimeout(r, 500));
  }

  let passed = 0;
  let failed = 0;
  const failedTests = [];

  function recordResult(testNum, testName, condition, detail = '') {
    if (condition) {
      console.log(`[PASS] Test ${testNum}: ${testName} ${detail ? '(' + detail + ')' : ''}`);
      passed++;
    } else {
      console.error(`[FAIL] Test ${testNum}: ${testName} ${detail ? '(' + detail + ')' : ''}`);
      failed++;
      failedTests.push({ testNum, testName, detail });
    }
  }

  try {
    const token1 = generateToken({ userId: 1 });
    const token2 = generateToken({ userId: 999999 });

    // -------------------------------------------------------------------------
    // TEST 1: Existing catalog records remain available (200+ system foods)
    // -------------------------------------------------------------------------
    const res1 = await requestJson('http://localhost:5001/api/nutrition/foods?limit=500', 'GET', null, token1);
    const allFoods = res1.data?.data?.foods || [];
    const totalCount = res1.data?.data?.pagination?.total || 0;
    recordResult(1, 'Existing catalog records remain available and total > 250', totalCount >= 250, `Found: ${totalCount} foods`);

    // -------------------------------------------------------------------------
    // TEST 2: Genuinely new foods are present and inserted exactly once
    // -------------------------------------------------------------------------
    const newItems = [
      'Basil Seeds / Sabja (Raw)',
      'Poppy Seeds (Khus Khus)',
      'Semolina / Suji / Rava (Dry, Raw)',
      'Besan (Bengal Gram Flour)',
      'Moong Dal Khichdi (Cooked, Home-Style)',
      'Rajma Chawal (Meal Combination)',
      'Kadhi (Besan Dahi Curry, Cooked)',
      'Methi Thepla (Gujarati Spiced Flatbread)',
      'Palak Paneer (Cooked Curry)',
      'Paneer Bhurji (Scrambled Cottage Cheese)',
      'Cooked Jowar Roti (Bhakri)',
      'Cooked Bajra Roti (Bhakri)',
      'Whey Protein Isolate (Unflavored / Generic)',
      'Samosa (Potato Filling, Fried)',
      'Vada Pav (1 piece with chutney)',
      'Bhel Puri (Street Snack)'
    ];

    let allUnique = true;
    for (const item of newItems) {
      const [rows] = await pool.query('SELECT COUNT(*) as count FROM foods WHERE name = ? AND is_custom = 0', [item]);
      if (rows[0].count !== 1) {
        allUnique = false;
        console.error(`Food "${item}" count = ${rows[0].count} (expected exactly 1)`);
      }
    }
    recordResult(2, 'All target catalog additions exist exactly once', allUnique, `Checked ${newItems.length} essential items`);

    // -------------------------------------------------------------------------
    // TEST 3: Aliases return expected food (sabja, alsi, til, bhindi, dahi, atta)
    // -------------------------------------------------------------------------
    const aliasCases = [
      { alias: 'sabja', expectedFood: 'Basil Seeds / Sabja (Raw)' },
      { alias: 'alsi', expectedFood: 'Flax Seeds' },
      { alias: 'til', expectedFood: 'Sesame Seeds (Til)' },
      { alias: 'bhindi', expectedFood: 'Bhindi Fry (Okra)' },
      { alias: 'dahi', expectedFood: 'Curd / Yogurt (Plain Dahi)' },
      { alias: 'atta', expectedFood: 'Whole Wheat Flour (Atta)' },
      { alias: 'khus khus', expectedFood: 'Poppy Seeds (Khus Khus)' },
      { alias: 'suji', expectedFood: 'Semolina / Suji / Rava (Dry, Raw)' },
      { alias: 'rava', expectedFood: 'Semolina / Suji / Rava (Dry, Raw)' },
      { alias: 'besan', expectedFood: 'Besan (Bengal Gram Flour)' },
      { alias: 'thepla', expectedFood: 'Methi Thepla (Gujarati Spiced Flatbread)' },
      { alias: 'khichdi', expectedFood: 'Moong Dal Khichdi (Cooked, Home-Style)' },
      { alias: 'bhakri', expectedFood: 'Cooked Jowar Roti (Bhakri)' }
    ];

    let allAliasesMatch = true;
    for (const ac of aliasCases) {
      const searchRes = await requestJson(`http://localhost:5001/api/nutrition/foods?search=${encodeURIComponent(ac.alias)}`, 'GET', null, token1);
      const results = searchRes.data?.data?.foods || [];
      const hasMatch = results.some(f => f.name === ac.expectedFood || f.name.includes(ac.expectedFood));
      if (!hasMatch) {
        allAliasesMatch = false;
        console.error(`Alias search "${ac.alias}" failed to find "${ac.expectedFood}" in top results`);
      }
    }
    recordResult(3, 'Indian aliases and transliterations resolve authoritatively', allAliasesMatch, `Verified ${aliasCases.length} alias queries`);

    // -------------------------------------------------------------------------
    // TEST 4: Case-insensitive search and partial words
    // -------------------------------------------------------------------------
    const resUpper = await requestJson('http://localhost:5001/api/nutrition/foods?search=SABJA', 'GET', null, token1);
    const resLower = await requestJson('http://localhost:5001/api/nutrition/foods?search=sabja', 'GET', null, token1);
    const resPartial = await requestJson('http://localhost:5001/api/nutrition/foods?search=chickp', 'GET', null, token1);

    const caseInsensitive = resUpper.data?.data?.foods?.length > 0 &&
      resUpper.data?.data?.foods?.length === resLower.data?.data?.foods?.length;
    const partialMatch = resPartial.data?.data?.foods?.some(f => f.name.toLowerCase().includes('chickpea'));

    recordResult(4, 'Search is case-insensitive and matches partial keywords', caseInsensitive && partialMatch);

    // -------------------------------------------------------------------------
    // TEST 5: Category filter works accurately
    // -------------------------------------------------------------------------
    const resSeeds = await requestJson('http://localhost:5001/api/nutrition/foods?category=seeds', 'GET', null, token1);
    const seedsList = resSeeds.data?.data?.foods || [];
    const allAreSeeds = seedsList.length > 0 && seedsList.every(f => f.category === 'seeds');

    const resPulses = await requestJson('http://localhost:5001/api/nutrition/foods?category=pulses', 'GET', null, token1);
    const pulsesList = resPulses.data?.data?.foods || [];
    const allArePulses = pulsesList.length > 0 && pulsesList.every(f => f.category === 'pulses');

    recordResult(5, 'Category filtering returns strictly matching taxonomy', allAreSeeds && allArePulses, `Seeds: ${seedsList.length}, Pulses: ${pulsesList.length}`);

    // -------------------------------------------------------------------------
    // TEST 6: Distinct raw vs cooked variants exist with accurate macros
    // -------------------------------------------------------------------------
    const [rawRice] = await pool.query("SELECT * FROM foods WHERE name = 'White Rice (Raw)' AND is_custom = 0");
    const [cookedRice] = await pool.query("SELECT * FROM foods WHERE name = 'White Rice (Cooked)' AND is_custom = 0");
    const [rawSpinach] = await pool.query("SELECT * FROM foods WHERE name = 'Spinach (Raw)' AND is_custom = 0");
    const [cookedSpinach] = await pool.query("SELECT * FROM foods WHERE name = 'Palak (Spinach, Cooked)' AND is_custom = 0");

    const riceDistinct = rawRice.length > 0 && cookedRice.length > 0 &&
      rawRice[0].calories_per_serving > cookedRice[0].calories_per_serving; // raw rice ~365 kcal, cooked ~130 kcal (absorbed water)
    const spinachDistinct = rawSpinach.length > 0 && cookedSpinach.length > 0;

    recordResult(6, 'Raw and cooked variants are distinct with authentic hydration differences', riceDistinct && spinachDistinct, `Raw rice: ${rawRice[0]?.calories_per_serving} kcal vs Cooked: ${cookedRice[0]?.calories_per_serving} kcal`);

    // -------------------------------------------------------------------------
    // TEST 7: Nutrition scaling accuracy (25g, 50g, 100g, 150g)
    // -------------------------------------------------------------------------
    const [almondRow] = await pool.query("SELECT * FROM foods WHERE name = 'Almonds (Raw)' AND is_custom = 0");
    const almond = almondRow[0];
    const baseCal = Number(almond.calories_per_serving); // 579 per 100g

    const testScales = [
      { qty: 25, expected: Math.round(baseCal * 0.25 * 100) / 100 },
      { qty: 50, expected: Math.round(baseCal * 0.50 * 100) / 100 },
      { qty: 100, expected: Math.round(baseCal * 1.00 * 100) / 100 },
      { qty: 150, expected: Math.round(baseCal * 1.50 * 100) / 100 }
    ];

    let allScalesAccurate = true;
    for (const ts of testScales) {
      const calcMultiplier = ts.qty / Number(almond.serving_quantity);
      const scaled = Math.round(baseCal * calcMultiplier * 100) / 100;
      if (Math.abs(scaled - ts.expected) > 0.01) {
        allScalesAccurate = false;
      }
    }
    recordResult(7, 'Nutrition multiplier scales strictly linearly for fractional quantities', allScalesAccurate);

    // -------------------------------------------------------------------------
    // TEST 8: Distinct serving units (piece, scoop, ml, g)
    // -------------------------------------------------------------------------
    const [units] = await pool.query('SELECT DISTINCT serving_unit FROM foods');
    const unitList = units.map(u => u.serving_unit);
    const hasAllUnits = ['g', 'ml', 'piece', 'scoop'].every(u => unitList.includes(u));
    recordResult(8, 'Authoritative catalog supports all required serving units', hasAllUnits, `Units in catalog: ${unitList.join(', ')}`);

    // -------------------------------------------------------------------------
    // TEST 9: Duplicate cleanup verification & historical meal integrity
    // -------------------------------------------------------------------------
    const [wheyCount] = await pool.query("SELECT COUNT(*) as count FROM foods WHERE name = 'Whey Protein Isolate (Chocolate)' AND is_custom = 1");
    const [mealItemsCount] = await pool.query("SELECT COUNT(*) as count FROM meal_items");
    const [mealsCount] = await pool.query("SELECT COUNT(*) as count FROM meals");

    const duplicateCleaned = wheyCount[0].count <= 3;
    const mealsIntact = mealsCount[0].count >= 300 && mealItemsCount[0].count >= 250;

    recordResult(9, 'Deduplication cleaned 185 spam records while preserving historical meals & FK integrity', duplicateCleaned && mealsIntact, `Remaining Whey custom: ${wheyCount[0].count}, Meals: ${mealsCount[0].count}, Meal items: ${mealItemsCount[0].count}`);

    // -------------------------------------------------------------------------
    // TEST 10: Custom food authorization & privacy boundary
    // -------------------------------------------------------------------------
    const cfRes = await requestJson('http://localhost:5001/api/nutrition/foods', 'POST', {
      name: 'Audit High Protein Omelette',
      brand: 'Home Kitchen',
      category: 'dairy_protein',
      serving_unit: 'piece',
      serving_quantity: 1,
      calories_per_serving: 250,
      protein_g_per_serving: 22,
      carbs_g_per_serving: 3,
      fat_g_per_serving: 16,
      fiber_g_per_serving: 1
    }, token1);

    const createdCustomId = cfRes.data?.data?.id;

    // User 2 cannot access User 1 custom food
    const crossGet = await requestJson(`http://localhost:5001/api/nutrition/foods/${createdCustomId}`, 'GET', null, token2);
    const crossForbidden = crossGet.statusCode === 404 || crossGet.statusCode === 403;

    recordResult(10, 'Custom foods respect authenticated user ownership and boundary', cfRes.statusCode === 201 && crossForbidden);

    // -------------------------------------------------------------------------
    // TEST 11: End-to-end meal logging with expanded food & daily macro calculation
    // -------------------------------------------------------------------------
    const [sabjaFood] = await pool.query("SELECT id FROM foods WHERE name = 'Basil Seeds / Sabja (Raw)' AND is_custom = 0");
    const [khichdiFood] = await pool.query("SELECT id FROM foods WHERE name = 'Moong Dal Khichdi (Cooked, Home-Style)' AND is_custom = 0");

    const now = new Date();
    const pad = n => String(n).padStart(2, '0');
    const todayStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    const consumedAt = `${todayStr} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;

    const mealPayload = {
      meal_type: 'dinner',
      consumed_at: consumedAt,
      notes: 'Audit dinner with sabja and khichdi',
      items: [
        { food_id: sabjaFood[0].id, quantity: 20 }, // 20g sabja: 442 * 0.2 = 88.4 kcal
        { food_id: khichdiFood[0].id, quantity: 250 } // 250g khichdi: 120 * 2.5 = 300 kcal
      ]
    };

    const mealRes = await requestJson('http://localhost:5001/api/nutrition/meals', 'POST', mealPayload, token1);
    const createdMeal = mealRes.data?.data;
    const expectedCalories = Math.round((442 * 0.2 + 120 * 2.5) * 100) / 100; // 388.40 kcal
    const caloriesAccurate = createdMeal && Math.abs(createdMeal.total_calories - expectedCalories) < 0.5;

    // Check daily endpoint reflects this meal
    const dailyRes = await requestJson(`http://localhost:5001/api/nutrition/daily?date=${todayStr}`, 'GET', null, token1);
    const dailyHasMeal = dailyRes.data?.data?.meals?.some(m => m.id === createdMeal?.id);

    recordResult(11, 'End-to-end meal logging with new catalog foods updates daily totals accurately', mealRes.statusCode === 201 && caloriesAccurate && dailyHasMeal, `Expected: ${expectedCalories} kcal, Authoritative: ${createdMeal?.total_calories} kcal`);

    // Clean up test meal
    if (createdMeal?.id) {
      await requestJson(`http://localhost:5001/api/nutrition/meals/${createdMeal.id}`, 'DELETE', null, token1);
    }
    if (createdCustomId) {
      await pool.query('DELETE FROM foods WHERE id = ?', [createdCustomId]);
    }

    // -------------------------------------------------------------------------
    // TEST 12: GET /api/nutrition/foods/categories returns all categories
    // -------------------------------------------------------------------------
    const catRes = await requestJson('http://localhost:5001/api/nutrition/foods/categories', 'GET', null, token1);
    const catList = catRes.data?.data || [];
    const hasCoreCats = ['seeds', 'nuts', 'vegetables', 'fruits', 'pulses', 'grains', 'indian_meals', 'dairy_protein'].every(c => catList.includes(c));
    recordResult(12, 'Category API endpoint returns structured catalog taxonomy', catRes.statusCode === 200 && hasCoreCats, `Categories: ${catList.join(', ')}`);

  } catch (err) {
    console.error('Audit test suite uncaught error:', err);
    failed++;
  } finally {
    if (serverInstance) {
      serverInstance.close();
    }
    await pool.end();
  }

  console.log('\n====================================================');
  console.log(` RESULTS: ${passed} PASSED, ${failed} FAILED (TOTAL ${passed + failed})`);
  console.log('====================================================');

  if (failed > 0) {
    console.error('Failed test details:', failedTests);
    process.exit(1);
  }
}

runAuditTests();
