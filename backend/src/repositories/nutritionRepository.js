const pool = require('../config/database');

/**
 * Fetch foods from catalog (system foods + authenticated user's custom foods)
 *
 * @param {object} params
 * @param {number} params.userId - Authenticated user ID
 * @param {string} [params.search] - Search term for food name or brand
 * @param {string} [params.unit] - Serving unit filter
 * @param {boolean} [params.customOnly] - Only return custom foods
 * @param {number} [params.limit=50] - Pagination limit
 * @param {number} [params.offset=0] - Pagination offset
 * @returns {Promise<{ foods: Array<object>, total: number }>}
 */
/**
 * Fetch foods from catalog (system foods + authenticated user's custom foods)
 *
 * @param {object} params
 * @param {number} params.userId - Authenticated user ID
 * @param {string} [params.search] - Search term for food name, brand, or alias
 * @param {string} [params.unit] - Serving unit filter
 * @param {string} [params.category] - Food category filter
 * @param {boolean} [params.customOnly] - Only return custom foods
 * @param {number} [params.limit=50] - Pagination limit
 * @param {number} [params.offset=0] - Pagination offset
 * @returns {Promise<{ foods: Array<object>, total: number }>}
 */
const getFoods = async ({ userId, search, unit, category, customOnly, limit = 50, offset = 0 }) => {
  let whereClauses = [];
  let queryParams = [];

  if (customOnly) {
    whereClauses.push('(foods.is_custom = TRUE AND foods.created_by_user_id = ?)');
    queryParams.push(userId);
  } else {
    whereClauses.push('(foods.is_custom = FALSE OR foods.created_by_user_id = ?)');
    queryParams.push(userId);
  }

  const cleanSearch = search && search.trim() !== '' ? search.trim().toLowerCase() : null;
  const searchTerm = cleanSearch ? `%${cleanSearch}%` : null;
  const startTerm = cleanSearch ? `${cleanSearch}%` : null;

  if (cleanSearch) {
    whereClauses.push(`(
      foods.name LIKE ?
      OR foods.brand LIKE ?
      OR EXISTS (
        SELECT 1 FROM food_aliases fa
        WHERE fa.food_id = foods.id AND fa.alias LIKE ?
      )
    )`);
    queryParams.push(searchTerm, searchTerm, searchTerm);
  }

  if (unit && unit.trim() !== '') {
    whereClauses.push('foods.serving_unit = ?');
    queryParams.push(unit.trim());
  }

  if (category && category.trim() !== '') {
    whereClauses.push('foods.category = ?');
    queryParams.push(category.trim());
  }

  const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

  // Count total matching
  const countSql = `SELECT COUNT(*) AS total FROM foods ${whereSql}`;
  const [countRows] = await pool.query(countSql, queryParams);
  const total = countRows[0]?.total || 0;

  // Build select and order clauses
  let relevanceSelect = '';
  let relevanceParams = [];
  let orderSql = 'ORDER BY foods.is_custom ASC, foods.name ASC';

  if (cleanSearch) {
    relevanceSelect = `,
      (
        CASE
          WHEN LOWER(foods.name) = ? THEN 1
          WHEN LOWER(foods.name) LIKE ? THEN 2
          WHEN EXISTS (SELECT 1 FROM food_aliases fa WHERE fa.food_id = foods.id AND LOWER(fa.alias) = ?) THEN 3
          WHEN EXISTS (SELECT 1 FROM food_aliases fa WHERE fa.food_id = foods.id AND LOWER(fa.alias) LIKE ?) THEN 4
          WHEN LOWER(foods.name) LIKE ? THEN 5
          ELSE 6
        END
      ) AS relevance`;
    relevanceParams = [cleanSearch, startTerm, cleanSearch, startTerm, searchTerm];
    orderSql = 'ORDER BY relevance ASC, foods.is_custom ASC, foods.name ASC';
  }

  // Fetch paginated rows
  const dataSql = `
    SELECT
      foods.id,
      foods.name,
      foods.brand,
      foods.category,
      foods.serving_unit,
      foods.serving_quantity,
      foods.calories_per_serving,
      foods.protein_g_per_serving,
      foods.carbs_g_per_serving,
      foods.fat_g_per_serving,
      foods.fiber_g_per_serving,
      foods.is_custom,
      foods.created_by_user_id
      ${relevanceSelect}
    FROM foods
    ${whereSql}
    ${orderSql}
    LIMIT ? OFFSET ?
  `;

  const [foods] = await pool.query(dataSql, [...relevanceParams, ...queryParams, Number(limit), Number(offset)]);

  return {
    foods: foods.map(f => ({
      id: Number(f.id),
      name: f.name,
      brand: f.brand || null,
      category: f.category || null,
      serving_unit: f.serving_unit,
      serving_quantity: Number(f.serving_quantity),
      calories_per_serving: Number(f.calories_per_serving),
      protein_g_per_serving: Number(f.protein_g_per_serving),
      carbs_g_per_serving: Number(f.carbs_g_per_serving),
      fat_g_per_serving: Number(f.fat_g_per_serving),
      fiber_g_per_serving: Number(f.fiber_g_per_serving || 0),
      is_custom: Boolean(f.is_custom),
      created_by_user_id: f.created_by_user_id ? Number(f.created_by_user_id) : null
    })),
    total: Number(total)
  };
};

