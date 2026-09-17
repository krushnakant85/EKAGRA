-- =============================================================================
-- Student Life OS - Initial Seed Data (EXPANDED / DETAILED VERSION)
-- Shared Catalog Data: Muscle Groups, Exercises, and Foods
-- Note: Nutritional values are approximate standard reference catalog values
--       (USDA / IFCT-style averages). Real-world values vary by brand/cooking
--       method — treat as a reasonable default, not a lab-verified figure.
-- =============================================================================

USE student_life_os;

-- Disable foreign key checks during seed data initialization
SET FOREIGN_KEY_CHECKS = 0;

-- =============================================================================
-- 1. MUSCLE GROUPS (Expanded Anatomical Groupings)
-- =============================================================================
TRUNCATE TABLE muscle_groups;

INSERT INTO muscle_groups (id, name, body_region) VALUES
(1,  'Chest (Upper)',        'upper_push'),
(2,  'Chest (Lower)',        'upper_push'),
(3,  'Chest (Mid/Overall)',  'upper_push'),
(4,  'Lats (Back Width)',    'upper_pull'),
(5,  'Traps',                'upper_pull'),
(6,  'Rhomboids / Mid-Back', 'upper_pull'),
(7,  'Lower Back / Erectors','upper_pull'),
(8,  'Front Delts',          'upper_push'),
(9,  'Side Delts',           'upper_push'),
(10, 'Rear Delts',           'upper_pull'),
(11, 'Biceps',               'upper_pull'),
(12, 'Triceps',              'upper_push'),
(13, 'Forearms',             'upper_pull'),
(14, 'Quadriceps',           'legs'),
(15, 'Hamstrings',           'legs'),
(16, 'Glutes',               'legs'),
(17, 'Adductors (Inner Thigh)', 'legs'),
(18, 'Abductors (Outer Hip)',   'legs'),
(19, 'Calves',               'legs'),
(20, 'Hip Flexors',          'legs'),
(21, 'Core / Rectus Abdominis', 'core'),
(22, 'Obliques',             'core'),
(23, 'Transverse Abdominis (Deep Core)', 'core'),
(24, 'Neck',                 'upper_pull'),
(25, 'Full Body / Cardio',   'full_body');

-- =============================================================================
-- 2. EXERCISE CATALOG (Expanded: multiple equipment variants per muscle group)
-- (primary_muscle_group_id, secondary_muscle_group_id, equipment_type)
-- =============================================================================
TRUNCATE TABLE exercises;

INSERT INTO exercises (id, name, primary_muscle_group_id, secondary_muscle_group_id, equipment_type, is_custom, created_by_user_id) VALUES

-- ---------------------------------------------------------------------------
-- CHEST
-- ---------------------------------------------------------------------------
(1,  'Barbell Bench Press (Flat)',        3,  12,   'barbell',    FALSE, NULL),
(2,  'Incline Barbell Bench Press',       1,  9,    'barbell',    FALSE, NULL),
(3,  'Decline Barbell Bench Press',       2,  12,   'barbell',    FALSE, NULL),
(4,  'Incline Dumbbell Press',            1,  9,    'dumbbell',   FALSE, NULL),
(5,  'Flat Dumbbell Press',               3,  12,   'dumbbell',   FALSE, NULL),
(6,  'Decline Dumbbell Press',            2,  12,   'dumbbell',   FALSE, NULL),
(7,  'Dumbbell Fly (Flat)',               3,  NULL, 'dumbbell',   FALSE, NULL),
(8,  'Incline Dumbbell Fly',              1,  NULL, 'dumbbell',   FALSE, NULL),
(9,  'Cable Fly (Mid)',                   3,  NULL, 'cable',      FALSE, NULL),
(10, 'Cable Fly (Low-to-High)',           1,  NULL, 'cable',      FALSE, NULL),
(11, 'Cable Fly (High-to-Low)',           2,  NULL, 'cable',      FALSE, NULL),
(12, 'Machine Chest Press',               3,  12,   'machine',    FALSE, NULL),
(13, 'Pec Deck Machine',                  3,  NULL, 'machine',    FALSE, NULL),
(14, 'Push Up (Standard)',                3,  12,   'bodyweight', FALSE, NULL),
(15, 'Incline Push Up',                   2,  12,   'bodyweight', FALSE, NULL),
(16, 'Decline Push Up',                   1,  9,    'bodyweight', FALSE, NULL),
(17, 'Dips (Chest-Focused)',              2,  12,   'bodyweight', FALSE, NULL),

