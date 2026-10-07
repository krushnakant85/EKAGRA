const pool = require('../config/database');
const nutritionRepo = require('../repositories/nutritionRepository');
const nutritionCalc = require('./nutritionCalculator.service');
const timelineService = require('./timelineService');
const { HTTP_STATUS } = require('../config/constants');
const { isValidIntegerId } = require('../utils/validation.util');

const VALID_MEAL_TYPES = ['breakfast', 'lunch', 'dinner', 'snack'];
const VALID_SERVING_UNITS = ['g', 'ml', 'piece', 'scoop', 'cup'];

class NutritionService {
  /**
   * Helper: throw an HTTP error with specific status code
   */
  _throwError(message, statusCode = HTTP_STATUS.BAD_REQUEST) {
    const error = new Error(message);
    error.statusCode = statusCode;
    throw error;
  }

  /**
   * Helper: sync meal with activity timeline
   */
  async _syncMealTimeline(userId, meal) {
    if (!meal) return;
    try {
      const mType = meal.meal_type ? meal.meal_type.charAt(0).toUpperCase() + meal.meal_type.slice(1) : 'Meal';
      const cal = Math.round(Number(meal.total_calories || 0));
      const pro = Math.round(Number(meal.total_protein_g || 0));
      await timelineService.logActivityEvent({
        userId,
        activityType: 'meal',
        referenceId: meal.id,
        eventAction: 'recorded',
        title: `Meal — ${mType}`,
        summary: `${cal} kcal • ${pro}g protein`,
        timestamp: meal.consumed_at || new Date()
      });
    } catch (e) {
      // non-blocking
    }
  }

  /**
   * Helper: validate datetime and reject future dates (allow 5-min clock skew)
   */
  _validateConsumedAt(dateTimeStr) {
    if (!dateTimeStr) {
      this._throwError('consumed_at date/time is required');
    }

    const dateObj = new Date(dateTimeStr);
    if (isNaN(dateObj.getTime())) {
      this._throwError('consumed_at must be a valid date/time format');
    }

    const nowWithBuffer = new Date(Date.now() + 5 * 60 * 1000);
    if (dateObj > nowWithBuffer) {
      this._throwError('consumed_at cannot be in the future');
    }

    // Format to MySQL YYYY-MM-DD HH:MM:SS
    const pad = n => String(n).padStart(2, '0');
    return `${dateObj.getFullYear()}-${pad(dateObj.getMonth() + 1)}-${pad(dateObj.getDate())} ${pad(dateObj.getHours())}:${pad(dateObj.getMinutes())}:${pad(dateObj.getSeconds())}`;
  }

  /**
   * Search and filter foods catalog
   */
  async getFoods(userId, queryParams = {}) {
    const search = queryParams.search ? String(queryParams.search).trim() : '';
    const unit = queryParams.unit ? String(queryParams.unit).trim() : '';
    const customOnly = queryParams.custom === 'true' || queryParams.custom === true;
    const page = Math.max(1, parseInt(queryParams.page, 10) || 1);
    const limit = Math.min(500, Math.max(1, parseInt(queryParams.limit, 10) || 50));
    const offset = (page - 1) * limit;

    const result = await nutritionRepo.getFoods({
      userId,
      search,
      unit,
      customOnly,
      limit,
      offset
    });

    return {
      foods: result.foods,
      pagination: {
        page,
        limit,
        total: result.total,
        total_pages: Math.ceil(result.total / limit)
      }
    };
  }

  /**
   * Fetch single food by ID
   */
  async getFoodById(foodId, userId) {
    if (!isValidIntegerId(foodId)) {
      this._throwError('Invalid food ID');
    }
    const id = Number(foodId);

    const food = await nutritionRepo.getFoodById(id, userId);
    if (!food) {
      this._throwError('Food not found or you do not have permission to view it', HTTP_STATUS.NOT_FOUND);
    }

    return food;
  }

