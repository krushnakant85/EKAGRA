/**
 * Nutrition Calculator Service
 * Provides pure, deterministic calculation functions for food portions and meal totals.
 * Client-provided calories and macronutrients are strictly ignored in favor of
 * reference data loaded from the database multiplied by portion size.
 */

/**
 * Calculate nutrition for a consumed quantity of a given food.
 *
 * Formula:
 *   multiplier = quantity / food.serving_quantity
 *   calories = food.calories_per_serving * multiplier
 *   protein  = food.protein_g_per_serving * multiplier
 *   carbs    = food.carbs_g_per_serving * multiplier
 *   fat      = food.fat_g_per_serving * multiplier
 *   fiber    = food.fiber_g_per_serving * multiplier
 *
 * @param {object} food - Food record from database containing serving and nutrient references
 * @param {number} quantity - Quantity consumed by the user in food's serving unit
 * @returns {object} Calculated nutrition rounded to 2 decimal places
 */
const calculateNutrition = (food, quantity) => {
  const servingQuantity = Number(food.serving_quantity);
  const qty = Number(quantity);

  if (isNaN(servingQuantity) || servingQuantity <= 0) {
    throw new Error('Invalid food serving quantity in database reference');
  }

  if (isNaN(qty) || qty <= 0) {
    throw new Error('Quantity must be a positive number');
  }

  const multiplier = qty / servingQuantity;

  const rawCalories = Number(food.calories_per_serving || 0) * multiplier;
  const rawProtein = Number(food.protein_g_per_serving || 0) * multiplier;
  const rawCarbs = Number(food.carbs_g_per_serving || 0) * multiplier;
  const rawFat = Number(food.fat_g_per_serving || 0) * multiplier;
  const rawFiber = Number(food.fiber_g_per_serving || 0) * multiplier;

  return {
    multiplier: Number(multiplier.toFixed(4)),
    calculated_calories: Math.round(rawCalories * 100) / 100,
    calculated_protein_g: Math.round(rawProtein * 100) / 100,
    calculated_carbs_g: Math.round(rawCarbs * 100) / 100,
    calculated_fat_g: Math.round(rawFat * 100) / 100,
    calculated_fiber_g: Math.round(rawFiber * 100) / 100
  };
};

/**
 * Calculate aggregate meal totals across an array of meal items.
 *
 * @param {Array<object>} items - List of items with calculated nutrient values
 * @returns {object} Aggregated totals rounded to 2 decimal places
 */
const calculateMealTotals = (items = []) => {
  let totalCalories = 0;
  let totalProtein = 0;
  let totalCarbs = 0;
  let totalFat = 0;
  let totalFiber = 0;

  for (const item of items) {
    totalCalories += Number(item.calculated_calories || 0);
    totalProtein += Number(item.calculated_protein_g || 0);
    totalCarbs += Number(item.calculated_carbs_g || 0);
    totalFat += Number(item.calculated_fat_g || 0);
    totalFiber += Number(item.calculated_fiber_g || 0);
  }

  return {
    total_calories: Math.round(totalCalories * 100) / 100,
    total_protein_g: Math.round(totalProtein * 100) / 100,
    total_carbs_g: Math.round(totalCarbs * 100) / 100,
    total_fat_g: Math.round(totalFat * 100) / 100,
    total_fiber_g: Math.round(totalFiber * 100) / 100
  };
};

module.exports = {
  calculateNutrition,
  calculateMealTotals
};