-- ---------------------------------------------------------------------------
-- BACK
-- ---------------------------------------------------------------------------
(18, 'Pull Up (Wide Grip)',               4,  11,   'bodyweight', FALSE, NULL),
(19, 'Chin Up (Underhand)',               4,  11,   'bodyweight', FALSE, NULL),
(20, 'Lat Pulldown (Wide Grip)',          4,  11,   'cable',      FALSE, NULL),
(21, 'Lat Pulldown (Close Grip)',         4,  11,   'cable',      FALSE, NULL),
(22, 'Straight-Arm Pulldown',             4,  NULL, 'cable',      FALSE, NULL),
(23, 'Barbell Bent-Over Row',             6,  11,   'barbell',    FALSE, NULL),
(24, 'Pendlay Row',                       6,  11,   'barbell',    FALSE, NULL),
(25, 'T-Bar Row',                         6,  11,   'barbell',    FALSE, NULL),
(26, 'Dumbbell Single-Arm Row',           6,  11,   'dumbbell',   FALSE, NULL),
(27, 'Chest-Supported Dumbbell Row',      6,  11,   'dumbbell',   FALSE, NULL),
(28, 'Seated Cable Row',                  6,  11,   'cable',      FALSE, NULL),
(29, 'Machine Row',                       6,  11,   'machine',    FALSE, NULL),
(30, 'Deadlift (Conventional)',           7,  16,   'barbell',    FALSE, NULL),
(31, 'Rack Pull',                         7,  4,    'barbell',    FALSE, NULL),
(32, 'Barbell Shrug',                     5,  NULL, 'barbell',    FALSE, NULL),
(33, 'Dumbbell Shrug',                    5,  NULL, 'dumbbell',   FALSE, NULL),
(34, 'Face Pull',                         10, 5,    'cable',      FALSE, NULL),
(35, 'Hyperextension (Back Extension)',   7,  16,   'bodyweight', FALSE, NULL),

-- ---------------------------------------------------------------------------
-- SHOULDERS
-- ---------------------------------------------------------------------------
(36, 'Barbell Overhead Press',            8,  12,   'barbell',    FALSE, NULL),
(37, 'Seated Dumbbell Shoulder Press',    8,  12,   'dumbbell',   FALSE, NULL),
(38, 'Arnold Press',                      8,  9,    'dumbbell',   FALSE, NULL),
(39, 'Machine Shoulder Press',            8,  12,   'machine',    FALSE, NULL),
(40, 'Dumbbell Lateral Raise',            9,  NULL, 'dumbbell',   FALSE, NULL),
(41, 'Cable Lateral Raise',               9,  NULL, 'cable',      FALSE, NULL),
(42, 'Machine Lateral Raise',             9,  NULL, 'machine',    FALSE, NULL),
(43, 'Front Raise',                       8,  NULL, 'dumbbell',   FALSE, NULL),
(44, 'Reverse Pec Deck (Rear Delt Fly)',  10, NULL, 'machine',    FALSE, NULL),
(45, 'Bent-Over Dumbbell Rear Delt Fly',  10, 6,    'dumbbell',   FALSE, NULL),
(46, 'Upright Row',                       9,  5,    'barbell',    FALSE, NULL),

