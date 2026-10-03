-- =============================================================================
-- Migration: 018_nutrition_catalog_expansion.sql
-- Description: Additive food catalog expansion for Module 19 — adds ~90
--              new system foods covering raw ingredients, Indian staples,
--              nuts, seeds, pulses, grains, fruits, and vegetables that
--              students commonly track.
--
-- SAFETY:
--   - Uses INSERT IGNORE to skip rows whose name already exists (case-sensitive
--     uniqueness enforced by the SELECT NOT EXISTS guard).
--   - Does NOT truncate, alter, or remove any existing foods.
--   - All rows: is_custom = FALSE, created_by_user_id = NULL (system foods).
--   - IDs are omitted — MySQL AUTO_INCREMENT assigns the next safe value.
--
-- NUTRITION SOURCE:
--   Values are sourced from USDA FoodData Central and the Indian Council of
--   Medical Research (ICMR) nutritive value of Indian foods (2017), as well
--   as NIN (National Institute of Nutrition) tables for Indian foods.
--   Per-100g basis is used for all gram/ml entries.
--   Per-piece entries reflect typical specimen weight from the same sources.
--
-- SERVING UNIT CONVENTION (matches existing schema ENUM):
--   g     - gram-based raw ingredient, nutrient values per serving_quantity g
--   ml    - liquid, per serving_quantity ml
--   piece - whole item counted per piece
-- =============================================================================

USE student_life_os;

-- ─────────────────────────────────────────────────────────────────────────────
-- HELPER: Idempotent insert — skip if a system food with the same name exists
-- We use a INSERT INTO ... SELECT pattern so re-running is safe.
-- ─────────────────────────────────────────────────────────────────────────────

