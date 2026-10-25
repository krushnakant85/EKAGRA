const assert = require('assert');
const profileRepository = require('../src/repositories/profileRepository');
const calorieService = require('../src/services/calorieService');

/**
 * =============================================================================
 * EKAGRA - Calorie Engine Fallback & Resilience Unit Tests
 * =============================================================================
 * Tests:
 * 1. Java engine mocked UP: asserts engine === 'java' and exact Mifflin-St Jeor numbers
 * 2. Java engine mocked TIMEOUT: asserts engine === 'js-fallback' and identical exact numbers
 * 3. Female fixture under timeout: asserts exact female BMR and TDEE numbers in JS fallback
 * 4. 1-Retry resilience: initial failure recovered on retry returns engine === 'java'
 * 5. Direct JS Mifflin-St Jeor calculation asserting exact numbers across multipliers
 * =============================================================================
 */

async function runTests() {
  console.log('====================================================');
  console.log(' UNIT TESTS: CALORIE SERVICE JAVA FALLBACK RESILIENCE');
  console.log('====================================================\n');

  let passed = 0;
  let failed = 0;

  function recordResult(name, condition, details = '') {
    if (condition) {
      console.log(`[PASS] ${name}`);
      passed++;
    } else {
      console.error(`[FAIL] ${name} ${details}`);
      failed++;
    }
  }

  // Backup original globals and repositories
  const originalFetch = global.fetch;
  const originalGetProfile = profileRepository.getProfileByUserId;
  const originalGetLatestWeight = profileRepository.getLatestWeightByUserId;

  try {
    // ---------------------------------------------------------------------------
    // Fixture Users
    // ---------------------------------------------------------------------------
    // Male: 25yo, 75kg, 180cm, moderate (1.55)
    // Base = 10*75 + 6.25*180 - 5*25 = 750 + 1125 - 125 = 1750
    // Male BMR = 1750 + 5 = 1755
    // TDEE = 1755 * 1.55 = 2720.25 -> 2720
    // Maintenance = 2720, Deficit = 2420, Surplus = 3020
    const fixtureUserMale = {
      id: 991,
      age: 25,
      gender: 'male',
      height_cm: 180,
      activity_level: 'moderate',
      full_name: 'Alex Male Fixture'
    };
    const fixtureWeightMale = 75;

    // Female: 22yo, 58kg, 165cm, light (1.375)
    // Base = 10*58 + 6.25*165 - 5*22 = 580 + 1031.25 - 110 = 1501.25
    // Female BMR = 1501.25 - 161 = 1340.25 -> 1340
    // TDEE = 1340.25 * 1.375 = 1842.84375 -> 1843
    // Maintenance = 1843, Deficit = 1543, Surplus = 2143
    const fixtureUserFemale = {
      id: 992,
      age: 22,
      gender: 'female',
      height_cm: 165,
      activity_level: 'light',
      full_name: 'Sam Female Fixture'
    };
    const fixtureWeightFemale = 58;

    // =========================================================================
    // TEST 1: Engine Mocked UP (Male Fixture)
    // =========================================================================
    console.log('--- Test 1: Engine Mocked UP (Healthy Java Service) ---');
    profileRepository.getProfileByUserId = async (id) => fixtureUserMale;
    profileRepository.getLatestWeightByUserId = async (id) => fixtureWeightMale;

    let javaEngineCallCount = 0;
    global.fetch = async (url, options) => {
      javaEngineCallCount++;
      return {
        ok: true,
        status: 200,
        json: async () => ({
          success: true,
          data: {
            bmr: 1755,
            tdee: 2720,
            maintenance_calories: 2720,
            moderate_deficit_calories: 2420,
            moderate_surplus_calories: 3020
          }
        })
      };
    };

    const resUp = await calorieService.getCalorieEstimate(fixtureUserMale.id);

    recordResult(
      'Engine UP: returns engine === "java"',
      resUp.engine === 'java',
      `Got: ${resUp.engine}`
    );
    recordResult(
      'Engine UP: exact BMR === 1755',
      resUp.calculation.bmr === 1755,
      `Got: ${resUp.calculation.bmr}`
    );
    recordResult(
      'Engine UP: exact TDEE === 2720',
      resUp.calculation.tdee === 2720,
      `Got: ${resUp.calculation.tdee}`
    );
    recordResult(
      'Engine UP: exact maintenance_calories === 2720',
      resUp.calculation.maintenance_calories === 2720,
      `Got: ${resUp.calculation.maintenance_calories}`
    );
    recordResult(
      'Engine UP: exact moderate_deficit_calories === 2420',
      resUp.calculation.moderate_deficit_calories === 2420,
      `Got: ${resUp.calculation.moderate_deficit_calories}`
    );
    recordResult(
      'Engine UP: exact moderate_surplus_calories === 3020',
      resUp.calculation.moderate_surplus_calories === 3020,
      `Got: ${resUp.calculation.moderate_surplus_calories}`
    );
    recordResult(
      'Engine UP: called exactly once without retries',
      javaEngineCallCount === 1,
      `Calls: ${javaEngineCallCount}`
    );

    // =========================================================================
    // TEST 2: Engine Mocked TIMEOUT (Male Fixture Fallback)
    // =========================================================================
    console.log('\n--- Test 2: Engine Mocked TIMEOUT (Fallback on Abort/Timeout) ---');
    let timeoutAttempts = 0;
    global.fetch = async (url, options) => {
      timeoutAttempts++;
      // Simulate AbortController timeout error thrown by fetch
      const err = new Error('The operation was aborted');
      err.name = 'AbortError';
      throw err;
    };

    const resTimeout = await calorieService.getCalorieEstimate(fixtureUserMale.id);

    recordResult(
      'Engine TIMEOUT: returns engine === "js-fallback"',
      resTimeout.engine === 'js-fallback',
      `Got: ${resTimeout.engine}`
    );
    recordResult(
      'Engine TIMEOUT: attempts exactly 2 times (1 initial + 1 retry)',
      timeoutAttempts === 2,
      `Attempts: ${timeoutAttempts}`
    );
    recordResult(
      'Engine TIMEOUT: exact JS fallback BMR === 1755',
      resTimeout.calculation.bmr === 1755,
      `Got: ${resTimeout.calculation.bmr}`
    );
    recordResult(
      'Engine TIMEOUT: exact JS fallback TDEE === 2720',
      resTimeout.calculation.tdee === 2720,
      `Got: ${resTimeout.calculation.tdee}`
    );
    recordResult(
      'Engine TIMEOUT: exact JS fallback maintenance_calories === 2720',
      resTimeout.calculation.maintenance_calories === 2720,
      `Got: ${resTimeout.calculation.maintenance_calories}`
    );
    recordResult(
      'Engine TIMEOUT: exact JS fallback moderate_deficit_calories === 2420',
      resTimeout.calculation.moderate_deficit_calories === 2420,
      `Got: ${resTimeout.calculation.moderate_deficit_calories}`
    );
    recordResult(
      'Engine TIMEOUT: exact JS fallback moderate_surplus_calories === 3020',
      resTimeout.calculation.moderate_surplus_calories === 3020,
      `Got: ${resTimeout.calculation.moderate_surplus_calories}`
    );

    // =========================================================================
    // TEST 3: Female Fixture under Timeout (JS Fallback Exact Rounding)
    // =========================================================================
    console.log('\n--- Test 3: Female Fixture with Light Activity (JS Fallback Rounding) ---');
    profileRepository.getProfileByUserId = async (id) => fixtureUserFemale;
    profileRepository.getLatestWeightByUserId = async (id) => fixtureWeightFemale;

    const resFemaleTimeout = await calorieService.getCalorieEstimate(fixtureUserFemale.id);

    recordResult(
      'Female TIMEOUT: returns engine === "js-fallback"',
      resFemaleTimeout.engine === 'js-fallback',
      `Got: ${resFemaleTimeout.engine}`
    );
    recordResult(
      'Female TIMEOUT: exact BMR === 1340 (1340.25 rounded)',
      resFemaleTimeout.calculation.bmr === 1340,
      `Got: ${resFemaleTimeout.calculation.bmr}`
    );
    recordResult(
      'Female TIMEOUT: exact TDEE === 1843 (1842.84 rounded)',
      resFemaleTimeout.calculation.tdee === 1843,
      `Got: ${resFemaleTimeout.calculation.tdee}`
    );
    recordResult(
      'Female TIMEOUT: exact maintenance_calories === 1843',
      resFemaleTimeout.calculation.maintenance_calories === 1843,
      `Got: ${resFemaleTimeout.calculation.maintenance_calories}`
    );
    recordResult(
      'Female TIMEOUT: exact moderate_deficit_calories === 1543',
      resFemaleTimeout.calculation.moderate_deficit_calories === 1543,
      `Got: ${resFemaleTimeout.calculation.moderate_deficit_calories}`
    );
    recordResult(
      'Female TIMEOUT: exact moderate_surplus_calories === 2143',
      resFemaleTimeout.calculation.moderate_surplus_calories === 2143,
      `Got: ${resFemaleTimeout.calculation.moderate_surplus_calories}`
    );

    // =========================================================================
    // TEST 4: 1-Retry Resilience (Fails on Attempt 1, Succeeds on Retry Attempt 2)
    // =========================================================================
    console.log('\n--- Test 4: 1-Retry Resilience (Transience Recovered on Retry) ---');
    profileRepository.getProfileByUserId = async (id) => fixtureUserMale;
    profileRepository.getLatestWeightByUserId = async (id) => fixtureWeightMale;

    let retryAttempts = 0;
    global.fetch = async (url, options) => {
      retryAttempts++;
      if (retryAttempts === 1) {
        throw new Error('Socket hang up / temporary timeout');
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          success: true,
          data: {
            bmr: 1755,
            tdee: 2720,
            maintenance_calories: 2720,
            moderate_deficit_calories: 2420,
            moderate_surplus_calories: 3020
          }
        })
      };
    };

    const resRetrySuccess = await calorieService.getCalorieEstimate(fixtureUserMale.id);

    recordResult(
      'Retry Success: attempted twice before succeeding',
      retryAttempts === 2,
      `Attempts: ${retryAttempts}`
    );
    recordResult(
      'Retry Success: returns engine === "java"',
      resRetrySuccess.engine === 'java',
      `Got: ${resRetrySuccess.engine}`
    );
    recordResult(
      'Retry Success: BMR === 1755',
      resRetrySuccess.calculation.bmr === 1755,
      `Got: ${resRetrySuccess.calculation.bmr}`
    );

    // =========================================================================
    // TEST 5: Direct Deterministic JS Mifflin-St Jeor Formula
    // =========================================================================
    console.log('\n--- Test 5: Direct JS Computation Multipliers Verification ---');
    const baseMale = { age: 20, gender: 'male', height_cm: 175, weight_kg: 70 };
    // BMR base = 10*70 + 6.25*175 - 5*20 = 700 + 1093.75 - 100 = 1693.75 + 5 = 1698.75

    const sed = calorieService.computeMifflinStJeorJs({ ...baseMale, activity_level: 'sedentary' });
    const very = calorieService.computeMifflinStJeorJs({ ...baseMale, activity_level: 'very_active' });
    const ext = calorieService.computeMifflinStJeorJs({ ...baseMale, activity_level: 'extremely_active' });

    // sedentary: 1698.75 * 1.20 = 2038.5 -> 2039
    recordResult('Direct JS Sedentary multiplier (1.20) TDEE === 2039', sed.tdee === 2039, `Got: ${sed.tdee}`);
    // very_active: 1698.75 * 1.725 = 2930.34375 -> 2930
    recordResult('Direct JS Very Active multiplier (1.725) TDEE === 2930', very.tdee === 2930, `Got: ${very.tdee}`);
    // extremely_active: 1698.75 * 1.90 = 3227.625 -> 3228
    recordResult('Direct JS Extremely Active multiplier (1.90) TDEE === 3228', ext.tdee === 3228, `Got: ${ext.tdee}`);

  } finally {
    // Restore original globals
    global.fetch = originalFetch;
    profileRepository.getProfileByUserId = originalGetProfile;
    profileRepository.getLatestWeightByUserId = originalGetLatestWeight;
  }

  console.log('\n====================================================');
  console.log(` RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log('====================================================');

  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch((err) => {
  console.error('Test execution error:', err);
  process.exit(1);
});
