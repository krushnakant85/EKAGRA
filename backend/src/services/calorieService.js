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

    // 3. Delegate to Java SE Calculation Engine
    const payload = {
      age: Number(resolvedAge),
      gender: resolvedGender,
      height_cm: Number(resolvedHeight),
      weight_kg: Number(resolvedWeight),
      activity_level: resolvedActivity
    };

    let engineResponse;
    try {
      engineResponse = await fetch(`${javaEngine.url}/calculate/calories`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(javaEngine.secret ? { 'X-Engine-Secret': javaEngine.secret } : {})
        },
        body: JSON.stringify(payload)
      });
    } catch (networkError) {
      const error = new Error(
        'Calculation engine is currently unavailable. Please ensure the Java calculation service is running.'
      );
      error.statusCode = HTTP_STATUS.SERVICE_UNAVAILABLE;
      throw error;
    }

    const engineResult = await engineResponse.json().catch(() => null);

    if (!engineResponse.ok || !engineResult || !engineResult.success) {
      const errorMessage =
        engineResult && engineResult.error
          ? engineResult.error
          : 'Calculation engine failed to process calorie estimate.';
      const error = new Error(errorMessage);
      error.statusCode = engineResponse.status || HTTP_STATUS.BAD_REQUEST;
      throw error;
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
      calculation: {
        bmr: engineResult.data.bmr,
        tdee: engineResult.data.tdee,
        maintenance_calories: engineResult.data.maintenance_calories,
        moderate_deficit_calories: engineResult.data.moderate_deficit_calories,
        moderate_surplus_calories: engineResult.data.moderate_surplus_calories
      }
    };

  }
}

module.exports = new CalorieService();
