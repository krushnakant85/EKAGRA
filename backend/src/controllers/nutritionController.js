const nutritionService = require('../services/nutritionService');
const { sendSuccess, sendError } = require('../utils/response.util');
const { HTTP_STATUS } = require('../config/constants');

class NutritionController {
  /**
   * GET /api/nutrition/foods
   * Fetch foods catalog with search and filters
   */
  async getFoods(req, res) {
    try {
      const data = await nutritionService.getFoods(req.user.id, req.query);
      return sendSuccess(res, data, 'Foods retrieved successfully', HTTP_STATUS.OK);
    } catch (err) {
      return sendError(res, err.message, err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * GET /api/nutrition/foods/categories
   * Fetch all available food categories
   */
  async getCategories(req, res) {
    try {
      const data = await nutritionService.getFoodCategories();
      return sendSuccess(res, data, 'Food categories retrieved successfully', HTTP_STATUS.OK);
    } catch (err) {
      return sendError(res, err.message, err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * GET /api/nutrition/foods/:id
   * Fetch single food details
   */
  async getFoodById(req, res) {
    try {
      const data = await nutritionService.getFoodById(req.params.id, req.user.id);
      return sendSuccess(res, data, 'Food details retrieved successfully', HTTP_STATUS.OK);
    } catch (err) {
      return sendError(res, err.message, err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * POST /api/nutrition/foods
   * Create custom food
   */
  async createCustomFood(req, res) {
    try {
      const data = await nutritionService.createCustomFood(req.user.id, req.body);
      return sendSuccess(res, data, 'Custom food created successfully', HTTP_STATUS.CREATED);
    } catch (err) {
      return sendError(res, err.message, err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * POST /api/nutrition/meals
   * Create a new meal with optional nested items
   */
  async createMeal(req, res) {
    try {
      const payload = {
        ...req.body,
        idempotency_key: req.body?.idempotency_key || req.headers['idempotency-key'] || req.headers['x-idempotency-key']
      };
      const data = await nutritionService.createMeal(req.user.id, payload);
      return sendSuccess(res, data, 'Meal logged successfully', HTTP_STATUS.CREATED);
    } catch (err) {
      return sendError(res, err.message, err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * GET /api/nutrition/meals
   * List meals for authenticated user
   */
  async getMeals(req, res) {
    try {
      const data = await nutritionService.getMeals(req.user.id, req.query);
      return sendSuccess(res, data, 'Meals retrieved successfully', HTTP_STATUS.OK);
    } catch (err) {
      return sendError(res, err.message, err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * GET /api/nutrition/meals/:id
   * Get meal details by ID (including all items)
   */
  async getMealById(req, res) {
    try {
      const data = await nutritionService.getMealById(req.params.id, req.user.id);
      return sendSuccess(res, data, 'Meal details retrieved successfully', HTTP_STATUS.OK);
    } catch (err) {
      return sendError(res, err.message, err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * PUT /api/nutrition/meals/:id
   * Update meal metadata
   */
  async updateMeal(req, res) {
    try {
      const data = await nutritionService.updateMeal(req.params.id, req.user.id, req.body);
      return sendSuccess(res, data, 'Meal updated successfully', HTTP_STATUS.OK);
    } catch (err) {
      return sendError(res, err.message, err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * DELETE /api/nutrition/meals/:id
   * Delete meal
   */
  async deleteMeal(req, res) {
    try {
      const data = await nutritionService.deleteMeal(req.params.id, req.user.id);
      return sendSuccess(res, data, 'Meal deleted successfully', HTTP_STATUS.OK);
    } catch (err) {
      return sendError(res, err.message, err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * POST /api/nutrition/meals/:id/items
   * Add a food item into an existing meal
   */
  async addMealItem(req, res) {
    try {
      const data = await nutritionService.addMealItem(req.params.id, req.user.id, req.body);
      return sendSuccess(res, data, 'Food item added to meal successfully', HTTP_STATUS.CREATED);
    } catch (err) {
      return sendError(res, err.message, err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * PUT /api/nutrition/meals/:mealId/items/:itemId
   * Update quantity of a meal item
   */
  async updateMealItem(req, res) {
    try {
      const data = await nutritionService.updateMealItem(req.params.mealId, req.params.itemId, req.user.id, req.body);
      return sendSuccess(res, data, 'Meal item updated successfully', HTTP_STATUS.OK);
    } catch (err) {
      return sendError(res, err.message, err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * DELETE /api/nutrition/meals/:mealId/items/:itemId
   * Delete item from meal
   */
  async deleteMealItem(req, res) {
    try {
      const data = await nutritionService.deleteMealItem(req.params.mealId, req.params.itemId, req.user.id);
      return sendSuccess(res, data, 'Meal item removed successfully', HTTP_STATUS.OK);
    } catch (err) {
      return sendError(res, err.message, err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * GET /api/nutrition/daily
   * Daily meals and aggregated totals with calorie target comparison
   */
  async getDailyNutrition(req, res) {
    try {
      const data = await nutritionService.getDailyNutrition(req.user.id, req.query.date);
      return sendSuccess(res, data, 'Daily nutrition retrieved successfully', HTTP_STATUS.OK);
    } catch (err) {
      return sendError(res, err.message, err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * GET /api/nutrition/history
   * Date range nutrition history
   */
  async getNutritionHistory(req, res) {
    try {
      const data = await nutritionService.getNutritionHistory(req.user.id, req.query);
      return sendSuccess(res, data, 'Nutrition history retrieved successfully', HTTP_STATUS.OK);
    } catch (err) {
      return sendError(res, err.message, err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * GET /api/nutrition/summary
   * Top-level factual summary metrics
   */
  async getNutritionSummary(req, res) {
    try {
      const data = await nutritionService.getNutritionSummary(req.user.id, req.query);
      return sendSuccess(res, data, 'Nutrition summary retrieved successfully', HTTP_STATUS.OK);
    } catch (err) {
      return sendError(res, err.message, err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }
}

module.exports = new NutritionController();