/**
 * Fetch a single food by ID accessible to the user
 *
 * @param {number} foodId - Food ID
 * @param {number} userId - Authenticated user ID
 * @returns {Promise<object|null>}
 */
const getFoodById = async (foodId, userId) => {
  const query = `
    SELECT
      id,
      name,
      brand,
      category,
      serving_unit,
      serving_quantity,
      calories_per_serving,
      protein_g_per_serving,
      carbs_g_per_serving,
      fat_g_per_serving,
      fiber_g_per_serving,
      is_custom,
      created_by_user_id
    FROM foods
    WHERE id = ? AND (is_custom = FALSE OR created_by_user_id = ?)
    LIMIT 1
  `;
  const [rows] = await pool.query(query, [foodId, userId]);
  if (!rows || rows.length === 0) return null;

  const f = rows[0];
  return {
    id: Number(f.id),
    name: f.name,
    brand: f.brand || null,
    category: f.category || null,
    serving_unit: f.serving_unit,
    serving_quantity: Number(f.serving_quantity),
    calories_per_serving: Number(f.calories_per_serving),
    protein_g_per_serving: Number(f.protein_g_per_serving),
    carbs_g_per_serving: Number(f.carbs_g_per_serving),
    fat_g_per_serving: Number(f.fat_g_per_serving),
    fiber_g_per_serving: Number(f.fiber_g_per_serving || 0),
    is_custom: Boolean(f.is_custom),
    created_by_user_id: f.created_by_user_id ? Number(f.created_by_user_id) : null
  };
};

/**
 * Fetch all distinct categories for foods catalog
 * @returns {Promise<Array<string>>}
 */
const getFoodCategories = async () => {
  const query = `
    SELECT DISTINCT category
    FROM foods
    WHERE category IS NOT NULL AND TRIM(category) != ''
    ORDER BY category ASC
  `;
  const [rows] = await pool.query(query);
  return rows.map(r => r.category);
};

/**
 * Create a custom food item
 *
 * @param {object} foodData
 * @returns {Promise<object>} Created food
 */
