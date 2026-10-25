const profileRepository = require('../repositories/profileRepository');
const { HTTP_STATUS } = require('../config/constants');

const VALID_ACTIVITY_LEVELS = [
  'sedentary',
  'light',
  'moderate',
  'very_active',
  'extremely_active'
];

/**
 * Get profile data for the authenticated user
 * @param {number} userId - Authenticated user ID
 * @returns {Promise<object>}
 */
const getProfile = async (userId) => {
  const userRow = await profileRepository.getProfileByUserId(userId);
  if (!userRow) {
    const error = new Error('User not found');
    error.statusCode = HTTP_STATUS.NOT_FOUND;
    throw error;
  }

  const latestWeight = await profileRepository.getLatestWeightByUserId(userId);

  return {
    id: userRow.id,
    full_name: userRow.full_name,
    email: userRow.email,
    age: userRow.age !== null ? Number(userRow.age) : null,
    gender: userRow.gender || null,
    height_cm: userRow.height_cm !== null ? Number(userRow.height_cm) : null,
    current_weight_kg: latestWeight !== null ? Number(latestWeight) : null,
    target_weight_kg: userRow.target_weight_kg !== null ? Number(userRow.target_weight_kg) : null,
    activity_level: userRow.activity_level || null,
    university: userRow.university || null,
    major: userRow.major || null,
    current_semester: userRow.current_semester !== null ? Number(userRow.current_semester) : null,
    target_study_hours: userRow.target_study_hours !== null ? Number(userRow.target_study_hours) : 0,
    target_steps: userRow.target_steps !== null ? Number(userRow.target_steps) : 0,
    target_calories: userRow.target_calories !== null ? Number(userRow.target_calories) : null,
    target_water_liters: userRow.target_water_liters !== null ? Number(userRow.target_water_liters) : 0
  };
};

/**
 * Update allowed profile fields with strict input validation
 * @param {number} userId - Authenticated user ID
 * @param {object} input - Updated fields payload
 * @returns {Promise<object>} - Updated profile
 */