-- ---------------------------------------------------------------------------
-- ARMS (Biceps, Triceps, Forearms)
-- ---------------------------------------------------------------------------
(47, 'Barbell Curl',                      11, NULL, 'barbell',    FALSE, NULL),
(48, 'EZ-Bar Curl',                       11, NULL, 'barbell',    FALSE, NULL),
(49, 'Dumbbell Bicep Curl',               11, NULL, 'dumbbell',   FALSE, NULL),
(50, 'Hammer Curl',                       11, 13,   'dumbbell',   FALSE, NULL),
(51, 'Incline Dumbbell Curl',             11, NULL, 'dumbbell',   FALSE, NULL),
(52, 'Preacher Curl',                     11, NULL, 'barbell',    FALSE, NULL),
(53, 'Cable Bicep Curl',                  11, NULL, 'cable',      FALSE, NULL),
(54, 'Concentration Curl',                11, NULL, 'dumbbell',   FALSE, NULL),
(55, 'Close-Grip Bench Press',            12, 3,    'barbell',    FALSE, NULL),
(56, 'Tricep Cable Pushdown (Rope)',      12, NULL, 'cable',      FALSE, NULL),
(57, 'Tricep Cable Pushdown (Bar)',       12, NULL, 'cable',      FALSE, NULL),
(58, 'Overhead Tricep Extension',         12, NULL, 'dumbbell',   FALSE, NULL),
(59, 'Skull Crusher (Lying Extension)',   12, NULL, 'barbell',    FALSE, NULL),
(60, 'Tricep Dips (Bench)',               12, 8,    'bodyweight', FALSE, NULL),
(61, 'Wrist Curl (Forearm)',              13, NULL, 'dumbbell',   FALSE, NULL),
(62, 'Reverse Wrist Curl',                13, NULL, 'dumbbell',   FALSE, NULL),
(63, 'Farmer''s Carry',                   13, 25,   'dumbbell',   FALSE, NULL),

-- ---------------------------------------------------------------------------
-- LEGS
-- ---------------------------------------------------------------------------
(64, 'Barbell Back Squat',                14, 16,   'barbell',    FALSE, NULL),
(65, 'Barbell Front Squat',               14, 21,   'barbell',    FALSE, NULL),
(66, 'Goblet Squat',                      14, 16,   'dumbbell',   FALSE, NULL),
(67, 'Leg Press',                         14, 16,   'machine',    FALSE, NULL),
(68, 'Hack Squat',                        14, 16,   'machine',    FALSE, NULL),
(69, 'Walking Lunge',                     14, 16,   'dumbbell',   FALSE, NULL),
(70, 'Bulgarian Split Squat',             14, 16,   'dumbbell',   FALSE, NULL),
(71, 'Leg Extension',                     14, NULL, 'machine',    FALSE, NULL),
(72, 'Romanian Deadlift (RDL)',           15, 16,   'barbell',    FALSE, NULL),
(73, 'Dumbbell RDL',                      15, 16,   'dumbbell',   FALSE, NULL),
(74, 'Seated Leg Curl',                   15, NULL, 'machine',    FALSE, NULL),
(75, 'Lying Leg Curl',                    15, NULL, 'machine',    FALSE, NULL),
(76, 'Glute Bridge',                      16, 15,   'bodyweight', FALSE, NULL),
(77, 'Hip Thrust (Barbell)',              16, 15,   'barbell',    FALSE, NULL),
(78, 'Cable Kickback',                    16, NULL, 'cable',      FALSE, NULL),
(79, 'Sumo Deadlift',                     16, 17,   'barbell',    FALSE, NULL),
(80, 'Cable Hip Adduction',               17, NULL, 'cable',      FALSE, NULL),
(81, 'Cable Hip Abduction',               18, NULL, 'cable',      FALSE, NULL),
(82, 'Standing Calf Raise',               19, NULL, 'machine',    FALSE, NULL),
(83, 'Seated Calf Raise',                 19, NULL, 'machine',    FALSE, NULL),
(84, 'Donkey Calf Raise',                 19, NULL, 'bodyweight', FALSE, NULL),
(85, 'Hanging Leg Raise (Hip Flexor)',    20, 21,   'bodyweight', FALSE, NULL),

-- ---------------------------------------------------------------------------
-- CORE
-- ---------------------------------------------------------------------------
(86, 'Plank (Standard)',                  23, 21,   'bodyweight', FALSE, NULL),
(87, 'Side Plank',                        22, 23,   'bodyweight', FALSE, NULL),
(88, 'Crunch',                            21, NULL, 'bodyweight', FALSE, NULL),
(89, 'Cable Crunch',                      21, NULL, 'cable',      FALSE, NULL),
(90, 'Hanging Leg Raise (Core)',          21, 20,   'bodyweight', FALSE, NULL),
(91, 'Russian Twist',                     22, NULL, 'bodyweight', FALSE, NULL),
(92, 'Bicycle Crunch',                    21, 22,   'bodyweight', FALSE, NULL),
(93, 'Ab Wheel Rollout',                  23, 21,   'bodyweight', FALSE, NULL),
(94, 'Dead Bug',                          23, NULL, 'bodyweight', FALSE, NULL),
(95, 'Woodchopper (Cable)',               22, NULL, 'cable',      FALSE, NULL),
(96, 'Mountain Climbers',                 21, 25,   'bodyweight', FALSE, NULL),