const createCustomFood = async (foodData) => {
  const query = `
    INSERT INTO foods (
      name,
      brand,
      category,
      serving_unit,
      serving_quantity,
      calories_per_serving,
      protein_g_per_serving,
      carbs_g_per_serving,
      fat_g_per_serving,
      fiber_g_per_serving,
      is_custom,
      created_by_user_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, TRUE, ?)
  `;

  const [result] = await pool.query(query, [
    foodData.name,
    foodData.brand || null,
    foodData.category || null,
    foodData.serving_unit,
    foodData.serving_quantity,
    foodData.calories_per_serving,
    foodData.protein_g_per_serving,
    foodData.carbs_g_per_serving,
    foodData.fat_g_per_serving,
    foodData.fiber_g_per_serving || 0,
    foodData.user_id
  ]);

  return {
    id: result.insertId,
    name: foodData.name,
    brand: foodData.brand || null,
    category: foodData.category || null,
    serving_unit: foodData.serving_unit,
    serving_quantity: Number(foodData.serving_quantity),
    calories_per_serving: Number(foodData.calories_per_serving),
    protein_g_per_serving: Number(foodData.protein_g_per_serving),
    carbs_g_per_serving: Number(foodData.carbs_g_per_serving),
    fat_g_per_serving: Number(foodData.fat_g_per_serving),
    fiber_g_per_serving: Number(foodData.fiber_g_per_serving || 0),
    is_custom: true,
    created_by_user_id: foodData.user_id
  };
};

/**
 * Create a new meal record
 *
 * @param {object} mealData
 * @param {object} [client] - Optional transaction connection
 * @returns {Promise<number>} Inserted meal ID
 */
const createMeal = async (mealData, client = pool) => {
  const query = `
    INSERT INTO meals (
      user_id,
      meal_type,
      consumed_at,
      total_calories,
      total_protein_g,
      total_carbs_g,
      total_fat_g,
      total_fiber_g,
      notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `;

  const [result] = await client.query(query, [
    mealData.user_id,
    mealData.meal_type,
    mealData.consumed_at,
    mealData.total_calories || 0,
    mealData.total_protein_g || 0,
    mealData.total_carbs_g || 0,
    mealData.total_fat_g || 0,
    mealData.total_fiber_g || 0,
    mealData.notes || null
  ]);

  return result.insertId;
};

/**
 * Get meals list for user with filters
 *
 * @param {number} userId - Authenticated user ID
 * @param {object} filters
 * @returns {Promise<Array<object>>}
 */
const getMeals = async (userId, filters = {}) => {
  let whereClauses = ['m.user_id = ?'];
  let params = [userId];

  if (filters.meal_type) {
    whereClauses.push('m.meal_type = ?');
    params.push(filters.meal_type);
  }

  if (filters.date) {
    whereClauses.push('DATE(m.consumed_at) = ?');
    params.push(filters.date);
  }

  if (filters.start_date) {
    whereClauses.push('DATE(m.consumed_at) >= ?');
    params.push(filters.start_date);
  }

  if (filters.end_date) {
    whereClauses.push('DATE(m.consumed_at) <= ?');
    params.push(filters.end_date);
  }

  const limit = filters.limit ? Number(filters.limit) : 50;
  const offset = filters.offset ? Number(filters.offset) : 0;

  const query = `
    SELECT
      m.id,
      m.user_id,
      m.meal_type,
      m.consumed_at,
      m.total_calories,
      m.total_protein_g,
      m.total_carbs_g,
      m.total_fat_g,
      m.total_fiber_g,
      m.notes,
      m.created_at,
      COUNT(mi.id) AS item_count
    FROM meals m
    LEFT JOIN meal_items mi ON m.id = mi.meal_id
    WHERE ${whereClauses.join(' AND ')}
    GROUP BY m.id
    ORDER BY m.consumed_at DESC, m.id DESC
    LIMIT ? OFFSET ?
  `;

  const [rows] = await pool.query(query, [...params, limit, offset]);

  return rows.map(r => ({
    id: Number(r.id),
    user_id: Number(r.user_id),
    meal_type: r.meal_type,
    consumed_at: r.consumed_at,
    total_calories: Number(r.total_calories),
    total_protein_g: Number(r.total_protein_g),
    total_carbs_g: Number(r.total_carbs_g),
    total_fat_g: Number(r.total_fat_g),
    total_fiber_g: Number(r.total_fiber_g),
    notes: r.notes || null,
    item_count: Number(r.item_count),
    created_at: r.created_at
  }));
};

