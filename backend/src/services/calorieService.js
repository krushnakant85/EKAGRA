const profileRepository = require('../repositories/profileRepository');
const { javaEngine } = require('../config/environment');
const { HTTP_STATUS } = require('../config/constants');

/**
 * Service to calculate BMR, TDEE, and calorie targets for the authenticated user.
 */
class CalorieService {
  /**
   * Calculate calorie estimate by retrieving user profile, validating fields,
   * and delegating mathematical calculations to the Java calculation daemon.
   *
   * @param {number} userId - Authenticated user ID
   * @returns {Promise<object>} Structured calorie estimate result
   */
  async getCalorieEstimate(userId, queryParams = {}) {
    const userProfile = await profileRepository.getProfileByUserId(userId);
    if (!userProfile) {
      const error = new Error('User profile not found');
      error.statusCode = HTTP_STATUS.NOT_FOUND;
      throw error;
    }

    const latestWeight = await profileRepository.getLatestWeightByUserId(userId);

    // Resolve inputs from query parameters if provided, otherwise fallback to database
    const resolvedAge =
      queryParams.age !== undefined && queryParams.age !== null && String(queryParams.age).trim() !== ''
        ? Number(queryParams.age)
        : (userProfile.age !== null ? Number(userProfile.age) : null);

    const resolvedGender =
      queryParams.gender !== undefined && queryParams.gender !== null && String(queryParams.gender).trim() !== ''
        ? String(queryParams.gender).trim()
        : userProfile.gender;

    const resolvedHeight =
      queryParams.height_cm !== undefined && queryParams.height_cm !== null && String(queryParams.height_cm).trim() !== ''
        ? Number(queryParams.height_cm)
        : (userProfile.height_cm !== null ? Number(userProfile.height_cm) : null);

    const resolvedActivity =
      queryParams.activity_level !== undefined && queryParams.activity_level !== null && String(queryParams.activity_level).trim() !== ''
        ? String(queryParams.activity_level).trim()
        : userProfile.activity_level;

    // Weight input: accept current_weight_kg or weight_kg from query params, or fallback to latestWeight
    let resolvedWeight = null;
    if (queryParams.current_weight_kg !== undefined && queryParams.current_weight_kg !== null && String(queryParams.current_weight_kg).trim() !== '') {
      resolvedWeight = Number(queryParams.current_weight_kg);
    } else if (queryParams.weight_kg !== undefined && queryParams.weight_kg !== null && String(queryParams.weight_kg).trim() !== '') {
      resolvedWeight = Number(queryParams.weight_kg);
    } else if (latestWeight !== null && latestWeight !== undefined) {
      resolvedWeight = Number(latestWeight);
    }

    // 1. Verify all required fields exist
    const missingFields = [];
    if (resolvedAge === null || isNaN(resolvedAge)) {
      missingFields.push('age');
    }
    if (!resolvedGender) {
      missingFields.push('gender');
    }
    if (resolvedHeight === null || isNaN(resolvedHeight)) {
      missingFields.push('height_cm');
    }
    if (!resolvedActivity) {
      missingFields.push('activity_level');
    }
    if (resolvedWeight === null || isNaN(resolvedWeight)) {
      missingFields.push('weight_kg');
    }

    if (missingFields.length > 0) {
      const error = new Error(
        `Cannot calculate calorie estimate: Missing required profile data: ${missingFields.join(', ')}`
      );
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      error.missingFields = missingFields;
      throw error;
    }

    // 2. Validate biological sex requirement for Mifflin-St Jeor formula
    const normalizedGender = resolvedGender.trim().toLowerCase();
    if (normalizedGender !== 'male' && normalizedGender !== 'female') {
      const error = new Error('BMR calculation requires selecting Male or Female for this formula.');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    // 3. Delegate to Java SE Calculation Engine with 4s timeout and 1 retry
    const payload = {
      age: Number(resolvedAge),
      gender: resolvedGender,
      height_cm: Number(resolvedHeight),
      weight_kg: Number(resolvedWeight),
      activity_level: resolvedActivity
    };

    let calculationData = null;
    let engineType = 'java';
    const maxRetries = 1; // 1 retry on timeout or error (total 2 attempts)

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      let timeoutId = null;
      try {
        const controller = new AbortController();
        timeoutId = setTimeout(() => controller.abort(), 4000);

        const engineResponse = await fetch(`${javaEngine.url}/calculate/calories`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(javaEngine.secret ? { 'X-Engine-Secret': javaEngine.secret } : {})
          },
          body: JSON.stringify(payload),
          signal: controller.signal
        });

        clearTimeout(timeoutId);

        if (!engineResponse.ok) {
          throw new Error(`Java engine returned HTTP status ${engineResponse.status}`);
        }

        const engineResult = await engineResponse.json().catch(() => null);
        if (!engineResult || !engineResult.success || !engineResult.data) {
          const errMsg = engineResult && engineResult.error
            ? engineResult.error
            : 'Java engine returned an unsuccessful response structure.';
          throw new Error(errMsg);
        }

        calculationData = {
          bmr: engineResult.data.bmr,
          tdee: engineResult.data.tdee,
          maintenance_calories: engineResult.data.maintenance_calories,
          moderate_deficit_calories: engineResult.data.moderate_deficit_calories,
          moderate_surplus_calories: engineResult.data.moderate_surplus_calories
        };
        engineType = 'java';
        break;
      } catch (networkOrTimeoutError) {
        if (timeoutId) clearTimeout(timeoutId);
        // Continue to retry if attempts remain, otherwise drop to js-fallback
      }
    }

    // If all Java engine attempts failed or timed out, compute in JS with identical Mifflin-St Jeor rounding
    if (!calculationData) {
      calculationData = CalorieService.computeMifflinStJeorJs({
        age: Number(resolvedAge),
        gender: resolvedGender,
        height_cm: Number(resolvedHeight),
        weight_kg: Number(resolvedWeight),
        activity_level: resolvedActivity
      });
      engineType = 'js-fallback';
    }

    // Format formatted response without exposing internal DB fields
    const formattedGender =
      resolvedGender.charAt(0).toUpperCase() + resolvedGender.slice(1).toLowerCase();

    return {
      inputs: {
        age: Number(resolvedAge),
        gender: formattedGender,
        height_cm: Number(resolvedHeight),
        weight_kg: Number(resolvedWeight),
        activity_level: resolvedActivity
      },
      calculation: calculationData,
      engine: engineType
    };
  }

  /**
   * Deterministic JavaScript calculation of Mifflin-St Jeor BMR, TDEE,
   * and calorie targets with rounding identical to Java engine.
   *
   * @param {object} params - { age, gender, height_cm, weight_kg, activity_level }
   * @returns {object} calculation results
   */
  static computeMifflinStJeorJs({ age, gender, height_cm, weight_kg, activity_level }) {
    const normalizedGender = String(gender).trim().toLowerCase();
    const normalizedActivity = String(activity_level).trim().toLowerCase();

    const activityMultipliers = {
      sedentary: 1.20,
      light: 1.375,
      moderate: 1.55,
      very_active: 1.725,
      extremely_active: 1.90
    };

    const multiplier = activityMultipliers[normalizedActivity];
    if (!multiplier) {
      const error = new Error(
        `Invalid activity level: ${activity_level}. Must be one of: sedentary, light, moderate, very_active, extremely_active.`
      );
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    // Base Mifflin-St Jeor equation: 10*weight + 6.25*height - 5*age
    const bmrBase = (10.0 * Number(weight_kg)) + (6.25 * Number(height_cm)) - (5.0 * Number(age));
    const bmr = normalizedGender === 'male' ? (bmrBase + 5.0) : (bmrBase - 161.0);
    const tdee = bmr * multiplier;

    const roundedBmr = Math.round(bmr);
    const roundedTdee = Math.round(tdee);
    const maintenance = roundedTdee;
    const moderateDeficit = maintenance - 300;
    const moderateSurplus = maintenance + 300;

    return {
      bmr: roundedBmr,
      tdee: roundedTdee,
      maintenance_calories: maintenance,
      moderate_deficit_calories: moderateDeficit,
      moderate_surplus_calories: moderateSurplus
    };
  }
}

CalorieService.prototype.computeMifflinStJeorJs = CalorieService.computeMifflinStJeorJs;

module.exports = new CalorieService();
