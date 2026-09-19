const profileService = require('../services/profileService');
const { sendSuccess, sendError } = require('../utils/response.util');
const { HTTP_STATUS } = require('../config/constants');

/**
 * Fetch authenticated user profile
 * GET /api/profile
 */
const getProfile = async (req, res, next) => {
  try {
    const userId = req.user.id;
    const profile = await profileService.getProfile(userId);

    return sendSuccess(
      res,
      profile,
      'Profile fetched successfully',
      HTTP_STATUS.OK
    );
  } catch (error) {
    if (error.statusCode) {
      return sendError(res, error.message, error.statusCode);
    }
    next(error);
  }
};

/**
 * Update authenticated user profile
 * PUT /api/profile
 */
const updateProfile = async (req, res, next) => {
  try {
    const userId = req.user.id;
    const updatedProfile = await profileService.updateProfile(userId, req.body);

    return sendSuccess(
      res,
      updatedProfile,
      'Profile updated successfully',
      HTTP_STATUS.OK
    );
  } catch (error) {
    if (error.statusCode) {
      return sendError(res, error.message, error.statusCode);
    }
    next(error);
  }
};

/**
 * Update current weight for today's date
 * PUT /api/profile/weight
 */
const updateCurrentWeight = async (req, res, next) => {
  try {
    const userId = req.user.id;
    const weight = req.body.current_weight_kg !== undefined ? req.body.current_weight_kg : req.body.weight_kg;
    const updatedProfile = await profileService.updateCurrentWeight(userId, weight);

    return sendSuccess(
      res,
      updatedProfile,
      'Current weight updated successfully',
      HTTP_STATUS.OK
    );
  } catch (error) {
    if (error.statusCode) {
      return sendError(res, error.message, error.statusCode);
    }
    next(error);
  }
};

module.exports = {
  getProfile,
  updateProfile,
  updateCurrentWeight
};