/**
 * Fetch a meal header by ID (without joining items)
 *
 * @param {number} mealId - Meal ID
 * @returns {Promise<object|null>}
 */
const getMealById = async (mealId) => {
  const query = `
    SELECT
      id,
      user_id,
      meal_type,
      consumed_at,
      total_calories,
      total_protein_g,
      total_carbs_g,
      total_fat_g,
      total_fiber_g,
      notes,
      created_at
    FROM meals
    WHERE id = ?
    LIMIT 1
  `;
  const [rows] = await pool.query(query, [mealId]);
  if (!rows || rows.length === 0) return null;

  const r = rows[0];
  return {
    id: Number(r.id),
    user_id: Number(r.user_id),
    meal_type: r.meal_type,
    consumed_at: r.consumed_at,
    total_calories: Number(r.total_calories),
    total_protein_g: Number(r.total_protein_g),
    total_carbs_g: Number(r.total_carbs_g),
    total_fat_g: Number(r.total_fat_g),
    total_fiber_g: Number(r.total_fiber_g),
    notes: r.notes || null,
    created_at: r.created_at
  };
};

/**
 * Fetch a meal with all its associated food items
 *
 * @param {number} mealId - Meal ID
 * @returns {Promise<object|null>} Meal with items array
 */
const getMealWithItems = async (mealId) => {
  const meal = await getMealById(mealId);
  if (!meal) return null;

  const itemsQuery = `
    SELECT
      mi.id,
      mi.meal_id,
      mi.food_id,
      mi.quantity,
      mi.calculated_calories,
      mi.calculated_protein_g,
      mi.calculated_carbs_g,
      mi.calculated_fat_g,
      mi.calculated_fiber_g,
      f.name AS food_name,
      f.brand AS food_brand,
      f.serving_unit,
      f.serving_quantity,
      f.calories_per_serving,
      f.protein_g_per_serving,
      f.carbs_g_per_serving,
      f.fat_g_per_serving,
      f.fiber_g_per_serving
    FROM meal_items mi
    JOIN foods f ON mi.food_id = f.id
    WHERE mi.meal_id = ?
    ORDER BY mi.id ASC
  `;

  const [items] = await pool.query(itemsQuery, [mealId]);

  return {
    ...meal,
    items: items.map(item => ({
      id: Number(item.id),
      meal_id: Number(item.meal_id),
      food_id: Number(item.food_id),
      food_name: item.food_name,
      food_brand: item.food_brand || null,
      serving_unit: item.serving_unit,
      serving_quantity: Number(item.serving_quantity),
      quantity: Number(item.quantity),
      calculated_calories: Number(item.calculated_calories),
      calculated_protein_g: Number(item.calculated_protein_g),
      calculated_carbs_g: Number(item.calculated_carbs_g),
      calculated_fat_g: Number(item.calculated_fat_g),
      calculated_fiber_g: Number(item.calculated_fiber_g)
    }))
  };
};

/**
 * Update meal metadata (type, consumed_at, notes)
 *
 * @param {number} mealId - Meal ID
 * @param {object} updates
 * @param {object} [client] - Optional connection
 */
const updateMeal = async (mealId, updates, client = pool) => {
  const fields = [];
  const params = [];

  if (updates.meal_type !== undefined) {
    fields.push('meal_type = ?');
    params.push(updates.meal_type);
  }
  if (updates.consumed_at !== undefined) {
    fields.push('consumed_at = ?');
    params.push(updates.consumed_at);
  }
  if (updates.notes !== undefined) {
    fields.push('notes = ?');
    params.push(updates.notes);
  }

  if (fields.length === 0) return;

  params.push(mealId);
  const query = `UPDATE meals SET ${fields.join(', ')} WHERE id = ?`;
  await client.query(query, params);
};

/**
 * Update meal derived nutrition totals
 *
 * @param {number} mealId - Meal ID
 * @param {object} totals
 * @param {object} [client] - Optional connection
 */
