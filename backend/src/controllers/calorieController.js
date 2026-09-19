const calorieService = require('../services/calorieService');
const { sendSuccess, sendError } = require('../utils/response.util');
const { HTTP_STATUS } = require('../config/constants');

/**
 * Controller to handle calorie estimation requests.
 * GET /api/calories/estimate
 */
const getCalorieEstimate = async (req, res, next) => {
  try {
    const userId = req.user.id;
    const result = await calorieService.getCalorieEstimate(userId, req.query);

    return sendSuccess(

      res,
      result,
      'Calorie estimate calculated successfully',
      HTTP_STATUS.OK
    );
  } catch (error) {
    if (error.statusCode) {
      return sendError(
        res,
        error.message,
        error.statusCode,
        error.missingFields ? { missing_fields: error.missingFields } : null
      );
    }
    next(error);
  }
};

module.exports = {
  getCalorieEstimate
};
