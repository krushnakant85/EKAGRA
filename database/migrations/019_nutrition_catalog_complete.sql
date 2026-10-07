-- =============================================================
-- Migration 019: Complete Nutrition Food Catalog
-- Purpose: Add foods that are genuinely missing after migration 018
-- Safe: Uses INSERT IGNORE / SELECT WHERE NOT EXISTS pattern
-- Idempotent: Running multiple times will not create duplicates
-- =============================================================

INSERT INTO foods (name, brand, serving_unit, serving_quantity, calories_per_serving,
                   protein_g_per_serving, carbs_g_per_serving, fat_g_per_serving,
                   fiber_g_per_serving, is_custom, created_by_user_id)
SELECT name, brand, serving_unit, serving_quantity, calories_per_serving,
       protein_g_per_serving, carbs_g_per_serving, fat_g_per_serving,
       fiber_g_per_serving, 0, NULL
FROM (SELECT
  -- ============================================================
  -- CATEGORY B: OATS / CEREALS — MISSING ITEMS
  -- ============================================================
  'Instant Oats (Raw)'           AS name, 'Generic' AS brand, 'g'     AS serving_unit, 100.00 AS serving_quantity, 375.00 AS calories_per_serving, 12.00 AS protein_g_per_serving, 68.00 AS carbs_g_per_serving, 6.00 AS fat_g_per_serving, 8.00 AS fiber_g_per_serving UNION ALL SELECT
  'Brown Basmati Rice (Raw)',      'Generic', 'g',   100.00, 356.00, 8.00, 75.00, 2.80, 3.00 UNION ALL SELECT
  'Parboiled Rice (Raw)',          'Generic', 'g',   100.00, 351.00, 7.50, 77.00, 1.10, 1.40 UNION ALL SELECT
  'Red Rice (Raw)',                'Generic', 'g',   100.00, 350.00, 7.00, 73.00, 2.50, 2.00 UNION ALL
  -- ============================================================
  -- CATEGORY B: MILLETS — MISSING ITEMS
  -- ============================================================
  SELECT 'Foxtail Millet (Raw)',   'Generic', 'g',   100.00, 331.00, 12.30, 60.90, 4.30, 6.70 UNION ALL SELECT
  'Little Millet (Raw)',           'Generic', 'g',   100.00, 341.00, 9.70,  65.50, 4.70, 5.60 UNION ALL SELECT
  'Kodo Millet (Raw)',             'Generic', 'g',   100.00, 353.00, 8.90,  66.60, 3.60, 9.00 UNION ALL SELECT
  'Barnyard Millet (Raw)',         'Generic', 'g',   100.00, 342.00, 11.20, 65.50, 2.90, 9.80 UNION ALL SELECT
  'Barley (Raw)',                  'Generic', 'g',   100.00, 354.00, 12.50, 73.50, 2.30, 17.30 UNION ALL
  -- ============================================================
  -- CATEGORY C: PULSES — MISSING ITEMS
  -- ============================================================
  SELECT 'Dried Peas / Matar (Raw)', 'Generic', 'g', 100.00, 341.00, 22.00, 60.40, 1.20, 15.50 UNION ALL SELECT
  'Moong Sprouts (Raw)',            'Generic', 'g',   100.00, 30.00,  3.04,  5.94, 0.18, 1.80 UNION ALL
  -- ============================================================
  -- CATEGORY I: OILS — MISSING
  -- ============================================================
  SELECT 'Coconut Oil',             'Generic', 'g',   10.00,  88.62, 0.00,  0.00,  9.99, 0.00
) AS new_foods
WHERE NOT EXISTS (
  SELECT 1 FROM foods existing
  WHERE existing.name = new_foods.name
    AND existing.is_custom = 0
);