const updateMealTotals = async (mealId, totals, client = pool) => {
  const query = `
    UPDATE meals
    SET
      total_calories = ?,
      total_protein_g = ?,
      total_carbs_g = ?,
      total_fat_g = ?,
      total_fiber_g = ?
    WHERE id = ?
  `;

  await client.query(query, [
    totals.total_calories,
    totals.total_protein_g,
    totals.total_carbs_g,
    totals.total_fat_g,
    totals.total_fiber_g,
    mealId
  ]);
};

/**
 * Delete a meal record
 *
 * @param {number} mealId - Meal ID
 */
const deleteMeal = async (mealId) => {
  await pool.query('DELETE FROM meals WHERE id = ?', [mealId]);
};

/**
 * Add a food item into a meal
 *
 * @param {object} itemData
 * @param {object} [client] - Optional connection
 * @returns {Promise<number>} Inserted item ID
 */
const addMealItem = async (itemData, client = pool) => {
  const query = `
    INSERT INTO meal_items (
      meal_id,
      food_id,
      quantity,
      calculated_calories,
      calculated_protein_g,
      calculated_carbs_g,
      calculated_fat_g,
      calculated_fiber_g
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `;

  const [result] = await client.query(query, [
    itemData.meal_id,
    itemData.food_id,
    itemData.quantity,
    itemData.calculated_calories,
    itemData.calculated_protein_g,
    itemData.calculated_carbs_g,
    itemData.calculated_fat_g,
    itemData.calculated_fiber_g
  ]);

  return result.insertId;
};

/**
 * Get a single meal item by ID
 *
 * @param {number} itemId - Meal item ID
 * @param {object} [client] - Optional connection
 * @returns {Promise<object|null>}
 */
const getMealItemById = async (itemId, client = pool) => {
  const query = `
    SELECT
      id,
      meal_id,
      food_id,
      quantity,
      calculated_calories,
      calculated_protein_g,
      calculated_carbs_g,
      calculated_fat_g,
      calculated_fiber_g
    FROM meal_items
    WHERE id = ?
    LIMIT 1
  `;
  const [rows] = await client.query(query, [itemId]);
  if (!rows || rows.length === 0) return null;

  const item = rows[0];
  return {
    id: Number(item.id),
    meal_id: Number(item.meal_id),
    food_id: Number(item.food_id),
    quantity: Number(item.quantity),
    calculated_calories: Number(item.calculated_calories),
    calculated_protein_g: Number(item.calculated_protein_g),
    calculated_carbs_g: Number(item.calculated_carbs_g),
    calculated_fat_g: Number(item.calculated_fat_g),
    calculated_fiber_g: Number(item.calculated_fiber_g)
  };
};

/**
 * Get all meal items for a given meal ID
 *
 * @param {number} mealId - Meal ID
 * @param {object} [client] - Optional connection
 * @returns {Promise<Array<object>>}
 */
const getMealItemsByMealId = async (mealId, client = pool) => {
  const query = `
    SELECT
      id,
      meal_id,
      food_id,
      quantity,
      calculated_calories,
      calculated_protein_g,
      calculated_carbs_g,
      calculated_fat_g,
      calculated_fiber_g
    FROM meal_items
    WHERE meal_id = ?
    ORDER BY id ASC
  `;
  const [rows] = await client.query(query, [mealId]);
  return rows.map(r => ({
    id: Number(r.id),
    meal_id: Number(r.meal_id),
    food_id: Number(r.food_id),
    quantity: Number(r.quantity),
    calculated_calories: Number(r.calculated_calories),
    calculated_protein_g: Number(r.calculated_protein_g),
    calculated_carbs_g: Number(r.calculated_carbs_g),
    calculated_fat_g: Number(r.calculated_fat_g),
    calculated_fiber_g: Number(r.calculated_fiber_g)
  }));
};

/**
 * Update a meal item
 *
 * @param {number} itemId - Meal item ID
 * @param {object} itemData
 * @param {object} [client] - Optional connection
 */