-- ---------------------------------------------------------------------------
-- FULL BODY / CARDIO / CONDITIONING
-- ---------------------------------------------------------------------------
(97,  'Burpee',                           25, NULL, 'bodyweight', FALSE, NULL),
(98,  'Kettlebell Swing',                 16, 25,   'kettlebell', FALSE, NULL),
(99,  'Clean and Press',                  25, NULL, 'barbell',    FALSE, NULL),
(100, 'Battle Ropes',                     25, NULL, 'other',      FALSE, NULL),
(101, 'Jump Rope',                        19, 25,   'other',      FALSE, NULL),
(102, 'Rowing Machine (Cardio)',          25, NULL, 'machine',    FALSE, NULL),
(103, 'Treadmill Running',                25, NULL, 'machine',    FALSE, NULL),
(104, 'Stationary Cycling',               14, 25,   'machine',    FALSE, NULL),
(105, 'Stair Climber',                    16, 25,   'machine',    FALSE, NULL);

-- =============================================================================
-- 3. FOOD CATALOG (Expanded: staples, proteins, vegetables, fruits, snacks,
--    beverages, and common hostel/mess/canteen items for Indian students)
-- Units: 'g' (grams), 'ml' (milliliters), or 'piece'
-- =============================================================================
TRUNCATE TABLE foods;

INSERT INTO foods (id, name, brand, serving_unit, serving_quantity, calories_per_serving, protein_g_per_serving, carbs_g_per_serving, fat_g_per_serving, fiber_g_per_serving, is_custom, created_by_user_id) VALUES

-- ---------------------------------------------------------------------------
-- GRAINS / STAPLES
-- ---------------------------------------------------------------------------
(1,  'White Rice (Cooked)',              'Generic', 'g',     100.00, 130.00, 2.70,  28.20, 0.30,  0.40,  FALSE, NULL),
(2,  'Brown Rice (Cooked)',              'Generic', 'g',     100.00, 123.00, 2.70,  25.60, 1.00,  1.80,  FALSE, NULL),
(3,  'Roti / Chapati (Whole Wheat)',     'Generic', 'piece', 1.00,   104.00, 3.10,  20.20, 1.20,  2.70,  FALSE, NULL),
(4,  'Paratha (Plain, with oil)',        'Generic', 'piece', 1.00,   210.00, 4.50,  27.00, 9.00,  2.50,  FALSE, NULL),
(5,  'Naan',                             'Generic', 'piece', 1.00,   262.00, 8.90,  45.00, 5.10,  1.90,  FALSE, NULL),
(6,  'Rolled Oats (Raw)',                'Generic', 'g',     100.00, 389.00, 16.90, 66.30, 6.90,  10.60, FALSE, NULL),
(7,  'Poha (Flattened Rice, Cooked)',    'Generic', 'g',     100.00, 130.00, 2.60,  27.00, 1.50,  1.20,  FALSE, NULL),
(8,  'Upma (Semolina, Cooked)',          'Generic', 'g',     100.00, 150.00, 3.50,  25.00, 4.50,  1.50,  FALSE, NULL),
(9,  'Idli (Steamed Rice Cake)',         'Generic', 'piece', 1.00,   39.00,  1.30,  8.00,  0.20,  0.50,  FALSE, NULL),
(10, 'Dosa (Plain)',                     'Generic', 'piece', 1.00,   133.00, 3.00,  20.00, 4.00,  1.00,  FALSE, NULL),
(11, 'White Bread (Slice)',              'Generic', 'piece', 1.00,   79.00,  2.70,  14.70, 1.00,  0.80,  FALSE, NULL),
(12, 'Brown Bread (Slice)',              'Generic', 'piece', 1.00,   69.00,  3.60,  12.00, 1.10,  1.90,  FALSE, NULL),
(13, 'Cooked Pasta (Plain)',             'Generic', 'g',     100.00, 158.00, 5.80,  31.00, 0.90,  1.80,  FALSE, NULL),
(14, 'Instant Noodles (Cooked, w/ Tastemaker)', 'Maggi', 'g', 100.00, 138.00, 2.90,  16.90, 6.30,  0.80,  FALSE, NULL),
(15, 'Muesli',                           'Generic', 'g',     100.00, 362.00, 8.20,  72.00, 5.90,  8.00,  FALSE, NULL),
(16, 'Cornflakes',                       'Kellogg''s','g',   100.00, 357.00, 7.50,  84.00, 0.90,  3.30,  FALSE, NULL),

