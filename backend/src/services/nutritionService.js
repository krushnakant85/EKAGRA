const crypto = require('crypto');
const pool = require('../config/database');
const nutritionRepo = require('../repositories/nutritionRepository');
const nutritionCalc = require('./nutritionCalculator.service');
const timelineService = require('./timelineService');
const { HTTP_STATUS } = require('../config/constants');
const { isValidIntegerId } = require('../utils/validation.util');

const VALID_MEAL_TYPES = ['breakfast', 'lunch', 'dinner', 'snack'];
const VALID_SERVING_UNITS = ['g', 'ml', 'piece', 'scoop', 'cup'];

class NutritionService {
  constructor() {
    this._idempotencyCache = new Map();
  }

  _getCachedMeal(key) {
    if (!key) return null;
    const entry = this._idempotencyCache.get(key);
    if (!entry) return null;
    if (Date.now() - entry.timestamp > 10 * 60 * 1000) {
      this._idempotencyCache.delete(key);
      return null;
    }
    return entry;
  }

  _setCachedMeal(key, meal, requestHash) {
    if (!key || !meal) return;
    if (this._idempotencyCache.size > 200) {
      const now = Date.now();
      for (const [k, v] of this._idempotencyCache.entries()) {
        if (now - v.timestamp > 10 * 60 * 1000) {
          this._idempotencyCache.delete(k);
        }
      }
    }
    this._idempotencyCache.set(key, { meal, request_hash: requestHash, timestamp: Date.now() });
  }