const updateMealItem = async (itemId, itemData, client = pool) => {
  const query = `
    UPDATE meal_items
    SET
      food_id = ?,
      quantity = ?,
      calculated_calories = ?,
      calculated_protein_g = ?,
      calculated_carbs_g = ?,
      calculated_fat_g = ?,
      calculated_fiber_g = ?
    WHERE id = ?
  `;

  await client.query(query, [
    itemData.food_id,
    itemData.quantity,
    itemData.calculated_calories,
    itemData.calculated_protein_g,
    itemData.calculated_carbs_g,
    itemData.calculated_fat_g,
    itemData.calculated_fiber_g,
    itemId
  ]);
};

/**
 * Delete a meal item
 *
 * @param {number} itemId - Meal item ID
 * @param {object} [client] - Optional connection
 */
const deleteMealItem = async (itemId, client = pool) => {
  await client.query('DELETE FROM meal_items WHERE id = ?', [itemId]);
};

/**
 * Fetch daily nutrition for a user on a given date (all meals and aggregated totals)
 *
 * @param {number} userId - Authenticated user ID
 * @param {string} dateStr - Date string YYYY-MM-DD
 * @returns {Promise<{ meals: Array<object>, totals: object }>}
 */
const getDailyNutrition = async (userId, dateStr) => {
  const mealsQuery = `
    SELECT
      id,
      user_id,
      meal_type,
      consumed_at,
      total_calories,
      total_protein_g,
      total_carbs_g,
      total_fat_g,
      total_fiber_g,
      notes,
      created_at
    FROM meals
    WHERE user_id = ? AND DATE(consumed_at) = ?
    ORDER BY consumed_at ASC, id ASC
  `;

  const [meals] = await pool.query(mealsQuery, [userId, dateStr]);

  if (meals.length === 0) {
    return {
      date: dateStr,
      meals: [],
      totals: {
        calories: 0,
        protein: 0,
        carbs: 0,
        fat: 0,
        fiber: 0
      }
    };
  }

  // Fetch all items for these meals in a single query (avoid N+1)
  const mealIds = meals.map(m => m.id);
  const itemsQuery = `
    SELECT
      mi.id,
      mi.meal_id,
      mi.food_id,
      mi.quantity,
      mi.calculated_calories,
      mi.calculated_protein_g,
      mi.calculated_carbs_g,
      mi.calculated_fat_g,
      mi.calculated_fiber_g,
      f.name AS food_name,
      f.brand AS food_brand,
      f.serving_unit,
      f.serving_quantity
    FROM meal_items mi
    JOIN foods f ON mi.food_id = f.id
    WHERE mi.meal_id IN (?)
    ORDER BY mi.id ASC
  `;

  const [items] = await pool.query(itemsQuery, [mealIds]);

  const itemsByMealId = {};
  for (const item of items) {
    if (!itemsByMealId[item.meal_id]) itemsByMealId[item.meal_id] = [];
    itemsByMealId[item.meal_id].push({
      id: Number(item.id),
      meal_id: Number(item.meal_id),
      food_id: Number(item.food_id),
      food_name: item.food_name,
      food_brand: item.food_brand || null,
      serving_unit: item.serving_unit,
      serving_quantity: Number(item.serving_quantity),
      quantity: Number(item.quantity),
      calculated_calories: Number(item.calculated_calories),
      calculated_protein_g: Number(item.calculated_protein_g),
      calculated_carbs_g: Number(item.calculated_carbs_g),
      calculated_fat_g: Number(item.calculated_fat_g),
      calculated_fiber_g: Number(item.calculated_fiber_g)
    });
  }

  let dayCalories = 0;
  let dayProtein = 0;
  let dayCarbs = 0;
  let dayFat = 0;
  let dayFiber = 0;

  const enrichedMeals = meals.map(m => {
    const mealCalories = Number(m.total_calories);
    const mealProtein = Number(m.total_protein_g);
    const mealCarbs = Number(m.total_carbs_g);
    const mealFat = Number(m.total_fat_g);
    const mealFiber = Number(m.total_fiber_g);

    dayCalories += mealCalories;
    dayProtein += mealProtein;
    dayCarbs += mealCarbs;
    dayFat += mealFat;
    dayFiber += mealFiber;

    return {
      id: Number(m.id),
      user_id: Number(m.user_id),
      meal_type: m.meal_type,
      consumed_at: m.consumed_at,
      total_calories: mealCalories,
      total_protein_g: mealProtein,
      total_carbs_g: mealCarbs,
      total_fat_g: mealFat,
      total_fiber_g: mealFiber,
      notes: m.notes || null,
      created_at: m.created_at,
      items: itemsByMealId[m.id] || []
    };
  });

  return {
    date: dateStr,
    meals: enrichedMeals,
    totals: {
      calories: Math.round(dayCalories * 100) / 100,
      protein: Math.round(dayProtein * 100) / 100,
      carbs: Math.round(dayCarbs * 100) / 100,
      fat: Math.round(dayFat * 100) / 100,
      fiber: Math.round(dayFiber * 100) / 100
    }
  };
};