-- ---------------------------------------------------------------------------
-- PULSES / LEGUMES
-- ---------------------------------------------------------------------------
(17, 'Yellow Lentil Dal (Toor/Moong, Cooked)', 'Generic', 'g', 100.00, 116.00, 7.80,  19.50, 0.80,  3.90,  FALSE, NULL),
(18, 'Chana Dal (Cooked)',               'Generic', 'g',     100.00, 164.00, 8.90,  27.40, 2.60,  7.60,  FALSE, NULL),
(19, 'Rajma (Kidney Beans, Cooked)',     'Generic', 'g',     100.00, 127.00, 8.70,  22.80, 0.50,  6.40,  FALSE, NULL),
(20, 'Chole (Chickpeas, Cooked)',        'Generic', 'g',     100.00, 164.00, 8.90,  27.40, 2.60,  7.60,  FALSE, NULL),
(21, 'Sprouted Moong (Raw)',             'Generic', 'g',     100.00, 105.00, 7.00,  19.10, 0.40,  4.10,  FALSE, NULL),
(22, 'Soybean Chunks (Dry, Nutrela)',    'Nutrela', 'g',     100.00, 345.00, 52.00, 33.00, 0.50,  13.00, FALSE, NULL),
(23, 'Tofu (Raw, Firm)',                 'Generic', 'g',     100.00, 76.00,  8.00,  1.90,  4.80,  0.30,  FALSE, NULL),

-- ---------------------------------------------------------------------------
-- DAIRY & EGGS
-- ---------------------------------------------------------------------------
(24, 'Cow Milk (Whole)',                 'Generic', 'ml',    100.00, 61.00,  3.20,  4.80,  3.30,  0.00,  FALSE, NULL),
(25, 'Toned Milk (Low Fat)',             'Generic', 'ml',    100.00, 48.00,  3.30,  4.90,  1.50,  0.00,  FALSE, NULL),
(26, 'Curd / Yogurt (Plain Dahi)',       'Generic', 'g',     100.00, 63.00,  3.50,  4.70,  3.20,  0.00,  FALSE, NULL),
(27, 'Greek Yogurt (Plain)',             'Generic', 'g',     100.00, 59.00,  10.00, 3.60,  0.40,  0.00,  FALSE, NULL),
(28, 'Paneer (Fresh Cottage Cheese)',    'Generic', 'g',     100.00, 265.00, 18.30, 1.20,  20.80, 0.00,  FALSE, NULL),
(29, 'Cheese Slice (Processed)',         'Amul',    'piece', 1.00,   80.00,  4.00,  1.50,  6.50,  0.00,  FALSE, NULL),
(30, 'Boiled Egg (Whole, Large)',        'Generic', 'piece', 1.00,   74.00,  6.30,  0.40,  5.00,  0.00,  FALSE, NULL),
(31, 'Egg White (Boiled, per egg)',      'Generic', 'piece', 1.00,   17.00,  3.60,  0.20,  0.10,  0.00,  FALSE, NULL),
(32, 'Scrambled Egg (2 Eggs, w/ oil)',   'Generic', 'g',     120.00, 200.00, 12.60, 1.50,  15.50, 0.00,  FALSE, NULL),
(33, 'Butter Milk (Chaas)',              'Generic', 'ml',    100.00, 40.00,  2.00,  3.50,  2.00,  0.00,  FALSE, NULL),
(34, 'Ghee (Clarified Butter)',          'Generic', 'g',     10.00,  90.00,  0.00,  0.00,  10.00, 0.00,  FALSE, NULL),
(35, 'Butter',                           'Amul',    'g',     10.00,  72.00,  0.10,  0.10,  8.10,  0.00,  FALSE, NULL),