  /**
   * Create custom food reference
   */
  async createCustomFood(userId, data) {
    const {
      name,
      brand,
      serving_unit,
      serving_quantity,
      calories_per_serving,
      protein_g_per_serving,
      carbs_g_per_serving,
      fat_g_per_serving,
      fiber_g_per_serving
    } = data;

    // 1. Name validation
    if (!name || typeof name !== 'string' || name.trim().length === 0) {
      this._throwError('Food name is required');
    }
    const cleanName = name.trim();
    if (cleanName.length > 150) {
      this._throwError('Food name cannot exceed 150 characters');
    }

    // 2. Brand validation
    const cleanBrand = brand && typeof brand === 'string' ? brand.trim() : null;
    if (cleanBrand && cleanBrand.length > 100) {
      this._throwError('Brand cannot exceed 100 characters');
    }

    // 3. Serving unit validation
    const unit = serving_unit ? String(serving_unit).trim().toLowerCase() : 'g';
    if (!VALID_SERVING_UNITS.includes(unit)) {
      this._throwError(`Invalid serving_unit. Supported units are: ${VALID_SERVING_UNITS.join(', ')}`);
    }

    // 4. Serving quantity validation
    const sq = Number(serving_quantity);
    if (isNaN(sq) || sq <= 0) {
      this._throwError('serving_quantity must be a positive number');
    }

    // 5. Nutrient validations
    const cal = Number(calories_per_serving);
    if (isNaN(cal) || cal < 0) {
      this._throwError('calories_per_serving must be a non-negative number');
    }

    const protein = Number(protein_g_per_serving);
    if (isNaN(protein) || protein < 0) {
      this._throwError('protein_g_per_serving must be a non-negative number');
    }

    const carbs = Number(carbs_g_per_serving);
    if (isNaN(carbs) || carbs < 0) {
      this._throwError('carbs_g_per_serving must be a non-negative number');
    }

    const fat = Number(fat_g_per_serving);
    if (isNaN(fat) || fat < 0) {
      this._throwError('fat_g_per_serving must be a non-negative number');
    }

    const fiber = fiber_g_per_serving !== undefined && fiber_g_per_serving !== null
      ? Number(fiber_g_per_serving)
      : 0;
    if (isNaN(fiber) || fiber < 0) {
      this._throwError('fiber_g_per_serving must be a non-negative number');
    }

    return await nutritionRepo.createCustomFood({
      name: cleanName,
      brand: cleanBrand,
      serving_unit: unit,
      serving_quantity: sq,
      calories_per_serving: cal,
      protein_g_per_serving: protein,
      carbs_g_per_serving: carbs,
      fat_g_per_serving: fat,
      fiber_g_per_serving: fiber,
      user_id: userId
    });
  }

  /**
   * Create a new meal with optional nested items
   */
  async createMeal(userId, data) {
    const { meal_type, consumed_at, notes, items } = data;

    // 1. Validate meal type
    if (!meal_type || !VALID_MEAL_TYPES.includes(String(meal_type).toLowerCase())) {
      this._throwError(`Invalid meal_type. Expected one of: ${VALID_MEAL_TYPES.join(', ')}`);
    }
    const cleanMealType = String(meal_type).toLowerCase();

    // 2. Validate consumed_at
    const validConsumedAt = this._validateConsumedAt(consumed_at);

    // 3. Validate notes
    const cleanNotes = notes && typeof notes === 'string' ? notes.trim().slice(0, 255) : null;

    // 4. If items provided, prepare and calculate each item
    const preparedItems = [];
    if (items && Array.isArray(items) && items.length > 0) {
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        const foodId = Number(it.food_id);
        const qty = Number(it.quantity);

        if (isNaN(foodId) || foodId <= 0) {
          this._throwError(`Item ${i + 1}: Valid food_id is required`);
        }
        if (isNaN(qty) || qty <= 0) {
          this._throwError(`Item ${i + 1}: Quantity must be a positive number`);
        }

        const food = await nutritionRepo.getFoodById(foodId, userId);
        if (!food) {
          this._throwError(`Item ${i + 1}: Food with ID ${foodId} not found or inaccessible`, HTTP_STATUS.NOT_FOUND);
        }

        // Backend authoritative calculation
        const calculated = nutritionCalc.calculateNutrition(food, qty);

        if (
          calculated.calculated_calories > 9999.99 ||
          calculated.calculated_protein_g > 999.99 ||
          calculated.calculated_carbs_g > 999.99 ||
          calculated.calculated_fat_g > 999.99 ||
          calculated.calculated_fiber_g > 999.99
        ) {
          this._throwError(`Item ${i + 1}: Quantity produces nutritional values exceeding allowable range`);
        }

        preparedItems.push({
          food_id: food.id,
          food_name: food.name,
          food_brand: food.brand,
          serving_unit: food.serving_unit,
          serving_quantity: food.serving_quantity,
          quantity: qty,
          calculated_calories: calculated.calculated_calories,
          calculated_protein_g: calculated.calculated_protein_g,
          calculated_carbs_g: calculated.calculated_carbs_g,
          calculated_fat_g: calculated.calculated_fat_g,
          calculated_fiber_g: calculated.calculated_fiber_g
        });
      }
    }