/**
 * Fetch daily nutrition totals across a date range
 *
 * @param {number} userId - Authenticated user ID
 * @param {string} startDate - YYYY-MM-DD
 * @param {string} endDate - YYYY-MM-DD
 * @returns {Promise<Array<object>>} Daily aggregates from DB
 */
const getNutritionHistory = async (userId, startDate, endDate) => {
  const query = `
    SELECT
      DATE_FORMAT(consumed_at, '%Y-%m-%d') AS log_date,
      ROUND(SUM(total_calories), 2) AS calories,
      ROUND(SUM(total_protein_g), 2) AS protein,
      ROUND(SUM(total_carbs_g), 2) AS carbs,
      ROUND(SUM(total_fat_g), 2) AS fat,
      ROUND(SUM(total_fiber_g), 2) AS fiber,
      COUNT(id) AS meal_count
    FROM meals
    WHERE user_id = ?
      AND DATE(consumed_at) >= ?
      AND DATE(consumed_at) <= ?
    GROUP BY DATE_FORMAT(consumed_at, '%Y-%m-%d')
    ORDER BY log_date ASC
  `;

  const [rows] = await pool.query(query, [userId, startDate, endDate]);

  return rows.map(r => ({
    date: r.log_date,
    calories: Number(r.calories || 0),
    protein: Number(r.protein || 0),
    carbs: Number(r.carbs || 0),
    fat: Number(r.fat || 0),
    fiber: Number(r.fiber || 0),
    meal_count: Number(r.meal_count || 0)
  }));
};

/**
 * Fetch top-level factual summary metrics for a date range
 *
 * @param {number} userId - Authenticated user ID
 * @param {string} startDate - YYYY-MM-DD
 * @param {string} endDate - YYYY-MM-DD
 * @returns {Promise<object>} Factual metrics
 */