-- ---------------------------------------------------------------------------
-- MEAT / POULTRY / FISH
-- ---------------------------------------------------------------------------
(36, 'Chicken Breast (Cooked)',          'Generic', 'g',     100.00, 165.00, 31.00, 0.00,  3.60,  0.00,  FALSE, NULL),
(37, 'Chicken Thigh (Cooked, Skinless)', 'Generic', 'g',     100.00, 209.00, 26.00, 0.00,  10.90, 0.00,  FALSE, NULL),
(38, 'Chicken Curry (Home-Style)',       'Generic', 'g',     100.00, 155.00, 14.00, 4.00,  9.00,  0.50,  FALSE, NULL),
(39, 'Mutton Curry (Home-Style)',        'Generic', 'g',     100.00, 200.00, 15.00, 4.00,  14.00, 0.50,  FALSE, NULL),
(40, 'Fish Curry (Rohu/Pomfret)',        'Generic', 'g',     100.00, 140.00, 18.00, 2.00,  6.50,  0.30,  FALSE, NULL),
(41, 'Grilled Fish (Plain)',             'Generic', 'g',     100.00, 128.00, 26.00, 0.00,  2.70,  0.00,  FALSE, NULL),
(42, 'Egg Bhurji (Masala Scramble)',     'Generic', 'g',     150.00, 260.00, 15.00, 4.00,  20.00, 0.50,  FALSE, NULL),

-- ---------------------------------------------------------------------------
-- VEGETABLES
-- ---------------------------------------------------------------------------
(43, 'Potato (Boiled)',                  'Generic', 'g',     100.00, 87.00,  1.90,  20.10, 0.10,  1.80,  FALSE, NULL),
(44, 'Aloo Sabzi (Dry, w/ oil)',         'Generic', 'g',     100.00, 130.00, 2.00,  18.00, 6.00,  2.00,  FALSE, NULL),
(45, 'Mixed Vegetable Curry',            'Generic', 'g',     100.00, 90.00,  2.50,  10.00, 4.50,  2.50,  FALSE, NULL),
(46, 'Palak (Spinach, Cooked)',          'Generic', 'g',     100.00, 42.00,  3.60,  4.30,  0.80,  2.90,  FALSE, NULL),
(47, 'Paneer Butter Masala',             'Generic', 'g',     100.00, 210.00, 8.50,  8.00,  16.00, 1.00,  FALSE, NULL),
(48, 'Bhindi Fry (Okra)',                'Generic', 'g',     100.00, 95.00,  2.10,  8.50,  6.00,  3.00,  FALSE, NULL),
(49, 'Cucumber (Raw)',                   'Generic', 'g',     100.00, 15.00,  0.70,  3.60,  0.10,  0.50,  FALSE, NULL),
(50, 'Tomato (Raw)',                     'Generic', 'g',     100.00, 18.00,  0.90,  3.90,  0.20,  1.20,  FALSE, NULL),
(51, 'Onion (Raw)',                      'Generic', 'g',     100.00, 40.00,  1.10,  9.30,  0.10,  1.70,  FALSE, NULL),
(52, 'Carrot (Raw)',                     'Generic', 'g',     100.00, 41.00,  0.90,  9.60,  0.20,  2.80,  FALSE, NULL),
(53, 'Cauliflower Sabzi (Gobi)',         'Generic', 'g',     100.00, 85.00,  2.30,  9.00,  4.50,  2.50,  FALSE, NULL),
(54, 'Green Salad (Mixed, no dressing)', 'Generic', 'g',     100.00, 25.00,  1.20,  5.00,  0.20,  2.00,  FALSE, NULL),

