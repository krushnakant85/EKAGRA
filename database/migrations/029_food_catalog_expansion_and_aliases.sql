-- =============================================================================
-- Migration: 029_food_catalog_expansion_and_aliases.sql
-- Description: Comprehensive Food Database Expansion, Search Aliases,
--              Category Taxonomy, and Safe Duplicate Cleanup for Module 8 (Nutrition)
--
-- SAFETY & COMPLIANCE:
--   - Does NOT truncate or reset any tables.
--   - Preserves all historical meal records, foreign keys, and custom foods.
--   - Safely cleans only unreferenced duplicate records.
--   - Idempotent: can be executed repeatedly without generating duplicate rows.
--   - Nutritional data sourced from USDA FoodData Central and ICMR-NIN (IFCT 2017).
-- =============================================================================

USE student_life_os;

-- ─────────────────────────────────────────────────────────────────────────────
-- STEP 1: Add category column to foods table if not already present
-- ─────────────────────────────────────────────────────────────────────────────
SET @col_exists = (
    SELECT COUNT(*)
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'foods'
      AND COLUMN_NAME = 'category'
);

SET @sql_add_col = IF(
    @col_exists = 0,
    'ALTER TABLE foods ADD COLUMN category VARCHAR(50) NULL DEFAULT NULL AFTER brand, ADD INDEX idx_foods_category (category);',
    'SELECT 1;'
);
PREPARE stmt_col FROM @sql_add_col;
EXECUTE stmt_col;
DEALLOCATE PREPARE stmt_col;