const updateProfile = async (userId, input) => {
  if (!input || typeof input !== 'object') {
    const error = new Error('Invalid request body');
    error.statusCode = HTTP_STATUS.BAD_REQUEST;
    throw error;
  }

  // Strictly forbid updating protected fields
  if ('id' in input) {
    const error = new Error('Updating id is not permitted');
    error.statusCode = HTTP_STATUS.BAD_REQUEST;
    throw error;
  }

  if ('email' in input) {
    const demoSeedService = require('./demoSeedService');
    const isDemo = await demoSeedService.isDemoUser(userId);
    if (isDemo) {
      const error = new Error('Demo user cannot change email');
      error.statusCode = HTTP_STATUS.FORBIDDEN;
      throw error;
    }
    const error = new Error('Email cannot be updated through the profile endpoint');
    error.statusCode = HTTP_STATUS.BAD_REQUEST;
    throw error;
  }

  if ('password' in input || 'password_hash' in input) {
    const error = new Error('Password cannot be updated through the profile endpoint');
    error.statusCode = HTTP_STATUS.BAD_REQUEST;
    throw error;
  }

  const fieldsToUpdate = {};

  // 1. full_name
  if (input.full_name !== undefined) {
    if (typeof input.full_name !== 'string' || input.full_name.trim().length === 0) {
      const error = new Error('Full name must be a non-empty string');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }
    if (input.full_name.trim().length > 100) {
      const error = new Error('Full name cannot exceed 100 characters');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }
    fieldsToUpdate.full_name = input.full_name.trim();
  }

  // 2. age
  if (input.age !== undefined) {
    if (input.age === null) {
      fieldsToUpdate.age = null;
    } else {
      const ageNum = Number(input.age);
      if (!Number.isInteger(ageNum) || ageNum < 13 || ageNum > 100) {
        const error = new Error('Age must be an integer between 13 and 100');
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
      fieldsToUpdate.age = ageNum;
    }
  }

  // 3. gender
  if (input.gender !== undefined) {
    if (input.gender === null || input.gender === '') {
      fieldsToUpdate.gender = null;
    } else {
      if (typeof input.gender !== 'string' || input.gender.trim().length > 30) {
        const error = new Error('Gender must be a string of at most 30 characters');
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
      fieldsToUpdate.gender = input.gender.trim();
    }
  }

  // 4. height_cm
  if (input.height_cm !== undefined) {
    if (input.height_cm === null) {
      fieldsToUpdate.height_cm = null;
    } else {
      const height = Number(input.height_cm);
      if (isNaN(height) || height < 50 || height > 250) {
        const error = new Error('Height must be a positive number between 50 and 250 cm');
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
      fieldsToUpdate.height_cm = Math.round(height * 100) / 100;
    }
  }

  // 5. target_weight_kg
  if (input.target_weight_kg !== undefined) {
    if (input.target_weight_kg === null) {
      fieldsToUpdate.target_weight_kg = null;
    } else {
      const weight = Number(input.target_weight_kg);
      if (isNaN(weight) || weight < 20 || weight > 300) {
        const error = new Error('Target weight must be a positive number between 20 and 300 kg');
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
      fieldsToUpdate.target_weight_kg = Math.round(weight * 100) / 100;
    }
  }

  // 6. activity_level
  if (input.activity_level !== undefined) {
    if (input.activity_level === null || input.activity_level === '') {
      fieldsToUpdate.activity_level = null;
    } else {
      const level = String(input.activity_level).toLowerCase().trim();
      if (!VALID_ACTIVITY_LEVELS.includes(level)) {
        const error = new Error(`Activity level must be one of: ${VALID_ACTIVITY_LEVELS.join(', ')}`);
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
      fieldsToUpdate.activity_level = level;
    }
  }

  // 7. university
  if (input.university !== undefined) {
    if (input.university === null || input.university === '') {
      fieldsToUpdate.university = null;
    } else {
      if (typeof input.university !== 'string' || input.university.trim().length > 150) {
        const error = new Error('University cannot exceed 150 characters');
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
      fieldsToUpdate.university = input.university.trim();
    }
  }

  // 8. major
  if (input.major !== undefined) {
    if (input.major === null || input.major === '') {
      fieldsToUpdate.major = null;
    } else {
      if (typeof input.major !== 'string' || input.major.trim().length > 100) {
        const error = new Error('Major cannot exceed 100 characters');
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
      fieldsToUpdate.major = input.major.trim();
    }
  }

  // 9. current_semester
  if (input.current_semester !== undefined) {
    if (input.current_semester === null) {
      fieldsToUpdate.current_semester = null;
    } else {
      const sem = Number(input.current_semester);
      if (!Number.isInteger(sem) || sem < 1 || sem > 20) {
        const error = new Error('Current semester must be a positive integer between 1 and 20');
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
      fieldsToUpdate.current_semester = sem;
    }
  }

  // 10. target_study_hours
  if (input.target_study_hours !== undefined) {
    if (input.target_study_hours === null) {
      fieldsToUpdate.target_study_hours_daily = 0;
    } else {
      const study = Number(input.target_study_hours);
      if (isNaN(study) || study < 0 || study > 24) {
        const error = new Error('Target study hours must be a non-negative number between 0 and 24');
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
      fieldsToUpdate.target_study_hours_daily = Math.round(study * 100) / 100;
    }
  }

  // 11. target_steps
  if (input.target_steps !== undefined) {
    if (input.target_steps === null) {
      fieldsToUpdate.target_steps_daily = 0;
    } else {
      const steps = Number(input.target_steps);
      if (!Number.isInteger(steps) || steps < 0 || steps > 100000) {
        const error = new Error('Target steps must be a non-negative integer up to 100,000');
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
      fieldsToUpdate.target_steps_daily = steps;
    }
  }

  // 12. target_calories
  if (input.target_calories !== undefined) {
    if (input.target_calories === null) {
      fieldsToUpdate.target_calories_daily = null;
    } else {
      const calories = Number(input.target_calories);
      if (!Number.isInteger(calories) || calories < 500 || calories > 10000) {
        const error = new Error('Target calories must be an integer between 500 and 10,000');
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
      fieldsToUpdate.target_calories_daily = calories;
    }
  }

  // 13. target_water_liters
  if (input.target_water_liters !== undefined) {
    if (input.target_water_liters === null) {
      fieldsToUpdate.target_water_ml_daily = 0;
    } else {
      const liters = Number(input.target_water_liters);
      if (isNaN(liters) || liters < 0 || liters > 20) {
        const error = new Error('Target water must be a non-negative number between 0 and 20 liters');
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
      fieldsToUpdate.target_water_ml_daily = Math.round(liters * 1000);
    }
  }

  // 14. Current weight tracking (stored in daily_metrics for today's date, NOT in users table)

  if (input.current_weight_kg !== undefined && input.current_weight_kg !== null && String(input.current_weight_kg).trim() !== '') {
    const weight = Number(input.current_weight_kg);
    if (isNaN(weight) || weight < 20 || weight > 300) {
      const error = new Error('Current weight must be a positive number between 20 and 300 kg');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }
    await profileRepository.recordTodayWeight(userId, Math.round(weight * 100) / 100);
  }

  if (Object.keys(fieldsToUpdate).length > 0) {
    await profileRepository.updateProfile(userId, fieldsToUpdate);
  }

  return await getProfile(userId);
};

/**
 * Update current weight in daily_metrics for today's date
 * @param {number} userId - Authenticated user ID
 * @param {number|string} weightInput - Weight in kg
 * @returns {Promise<object>} Updated user profile
 */
const updateCurrentWeight = async (userId, weightInput) => {
  if (weightInput === undefined || weightInput === null || String(weightInput).trim() === '') {
    const error = new Error('Current weight is required');
    error.statusCode = HTTP_STATUS.BAD_REQUEST;
    throw error;
  }

  const weight = Number(weightInput);
  if (isNaN(weight) || weight < 20 || weight > 300) {
    const error = new Error('Current weight must be a positive number between 20 and 300 kg');
    error.statusCode = HTTP_STATUS.BAD_REQUEST;
    throw error;
  }

  await profileRepository.recordTodayWeight(userId, Math.round(weight * 100) / 100);
  return await getProfile(userId);
};

module.exports = {
  getProfile,
  updateProfile,
  updateCurrentWeight
};