    // Calculate aggregate totals
    const totals = nutritionCalc.calculateMealTotals(preparedItems);

    // Perform database insertion within a transaction
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      const mealId = await nutritionRepo.createMeal({
        user_id: userId,
        meal_type: cleanMealType,
        consumed_at: validConsumedAt,
        total_calories: totals.total_calories,
        total_protein_g: totals.total_protein_g,
        total_carbs_g: totals.total_carbs_g,
        total_fat_g: totals.total_fat_g,
        total_fiber_g: totals.total_fiber_g,
        notes: cleanNotes
      }, connection);

      for (const item of preparedItems) {
        await nutritionRepo.addMealItem({
          meal_id: mealId,
          food_id: item.food_id,
          quantity: item.quantity,
          calculated_calories: item.calculated_calories,
          calculated_protein_g: item.calculated_protein_g,
          calculated_carbs_g: item.calculated_carbs_g,
          calculated_fat_g: item.calculated_fat_g,
          calculated_fiber_g: item.calculated_fiber_g
        }, connection);
      }

      await connection.commit();

      const createdMeal = await nutritionRepo.getMealWithItems(mealId);
      await this._syncMealTimeline(userId, createdMeal);
      return createdMeal;
    } catch (err) {
      await connection.rollback();
      throw err;
    } finally {
      connection.release();
    }
  }

  /**
   * Get meals list with filters
   */
  async getMeals(userId, filters = {}) {
    return await nutritionRepo.getMeals(userId, filters);
  }

  /**
   * Get meal details by ID (with items)
   */
  async getMealById(mealId, userId) {
    if (!isValidIntegerId(mealId)) {
      this._throwError('Invalid meal ID');
    }
    const id = Number(mealId);

    const meal = await nutritionRepo.getMealWithItems(id);
    if (!meal) {
      this._throwError('Meal not found', HTTP_STATUS.NOT_FOUND);
    }

    if (meal.user_id !== userId) {
      this._throwError('Access denied: You do not have permission to view this meal', HTTP_STATUS.FORBIDDEN);
    }

    return meal;
  }

  /**
   * Update meal metadata
   */
  async updateMeal(mealId, userId, data) {
    const meal = await this.getMealById(mealId, userId);

    const updates = {};
    if (data.meal_type !== undefined) {
      const type = String(data.meal_type).toLowerCase();
      if (!VALID_MEAL_TYPES.includes(type)) {
        this._throwError(`Invalid meal_type. Expected one of: ${VALID_MEAL_TYPES.join(', ')}`);
      }
      updates.meal_type = type;
    }

    if (data.consumed_at !== undefined) {
      updates.consumed_at = this._validateConsumedAt(data.consumed_at);
    }

    if (data.notes !== undefined) {
      updates.notes = data.notes && typeof data.notes === 'string' ? data.notes.trim().slice(0, 255) : null;
    }

    if (Object.keys(updates).length > 0) {
      await nutritionRepo.updateMeal(meal.id, updates);
    }

    return await nutritionRepo.getMealWithItems(meal.id);
  }

  /**
   * Delete meal
   */
  async deleteMeal(mealId, userId) {
    const meal = await this.getMealById(mealId, userId);
    await nutritionRepo.deleteMeal(meal.id);
    await timelineService.deleteTimelineByReference(userId, 'meal', meal.id);
    return { id: meal.id, deleted: true };
  }

  /**
   * Add a food item into an existing meal
   */
  async addMealItem(mealId, userId, itemData) {
    const meal = await this.getMealById(mealId, userId);

    const foodId = Number(itemData.food_id);
    const qty = Number(itemData.quantity);

    if (isNaN(foodId) || foodId <= 0) {
      this._throwError('Valid food_id is required');
    }
    if (isNaN(qty) || qty <= 0) {
      this._throwError('Quantity must be a positive number');
    }

    const food = await nutritionRepo.getFoodById(foodId, userId);
    if (!food) {
      this._throwError('Food not found or inaccessible', HTTP_STATUS.NOT_FOUND);
    }

    // Authoritative nutrition calculation
    const calculated = nutritionCalc.calculateNutrition(food, qty);

    if (
      calculated.calculated_calories > 9999.99 ||
      calculated.calculated_protein_g > 999.99 ||
      calculated.calculated_carbs_g > 999.99 ||
      calculated.calculated_fat_g > 999.99 ||
      calculated.calculated_fiber_g > 999.99
    ) {
      this._throwError('Quantity produces nutritional values exceeding allowable range');
    }

    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      await nutritionRepo.addMealItem({
        meal_id: meal.id,
        food_id: food.id,
        quantity: qty,
        calculated_calories: calculated.calculated_calories,
        calculated_protein_g: calculated.calculated_protein_g,
        calculated_carbs_g: calculated.calculated_carbs_g,
        calculated_fat_g: calculated.calculated_fat_g,
        calculated_fiber_g: calculated.calculated_fiber_g
      }, connection);

      // Recalculate full meal totals
      const allItems = await nutritionRepo.getMealItemsByMealId(meal.id, connection);
      const newTotals = nutritionCalc.calculateMealTotals(allItems);
      await nutritionRepo.updateMealTotals(meal.id, newTotals, connection);

      await connection.commit();

      const updatedMeal = await nutritionRepo.getMealWithItems(meal.id);
      await this._syncMealTimeline(userId, updatedMeal);
      return updatedMeal;
    } catch (err) {
      await connection.rollback();
      throw err;
    } finally {
      connection.release();
    }
  }

  /**
   * Update quantity of a meal item
   */
  async updateMealItem(mealId, itemId, userId, updateData) {
    const meal = await this.getMealById(mealId, userId);
    if (!isValidIntegerId(itemId)) {
      this._throwError('Invalid item ID');
    }
    const itId = Number(itemId);

    const existingItem = await nutritionRepo.getMealItemById(itId);
    if (!existingItem || existingItem.meal_id !== meal.id) {
      this._throwError('Meal item not found in this meal', HTTP_STATUS.NOT_FOUND);
    }

    const targetFoodId = updateData.food_id ? Number(updateData.food_id) : existingItem.food_id;
    const targetQty = updateData.quantity !== undefined ? Number(updateData.quantity) : existingItem.quantity;

    if (isNaN(targetQty) || targetQty <= 0) {
      this._throwError('Quantity must be a positive number');
    }

    const food = await nutritionRepo.getFoodById(targetFoodId, userId);
    if (!food) {
      this._throwError('Food not found or inaccessible', HTTP_STATUS.NOT_FOUND);
    }

    const calculated = nutritionCalc.calculateNutrition(food, targetQty);

    if (
      calculated.calculated_calories > 9999.99 ||
      calculated.calculated_protein_g > 999.99 ||
      calculated.calculated_carbs_g > 999.99 ||
      calculated.calculated_fat_g > 999.99 ||
      calculated.calculated_fiber_g > 999.99
    ) {
      this._throwError('Quantity produces nutritional values exceeding allowable range');
    }

    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      await nutritionRepo.updateMealItem(itId, {
        food_id: targetFoodId,
        quantity: targetQty,
        calculated_calories: calculated.calculated_calories,
        calculated_protein_g: calculated.calculated_protein_g,
        calculated_carbs_g: calculated.calculated_carbs_g,
        calculated_fat_g: calculated.calculated_fat_g,
        calculated_fiber_g: calculated.calculated_fiber_g
      }, connection);

      const allItems = await nutritionRepo.getMealItemsByMealId(meal.id, connection);
      const newTotals = nutritionCalc.calculateMealTotals(allItems);
      await nutritionRepo.updateMealTotals(meal.id, newTotals, connection);

      await connection.commit();

      const updatedMeal = await nutritionRepo.getMealWithItems(meal.id);
      await this._syncMealTimeline(userId, updatedMeal);
      return updatedMeal;
    } catch (err) {
      await connection.rollback();
      throw err;
    } finally {
      connection.release();
    }
  }

  /**
   * Delete item from meal
   */
  async deleteMealItem(mealId, itemId, userId) {
    const meal = await this.getMealById(mealId, userId);
    if (!isValidIntegerId(itemId)) {
      this._throwError('Invalid item ID');
    }
    const itId = Number(itemId);

    const existingItem = await nutritionRepo.getMealItemById(itId);
    if (!existingItem || existingItem.meal_id !== meal.id) {
      this._throwError('Meal item not found in this meal', HTTP_STATUS.NOT_FOUND);
    }

    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      await nutritionRepo.deleteMealItem(itId, connection);

      const remainingItems = await nutritionRepo.getMealItemsByMealId(meal.id, connection);
      const newTotals = nutritionCalc.calculateMealTotals(remainingItems);
      await nutritionRepo.updateMealTotals(meal.id, newTotals, connection);

      await connection.commit();

      const updatedMeal = await nutritionRepo.getMealWithItems(meal.id);
      await this._syncMealTimeline(userId, updatedMeal);
      return updatedMeal;
    } catch (err) {
      await connection.rollback();
      throw err;
    } finally {
      connection.release();
    }
  }

  /**
   * Get daily nutrition with calorie target integration
   */
  async getDailyNutrition(userId, dateStr) {
    let targetDate = dateStr;
    if (!targetDate) {
      const now = new Date();
      const pad = n => String(n).padStart(2, '0');
      targetDate = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    } else {
      // Validate format
      if (!/^\d{4}-\d{2}-\d{2}$/.test(targetDate)) {
        this._throwError('Date must be in YYYY-MM-DD format');
      }
    }

    const dailyData = await nutritionRepo.getDailyNutrition(userId, targetDate);

    // Calorie Target Integration
    const userTargetCalories = await nutritionRepo.getUserCalorieTarget(userId);
    let calorieComparison = null;

    if (userTargetCalories && userTargetCalories > 0) {
      const actual = dailyData.totals.calories;
      const target = userTargetCalories;
      const difference = Math.round((actual - target) * 100) / 100;
      const percentage = Math.min(200, Math.round((actual / target) * 1000) / 10);

      calorieComparison = {
        target_calories: target,
        actual_calories: actual,
        difference_calories: difference,
        remaining_calories: Math.max(0, target - actual),
        percentage: percentage,
        is_estimate: true,
        source: 'user_profile'
      };
    }

    return {
      date: dailyData.date,
      meals: dailyData.meals,
      totals: dailyData.totals,
      calorie_target: calorieComparison
    };
  }

  /**
   * Get nutrition history with continuous zero-filled dates
   */
  async getNutritionHistory(userId, queryParams = {}) {
    let days = parseInt(queryParams.days, 10) || 7;
    if (days !== 7 && days !== 30 && days !== 90) {
      days = 7;
    }

    const pad = n => String(n).padStart(2, '0');
    const formatDateStr = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

    let endDateObj = new Date();
    let startDateObj = new Date();
    startDateObj.setDate(endDateObj.getDate() - (days - 1));

    let startDateStr = formatDateStr(startDateObj);
    let endDateStr = formatDateStr(endDateObj);

    if (queryParams.start_date && queryParams.end_date) {
      startDateStr = queryParams.start_date;
      endDateStr = queryParams.end_date;
      startDateObj = new Date(startDateStr);
      endDateObj = new Date(endDateStr);
      const diffTime = Math.abs(endDateObj - startDateObj);
      days = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;
    }

    const dbRows = await nutritionRepo.getNutritionHistory(userId, startDateStr, endDateStr);
    const rowMap = new Map();
    for (const r of dbRows) {
      rowMap.set(r.date, r);
    }

    // Zero-fill timeline with exactly 'days' elements
    const timeline = [];
    for (let i = 0; i < days; i++) {
      const cur = new Date(startDateObj);
      cur.setDate(startDateObj.getDate() + i);
      const dStr = formatDateStr(cur);
      if (rowMap.has(dStr)) {
        timeline.push(rowMap.get(dStr));
      } else {
        timeline.push({
          date: dStr,
          calories: 0,
          protein: 0,
          carbs: 0,
          fat: 0,
          fiber: 0,
          meal_count: 0
        });
      }
    }

    return timeline;
  }

  /**
   * Get factual nutrition summary metrics
   */
  async getNutritionSummary(userId, queryParams = {}) {
    const period = queryParams.period || '7d';
    const now = new Date();
    const pad = n => String(n).padStart(2, '0');
    const endDateStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;

    let days = 7;
    if (period === 'today') days = 1;
    else if (period === '30d') days = 30;

    const past = new Date(now.getTime() - (days - 1) * 24 * 60 * 60 * 1000);
    const startDateStr = `${past.getFullYear()}-${pad(past.getMonth() + 1)}-${pad(past.getDate())}`;

    const summary = await nutritionRepo.getNutritionSummary(userId, startDateStr, endDateStr);
    return {
      period,
      start_date: startDateStr,
      end_date: endDateStr,
      ...summary
    };
  }
}

module.exports = new NutritionService();