  /**
   * Helper: compute deterministic SHA256 hash of meal creation payload
   */
  _computeMealPayloadHash(mealType, consumedAt, notes, items) {
    const normalized = {
      meal_type: String(mealType || '').toLowerCase().trim(),
      consumed_at: String(consumedAt || '').trim(),
      notes: notes && typeof notes === 'string' ? notes.trim() : null,
      items: (Array.isArray(items) ? items : [])
        .map(it => ({
          food_id: Number(it.food_id),
          quantity: Math.round(Number(it.quantity) * 100) / 100
        }))
        .sort((a, b) => a.food_id - b.food_id || a.quantity - b.quantity)
    };
    return crypto.createHash('sha256').update(JSON.stringify(normalized)).digest('hex');
  }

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
   * Handles local timezone offsets (e.g. IST +05:30) and UTC consistently.
   *
   * @param {string|Date} dateTimeInput
   * @param {number|null} [timezoneOffset] - Optional client timezone offset in minutes (Date#getTimezoneOffset)
   * @returns {string} Formatted MySQL DATETIME: YYYY-MM-DD HH:MM:SS
   */
  _validateConsumedAt(dateTimeInput, timezoneOffset = null) {
    if (!dateTimeInput) {
      this._throwError('consumed_at date/time is required');
    }

    const pad = n => String(n).padStart(2, '0');
    let epochMs = null;
    let mysqlDateTime = null;

    if (dateTimeInput instanceof Date) {
      epochMs = dateTimeInput.getTime();
      if (isNaN(epochMs)) {
        this._throwError('consumed_at must be a valid date/time format');
      }
      const nowWithBuffer = Date.now() + 5 * 60 * 1000;
      if (epochMs > nowWithBuffer) {
        this._throwError('consumed_at cannot be in the future');
      }
      const offsetMinutes = (typeof timezoneOffset === 'number' && !isNaN(timezoneOffset)) ? timezoneOffset : -330;
      const localEpoch = epochMs - (offsetMinutes * 60 * 1000);
      const d = new Date(localEpoch);
      return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
    }

    const inputStr = String(dateTimeInput).trim();
    // Check if input has explicit timezone: Z or [+-]HH:mm or [+-]HHmm or [+-]HH
    const tzMatch = inputStr.match(/(Z|[+-]\d{2}(?::?\d{2})?)$/i);

    if (tzMatch) {
      epochMs = Date.parse(inputStr);
      if (isNaN(epochMs)) {
        this._throwError('consumed_at must be a valid date/time format');
      }

      const nowWithBuffer = Date.now() + 5 * 60 * 1000;
      if (epochMs > nowWithBuffer) {
        this._throwError('consumed_at cannot be in the future');
      }

      // If local ISO with offset (e.g. "2026-10-18T12:05:00+05:30"), extract the local calendar date and time
      if (tzMatch[0].toUpperCase() !== 'Z') {
        const localPart = inputStr.slice(0, inputStr.length - tzMatch[0].length).replace('T', ' ').trim();
        const parts = localPart.split(' ');
        if (parts.length === 2 && /^\d{4}-\d{2}-\d{2}$/.test(parts[0])) {
          const timeParts = parts[1].split(':');
          const hh = (timeParts[0] || '00').padStart(2, '0');
          const mm = (timeParts[1] || '00').padStart(2, '0');
          const ss = (timeParts[2] || '00').slice(0, 2).padStart(2, '0');
          mysqlDateTime = `${parts[0]} ${hh}:${mm}:${ss}`;
        }
      }

      if (!mysqlDateTime) {
        // UTC 'Z' string: convert to local calendar date/time using timezone offset (default IST: -330)
        const offsetMinutes = (typeof timezoneOffset === 'number' && !isNaN(timezoneOffset)) ? timezoneOffset : -330;
        const localEpoch = epochMs - (offsetMinutes * 60 * 1000);
        const d = new Date(localEpoch);
        mysqlDateTime = `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
      }
    } else {
      // Naive datetime string without explicit timezone (e.g. "2026-10-18 12:05:00" or "2026-10-18T12:05")
      const normalized = inputStr.replace('T', ' ');
      const [datePart, timePart] = normalized.split(' ');
      if (!datePart || !/^\d{4}-\d{2}-\d{2}$/.test(datePart)) {
        this._throwError('consumed_at must be a valid date/time format');
      }

      const tParts = (timePart || '00:00:00').split(':');
      const hh = parseInt(tParts[0] || '0', 10);
      const mm = parseInt(tParts[1] || '0', 10);
      const ss = parseInt(tParts[2] || '0', 10);

      if (isNaN(hh) || isNaN(mm) || isNaN(ss) || hh < 0 || hh > 23 || mm < 0 || mm > 59 || ss < 0 || ss > 59) {
        this._throwError('consumed_at must be a valid date/time format');
      }

      mysqlDateTime = `${datePart} ${pad(hh)}:${pad(mm)}:${pad(ss)}`;

      // Calculate the true epoch from the supplied timezone offset.
      // JS getTimezoneOffset() returns minutes (UTC - local):
      // - If offsetMinutes <= 0, local is ahead of UTC: offset string is '+HH:mm' (e.g. -330 -> +05:30)
      // - If offsetMinutes > 0, local is behind UTC (west of UTC): offset string is '-HH:mm' (e.g. +240 -> -04:00)
      const offsetMinutes = (typeof timezoneOffset === 'number' && !isNaN(timezoneOffset))
        ? timezoneOffset
        : -330; // default IST (UTC+05:30) for EKAGRA

      const sign = offsetMinutes <= 0 ? '+' : '-';
      const absOffset = Math.abs(offsetMinutes);
      const offH = pad(Math.floor(absOffset / 60));
      const offM = pad(absOffset % 60);

      epochMs = Date.parse(`${datePart}T${pad(hh)}:${pad(mm)}:${pad(ss)}${sign}${offH}:${offM}`);

      if (isNaN(epochMs)) {
        this._throwError('consumed_at must be a valid date/time format');
      }

      const nowWithBuffer = Date.now() + 5 * 60 * 1000;
      if (epochMs > nowWithBuffer) {
        this._throwError('consumed_at cannot be in the future');
      }
    }

    return mysqlDateTime;
  }

  /**
   * Search and filter foods catalog
   */
  async getFoods(userId, queryParams = {}) {
    const search = queryParams.search ? String(queryParams.search).trim() : '';
    const unit = queryParams.unit ? String(queryParams.unit).trim() : '';
    const category = queryParams.category ? String(queryParams.category).trim() : '';
    const customOnly = queryParams.custom === 'true' || queryParams.custom === true;
    const page = Math.max(1, parseInt(queryParams.page, 10) || 1);
    const limit = Math.min(500, Math.max(1, parseInt(queryParams.limit, 10) || 50));
    const offset = (page - 1) * limit;

    const result = await nutritionRepo.getFoods({
      userId,
      search,
      unit,
      category,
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
   * Fetch all distinct categories for foods catalog
   */
  async getFoodCategories() {
    return await nutritionRepo.getFoodCategories();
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
      category,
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

    const cleanCategory = category && typeof category === 'string' ? category.trim().slice(0, 50) : null;

    return await nutritionRepo.createCustomFood({
      name: cleanName,
      brand: cleanBrand,
      category: cleanCategory,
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
    const { meal_type, consumed_at, notes, items, timezone_offset, idempotency_key } = data;

    // 1. Validate meal type
    if (!meal_type || !VALID_MEAL_TYPES.includes(String(meal_type).toLowerCase())) {
      this._throwError(`Invalid meal_type. Expected one of: ${VALID_MEAL_TYPES.join(', ')}`);
    }
    const cleanMealType = String(meal_type).toLowerCase();

    // 2. Validate consumed_at
    const validConsumedAt = this._validateConsumedAt(consumed_at, timezone_offset);

    // 3. Normalize idempotency key if provided
    const cleanIdempotencyKey =
  typeof idempotency_key === 'string'
    ? idempotency_key.trim()
    : null;

if (cleanIdempotencyKey && cleanIdempotencyKey.length > 100) {
  this._throwError(
    'idempotency_key must not exceed 100 characters',
    HTTP_STATUS.BAD_REQUEST
  );
}
    // 4. Validate notes
    const cleanNotes = notes && typeof notes === 'string' ? notes.trim().slice(0, 255) : null;

    // 5. If items provided, prepare and calculate each item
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

    // 6. Compute canonical SHA256 request payload hash
    const canonicalHash = this._computeMealPayloadHash(cleanMealType, validConsumedAt, cleanNotes, preparedItems);

    // 7. Durable database-backed idempotency check:
    // If a request idempotency key is supplied, check memory cache and MySQL table.
    // Replaying the identical key with the exact same payload returns the created meal.
    // Replaying the same key with a different payload throws HTTP 409 Conflict.
    if (cleanIdempotencyKey) {
      const memCached = this._getCachedMeal(`idemp:${userId}:${cleanIdempotencyKey}`);
      if (memCached) {
        if (memCached.request_hash === canonicalHash) {
          return memCached.meal;
        } else {
          this._throwError('Idempotency key was already used with a different meal payload', HTTP_STATUS.CONFLICT);
        }
      }

      const existingIdemp = await nutritionRepo.getIdempotencyRecord(userId, cleanIdempotencyKey);
      if (existingIdemp) {
        if (existingIdemp.request_hash === canonicalHash) {
          const existingMeal = await nutritionRepo.getMealWithItems(existingIdemp.meal_id);
          if (existingMeal) {
            this._setCachedMeal(`idemp:${userId}:${cleanIdempotencyKey}`, existingMeal, canonicalHash);
            return existingMeal;
          }
        } else {
          this._throwError('Idempotency key was already used with a different meal payload', HTTP_STATUS.CONFLICT);
        }
      }
    }

    // 8. Calculate aggregate totals
    const totals = nutritionCalc.calculateMealTotals(preparedItems);

    // 9. Perform database insertion within a transaction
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

      // Persist durable idempotency record atomically within transaction
      if (cleanIdempotencyKey) {
        await nutritionRepo.saveIdempotencyRecord({
          userId,
          idempotencyKey: cleanIdempotencyKey,
          mealId,
          requestHash: canonicalHash
        }, connection);
      }

      await connection.commit();

      const createdMeal = await nutritionRepo.getMealWithItems(mealId);

      if (cleanIdempotencyKey) {
        this._setCachedMeal(`idemp:${userId}:${cleanIdempotencyKey}`, createdMeal, canonicalHash);
      }

      await this._syncMealTimeline(userId, createdMeal);
      return createdMeal;
    } catch (err) {
      await connection.rollback();

      // Handle race condition: concurrent request with the same idempotency key
      if (cleanIdempotencyKey && (err.code === 'ER_DUP_ENTRY' || String(err.message).includes('uq_meal_idemp_user_key'))) {
        const winningRecord = await nutritionRepo.getIdempotencyRecord(userId, cleanIdempotencyKey);
        if (winningRecord) {
          if (winningRecord.request_hash === canonicalHash) {
            const winningMeal = await nutritionRepo.getMealWithItems(winningRecord.meal_id);
            if (winningMeal) {
              this._setCachedMeal(`idemp:${userId}:${cleanIdempotencyKey}`, winningMeal, canonicalHash);
              return winningMeal;
            }
          } else {
            this._throwError('Idempotency key was already used with a different meal payload', HTTP_STATUS.CONFLICT);
          }
        }
      }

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
      updates.consumed_at = this._validateConsumedAt(data.consumed_at, data.timezone_offset);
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