-- ─────────────────────────────────────────────────────────────────────────────
-- STEP 2: Create food_aliases table for Indian transliterations & colloquial names
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS food_aliases (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    food_id BIGINT UNSIGNED NOT NULL,
    alias VARCHAR(100) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_food_aliases_food FOREIGN KEY (food_id) REFERENCES foods(id) ON DELETE CASCADE,
    UNIQUE KEY uq_food_alias (food_id, alias),
    INDEX idx_food_aliases_alias (alias)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ─────────────────────────────────────────────────────────────────────────────
-- STEP 3: Safe Duplicate Cleanup
-- Prune unreferenced duplicate custom Whey records (keeping ID 104)
-- Never removes records referenced in meal_items.
-- ─────────────────────────────────────────────────────────────────────────────
DELETE FROM foods
WHERE name = 'Whey Protein Isolate (Chocolate)'
  AND is_custom = 1
  AND id > 104
  AND id NOT IN (SELECT food_id FROM meal_items);

-- ─────────────────────────────────────────────────────────────────────────────
-- STEP 4: Insert missing foods across Categories A through I
-- ─────────────────────────────────────────────────────────────────────────────
INSERT INTO foods (name, brand, category, serving_unit, serving_quantity, calories_per_serving, protein_g_per_serving, carbs_g_per_serving, fat_g_per_serving, fiber_g_per_serving, is_custom, created_by_user_id)
SELECT name, brand, category, serving_unit, serving_quantity, calories_per_serving, protein_g_per_serving, carbs_g_per_serving, fat_g_per_serving, fiber_g_per_serving, 0, NULL
FROM (
  -- CATEGORY A: SEEDS
  SELECT 'Basil Seeds / Sabja (Raw)' AS name, 'Generic' AS brand, 'seeds' AS category, 'g' AS serving_unit, 100.00 AS serving_quantity, 442.00 AS calories_per_serving, 14.80 AS protein_g_per_serving, 63.80 AS carbs_g_per_serving, 13.90 AS fat_g_per_serving, 22.60 AS fiber_g_per_serving UNION ALL
  SELECT 'Poppy Seeds (Khus Khus)', 'Generic', 'seeds', 'g', 100.00, 525.00, 18.00, 28.10, 41.60, 19.50 UNION ALL
  SELECT 'Roasted 5-Seed Mix (Chia, Flax, Pumpkin, Sunflower, Sesame)', 'Generic', 'seeds', 'g', 100.00, 550.00, 22.00, 18.00, 45.00, 12.00 UNION ALL
  SELECT 'Pumpkin Seeds (Roasted)', 'Generic', 'seeds', 'g', 100.00, 574.00, 29.80, 14.70, 49.10, 6.50 UNION ALL
  SELECT 'Sunflower Seeds (Roasted)', 'Generic', 'seeds', 'g', 100.00, 582.00, 19.30, 24.10, 49.80, 11.10 UNION ALL
  SELECT 'Sesame Seeds (Roasted / Bhuna Til)', 'Generic', 'seeds', 'g', 100.00, 565.00, 16.96, 25.74, 48.00, 14.00 UNION ALL
  SELECT 'Watermelon Seeds (Roasted)', 'Generic', 'seeds', 'g', 100.00, 557.00, 28.30, 15.30, 47.40, 5.00 UNION ALL

  -- CATEGORY B: NUTS & NUT PRODUCTS
  SELECT 'Almonds (Roasted)', 'Generic', 'nuts', 'g', 100.00, 597.00, 21.40, 21.60, 52.50, 11.00 UNION ALL
  SELECT 'Cashews (Roasted)', 'Generic', 'nuts', 'g', 100.00, 574.00, 15.30, 32.70, 46.40, 3.00 UNION ALL
  SELECT 'Pistachios (Roasted & Salted)', 'Generic', 'nuts', 'g', 100.00, 572.00, 21.00, 28.30, 45.80, 10.30 UNION ALL
  SELECT 'Almond Butter', 'Generic', 'nuts', 'g', 100.00, 614.00, 21.00, 18.80, 55.50, 10.50 UNION ALL
  SELECT 'Mixed Nut Butter', 'Generic', 'nuts', 'g', 100.00, 605.00, 20.50, 21.00, 53.50, 8.50 UNION ALL

  -- CATEGORY C: VEGETABLES & LEAFY GREENS
  SELECT 'Fenugreek Leaves / Methi (Raw)', 'Generic', 'vegetables', 'g', 100.00, 49.00, 4.40, 6.00, 0.90, 3.90 UNION ALL
  SELECT 'Amaranth Leaves / Chaulai (Raw)', 'Generic', 'vegetables', 'g', 100.00, 27.00, 2.50, 4.00, 0.30, 3.80 UNION ALL
  SELECT 'Coriander Leaves / Dhania (Fresh)', 'Generic', 'vegetables', 'g', 100.00, 23.00, 2.10, 3.70, 0.50, 2.80 UNION ALL
  SELECT 'Baingan Bharta (Roasted Eggplant Dish)', 'Generic', 'vegetables', 'g', 100.00, 75.00, 1.80, 6.50, 5.00, 2.50 UNION ALL
  SELECT 'Lauki Sabzi (Bottle Gourd, Cooked)', 'Generic', 'vegetables', 'g', 100.00, 45.00, 1.00, 4.50, 2.50, 1.80 UNION ALL
  SELECT 'Ridge Gourd / Turai (Raw)', 'Generic', 'vegetables', 'g', 100.00, 17.00, 0.70, 3.40, 0.20, 1.50 UNION ALL
  SELECT 'Turai Sabzi (Cooked)', 'Generic', 'vegetables', 'g', 100.00, 52.00, 1.20, 4.80, 3.00, 2.00 UNION ALL
  SELECT 'Karela Sabzi (Cooked)', 'Generic', 'vegetables', 'g', 100.00, 65.00, 1.50, 5.50, 4.00, 2.20 UNION ALL
  SELECT 'Pumpkin / Kaddu (Raw)', 'Generic', 'vegetables', 'g', 100.00, 26.00, 1.00, 6.50, 0.10, 0.50 UNION ALL
  SELECT 'Kaddu Sabzi (Pumpkin Curry, Cooked)', 'Generic', 'vegetables', 'g', 100.00, 68.00, 1.20, 7.80, 3.50, 1.50 UNION ALL
  SELECT 'Radish / Mooli (White, Raw)', 'Generic', 'vegetables', 'g', 100.00, 16.00, 0.70, 3.40, 0.10, 1.60 UNION ALL
  SELECT 'Turnip / Shalgam (Raw)', 'Generic', 'vegetables', 'g', 100.00, 28.00, 0.90, 6.40, 0.10, 1.80 UNION ALL
  SELECT 'Drumstick / Moringa Pods (Raw)', 'Generic', 'vegetables', 'g', 100.00, 37.00, 2.50, 6.50, 0.20, 4.80 UNION ALL
  SELECT 'Drumstick Sambar / Curry (Cooked)', 'Generic', 'vegetables', 'g', 100.00, 58.00, 2.00, 7.00, 2.50, 2.80 UNION ALL
  SELECT 'Beans Poriyal / Sabzi (Cooked)', 'Generic', 'vegetables', 'g', 100.00, 62.00, 2.10, 6.80, 3.00, 2.50 UNION ALL
  SELECT 'Mushroom Matar Sabzi (Cooked)', 'Generic', 'vegetables', 'g', 100.00, 78.00, 3.80, 6.50, 4.00, 2.20 UNION ALL
  SELECT 'Zucchini (Green, Raw)', 'Generic', 'vegetables', 'g', 100.00, 17.00, 1.20, 3.10, 0.30, 1.00 UNION ALL

  -- CATEGORY D: FRUITS
  SELECT 'Chikoo / Sapota (Fresh, Medium)', 'Generic', 'fruits', 'piece', 1.00, 66.00, 0.40, 16.00, 0.90, 4.30 UNION ALL
  SELECT 'Custard Apple / Sitaphal (Fresh)', 'Generic', 'fruits', 'g', 100.00, 101.00, 1.70, 25.20, 0.60, 4.40 UNION ALL
  SELECT 'Amla / Indian Gooseberry (Raw)', 'Generic', 'fruits', 'g', 100.00, 48.00, 0.50, 13.70, 0.10, 3.40 UNION ALL
  SELECT 'Jamun / Black Plum (Fresh)', 'Generic', 'fruits', 'g', 100.00, 60.00, 0.70, 14.00, 0.20, 1.50 UNION ALL

  -- CATEGORY E: PULSES, LEGUMES & SOY
  SELECT 'Besan (Bengal Gram Flour)', 'Generic', 'pulses', 'g', 100.00, 387.00, 22.40, 57.80, 5.60, 10.80 UNION ALL
  SELECT 'Kala Chana Curry (Cooked / Boiled)', 'Generic', 'pulses', 'g', 100.00, 135.00, 7.50, 18.00, 3.50, 6.00 UNION ALL
  SELECT 'Rajma Masala (Curry, Cooked)', 'Generic', 'pulses', 'g', 100.00, 140.00, 6.50, 19.50, 4.00, 5.50 UNION ALL
  SELECT 'Soya Chunks Curry (Cooked)', 'Generic', 'pulses', 'g', 100.00, 125.00, 14.00, 8.50, 4.00, 3.50 UNION ALL
  SELECT 'Sprouts Chaat (Mixed Sprouts Salad)', 'Generic', 'pulses', 'g', 100.00, 95.00, 6.00, 15.00, 1.50, 4.50 UNION ALL

  -- CATEGORY F: GRAINS, CEREALS & FLOURS
  SELECT 'Semolina / Suji / Rava (Dry, Raw)', 'Generic', 'grains', 'g', 100.00, 360.00, 12.70, 72.80, 1.00, 3.90 UNION ALL
  SELECT 'Cooked Jowar Roti (Bhakri)', 'Generic', 'grains', 'piece', 1.00, 125.00, 3.50, 26.00, 0.80, 2.50 UNION ALL
  SELECT 'Cooked Bajra Roti (Bhakri)', 'Generic', 'grains', 'piece', 1.00, 135.00, 4.00, 25.00, 2.00, 2.50 UNION ALL
  SELECT 'Cooked Ragi Roti / Ragi Mudde', 'Generic', 'grains', 'piece', 1.00, 140.00, 3.20, 29.00, 1.00, 4.00 UNION ALL

  -- CATEGORY G: INDIAN MEALS & EVERYDAY FOODS
  SELECT 'Moong Dal Khichdi (Cooked, Home-Style)', 'Generic', 'indian_meals', 'g', 100.00, 120.00, 4.20, 20.50, 2.50, 2.00 UNION ALL
  SELECT 'Rajma Chawal (Meal Combination)', 'Generic', 'indian_meals', 'g', 100.00, 135.00, 4.50, 24.00, 2.20, 2.80 UNION ALL
  SELECT 'Kadhi (Besan Dahi Curry, Cooked)', 'Generic', 'indian_meals', 'g', 100.00, 78.00, 3.00, 7.50, 4.00, 1.00 UNION ALL
  SELECT 'Methi Thepla (Gujarati Spiced Flatbread)', 'Generic', 'indian_meals', 'piece', 1.00, 115.00, 3.20, 18.00, 3.50, 2.20 UNION ALL
  SELECT 'Palak Paneer (Cooked Curry)', 'Generic', 'indian_meals', 'g', 100.00, 145.00, 6.80, 5.20, 11.00, 2.50 UNION ALL
  SELECT 'Paneer Bhurji (Scrambled Cottage Cheese)', 'Generic', 'indian_meals', 'g', 100.00, 195.00, 12.00, 4.50, 14.50, 1.20 UNION ALL
  SELECT 'Uttapam (Onion Tomato, Cooked)', 'Generic', 'indian_meals', 'piece', 1.00, 180.00, 4.50, 32.00, 4.00, 2.80 UNION ALL
  SELECT 'Vegetable Pulao (Cooked, Home-Style)', 'Generic', 'indian_meals', 'g', 100.00, 135.00, 2.80, 24.50, 3.00, 1.80 UNION ALL
  SELECT 'Pithla / Pitla (Gram Flour Curry)', 'Generic', 'indian_meals', 'g', 100.00, 95.00, 4.50, 11.00, 3.80, 2.00 UNION ALL
  SELECT 'Usal (Mixed Sprout / Matki Curry)', 'Generic', 'indian_meals', 'g', 100.00, 110.00, 6.20, 15.00, 3.20, 4.00 UNION ALL

  -- CATEGORY H: DAIRY & PROTEIN
  SELECT 'Whey Protein Isolate (Unflavored / Generic)', 'Generic', 'dairy_protein', 'scoop', 1.00, 110.00, 27.00, 1.00, 0.50, 0.00 UNION ALL

  -- CATEGORY I: SNACKS & STREET FOODS
  SELECT 'Samosa (Potato Filling, Fried)', 'Generic', 'snacks_beverages', 'piece', 1.00, 260.00, 4.00, 28.00, 15.00, 2.00 UNION ALL
  SELECT 'Pav / Indian Dinner Roll', 'Generic', 'snacks_beverages', 'piece', 1.00, 110.00, 3.20, 21.00, 1.50, 1.00 UNION ALL
  SELECT 'Vada Pav (1 piece with chutney)', 'Generic', 'snacks_beverages', 'piece', 1.00, 290.00, 5.50, 42.00, 11.50, 3.20 UNION ALL
  SELECT 'Bhel Puri (Street Snack)', 'Generic', 'snacks_beverages', 'g', 100.00, 160.00, 3.30, 29.30, 3.70, 2.30
) AS new_foods
WHERE NOT EXISTS (
  SELECT 1 FROM foods existing
  WHERE existing.name = new_foods.name
    AND existing.is_custom = 0
);

-- ─────────────────────────────────────────────────────────────────────────────
-- STEP 5: Categorize existing system foods
-- ─────────────────────────────────────────────────────────────────────────────
UPDATE foods SET category = 'seeds'
WHERE is_custom = 0 AND (
  name LIKE '%Seed%' OR name LIKE '%Seeds%' OR name LIKE '%Chia%' OR name LIKE '%Flax%' OR name LIKE '%Sesame%'
);

UPDATE foods SET category = 'nuts'
WHERE category IS NULL AND is_custom = 0 AND (
  name LIKE '%Almond%' OR name LIKE '%Walnut%' OR name LIKE '%Cashew%'
  OR name LIKE '%Pistachio%' OR name LIKE '%Peanut%' OR name LIKE '%Hazelnut%'
  OR name LIKE '%Pecan%' OR name LIKE '%Brazil Nut%'
);

UPDATE foods SET category = 'vegetables'
WHERE category IS NULL AND is_custom = 0 AND (
  name LIKE '%Spinach%' OR name LIKE '%Palak%' OR name LIKE '%Cabbage%'
  OR name LIKE '%Cauliflower%' OR name LIKE '%Broccoli%' OR name LIKE '%Carrot%'
  OR name LIKE '%Beetroot%' OR name LIKE '%Cucumber%' OR name LIKE '%Tomato%'
  OR name LIKE '%Onion%' OR name LIKE '%Capsicum%' OR name LIKE '%Okra%'
  OR name LIKE '%Bhindi%' OR name LIKE '%Brinjal%' OR name LIKE '%Eggplant%'
  OR name LIKE '%Gourd%' OR name LIKE '%Karela%' OR name LIKE '%Beans%'
  OR name LIKE '%Mushroom%' OR name LIKE '%Aloo Sabzi%' OR name LIKE '%Vegetable Curry%'
  OR name LIKE '%Potato (Boiled)%' OR name LIKE '%Potato (Raw)%' OR name LIKE '%Sweet Potato%'
);

UPDATE foods SET category = 'fruits'
WHERE category IS NULL AND is_custom = 0 AND (
  name LIKE '%Apple%' OR name LIKE '%Banana%' OR name LIKE '%Orange%'
  OR name LIKE '%Mosambi%' OR name LIKE '%Guava%' OR name LIKE '%Papaya%'
  OR name LIKE '%Mango%' OR name LIKE '%Pomegranate%' OR name LIKE '%Watermelon (Fresh%'
  OR name LIKE '%Muskmelon%' OR name LIKE '%Grape%' OR name LIKE '%Pineapple%'
  OR name LIKE '%Kiwi%' OR name LIKE '%Pear%'
);

UPDATE foods SET category = 'pulses'
WHERE category IS NULL AND is_custom = 0 AND (
  name LIKE '%Dal%' OR name LIKE '%Lentil%' OR name LIKE '%Chana%'
  OR name LIKE '%Rajma%' OR name LIKE '%Chole%' OR name LIKE '%Moong%'
  OR name LIKE '%Lobia%' OR name LIKE '%Matki%' OR name LIKE '%Peas%'
  OR name LIKE '%Sprout%' OR name LIKE '%Soybean%' OR name LIKE '%Tofu%'
  OR name LIKE '%Soya Chunk%' OR name LIKE '%Sattu%'
);

UPDATE foods SET category = 'grains'
WHERE category IS NULL AND is_custom = 0 AND (
  name LIKE '%Rice%' OR name LIKE '%Flour%' OR name LIKE '%Oats%'
  OR name LIKE '%Poha%' OR name LIKE '%Dalia%' OR name LIKE '%Millet%'
  OR name LIKE '%Barley%' OR name LIKE '%Corn%' OR name LIKE '%Quinoa%'
  OR name LIKE '%Bread%' OR name LIKE '%Pasta%' OR name LIKE '%Noodles%'
  OR name LIKE '%Muesli%' OR name LIKE '%Cornflakes%'
);

UPDATE foods SET category = 'indian_meals'
WHERE category IS NULL AND is_custom = 0 AND (
  name LIKE '%Roti%' OR name LIKE '%Chapati%' OR name LIKE '%Paratha%'
  OR name LIKE '%Naan%' OR name LIKE '%Upma%' OR name LIKE '%Idli%'
  OR name LIKE '%Dosa%' OR name LIKE '%Curry%' OR name LIKE '%Biryani%'
  OR name LIKE '%Bhurji%' OR name LIKE '%Sabzi%'
);

UPDATE foods SET category = 'dairy_protein'
WHERE category IS NULL AND is_custom = 0 AND (
  name LIKE '%Milk%' OR name LIKE '%Curd%' OR name LIKE '%Yogurt%'
  OR name LIKE '%Chaas%' OR name LIKE '%Paneer%' OR name LIKE '%Cheese%'
  OR name LIKE '%Egg%' OR name LIKE '%Chicken%' OR name LIKE '%Mutton%'
  OR name LIKE '%Fish%' OR name LIKE '%Whey%'
);

UPDATE foods SET category = 'snacks_beverages'
WHERE category IS NULL AND is_custom = 0;

-- ─────────────────────────────────────────────────────────────────────────────
-- STEP 6: Insert Food Aliases for Transliterations and Common Hindi/Regional Names
-- ─────────────────────────────────────────────────────────────────────────────
INSERT IGNORE INTO food_aliases (food_id, alias)
SELECT f.id, a.alias
FROM foods f
JOIN (
  -- Seeds
  SELECT 'Basil Seeds / Sabja (Raw)' AS food_name, 'sabja' AS alias UNION ALL
  SELECT 'Basil Seeds / Sabja (Raw)', 'sabja seeds' UNION ALL
  SELECT 'Basil Seeds / Sabja (Raw)', 'falooda seeds' UNION ALL
  SELECT 'Basil Seeds / Sabja (Raw)', 'sweet basil seeds' UNION ALL
  SELECT 'Basil Seeds / Sabja (Raw)', 'tukmaria' UNION ALL
  SELECT 'Flax Seeds', 'alsi' UNION ALL
  SELECT 'Flax Seeds', 'flaxseed' UNION ALL
  SELECT 'Flax Seeds', 'flax seed' UNION ALL
  SELECT 'Flax Seeds', 'tisi' UNION ALL
  SELECT 'Flax Seeds', 'linseed' UNION ALL
  SELECT 'Sesame Seeds (Til)', 'til' UNION ALL
  SELECT 'Sesame Seeds (Til)', 'safed til' UNION ALL
  SELECT 'Sesame Seeds (Til)', 'sesame' UNION ALL
  SELECT 'Sesame Seeds (Roasted / Bhuna Til)', 'bhuna til' UNION ALL
  SELECT 'Sesame Seeds (Roasted / Bhuna Til)', 'roasted til' UNION ALL
  SELECT 'Black Sesame Seeds', 'kala til' UNION ALL
  SELECT 'Black Sesame Seeds', 'black til' UNION ALL
  SELECT 'Pumpkin Seeds (Raw)', 'kaddu ke beej' UNION ALL
  SELECT 'Pumpkin Seeds (Raw)', 'pumpkin seeds' UNION ALL
  SELECT 'Pumpkin Seeds (Roasted)', 'roasted pumpkin seeds' UNION ALL
  SELECT 'Sunflower Seeds (Raw)', 'surajmukhi ke beej' UNION ALL
  SELECT 'Sunflower Seeds (Raw)', 'sunflower seeds' UNION ALL
  SELECT 'Sunflower Seeds (Roasted)', 'roasted sunflower seeds' UNION ALL
  SELECT 'Watermelon Seeds (Raw)', 'tarbooj ke beej' UNION ALL
  SELECT 'Watermelon Seeds (Raw)', 'magaz' UNION ALL
  SELECT 'Watermelon Seeds (Raw)', 'charmagaz' UNION ALL
  SELECT 'Hemp Seeds (Raw)', 'hemp hearts' UNION ALL
  SELECT 'Hemp Seeds (Raw)', 'bhang ke beej' UNION ALL
  SELECT 'Poppy Seeds (Khus Khus)', 'khus khus' UNION ALL
  SELECT 'Poppy Seeds (Khus Khus)', 'khas khas' UNION ALL
  SELECT 'Poppy Seeds (Khus Khus)', 'poppy seed' UNION ALL
  SELECT 'Poppy Seeds (Khus Khus)', 'posto' UNION ALL
  SELECT 'Roasted 5-Seed Mix (Chia, Flax, Pumpkin, Sunflower, Sesame)', 'seed mix' UNION ALL
  SELECT 'Roasted 5-Seed Mix (Chia, Flax, Pumpkin, Sunflower, Sesame)', 'mixed seeds' UNION ALL
  SELECT 'Roasted 5-Seed Mix (Chia, Flax, Pumpkin, Sunflower, Sesame)', 'roasted seeds' UNION ALL
  SELECT 'Chia Seeds', 'chia' UNION ALL
  SELECT 'Chia Seeds', 'chia seed' UNION ALL

  -- Nuts & Nut Products
  SELECT 'Almonds (Raw)', 'badam' UNION ALL
  SELECT 'Almonds (Raw)', 'badaam' UNION ALL
  SELECT 'Almonds (Raw)', 'almond' UNION ALL
  SELECT 'Almonds (Roasted)', 'roasted badam' UNION ALL
  SELECT 'Almonds (Roasted)', 'roasted almond' UNION ALL
  SELECT 'Walnuts (Raw)', 'akhrot' UNION ALL
  SELECT 'Walnuts (Raw)', 'akroot' UNION ALL
  SELECT 'Walnuts (Raw)', 'walnut' UNION ALL
  SELECT 'Cashews (Raw)', 'kaju' UNION ALL
  SELECT 'Cashews (Raw)', 'kaaju' UNION ALL
  SELECT 'Cashews (Raw)', 'cashew' UNION ALL
  SELECT 'Cashews (Roasted)', 'roasted kaju' UNION ALL
  SELECT 'Cashews (Roasted)', 'roasted cashew' UNION ALL
  SELECT 'Pistachios (Raw)', 'pista' UNION ALL
  SELECT 'Pistachios (Raw)', 'pistachio' UNION ALL
  SELECT 'Pistachios (Roasted & Salted)', 'roasted pista' UNION ALL
  SELECT 'Pistachios (Roasted & Salted)', 'salted pista' UNION ALL
  SELECT 'Peanuts (Raw)', 'moongfali' UNION ALL
  SELECT 'Peanuts (Raw)', 'mungfali' UNION ALL
  SELECT 'Peanuts (Raw)', 'singdana' UNION ALL
  SELECT 'Peanuts (Raw)', 'shengdana' UNION ALL
  SELECT 'Peanuts (Raw)', 'groundnut' UNION ALL
  SELECT 'Peanuts (Roasted)', 'roasted moongfali' UNION ALL
  SELECT 'Peanuts (Roasted)', 'roasted peanuts' UNION ALL
  SELECT 'Peanut Butter (Smooth)', 'peanut butter' UNION ALL
  SELECT 'Peanut Butter (Smooth)', 'mungfali butter' UNION ALL
  SELECT 'Almond Butter', 'almond butter' UNION ALL
  SELECT 'Almond Butter', 'badam butter' UNION ALL
  SELECT 'Mixed Nut Butter', 'nut butter' UNION ALL
  SELECT 'Mixed Nut Butter', 'mixed nut butter' UNION ALL

  -- Vegetables
  SELECT 'Spinach (Raw)', 'palak' UNION ALL
  SELECT 'Spinach (Raw)', 'spinach' UNION ALL
  SELECT 'Palak (Spinach, Cooked)', 'palak saag' UNION ALL
  SELECT 'Palak (Spinach, Cooked)', 'boiled palak' UNION ALL
  SELECT 'Fenugreek Leaves / Methi (Raw)', 'methi' UNION ALL
  SELECT 'Fenugreek Leaves / Methi (Raw)', 'methi patta' UNION ALL
  SELECT 'Fenugreek Leaves / Methi (Raw)', 'fenugreek' UNION ALL
  SELECT 'Amaranth Leaves / Chaulai (Raw)', 'chaulai' UNION ALL
  SELECT 'Amaranth Leaves / Chaulai (Raw)', 'rajgira saag' UNION ALL
  SELECT 'Amaranth Leaves / Chaulai (Raw)', 'amaranth leaves' UNION ALL
  SELECT 'Coriander Leaves / Dhania (Fresh)', 'dhania' UNION ALL
  SELECT 'Coriander Leaves / Dhania (Fresh)', 'dhaniya' UNION ALL
  SELECT 'Coriander Leaves / Dhania (Fresh)', 'cilantro' UNION ALL
  SELECT 'Cabbage (Raw)', 'patta gobi' UNION ALL
  SELECT 'Cabbage (Raw)', 'bandh gobi' UNION ALL
  SELECT 'Cauliflower (Raw)', 'phool gobi' UNION ALL
  SELECT 'Cauliflower (Raw)', 'gobi' UNION ALL
  SELECT 'Cauliflower Sabzi (Gobi)', 'gobi sabzi' UNION ALL
  SELECT 'Carrot (Raw)', 'gajar' UNION ALL
  SELECT 'Beetroot (Raw)', 'chukandar' UNION ALL
  SELECT 'Cucumber (Raw)', 'kheera' UNION ALL
  SELECT 'Cucumber (Raw)', 'kakdi' UNION ALL
  SELECT 'Tomato (Raw)', 'tamatar' UNION ALL
  SELECT 'Onion (Raw)', 'pyaz' UNION ALL
  SELECT 'Onion (Raw)', 'kanda' UNION ALL
  SELECT 'Capsicum / Bell Pepper (Raw)', 'shimla mirch' UNION ALL
  SELECT 'Capsicum / Bell Pepper (Raw)', 'capsicum' UNION ALL
  SELECT 'Lady Finger / Okra (Raw)', 'bhindi' UNION ALL
  SELECT 'Lady Finger / Okra (Raw)', 'bhendi' UNION ALL
  SELECT 'Lady Finger / Okra (Raw)', 'okra' UNION ALL
  SELECT 'Bhindi Fry (Okra)', 'bhindi fry' UNION ALL
  SELECT 'Bhindi Fry (Okra)', 'bhindi sabzi' UNION ALL
  SELECT 'Brinjal / Eggplant (Raw)', 'baingan' UNION ALL
  SELECT 'Brinjal / Eggplant (Raw)', 'eggplant' UNION ALL
  SELECT 'Brinjal / Eggplant (Raw)', 'vangi' UNION ALL
  SELECT 'Baingan Bharta (Roasted Eggplant Dish)', 'baingan bharta' UNION ALL
  SELECT 'Bottle Gourd (Lauki, Raw)', 'lauki' UNION ALL
  SELECT 'Bottle Gourd (Lauki, Raw)', 'doodhi' UNION ALL
  SELECT 'Bottle Gourd (Lauki, Raw)', 'ghiya' UNION ALL
  SELECT 'Lauki Sabzi (Bottle Gourd, Cooked)', 'lauki sabzi' UNION ALL
  SELECT 'Ridge Gourd / Turai (Raw)', 'turai' UNION ALL
  SELECT 'Ridge Gourd / Turai (Raw)', 'tori' UNION ALL
  SELECT 'Ridge Gourd / Turai (Raw)', 'dodka' UNION ALL
  SELECT 'Turai Sabzi (Cooked)', 'turai sabzi' UNION ALL
  SELECT 'Bitter Gourd (Karela, Raw)', 'karela' UNION ALL
  SELECT 'Bitter Gourd (Karela, Raw)', 'karele' UNION ALL
  SELECT 'Karela Sabzi (Cooked)', 'karela sabzi' UNION ALL
  SELECT 'Pumpkin / Kaddu (Raw)', 'kaddu' UNION ALL
  SELECT 'Pumpkin / Kaddu (Raw)', 'bhopla' UNION ALL
  SELECT 'Kaddu Sabzi (Pumpkin Curry, Cooked)', 'kaddu sabzi' UNION ALL
  SELECT 'Radish / Mooli (White, Raw)', 'mooli' UNION ALL
  SELECT 'Radish / Mooli (White, Raw)', 'muli' UNION ALL
  SELECT 'Radish / Mooli (White, Raw)', 'radish' UNION ALL
  SELECT 'Turnip / Shalgam (Raw)', 'shalgam' UNION ALL
  SELECT 'Turnip / Shalgam (Raw)', 'salgam' UNION ALL
  SELECT 'Drumstick / Moringa Pods (Raw)', 'drumstick' UNION ALL
  SELECT 'Drumstick / Moringa Pods (Raw)', 'sahjan' UNION ALL
  SELECT 'Drumstick / Moringa Pods (Raw)', 'shevga' UNION ALL
  SELECT 'Drumstick Sambar / Curry (Cooked)', 'sambar' UNION ALL
  SELECT 'Green Beans (French Beans, Raw)', 'beans' UNION ALL
  SELECT 'Green Beans (French Beans, Raw)', 'french beans' UNION ALL
  SELECT 'Green Beans (French Beans, Raw)', 'pharasbi' UNION ALL
  SELECT 'Beans Poriyal / Sabzi (Cooked)', 'beans sabzi' UNION ALL
  SELECT 'Beans Poriyal / Sabzi (Cooked)', 'beans poriyal' UNION ALL
  SELECT 'Mushrooms (Raw)', 'mushroom' UNION ALL
  SELECT 'Mushrooms (Raw)', 'khumbi' UNION ALL
  SELECT 'Mushroom Matar Sabzi (Cooked)', 'matar mushroom' UNION ALL
  SELECT 'Zucchini (Green, Raw)', 'zucchini' UNION ALL
  SELECT 'Zucchini (Green, Raw)', 'courgette' UNION ALL

  -- Fruits
  SELECT 'Apple (Fresh, Medium)', 'seb' UNION ALL
  SELECT 'Apple (Fresh, Medium)', 'saib' UNION ALL
  SELECT 'Banana (Fresh, Medium)', 'kela' UNION ALL
  SELECT 'Orange (Fresh, Medium)', 'santra' UNION ALL
  SELECT 'Orange (Fresh, Medium)', 'narangi' UNION ALL
  SELECT 'Mosambi / Sweet Lime', 'mosambi' UNION ALL
  SELECT 'Mosambi / Sweet Lime', 'mausambi' UNION ALL
  SELECT 'Mosambi / Sweet Lime', 'sweet lime' UNION ALL
  SELECT 'Guava (Fresh, Medium)', 'amrood' UNION ALL
  SELECT 'Guava (Fresh, Medium)', 'peru' UNION ALL
  SELECT 'Papaya (Fresh, per 100g)', 'papita' UNION ALL
  SELECT 'Mango (Fresh, Medium)', 'aam' UNION ALL
  SELECT 'Pomegranate (Fresh, per 100g)', 'anar' UNION ALL
  SELECT 'Pomegranate (Fresh, per 100g)', 'anaar' UNION ALL
  SELECT 'Watermelon (Fresh, per 100g)', 'tarbooj' UNION ALL
  SELECT 'Watermelon (Fresh, per 100g)', 'tarbuj' UNION ALL
  SELECT 'Muskmelon (Cantaloupe, per 100g)', 'kharbooja' UNION ALL
  SELECT 'Muskmelon (Cantaloupe, per 100g)', 'kharbuja' UNION ALL
  SELECT 'Grapes (Fresh, per 100g)', 'angoor' UNION ALL
  SELECT 'Pineapple (Fresh, per 100g)', 'ananas' UNION ALL
  SELECT 'Pear (Fresh, Medium)', 'nashpati' UNION ALL
  SELECT 'Chikoo / Sapota (Fresh, Medium)', 'chikoo' UNION ALL
  SELECT 'Chikoo / Sapota (Fresh, Medium)', 'chiku' UNION ALL
  SELECT 'Chikoo / Sapota (Fresh, Medium)', 'sapota' UNION ALL
  SELECT 'Custard Apple / Sitaphal (Fresh)', 'sitaphal' UNION ALL
  SELECT 'Custard Apple / Sitaphal (Fresh)', 'seetaphal' UNION ALL
  SELECT 'Custard Apple / Sitaphal (Fresh)', 'sharifa' UNION ALL
  SELECT 'Amla / Indian Gooseberry (Raw)', 'amla' UNION ALL
  SELECT 'Amla / Indian Gooseberry (Raw)', 'awla' UNION ALL
  SELECT 'Amla / Indian Gooseberry (Raw)', 'indian gooseberry' UNION ALL
  SELECT 'Jamun / Black Plum (Fresh)', 'jamun' UNION ALL
  SELECT 'Jamun / Black Plum (Fresh)', 'black plum' UNION ALL

  -- Pulses, Legumes & Soy
  SELECT 'Whole Wheat Flour (Atta)', 'atta' UNION ALL
  SELECT 'Whole Wheat Flour (Atta)', 'gehu ka atta' UNION ALL
  SELECT 'Whole Wheat Flour (Atta)', 'wheat flour' UNION ALL
  SELECT 'Besan (Bengal Gram Flour)', 'besan' UNION ALL
  SELECT 'Besan (Bengal Gram Flour)', 'gram flour' UNION ALL
  SELECT 'Besan (Bengal Gram Flour)', 'chana atta' UNION ALL
  SELECT 'Semolina / Suji / Rava (Dry, Raw)', 'suji' UNION ALL
  SELECT 'Semolina / Suji / Rava (Dry, Raw)', 'sooji' UNION ALL
  SELECT 'Semolina / Suji / Rava (Dry, Raw)', 'rava' UNION ALL
  SELECT 'Semolina / Suji / Rava (Dry, Raw)', 'rawa' UNION ALL
  SELECT 'Semolina / Suji / Rava (Dry, Raw)', 'semolina' UNION ALL
  SELECT 'Sattu (Roasted Gram Flour)', 'sattu' UNION ALL
  SELECT 'Sattu (Roasted Gram Flour)', 'chana sattu' UNION ALL
  SELECT 'Roasted Chana (Bhuna Chana)', 'bhuna chana' UNION ALL
  SELECT 'Roasted Chana (Bhuna Chana)', 'roasted chana' UNION ALL
  SELECT 'Moong Dal (Raw)', 'moong dal' UNION ALL
  SELECT 'Moong Dal (Raw)', 'mung dal' UNION ALL
  SELECT 'Moong Dal (Raw)', 'yellow moong' UNION ALL
  SELECT 'Green Moong (Whole, Raw)', 'green moong' UNION ALL
  SELECT 'Green Moong (Whole, Raw)', 'sabut moong' UNION ALL
  SELECT 'Sprouted Moong (Raw)', 'sprouted moong' UNION ALL
  SELECT 'Moong Sprouts (Raw)', 'moong sprouts' UNION ALL
  SELECT 'Toor Dal (Arhar, Raw)', 'toor dal' UNION ALL
  SELECT 'Toor Dal (Arhar, Raw)', 'arhar dal' UNION ALL
  SELECT 'Toor Dal (Arhar, Raw)', 'tuvar dal' UNION ALL
  SELECT 'Urad Dal (Raw)', 'urad dal' UNION ALL
  SELECT 'Urad Dal (Raw)', 'black gram dal' UNION ALL
  SELECT 'Masoor Dal (Red Lentil, Raw)', 'masoor dal' UNION ALL
  SELECT 'Masoor Dal (Red Lentil, Raw)', 'red lentil' UNION ALL
  SELECT 'Chana Dal (Raw)', 'chana dal' UNION ALL
  SELECT 'Black Chickpeas (Kala Chana, Raw)', 'kala chana' UNION ALL
  SELECT 'Black Chickpeas (Kala Chana, Raw)', 'desi chana' UNION ALL
  SELECT 'Kala Chana Curry (Cooked / Boiled)', 'kala chana curry' UNION ALL
  SELECT 'Chickpeas (Kabuli Chana, Raw)', 'kabuli chana' UNION ALL
  SELECT 'Chickpeas (Kabuli Chana, Raw)', 'chickpeas' UNION ALL
  SELECT 'Chole (Chickpeas, Cooked)', 'chole' UNION ALL
  SELECT 'Rajma (Kidney Beans, Raw)', 'rajma' UNION ALL
  SELECT 'Rajma (Kidney Beans, Raw)', 'kidney beans' UNION ALL
  SELECT 'Rajma Masala (Curry, Cooked)', 'rajma masala' UNION ALL
  SELECT 'Rajma Masala (Curry, Cooked)', 'rajma curry' UNION ALL
  SELECT 'Lobia (Black-eyed Pea, Raw)', 'lobia' UNION ALL
  SELECT 'Lobia (Black-eyed Pea, Raw)', 'chawli' UNION ALL
  SELECT 'Moth Beans (Matki, Raw)', 'matki' UNION ALL
  SELECT 'Moth Beans (Matki, Raw)', 'moth' UNION ALL
  SELECT 'White Peas (Safed Vatana, Raw)', 'safed vatana' UNION ALL
  SELECT 'White Peas (Safed Vatana, Raw)', 'white peas' UNION ALL
  SELECT 'Soybean (Raw)', 'soybean' UNION ALL
  SELECT 'Soya Chunks (Dry)', 'soya chunks' UNION ALL
  SELECT 'Soya Chunks (Dry)', 'nutrela' UNION ALL
  SELECT 'Soya Chunks (Dry)', 'soy chunks' UNION ALL
  SELECT 'Soya Chunks Curry (Cooked)', 'soya chunk curry' UNION ALL
  SELECT 'Soya Chunks Curry (Cooked)', 'nutrela curry' UNION ALL
  SELECT 'Tofu (Raw, Firm)', 'tofu' UNION ALL
  SELECT 'Sprouts Chaat (Mixed Sprouts Salad)', 'sprouts chaat' UNION ALL
  SELECT 'Sprouts Chaat (Mixed Sprouts Salad)', 'sprout salad' UNION ALL

  -- Grains & Meals
  SELECT 'Roti / Chapati (Whole Wheat)', 'roti' UNION ALL
  SELECT 'Roti / Chapati (Whole Wheat)', 'chapati' UNION ALL
  SELECT 'Roti / Chapati (Whole Wheat)', 'phulka' UNION ALL
  SELECT 'Cooked Jowar Roti (Bhakri)', 'jowar roti' UNION ALL
  SELECT 'Cooked Jowar Roti (Bhakri)', 'jowar bhakri' UNION ALL
  SELECT 'Cooked Jowar Roti (Bhakri)', 'bhakri' UNION ALL
  SELECT 'Cooked Bajra Roti (Bhakri)', 'bajra roti' UNION ALL
  SELECT 'Cooked Bajra Roti (Bhakri)', 'bajra bhakri' UNION ALL
  SELECT 'Cooked Ragi Roti / Ragi Mudde', 'ragi roti' UNION ALL
  SELECT 'Cooked Ragi Roti / Ragi Mudde', 'ragi mudde' UNION ALL
  SELECT 'Cooked Ragi Roti / Ragi Mudde', 'nachni roti' UNION ALL
  SELECT 'Methi Thepla (Gujarati Spiced Flatbread)', 'thepla' UNION ALL
  SELECT 'Methi Thepla (Gujarati Spiced Flatbread)', 'methi thepla' UNION ALL
  SELECT 'Moong Dal Khichdi (Cooked, Home-Style)', 'khichdi' UNION ALL
  SELECT 'Moong Dal Khichdi (Cooked, Home-Style)', 'dal khichdi' UNION ALL
  SELECT 'Moong Dal Khichdi (Cooked, Home-Style)', 'khichri' UNION ALL
  SELECT 'Rajma Chawal (Meal Combination)', 'rajma chawal' UNION ALL
  SELECT 'Kadhi (Besan Dahi Curry, Cooked)', 'kadhi' UNION ALL
  SELECT 'Kadhi (Besan Dahi Curry, Cooked)', 'dahi kadhi' UNION ALL
  SELECT 'Palak Paneer (Cooked Curry)', 'palak paneer' UNION ALL
  SELECT 'Palak Paneer (Cooked Curry)', 'saag paneer' UNION ALL
  SELECT 'Paneer Bhurji (Scrambled Cottage Cheese)', 'paneer bhurji' UNION ALL
  SELECT 'Paneer Butter Masala', 'paneer butter masala' UNION ALL
  SELECT 'Paneer Butter Masala', 'paneer makhani' UNION ALL
  SELECT 'Paneer Butter Masala', 'paneer curry' UNION ALL
  SELECT 'Uttapam (Onion Tomato, Cooked)', 'uttapam' UNION ALL
  SELECT 'Uttapam (Onion Tomato, Cooked)', 'uthappam' UNION ALL
  SELECT 'Vegetable Pulao (Cooked, Home-Style)', 'veg pulao' UNION ALL
  SELECT 'Vegetable Pulao (Cooked, Home-Style)', 'vegetable pulao' UNION ALL
  SELECT 'Vegetable Pulao (Cooked, Home-Style)', 'pulao' UNION ALL
  SELECT 'Vegetable Pulao (Cooked, Home-Style)', 'pulav' UNION ALL
  SELECT 'Pithla / Pitla (Gram Flour Curry)', 'pithla' UNION ALL
  SELECT 'Pithla / Pitla (Gram Flour Curry)', 'pitla' UNION ALL
  SELECT 'Pithla / Pitla (Gram Flour Curry)', 'zunka' UNION ALL
  SELECT 'Usal (Mixed Sprout / Matki Curry)', 'matki usal' UNION ALL
  SELECT 'Usal (Mixed Sprout / Matki Curry)', 'usal' UNION ALL
  SELECT 'Idli (Steamed Rice Cake)', 'idli' UNION ALL
  SELECT 'Dosa (Plain)', 'dosa' UNION ALL
  SELECT 'Masala Dosa', 'masala dosa' UNION ALL
  SELECT 'Poha (Flattened Rice, Cooked)', 'poha' UNION ALL
  SELECT 'Upma (Semolina, Cooked)', 'upma' UNION ALL

  -- Dairy & Protein
  SELECT 'Curd / Yogurt (Plain Dahi)', 'dahi' UNION ALL
  SELECT 'Curd / Yogurt (Plain Dahi)', 'curd' UNION ALL
  SELECT 'Curd / Yogurt (Plain Dahi)', 'yogurt' UNION ALL
  SELECT 'Butter Milk (Chaas)', 'chaas' UNION ALL
  SELECT 'Butter Milk (Chaas)', 'mattha' UNION ALL
  SELECT 'Buttermilk (Plain, Low Fat)', 'buttermilk' UNION ALL
  SELECT 'Paneer (Fresh Cottage Cheese)', 'paneer' UNION ALL
  SELECT 'Paneer (Low Fat)', 'low fat paneer' UNION ALL
  SELECT 'Whey Protein (Concentrate, 1 scoop)', 'whey protein' UNION ALL
  SELECT 'Whey Protein (Concentrate, 1 scoop)', 'protein powder' UNION ALL
  SELECT 'Whey Protein Isolate (Unflavored / Generic)', 'whey isolate' UNION ALL
  SELECT 'Whey Protein Isolate (Unflavored / Generic)', 'isolate protein' UNION ALL
  SELECT 'Whey Protein Isolate (Unflavored / Generic)', 'wpi' UNION ALL
  SELECT 'Boiled Egg (Whole, Large)', 'anda' UNION ALL
  SELECT 'Boiled Egg (Whole, Large)', 'boiled egg' UNION ALL
  SELECT 'Egg White (Boiled, per egg)', 'egg white' UNION ALL
  SELECT 'Egg White (Boiled, per egg)', 'ande ki safedi' UNION ALL
  SELECT 'Chicken Breast (Cooked)', 'chicken breast' UNION ALL
  SELECT 'Chicken Breast (Cooked)', 'murgh' UNION ALL
  SELECT 'Chicken Curry (Home-Style)', 'chicken curry' UNION ALL
  SELECT 'Chicken Biryani', 'chicken biryani' UNION ALL
  SELECT 'Chicken Biryani', 'biryani' UNION ALL

  -- Snacks & Beverages
  SELECT 'Samosa (Potato Filling, Fried)', 'samosa' UNION ALL
  SELECT 'Vada Pav (1 piece with chutney)', 'vada pav' UNION ALL
  SELECT 'Vada Pav (1 piece with chutney)', 'wada pav' UNION ALL
  SELECT 'Bhel Puri (Street Snack)', 'bhel' UNION ALL
  SELECT 'Bhel Puri (Street Snack)', 'bhel puri' UNION ALL
  SELECT 'Bhel Puri (Street Snack)', 'bhelpuri' UNION ALL
  SELECT 'Pav / Indian Dinner Roll', 'pav' UNION ALL
  SELECT 'Pav / Indian Dinner Roll', 'ladi pav' UNION ALL
  SELECT 'Tea (with Milk & Sugar)', 'chai' UNION ALL
  SELECT 'Tea (with Milk & Sugar)', 'tea' UNION ALL
  SELECT 'Tea (with Milk & Sugar)', 'masala chai' UNION ALL
  SELECT 'Coffee with Milk & Sugar', 'coffee' UNION ALL
  SELECT 'Black Coffee (No Sugar)', 'black coffee'
) a ON f.name = a.food_name AND f.is_custom = 0;