const getNutritionSummary = async (userId, startDate, endDate) => {
  const query = `
    SELECT
      COUNT(id) AS total_meals,
      COUNT(DISTINCT DATE(consumed_at)) AS days_tracked,
      COALESCE(SUM(total_calories), 0) AS total_calories,
      COALESCE(SUM(total_protein_g), 0) AS total_protein,
      COALESCE(SUM(total_carbs_g), 0) AS total_carbs,
      COALESCE(SUM(total_fat_g), 0) AS total_fat,
      COALESCE(SUM(total_fiber_g), 0) AS total_fiber
    FROM meals
    WHERE user_id = ?
      AND DATE(consumed_at) >= ?
      AND DATE(consumed_at) <= ?
  `;

  const [rows] = await pool.query(query, [userId, startDate, endDate]);
  const s = rows[0] || {};

  const totalCalories = Number(s.total_calories || 0);
  const totalProtein = Number(s.total_protein || 0);
  const totalCarbs = Number(s.total_carbs || 0);
  const totalFat = Number(s.total_fat || 0);
  const totalFiber = Number(s.total_fiber || 0);
  const totalMeals = Number(s.total_meals || 0);
  const daysTracked = Number(s.days_tracked || 0);

  // Divide by days tracked for averages, or 0 if none
  const divisor = daysTracked > 0 ? daysTracked : 1;

  return {
    total_meals: totalMeals,
    days_tracked: daysTracked,
    total_calories: Math.round(totalCalories * 100) / 100,
    avg_daily_calories: daysTracked > 0 ? Math.round((totalCalories / divisor) * 100) / 100 : 0,
    total_protein: Math.round(totalProtein * 100) / 100,
    avg_daily_protein: daysTracked > 0 ? Math.round((totalProtein / divisor) * 100) / 100 : 0,
    total_carbs: Math.round(totalCarbs * 100) / 100,
    avg_daily_carbs: daysTracked > 0 ? Math.round((totalCarbs / divisor) * 100) / 100 : 0,
    total_fat: Math.round(totalFat * 100) / 100,
    avg_daily_fat: daysTracked > 0 ? Math.round((totalFat / divisor) * 100) / 100 : 0,
    total_fiber: Math.round(totalFiber * 100) / 100,
    avg_daily_fiber: daysTracked > 0 ? Math.round((totalFiber / divisor) * 100) / 100 : 0
  };
};

/**
 * Get user profile target calories daily
 *
 * @param {number} userId - Authenticated user ID
 * @returns {Promise<number|null>}
 */
const getUserCalorieTarget = async (userId) => {
  const query = `
    SELECT target_calories_daily
    FROM users
    WHERE id = ?
    LIMIT 1
  `;
  const [rows] = await pool.query(query, [userId]);
  if (!rows || rows.length === 0) return null;
  return rows[0].target_calories_daily ? Number(rows[0].target_calories_daily) : null;
};

/**
 * Look up idempotency record by user ID and idempotency key
 *
 * @param {number} userId - Authenticated user ID
 * @param {string} idempotencyKey - Client idempotency key
 * @param {object} [connection] - Optional active transaction connection
 * @returns {Promise<object|null>}
 */
const getIdempotencyRecord = async (userId, idempotencyKey, connection = null) => {
  const client = connection || pool;
  const query = `
    SELECT id, user_id, idempotency_key, meal_id, request_hash, created_at
    FROM meal_idempotency
    WHERE user_id = ? AND idempotency_key = ?
    LIMIT 1
  `;
  try {
    const [rows] = await client.query(query, [userId, idempotencyKey]);
    return rows[0] || null;

  } catch (err) {
    // A missing idempotency table is a server/configuration error,
    // not evidence that this request has never been processed.
    throw err;
  }

};

/**
 * Persist idempotency record inside transaction
 *
 * @param {object} params
 * @param {number} params.userId
 * @param {string} params.idempotencyKey
 * @param {number} params.mealId
 * @param {string} params.requestHash
 * @param {object} [connection]
 * @returns {Promise<number>}
 */
const saveIdempotencyRecord = async ({ userId, idempotencyKey, mealId, requestHash }, connection = null) => {
  const client = connection || pool;
  const query = `
    INSERT INTO meal_idempotency (user_id, idempotency_key, meal_id, request_hash)
    VALUES (?, ?, ?, ?)
  `;
  const [result] = await client.query(query, [userId, idempotencyKey, mealId, requestHash]);
  return result.insertId;
};

module.exports = {
  getFoods,
  getFoodById,
  getFoodCategories,
  createCustomFood,
  createMeal,
  getMeals,
  getMealById,
  getMealWithItems,
  updateMeal,
  updateMealTotals,
  deleteMeal,
  addMealItem,
  getMealItemById,
  getMealItemsByMealId,
  updateMealItem,
  deleteMealItem,
  getDailyNutrition,
  getNutritionHistory,
  getNutritionSummary,
  getUserCalorieTarget,
  getIdempotencyRecord,
  saveIdempotencyRecord
};