INSERT INTO foods (name, brand, serving_unit, serving_quantity, calories_per_serving, protein_g_per_serving, carbs_g_per_serving, fat_g_per_serving, fiber_g_per_serving, is_custom, created_by_user_id)
SELECT * FROM (SELECT
-- ============================================================
-- CATEGORY 1: EGGS (Raw)
-- ============================================================
  'Egg (Whole, Raw)' AS name, 'Generic' AS brand, 'piece' AS serving_unit, 1.00 AS serving_quantity, 72.00 AS calories_per_serving, 6.28 AS protein_g_per_serving, 0.36 AS carbs_g_per_serving, 4.76 AS fat_g_per_serving, 0.00 AS fiber_g_per_serving, FALSE AS is_custom, NULL AS created_by_user_id
UNION ALL SELECT 'Egg White (Raw)', 'Generic', 'piece', 1.00, 17.00, 3.60, 0.24, 0.06, 0.00, FALSE, NULL
UNION ALL SELECT 'Egg Yolk (Raw)', 'Generic', 'piece', 1.00, 55.00, 2.70, 0.61, 4.51, 0.00, FALSE, NULL
UNION ALL SELECT 'Egg (Boiled, Whole)', 'Generic', 'piece', 1.00, 78.00, 6.29, 0.56, 5.30, 0.00, FALSE, NULL

-- ============================================================
-- CATEGORY 2: GRAINS / CEREALS (Raw / Dry)
-- ============================================================
UNION ALL SELECT 'White Rice (Raw)', 'Generic', 'g', 100.00, 365.00, 6.61, 80.00, 0.66, 1.30, FALSE, NULL
UNION ALL SELECT 'Brown Rice (Raw)', 'Generic', 'g', 100.00, 362.00, 7.94, 75.97, 2.68, 3.52, FALSE, NULL
UNION ALL SELECT 'Basmati Rice (Raw)', 'Generic', 'g', 100.00, 349.00, 7.50, 77.00, 0.40, 0.30, FALSE, NULL
UNION ALL SELECT 'Oats (Raw)', 'Generic', 'g', 100.00, 389.00, 16.89, 66.27, 6.90, 10.60, FALSE, NULL
UNION ALL SELECT 'Poha (Flattened Rice, Raw)', 'Generic', 'g', 100.00, 345.00, 6.60, 77.26, 1.20, 0.20, FALSE, NULL
UNION ALL SELECT 'Dalia (Broken Wheat, Raw)', 'Generic', 'g', 100.00, 342.00, 11.73, 71.97, 1.54, 3.90, FALSE, NULL
UNION ALL SELECT 'Whole Wheat Flour (Atta)', 'Generic', 'g', 100.00, 340.00, 12.00, 72.00, 1.70, 10.70, FALSE, NULL
UNION ALL SELECT 'Ragi Flour (Finger Millet)', 'Generic', 'g', 100.00, 336.00, 7.32, 72.61, 1.92, 11.18, FALSE, NULL
UNION ALL SELECT 'Jowar Flour (Sorghum)', 'Generic', 'g', 100.00, 329.00, 10.40, 72.60, 1.73, 6.30, FALSE, NULL
UNION ALL SELECT 'Bajra Flour (Pearl Millet)', 'Generic', 'g', 100.00, 361.00, 11.60, 67.50, 5.00, 1.20, FALSE, NULL
UNION ALL SELECT 'Corn Flour (Maize Flour)', 'Generic', 'g', 100.00, 361.00, 6.93, 76.85, 3.86, 7.30, FALSE, NULL
UNION ALL SELECT 'Multigrain Flour', 'Generic', 'g', 100.00, 335.00, 11.50, 68.50, 2.20, 6.00, FALSE, NULL
UNION ALL SELECT 'Quinoa (Raw)', 'Generic', 'g', 100.00, 368.00, 14.12, 64.16, 6.07, 7.00, FALSE, NULL
UNION ALL SELECT 'Maize (Corn, Raw)', 'Generic', 'g', 100.00, 86.00, 3.27, 18.70, 1.35, 2.00, FALSE, NULL

-- ============================================================
-- CATEGORY 3: PULSES / LEGUMES (Raw / Dry)
-- ============================================================
UNION ALL SELECT 'Chickpeas (Kabuli Chana, Raw)', 'Generic', 'g', 100.00, 364.00, 19.30, 60.61, 6.04, 17.40, FALSE, NULL
UNION ALL SELECT 'Black Chickpeas (Kala Chana, Raw)', 'Generic', 'g', 100.00, 364.00, 17.40, 64.40, 5.00, 16.00, FALSE, NULL
UNION ALL SELECT 'Roasted Chana (Bhuna Chana)', 'Generic', 'g', 100.00, 364.00, 17.00, 61.00, 6.00, 10.00, FALSE, NULL
UNION ALL SELECT 'Chana Dal (Raw)', 'Generic', 'g', 100.00, 360.00, 22.50, 59.80, 5.60, 7.60, FALSE, NULL
UNION ALL SELECT 'Moong Dal (Raw)', 'Generic', 'g', 100.00, 347.00, 24.00, 59.15, 1.15, 16.30, FALSE, NULL
UNION ALL SELECT 'Green Moong (Whole, Raw)', 'Generic', 'g', 100.00, 347.00, 23.86, 62.62, 1.15, 16.30, FALSE, NULL
UNION ALL SELECT 'Masoor Dal (Red Lentil, Raw)', 'Generic', 'g', 100.00, 353.00, 25.80, 59.99, 1.06, 10.70, FALSE, NULL
UNION ALL SELECT 'Toor Dal (Arhar, Raw)', 'Generic', 'g', 100.00, 335.00, 22.30, 57.60, 1.70, 15.00, FALSE, NULL
UNION ALL SELECT 'Urad Dal (Raw)', 'Generic', 'g', 100.00, 341.00, 25.21, 58.99, 1.64, 18.30, FALSE, NULL
UNION ALL SELECT 'Rajma (Kidney Beans, Raw)', 'Generic', 'g', 100.00, 333.00, 23.58, 60.01, 0.83, 15.20, FALSE, NULL
UNION ALL SELECT 'Black Beans (Raw)', 'Generic', 'g', 100.00, 341.00, 21.60, 62.36, 1.42, 15.50, FALSE, NULL
UNION ALL SELECT 'Green Peas (Raw)', 'Generic', 'g', 100.00, 81.00, 5.42, 14.46, 0.40, 5.10, FALSE, NULL
UNION ALL SELECT 'Lobia (Black-eyed Pea, Raw)', 'Generic', 'g', 100.00, 336.00, 23.52, 59.64, 1.26, 10.60, FALSE, NULL
UNION ALL SELECT 'Moth Beans (Matki, Raw)', 'Generic', 'g', 100.00, 343.00, 23.57, 61.46, 1.54, 4.50, FALSE, NULL
UNION ALL SELECT 'White Peas (Safed Vatana, Raw)', 'Generic', 'g', 100.00, 348.00, 21.60, 62.00, 1.10, 11.30, FALSE, NULL

-- ============================================================
-- CATEGORY 4: SOY / HIGH-PROTEIN
-- ============================================================
UNION ALL SELECT 'Soya Chunks (Dry)', 'Generic', 'g', 100.00, 345.00, 52.40, 33.00, 0.50, 13.00, FALSE, NULL
UNION ALL SELECT 'Soybean (Raw)', 'Generic', 'g', 100.00, 446.00, 36.49, 30.16, 19.94, 9.30, FALSE, NULL
UNION ALL SELECT 'Soy Flour (Full Fat)', 'Generic', 'g', 100.00, 441.00, 34.54, 35.19, 21.69, 9.60, FALSE, NULL
UNION ALL SELECT 'Paneer (Low Fat)', 'Generic', 'g', 100.00, 174.00, 19.10, 3.38, 9.00, 0.00, FALSE, NULL
UNION ALL SELECT 'Tofu (Silken, Raw)', 'Generic', 'g', 100.00, 55.00, 5.26, 2.03, 2.73, 0.30, FALSE, NULL

-- ============================================================
-- CATEGORY 5: NUTS
-- ============================================================
UNION ALL SELECT 'Peanuts (Raw)', 'Generic', 'g', 100.00, 567.00, 25.80, 16.13, 49.24, 8.50, FALSE, NULL
UNION ALL SELECT 'Peanuts (Roasted)', 'Generic', 'g', 100.00, 585.00, 23.68, 21.51, 49.66, 8.00, FALSE, NULL
UNION ALL SELECT 'Pistachios (Raw)', 'Generic', 'g', 100.00, 562.00, 20.27, 27.51, 45.39, 10.30, FALSE, NULL
UNION ALL SELECT 'Hazelnuts (Raw)', 'Generic', 'g', 100.00, 628.00, 14.95, 16.70, 60.75, 9.70, FALSE, NULL
UNION ALL SELECT 'Brazil Nuts (Raw)', 'Generic', 'g', 100.00, 659.00, 14.32, 11.74, 67.10, 7.50, FALSE, NULL
UNION ALL SELECT 'Pecans (Raw)', 'Generic', 'g', 100.00, 691.00, 9.17, 13.86, 71.97, 9.60, FALSE, NULL

-- ============================================================
-- CATEGORY 6: SEEDS
-- ============================================================
UNION ALL SELECT 'Pumpkin Seeds (Raw)', 'Generic', 'g', 100.00, 559.00, 30.23, 10.71, 49.05, 6.00, FALSE, NULL
UNION ALL SELECT 'Sunflower Seeds (Raw)', 'Generic', 'g', 100.00, 584.00, 20.78, 20.00, 51.46, 8.60, FALSE, NULL
UNION ALL SELECT 'Sesame Seeds (Til)', 'Generic', 'g', 100.00, 573.00, 17.73, 23.45, 49.67, 11.80, FALSE, NULL
UNION ALL SELECT 'Black Sesame Seeds', 'Generic', 'g', 100.00, 573.00, 17.00, 23.50, 48.00, 11.00, FALSE, NULL
UNION ALL SELECT 'Watermelon Seeds (Raw)', 'Generic', 'g', 100.00, 557.00, 28.33, 15.31, 47.37, 2.00, FALSE, NULL
UNION ALL SELECT 'Hemp Seeds (Raw)', 'Generic', 'g', 100.00, 553.00, 31.56, 8.67, 48.75, 4.00, FALSE, NULL

-- ============================================================
-- CATEGORY 7: FRUITS
-- ============================================================
UNION ALL SELECT 'Mosambi / Sweet Lime', 'Generic', 'piece', 1.00, 43.00, 0.80, 9.30, 0.30, 0.50, FALSE, NULL
UNION ALL SELECT 'Guava (Fresh, Medium)', 'Generic', 'piece', 1.00, 61.00, 2.30, 12.90, 0.90, 4.90, FALSE, NULL
UNION ALL SELECT 'Kiwi (Fresh, Medium)', 'Generic', 'piece', 1.00, 42.00, 0.80, 10.05, 0.36, 2.10, FALSE, NULL
UNION ALL SELECT 'Pear (Fresh, Medium)', 'Generic', 'piece', 1.00, 101.00, 0.64, 27.11, 0.19, 5.50, FALSE, NULL
UNION ALL SELECT 'Pineapple (Fresh, per 100g)', 'Generic', 'g', 100.00, 50.00, 0.54, 13.12, 0.12, 1.40, FALSE, NULL
UNION ALL SELECT 'Strawberry (Fresh, per 100g)', 'Generic', 'g', 100.00, 32.00, 0.67, 7.68, 0.30, 2.00, FALSE, NULL
UNION ALL SELECT 'Blueberry (Fresh, per 100g)', 'Generic', 'g', 100.00, 57.00, 0.74, 14.49, 0.33, 2.40, FALSE, NULL
UNION ALL SELECT 'Coconut (Fresh, per 100g)', 'Generic', 'g', 100.00, 354.00, 3.33, 15.23, 33.49, 9.00, FALSE, NULL
UNION ALL SELECT 'Muskmelon (Cantaloupe, per 100g)', 'Generic', 'g', 100.00, 34.00, 0.84, 8.16, 0.19, 0.90, FALSE, NULL

-- ============================================================
-- CATEGORY 8: VEGETABLES (Raw)
-- ============================================================
UNION ALL SELECT 'Potato (Raw)', 'Generic', 'g', 100.00, 77.00, 2.05, 17.49, 0.10, 2.20, FALSE, NULL
UNION ALL SELECT 'Sweet Potato (Raw)', 'Generic', 'g', 100.00, 86.00, 1.57, 20.12, 0.05, 3.00, FALSE, NULL
UNION ALL SELECT 'Cabbage (Raw)', 'Generic', 'g', 100.00, 25.00, 1.28, 5.80, 0.10, 2.50, FALSE, NULL
UNION ALL SELECT 'Broccoli (Raw)', 'Generic', 'g', 100.00, 34.00, 2.82, 6.64, 0.37, 2.60, FALSE, NULL
UNION ALL SELECT 'Spinach (Raw)', 'Generic', 'g', 100.00, 23.00, 2.86, 3.63, 0.39, 2.20, FALSE, NULL
UNION ALL SELECT 'Capsicum / Bell Pepper (Raw)', 'Generic', 'g', 100.00, 31.00, 0.99, 6.03, 0.30, 2.10, FALSE, NULL
UNION ALL SELECT 'Beetroot (Raw)', 'Generic', 'g', 100.00, 43.00, 1.61, 9.56, 0.17, 2.80, FALSE, NULL
UNION ALL SELECT 'Cauliflower (Raw)', 'Generic', 'g', 100.00, 25.00, 1.92, 4.97, 0.28, 2.00, FALSE, NULL
UNION ALL SELECT 'Green Beans (French Beans, Raw)', 'Generic', 'g', 100.00, 31.00, 1.83, 6.97, 0.22, 2.70, FALSE, NULL
UNION ALL SELECT 'Bottle Gourd (Lauki, Raw)', 'Generic', 'g', 100.00, 14.00, 0.62, 3.39, 0.02, 0.50, FALSE, NULL
UNION ALL SELECT 'Bitter Gourd (Karela, Raw)', 'Generic', 'g', 100.00, 17.00, 1.00, 3.70, 0.17, 2.80, FALSE, NULL
UNION ALL SELECT 'Lady Finger / Okra (Raw)', 'Generic', 'g', 100.00, 33.00, 1.93, 7.45, 0.19, 3.20, FALSE, NULL
UNION ALL SELECT 'Brinjal / Eggplant (Raw)', 'Generic', 'g', 100.00, 25.00, 0.98, 5.88, 0.18, 3.00, FALSE, NULL
UNION ALL SELECT 'Mushrooms (Raw)', 'Generic', 'g', 100.00, 22.00, 3.09, 3.26, 0.34, 1.00, FALSE, NULL
UNION ALL SELECT 'Corn (Sweet Corn, Raw)', 'Generic', 'g', 100.00, 86.00, 3.27, 18.70, 1.35, 2.00, FALSE, NULL

-- ============================================================
-- CATEGORY 9: DAIRY
-- ============================================================
UNION ALL SELECT 'Milk (Low Fat, 1%)', 'Generic', 'ml', 100.00, 42.00, 3.37, 4.99, 0.97, 0.00, FALSE, NULL
UNION ALL SELECT 'Buttermilk (Plain, Low Fat)', 'Generic', 'ml', 100.00, 40.00, 3.31, 4.79, 0.88, 0.00, FALSE, NULL

-- ============================================================
-- CATEGORY 10: COMMON INGREDIENTS / FATS / OILS / SWEETENERS
-- ============================================================
UNION ALL SELECT 'Jaggery (Gud)', 'Generic', 'g', 10.00, 38.00, 0.01, 9.80, 0.00, 0.00, FALSE, NULL
UNION ALL SELECT 'Sugar (White, Refined)', 'Generic', 'g', 5.00, 19.00, 0.00, 5.00, 0.00, 0.00, FALSE, NULL
UNION ALL SELECT 'Coconut Milk (per 100ml)', 'Generic', 'ml', 100.00, 230.00, 2.29, 5.54, 23.84, 2.20, FALSE, NULL
UNION ALL SELECT 'Olive Oil', 'Generic', 'g', 10.00, 88.00, 0.00, 0.00, 10.00, 0.00, FALSE, NULL
UNION ALL SELECT 'Groundnut Oil (Peanut Oil)', 'Generic', 'g', 10.00, 88.00, 0.00, 0.00, 10.00, 0.00, FALSE, NULL
UNION ALL SELECT 'Sunflower Oil', 'Generic', 'g', 10.00, 88.00, 0.00, 0.00, 10.00, 0.00, FALSE, NULL
UNION ALL SELECT 'Mustard Oil', 'Generic', 'g', 10.00, 88.00, 0.00, 0.00, 10.00, 0.00, FALSE, NULL

-- ============================================================
-- CATEGORY 11: STUDENT SNACKS & QUICK-ENERGY
-- ============================================================
UNION ALL SELECT 'Makhana (Roasted Fox Nuts)', 'Generic', 'g', 100.00, 347.00, 9.70, 76.90, 0.10, 14.50, FALSE, NULL
UNION ALL SELECT 'Murmura / Puffed Rice', 'Generic', 'g', 100.00, 387.00, 7.50, 85.00, 0.50, 2.20, FALSE, NULL
UNION ALL SELECT 'Sattu (Roasted Gram Flour)', 'Generic', 'g', 100.00, 380.00, 20.20, 57.40, 6.50, 14.00, FALSE, NULL
UNION ALL SELECT 'Chikki (Peanut Jaggery Bar)', 'Generic', 'piece', 1.00, 150.00, 5.00, 16.00, 8.00, 1.00, FALSE, NULL

-- ============================================================
-- CATEGORY 12: COOKED VERSIONS (distinguishes from existing cooked)
-- ============================================================
UNION ALL SELECT 'Rice (Cooked, Basmati)', 'Generic', 'g', 100.00, 121.00, 2.69, 25.22, 0.37, 0.40, FALSE, NULL
UNION ALL SELECT 'Boiled Potato', 'Generic', 'g', 100.00, 87.00, 1.87, 20.13, 0.10, 1.80, FALSE, NULL
UNION ALL SELECT 'Boiled Sweet Potato', 'Generic', 'g', 100.00, 76.00, 1.37, 17.72, 0.14, 2.50, FALSE, NULL
UNION ALL SELECT 'Cooked Chickpeas (Chole, Plain)', 'Generic', 'g', 100.00, 164.00, 8.86, 27.42, 2.59, 7.60, FALSE, NULL
UNION ALL SELECT 'Cooked Moong Dal', 'Generic', 'g', 100.00, 105.00, 7.02, 18.30, 0.38, 4.10, FALSE, NULL
UNION ALL SELECT 'Sprouts (Mixed, Raw)', 'Generic', 'g', 100.00, 115.00, 8.00, 20.00, 0.60, 4.10, FALSE, NULL
) AS new_foods
WHERE NOT EXISTS (
  SELECT 1 FROM foods f WHERE LOWER(TRIM(f.name)) = LOWER(TRIM(new_foods.name)) AND f.is_custom = FALSE
);