-- ---------------------------------------------------------------------------
-- FRUITS
-- ---------------------------------------------------------------------------
(55, 'Banana (Fresh, Medium)',           'Generic', 'piece', 1.00,   105.00, 1.30,  27.00, 0.30,  3.10,  FALSE, NULL),
(56, 'Apple (Fresh, Medium)',            'Generic', 'piece', 1.00,   95.00,  0.50,  25.00, 0.30,  4.40,  FALSE, NULL),
(57, 'Orange (Fresh, Medium)',           'Generic', 'piece', 1.00,   62.00,  1.20,  15.40, 0.20,  3.10,  FALSE, NULL),
(58, 'Mango (Fresh, Medium)',            'Generic', 'piece', 1.00,   150.00, 1.40,  37.50, 0.60,  3.70,  FALSE, NULL),
(59, 'Papaya (Fresh, per 100g)',         'Generic', 'g',     100.00, 43.00,  0.50,  10.80, 0.30,  1.70,  FALSE, NULL),
(60, 'Watermelon (Fresh, per 100g)',     'Generic', 'g',     100.00, 30.00,  0.60,  7.60,  0.20,  0.40,  FALSE, NULL),
(61, 'Grapes (Fresh, per 100g)',         'Generic', 'g',     100.00, 69.00,  0.70,  18.10, 0.20,  0.90,  FALSE, NULL),
(62, 'Pomegranate (Fresh, per 100g)',    'Generic', 'g',     100.00, 83.00,  1.70,  18.70, 1.20,  4.00,  FALSE, NULL),
(63, 'Dates (Dried, per piece)',         'Generic', 'piece', 1.00,   23.00,  0.20,  6.20,  0.00,  0.60,  FALSE, NULL),
(64, 'Raisins (per 100g)',               'Generic', 'g',     100.00, 299.00, 3.10,  79.20, 0.50,  3.70,  FALSE, NULL),

-- ---------------------------------------------------------------------------
-- NUTS, SEEDS & SPREADS
-- ---------------------------------------------------------------------------
(65, 'Peanut Butter (Smooth)',           'Generic', 'g',     100.00, 588.00, 25.00, 20.00, 50.00, 6.00,  FALSE, NULL),
(66, 'Almonds (Raw)',                    'Generic', 'g',     100.00, 579.00, 21.20, 21.60, 49.90, 12.50, FALSE, NULL),
(67, 'Walnuts (Raw)',                    'Generic', 'g',     100.00, 654.00, 15.20, 13.70, 65.20, 6.70,  FALSE, NULL),
(68, 'Cashews (Raw)',                    'Generic', 'g',     100.00, 553.00, 18.20, 30.20, 43.90, 3.30,  FALSE, NULL),
(69, 'Mixed Nuts & Seeds (Trail Mix)',   'Generic', 'g',     100.00, 550.00, 17.00, 30.00, 42.00, 7.00,  FALSE, NULL),
(70, 'Chia Seeds',                       'Generic', 'g',     100.00, 486.00, 16.50, 42.10, 30.70, 34.40, FALSE, NULL),
(71, 'Flax Seeds',                       'Generic', 'g',     100.00, 534.00, 18.30, 28.90, 42.20, 27.30, FALSE, NULL),
(72, 'Honey',                            'Generic', 'g',     20.00,  61.00,  0.10,  16.60, 0.00,  0.00,  FALSE, NULL),

-- ---------------------------------------------------------------------------
-- SNACKS / FAST FOOD (Common Canteen / Mess Items)
-- ---------------------------------------------------------------------------
(73, 'Samosa (Fried)',                   'Generic', 'piece', 1.00,   262.00, 4.00,  30.00, 14.00, 2.00,  FALSE, NULL),
(74, 'Vada Pav',                         'Generic', 'piece', 1.00,   290.00, 6.00,  40.00, 12.00, 2.50,  FALSE, NULL),
(75, 'Pav Bhaji',                        'Generic', 'g',     250.00, 400.00, 8.00,  50.00, 18.00, 5.00,  FALSE, NULL),
(76, 'Masala Dosa',                      'Generic', 'piece', 1.00,   350.00, 6.00,  45.00, 15.00, 2.50,  FALSE, NULL),
(77, 'Chicken Biryani',                  'Generic', 'g',     250.00, 450.00, 22.00, 55.00, 15.00, 2.00,  FALSE, NULL),
(78, 'Veg Fried Rice',                   'Generic', 'g',     250.00, 350.00, 8.00,  55.00, 10.00, 2.50,  FALSE, NULL),
(79, 'Momos (Steamed, Veg, 6pc)',        'Generic', 'piece', 6.00,   210.00, 6.00,  35.00, 5.00,  2.00,  FALSE, NULL),
(80, 'French Fries (Regular)',           'Generic', 'g',     100.00, 312.00, 3.40,  41.00, 15.00, 3.80,  FALSE, NULL),
(81, 'Pizza Slice (Regular, Veg)',       'Domino''s','piece', 1.00,   250.00, 9.00,  30.00, 10.00, 2.00,  FALSE, NULL),
(82, 'Veg Burger',                       'Generic', 'piece', 1.00,   350.00, 8.00,  45.00, 14.00, 3.00,  FALSE, NULL),
(83, 'Chicken Sandwich (Grilled)',       'Generic', 'piece', 1.00,   320.00, 20.00, 30.00, 12.00, 2.50,  FALSE, NULL),
(84, 'Chips (Potato, Packet)',           'Lay''s',  'g',     30.00,  160.00, 2.00,  15.00, 10.00, 1.20,  FALSE, NULL),
(85, 'Biscuits (Marie, per pack)',       'Britannia','g',    50.00,  225.00, 3.50,  38.00, 6.50,  1.00,  FALSE, NULL),
(86, 'Digestive Biscuits (2pc)',         'Generic', 'piece', 2.00,   140.00, 2.00,  20.00, 6.00,  1.00,  FALSE, NULL),
(87, 'Chocolate Bar (Milk, 40g)',        'Cadbury', 'piece', 1.00,   210.00, 3.00,  23.00, 12.00, 1.00,  FALSE, NULL),
(88, 'Protein Bar (Generic)',            'Generic', 'piece', 1.00,   200.00, 20.00, 20.00, 7.00,  3.00,  FALSE, NULL),
(89, 'Bhel Puri',                        'Generic', 'g',     150.00, 220.00, 5.00,  35.00, 7.00,  3.00,  FALSE, NULL),
(90, 'Sev / Namkeen Mix',                'Haldiram''s','g', 30.00,  160.00, 4.00,  14.00, 10.00, 1.50,  FALSE, NULL),

-- ---------------------------------------------------------------------------
-- BEVERAGES & SUPPLEMENTS
-- ---------------------------------------------------------------------------
(91, 'Tea (with Milk & Sugar)',          'Generic', 'ml',    150.00, 60.00,  1.50,  9.00,  1.80,  0.00,  FALSE, NULL),
(92, 'Black Coffee (No Sugar)',          'Generic', 'ml',    150.00, 2.00,   0.30,  0.00,  0.00,  0.00,  FALSE, NULL),
(93, 'Coffee with Milk & Sugar',         'Generic', 'ml',    150.00, 70.00,  1.80,  10.00, 2.00,  0.00,  FALSE, NULL),
(94, 'Cold Coffee (with Ice Cream)',     'Generic', 'ml',    250.00, 220.00, 5.00,  30.00, 8.00,  0.00,  FALSE, NULL),
(95, 'Fresh Lime Soda (Sweet)',          'Generic', 'ml',    250.00, 95.00,  0.10,  24.00, 0.00,  0.00,  FALSE, NULL),
(96, 'Coconut Water',                    'Generic', 'ml',    250.00, 45.00,  1.70,  9.60,  0.50,  2.50,  FALSE, NULL),
(97, 'Aerated Soft Drink (Cola)',        'Coca-Cola','ml',   300.00, 126.00, 0.00,  33.00, 0.00,  0.00,  FALSE, NULL),
(98, 'Packaged Fruit Juice',             'Real',    'ml',    200.00, 96.00,  0.50,  23.00, 0.00,  0.20,  FALSE, NULL),
(99, 'Energy Drink',                     'Red Bull','ml',    250.00, 112.00, 1.00,  28.00, 0.00,  0.00,  FALSE, NULL),
(100,'Whey Protein (Concentrate, 1 scoop)','Generic','g',    30.00,  120.00, 24.00, 3.00,  1.50,  0.50,  FALSE, NULL),
(101,'Mass Gainer (1 scoop)',            'Generic', 'g',     50.00,  190.00, 8.00,  35.00, 2.00,  1.00,  FALSE, NULL),
(102,'Electrolyte / ORS Drink',          'Generic', 'ml',    250.00, 40.00,  0.00,  10.00, 0.00,  0.00,  FALSE, NULL),
(103,'Water',                            'Generic', 'ml',    250.00, 0.00,   0.00,  0.00,  0.00,  0.00,  FALSE, NULL);

-- Re-enable foreign key checks
SET FOREIGN_KEY_CHECKS = 1;

-- =============================================================================
-- Row counts for quick sanity-check after seeding:
--   muscle_groups : 25
--   exercises     : 105
--   foods         : 103
-- =============================================================================
