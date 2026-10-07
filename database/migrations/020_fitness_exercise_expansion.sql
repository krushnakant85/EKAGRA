-- ==============================================================
-- Migration 020: Fitness Exercise Library Expansion
-- Purpose: Substantially expand the exercise catalog with 150+
-- exercises correctly mapped to existing muscle groups.
-- Safe: Uses INSERT IGNORE / SELECT WHERE NOT EXISTS.
-- ==============================================================

INSERT INTO exercises (name, primary_muscle_group_id, secondary_muscle_group_id, equipment_type, is_custom)
SELECT name, primary_muscle_group_id, secondary_muscle_group_id, equipment_type, 0
FROM (
  SELECT 'Incline Smith Machine Press' AS name, 1 AS primary_muscle_group_id, 12 AS secondary_muscle_group_id, 'machine' AS equipment_type
  UNION ALL
  SELECT 'Decline Dumbbell Press' AS name, 2 AS primary_muscle_group_id, 12 AS secondary_muscle_group_id, 'dumbbell' AS equipment_type
  UNION ALL
  SELECT 'Flat Dumbbell Fly' AS name, 3 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'dumbbell' AS equipment_type
  UNION ALL
  SELECT 'Incline Dumbbell Fly' AS name, 1 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'dumbbell' AS equipment_type
  UNION ALL
  SELECT 'Cable Chest Fly' AS name, 3 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'cable' AS equipment_type
  UNION ALL
  SELECT 'Low-to-High Cable Fly' AS name, 1 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'cable' AS equipment_type
  UNION ALL
  SELECT 'High-to-Low Cable Fly' AS name, 2 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'cable' AS equipment_type
  UNION ALL
  SELECT 'Cable Crossover' AS name, 3 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'cable' AS equipment_type
  UNION ALL
  SELECT 'Pec Deck Machine' AS name, 3 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'machine' AS equipment_type
  UNION ALL
  SELECT 'Machine Chest Press' AS name, 3 AS primary_muscle_group_id, 12 AS secondary_muscle_group_id, 'machine' AS equipment_type
  UNION ALL
  SELECT 'Smith Machine Bench Press' AS name, 3 AS primary_muscle_group_id, 12 AS secondary_muscle_group_id, 'machine' AS equipment_type
  UNION ALL
  SELECT 'Push-Ups' AS name, 3 AS primary_muscle_group_id, 12 AS secondary_muscle_group_id, 'bodyweight' AS equipment_type
  UNION ALL
  SELECT 'Wide Push-Ups' AS name, 3 AS primary_muscle_group_id, 12 AS secondary_muscle_group_id, 'bodyweight' AS equipment_type
  UNION ALL
  SELECT 'Close-Grip Push-Ups' AS name, 12 AS primary_muscle_group_id, 3 AS secondary_muscle_group_id, 'bodyweight' AS equipment_type
  UNION ALL
  SELECT 'Decline Push-Ups' AS name, 1 AS primary_muscle_group_id, 12 AS secondary_muscle_group_id, 'bodyweight' AS equipment_type
  UNION ALL
  SELECT 'Incline Push-Ups' AS name, 2 AS primary_muscle_group_id, 12 AS secondary_muscle_group_id, 'bodyweight' AS equipment_type
  UNION ALL
  SELECT 'Chest Dips' AS name, 2 AS primary_muscle_group_id, 12 AS secondary_muscle_group_id, 'bodyweight' AS equipment_type
  UNION ALL
  SELECT 'Assisted Chest Dips' AS name, 2 AS primary_muscle_group_id, 12 AS secondary_muscle_group_id, 'machine' AS equipment_type
  UNION ALL
  SELECT 'Dumbbell Squeeze Press' AS name, 3 AS primary_muscle_group_id, 12 AS secondary_muscle_group_id, 'dumbbell' AS equipment_type
  UNION ALL
  SELECT 'Landmine Press' AS name, 1 AS primary_muscle_group_id, 8 AS secondary_muscle_group_id, 'barbell' AS equipment_type
  UNION ALL
  SELECT 'Pull-Up' AS name, 4 AS primary_muscle_group_id, 11 AS secondary_muscle_group_id, 'bodyweight' AS equipment_type
  UNION ALL
  SELECT 'Chin-Up' AS name, 4 AS primary_muscle_group_id, 11 AS secondary_muscle_group_id, 'bodyweight' AS equipment_type
  UNION ALL
  SELECT 'Neutral-Grip Pull-Up' AS name, 4 AS primary_muscle_group_id, 11 AS secondary_muscle_group_id, 'bodyweight' AS equipment_type
  UNION ALL
  SELECT 'Assisted Pull-Up' AS name, 4 AS primary_muscle_group_id, 11 AS secondary_muscle_group_id, 'machine' AS equipment_type
  UNION ALL
  SELECT 'Lat Pulldown' AS name, 4 AS primary_muscle_group_id, 11 AS secondary_muscle_group_id, 'machine' AS equipment_type
  UNION ALL
  SELECT 'Wide-Grip Lat Pulldown' AS name, 4 AS primary_muscle_group_id, 11 AS secondary_muscle_group_id, 'machine' AS equipment_type
  UNION ALL
  SELECT 'Close-Grip Lat Pulldown' AS name, 4 AS primary_muscle_group_id, 11 AS secondary_muscle_group_id, 'machine' AS equipment_type
  UNION ALL
  SELECT 'Neutral-Grip Lat Pulldown' AS name, 4 AS primary_muscle_group_id, 11 AS secondary_muscle_group_id, 'machine' AS equipment_type
  UNION ALL
  SELECT 'Single-Arm Lat Pulldown' AS name, 4 AS primary_muscle_group_id, 11 AS secondary_muscle_group_id, 'machine' AS equipment_type
  UNION ALL
  SELECT 'Straight-Arm Pulldown' AS name, 4 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'cable' AS equipment_type
  UNION ALL
  SELECT 'Barbell Row' AS name, 6 AS primary_muscle_group_id, 4 AS secondary_muscle_group_id, 'barbell' AS equipment_type
  UNION ALL
  SELECT 'Pendlay Row' AS name, 6 AS primary_muscle_group_id, 4 AS secondary_muscle_group_id, 'barbell' AS equipment_type
  UNION ALL
  SELECT 'Dumbbell Row' AS name, 4 AS primary_muscle_group_id, 6 AS secondary_muscle_group_id, 'dumbbell' AS equipment_type
  UNION ALL
  SELECT 'Single-Arm Dumbbell Row' AS name, 4 AS primary_muscle_group_id, 6 AS secondary_muscle_group_id, 'dumbbell' AS equipment_type
  UNION ALL
  SELECT 'Chest-Supported Dumbbell Row' AS name, 6 AS primary_muscle_group_id, 4 AS secondary_muscle_group_id, 'dumbbell' AS equipment_type
  UNION ALL
  SELECT 'Chest-Supported Machine Row' AS name, 6 AS primary_muscle_group_id, 4 AS secondary_muscle_group_id, 'machine' AS equipment_type
  UNION ALL
  SELECT 'Seated Cable Row' AS name, 6 AS primary_muscle_group_id, 4 AS secondary_muscle_group_id, 'cable' AS equipment_type
  UNION ALL
  SELECT 'Close-Grip Cable Row' AS name, 4 AS primary_muscle_group_id, 6 AS secondary_muscle_group_id, 'cable' AS equipment_type
  UNION ALL
  SELECT 'Wide-Grip Cable Row' AS name, 6 AS primary_muscle_group_id, 10 AS secondary_muscle_group_id, 'cable' AS equipment_type
  UNION ALL
  SELECT 'T-Bar Row' AS name, 6 AS primary_muscle_group_id, 4 AS secondary_muscle_group_id, 'barbell' AS equipment_type
  UNION ALL
  SELECT 'Landmine Row' AS name, 6 AS primary_muscle_group_id, 4 AS secondary_muscle_group_id, 'barbell' AS equipment_type
  UNION ALL
  SELECT 'Machine Row' AS name, 6 AS primary_muscle_group_id, 4 AS secondary_muscle_group_id, 'machine' AS equipment_type
  UNION ALL
  SELECT 'Inverted Row' AS name, 6 AS primary_muscle_group_id, 4 AS secondary_muscle_group_id, 'bodyweight' AS equipment_type
  UNION ALL
  SELECT 'Rack Pull' AS name, 7 AS primary_muscle_group_id, 6 AS secondary_muscle_group_id, 'barbell' AS equipment_type
  UNION ALL
  SELECT 'Deadlift' AS name, 7 AS primary_muscle_group_id, 16 AS secondary_muscle_group_id, 'barbell' AS equipment_type
  UNION ALL
  SELECT 'Romanian Deadlift' AS name, 15 AS primary_muscle_group_id, 16 AS secondary_muscle_group_id, 'barbell' AS equipment_type
  UNION ALL
  SELECT 'Back Extension' AS name, 7 AS primary_muscle_group_id, 15 AS secondary_muscle_group_id, 'bodyweight' AS equipment_type
  UNION ALL
  SELECT 'Barbell Shrug' AS name, 5 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'barbell' AS equipment_type
  UNION ALL
  SELECT 'Dumbbell Shrug' AS name, 5 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'dumbbell' AS equipment_type
  UNION ALL
  SELECT 'Cable Shrug' AS name, 5 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'cable' AS equipment_type
  UNION ALL
  SELECT 'Face Pull' AS name, 10 AS primary_muscle_group_id, 5 AS secondary_muscle_group_id, 'cable' AS equipment_type
  UNION ALL
  SELECT 'Barbell Overhead Press' AS name, 8 AS primary_muscle_group_id, 12 AS secondary_muscle_group_id, 'barbell' AS equipment_type
  UNION ALL
  SELECT 'Dumbbell Shoulder Press' AS name, 8 AS primary_muscle_group_id, 12 AS secondary_muscle_group_id, 'dumbbell' AS equipment_type
  UNION ALL
  SELECT 'Arnold Press' AS name, 8 AS primary_muscle_group_id, 9 AS secondary_muscle_group_id, 'dumbbell' AS equipment_type
  UNION ALL
  SELECT 'Machine Shoulder Press' AS name, 8 AS primary_muscle_group_id, 12 AS secondary_muscle_group_id, 'machine' AS equipment_type
  UNION ALL
  SELECT 'Smith Machine Shoulder Press' AS name, 8 AS primary_muscle_group_id, 12 AS secondary_muscle_group_id, 'machine' AS equipment_type
  UNION ALL
  SELECT 'Seated Dumbbell Press' AS name, 8 AS primary_muscle_group_id, 12 AS secondary_muscle_group_id, 'dumbbell' AS equipment_type
  UNION ALL
  SELECT 'Landmine Shoulder Press' AS name, 8 AS primary_muscle_group_id, 12 AS secondary_muscle_group_id, 'barbell' AS equipment_type
  UNION ALL
  SELECT 'Dumbbell Lateral Raise' AS name, 9 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'dumbbell' AS equipment_type
  UNION ALL
  SELECT 'Cable Lateral Raise' AS name, 9 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'cable' AS equipment_type
  UNION ALL
  SELECT 'Machine Lateral Raise' AS name, 9 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'machine' AS equipment_type
  UNION ALL
  SELECT 'Lean-Away Cable Lateral Raise' AS name, 9 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'cable' AS equipment_type
  UNION ALL
  SELECT 'Front Dumbbell Raise' AS name, 8 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'dumbbell' AS equipment_type
  UNION ALL
  SELECT 'Cable Front Raise' AS name, 8 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'cable' AS equipment_type
  UNION ALL
  SELECT 'Plate Front Raise' AS name, 8 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'other' AS equipment_type
  UNION ALL
  SELECT 'Reverse Dumbbell Fly' AS name, 10 AS primary_muscle_group_id, 6 AS secondary_muscle_group_id, 'dumbbell' AS equipment_type
  UNION ALL
  SELECT 'Reverse Pec Deck' AS name, 10 AS primary_muscle_group_id, 6 AS secondary_muscle_group_id, 'machine' AS equipment_type
  UNION ALL
  SELECT 'Cable Rear Delt Fly' AS name, 10 AS primary_muscle_group_id, 6 AS secondary_muscle_group_id, 'cable' AS equipment_type
  UNION ALL
  SELECT 'Cable Y-Raise' AS name, 9 AS primary_muscle_group_id, 5 AS secondary_muscle_group_id, 'cable' AS equipment_type
  UNION ALL
  SELECT 'Dumbbell Y-Raise' AS name, 9 AS primary_muscle_group_id, 5 AS secondary_muscle_group_id, 'dumbbell' AS equipment_type
  UNION ALL
  SELECT 'Upright Row' AS name, 9 AS primary_muscle_group_id, 5 AS secondary_muscle_group_id, 'barbell' AS equipment_type
  UNION ALL
  SELECT 'External Rotation' AS name, 10 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'cable' AS equipment_type
  UNION ALL
  SELECT 'Internal Rotation' AS name, 8 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'cable' AS equipment_type
  UNION ALL
  SELECT 'Barbell Curl' AS name, 11 AS primary_muscle_group_id, 13 AS secondary_muscle_group_id, 'barbell' AS equipment_type
  UNION ALL
  SELECT 'EZ-Bar Curl' AS name, 11 AS primary_muscle_group_id, 13 AS secondary_muscle_group_id, 'barbell' AS equipment_type
  UNION ALL
  SELECT 'Dumbbell Curl' AS name, 11 AS primary_muscle_group_id, 13 AS secondary_muscle_group_id, 'dumbbell' AS equipment_type
  UNION ALL
  SELECT 'Alternating Dumbbell Curl' AS name, 11 AS primary_muscle_group_id, 13 AS secondary_muscle_group_id, 'dumbbell' AS equipment_type
  UNION ALL
  SELECT 'Hammer Curl' AS name, 11 AS primary_muscle_group_id, 13 AS secondary_muscle_group_id, 'dumbbell' AS equipment_type
  UNION ALL
  SELECT 'Cross-Body Hammer Curl' AS name, 11 AS primary_muscle_group_id, 13 AS secondary_muscle_group_id, 'dumbbell' AS equipment_type
  UNION ALL
  SELECT 'Incline Dumbbell Curl' AS name, 11 AS primary_muscle_group_id, 13 AS secondary_muscle_group_id, 'dumbbell' AS equipment_type
  UNION ALL
  SELECT 'Preacher Curl' AS name, 11 AS primary_muscle_group_id, 13 AS secondary_muscle_group_id, 'barbell' AS equipment_type
  UNION ALL
  SELECT 'Machine Preacher Curl' AS name, 11 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'machine' AS equipment_type
  UNION ALL
  SELECT 'Cable Curl' AS name, 11 AS primary_muscle_group_id, 13 AS secondary_muscle_group_id, 'cable' AS equipment_type
  UNION ALL
  SELECT 'Bayesian Cable Curl' AS name, 11 AS primary_muscle_group_id, 13 AS secondary_muscle_group_id, 'cable' AS equipment_type
  UNION ALL
  SELECT 'Spider Curl' AS name, 11 AS primary_muscle_group_id, 13 AS secondary_muscle_group_id, 'dumbbell' AS equipment_type
  UNION ALL
  SELECT 'Concentration Curl' AS name, 11 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'dumbbell' AS equipment_type
  UNION ALL
  SELECT 'Reverse Curl' AS name, 13 AS primary_muscle_group_id, 11 AS secondary_muscle_group_id, 'barbell' AS equipment_type
  UNION ALL
  SELECT 'Drag Curl' AS name, 11 AS primary_muscle_group_id, 13 AS secondary_muscle_group_id, 'barbell' AS equipment_type
  UNION ALL
  SELECT 'Zottman Curl' AS name, 11 AS primary_muscle_group_id, 13 AS secondary_muscle_group_id, 'dumbbell' AS equipment_type
  UNION ALL
  SELECT 'Cable Hammer Curl' AS name, 11 AS primary_muscle_group_id, 13 AS secondary_muscle_group_id, 'cable' AS equipment_type
  UNION ALL
  SELECT 'Close-Grip Bench Press' AS name, 12 AS primary_muscle_group_id, 3 AS secondary_muscle_group_id, 'barbell' AS equipment_type
  UNION ALL
  SELECT 'Parallel Bar Dips' AS name, 12 AS primary_muscle_group_id, 2 AS secondary_muscle_group_id, 'bodyweight' AS equipment_type
  UNION ALL
  SELECT 'Cable Triceps Pushdown' AS name, 12 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'cable' AS equipment_type
  UNION ALL
  SELECT 'Rope Triceps Pushdown' AS name, 12 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'cable' AS equipment_type
  UNION ALL
  SELECT 'Straight-Bar Pushdown' AS name, 12 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'cable' AS equipment_type
  UNION ALL
  SELECT 'Reverse-Grip Pushdown' AS name, 12 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'cable' AS equipment_type
  UNION ALL
  SELECT 'Overhead Cable Extension' AS name, 12 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'cable' AS equipment_type
  UNION ALL
  SELECT 'Rope Overhead Extension' AS name, 12 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'cable' AS equipment_type
  UNION ALL
  SELECT 'Dumbbell Overhead Extension' AS name, 12 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'dumbbell' AS equipment_type
  UNION ALL
  SELECT 'Single-Arm Cable Extension' AS name, 12 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'cable' AS equipment_type
  UNION ALL
  SELECT 'Single-Arm Dumbbell Extension' AS name, 12 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'dumbbell' AS equipment_type
  UNION ALL
  SELECT 'Skull Crushers' AS name, 12 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'barbell' AS equipment_type
  UNION ALL
  SELECT 'EZ-Bar Skull Crushers' AS name, 12 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'barbell' AS equipment_type
  UNION ALL
  SELECT 'Dumbbell Skull Crushers' AS name, 12 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'dumbbell' AS equipment_type
  UNION ALL
  SELECT 'Bench Dips' AS name, 12 AS primary_muscle_group_id, 8 AS secondary_muscle_group_id, 'bodyweight' AS equipment_type
  UNION ALL
  SELECT 'Cable Kickback' AS name, 12 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'cable' AS equipment_type
  UNION ALL
  SELECT 'Dumbbell Kickback' AS name, 12 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'dumbbell' AS equipment_type
  UNION ALL
  SELECT 'Wrist Curl' AS name, 13 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'dumbbell' AS equipment_type
  UNION ALL
  SELECT 'Reverse Wrist Curl' AS name, 13 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'dumbbell' AS equipment_type
  UNION ALL
  SELECT 'Barbell Wrist Curl' AS name, 13 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'barbell' AS equipment_type
  UNION ALL
  SELECT 'Farmer''s Carry' AS name, 13 AS primary_muscle_group_id, 5 AS secondary_muscle_group_id, 'dumbbell' AS equipment_type
  UNION ALL
  SELECT 'Suitcase Carry' AS name, 13 AS primary_muscle_group_id, 22 AS secondary_muscle_group_id, 'dumbbell' AS equipment_type
  UNION ALL
  SELECT 'Plate Pinch Hold' AS name, 13 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'other' AS equipment_type
  UNION ALL
  SELECT 'Dead Hang' AS name, 13 AS primary_muscle_group_id, 4 AS secondary_muscle_group_id, 'bodyweight' AS equipment_type
  UNION ALL
  SELECT 'Towel Hang' AS name, 13 AS primary_muscle_group_id, 4 AS secondary_muscle_group_id, 'bodyweight' AS equipment_type
  UNION ALL
  SELECT 'Grip Holds' AS name, 13 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'other' AS equipment_type
  UNION ALL
  SELECT 'Barbell Back Squat' AS name, 14 AS primary_muscle_group_id, 16 AS secondary_muscle_group_id, 'barbell' AS equipment_type
  UNION ALL
  SELECT 'High-Bar Squat' AS name, 14 AS primary_muscle_group_id, 16 AS secondary_muscle_group_id, 'barbell' AS equipment_type
  UNION ALL
  SELECT 'Low-Bar Squat' AS name, 16 AS primary_muscle_group_id, 14 AS secondary_muscle_group_id, 'barbell' AS equipment_type
  UNION ALL
  SELECT 'Front Squat' AS name, 14 AS primary_muscle_group_id, 21 AS secondary_muscle_group_id, 'barbell' AS equipment_type
  UNION ALL
  SELECT 'Hack Squat' AS name, 14 AS primary_muscle_group_id, 16 AS secondary_muscle_group_id, 'machine' AS equipment_type
  UNION ALL
  SELECT 'Smith Machine Squat' AS name, 14 AS primary_muscle_group_id, 16 AS secondary_muscle_group_id, 'machine' AS equipment_type
  UNION ALL
  SELECT 'Goblet Squat' AS name, 14 AS primary_muscle_group_id, 16 AS secondary_muscle_group_id, 'dumbbell' AS equipment_type
  UNION ALL
  SELECT 'Leg Press' AS name, 14 AS primary_muscle_group_id, 16 AS secondary_muscle_group_id, 'machine' AS equipment_type
  UNION ALL
  SELECT 'Single-Leg Press' AS name, 14 AS primary_muscle_group_id, 16 AS secondary_muscle_group_id, 'machine' AS equipment_type
  UNION ALL
  SELECT 'Bulgarian Split Squat' AS name, 14 AS primary_muscle_group_id, 16 AS secondary_muscle_group_id, 'dumbbell' AS equipment_type
  UNION ALL
  SELECT 'Walking Lunge' AS name, 14 AS primary_muscle_group_id, 16 AS secondary_muscle_group_id, 'dumbbell' AS equipment_type
  UNION ALL
  SELECT 'Reverse Lunge' AS name, 14 AS primary_muscle_group_id, 16 AS secondary_muscle_group_id, 'dumbbell' AS equipment_type
  UNION ALL
  SELECT 'Forward Lunge' AS name, 14 AS primary_muscle_group_id, 16 AS secondary_muscle_group_id, 'dumbbell' AS equipment_type
  UNION ALL
  SELECT 'Stationary Lunge' AS name, 14 AS primary_muscle_group_id, 16 AS secondary_muscle_group_id, 'bodyweight' AS equipment_type
  UNION ALL
  SELECT 'Step-Up' AS name, 14 AS primary_muscle_group_id, 16 AS secondary_muscle_group_id, 'bodyweight' AS equipment_type
  UNION ALL
  SELECT 'Leg Extension' AS name, 14 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'machine' AS equipment_type
  UNION ALL
  SELECT 'Sissy Squat' AS name, 14 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'bodyweight' AS equipment_type
  UNION ALL
  SELECT 'Bodyweight Squat' AS name, 14 AS primary_muscle_group_id, 16 AS secondary_muscle_group_id, 'bodyweight' AS equipment_type
  UNION ALL
  SELECT 'Jump Squat' AS name, 14 AS primary_muscle_group_id, 19 AS secondary_muscle_group_id, 'bodyweight' AS equipment_type
  UNION ALL
  SELECT 'Stiff-Leg Deadlift' AS name, 15 AS primary_muscle_group_id, 16 AS secondary_muscle_group_id, 'barbell' AS equipment_type
  UNION ALL
  SELECT 'Barbell Good Morning' AS name, 15 AS primary_muscle_group_id, 7 AS secondary_muscle_group_id, 'barbell' AS equipment_type
  UNION ALL
  SELECT 'Dumbbell Romanian Deadlift' AS name, 15 AS primary_muscle_group_id, 16 AS secondary_muscle_group_id, 'dumbbell' AS equipment_type
  UNION ALL
  SELECT 'Single-Leg Romanian Deadlift' AS name, 15 AS primary_muscle_group_id, 16 AS secondary_muscle_group_id, 'dumbbell' AS equipment_type
  UNION ALL
  SELECT 'Lying Leg Curl' AS name, 15 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'machine' AS equipment_type
  UNION ALL
  SELECT 'Seated Leg Curl' AS name, 15 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'machine' AS equipment_type
  UNION ALL
  SELECT 'Standing Leg Curl' AS name, 15 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'machine' AS equipment_type
  UNION ALL
  SELECT 'Nordic Hamstring Curl' AS name, 15 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'bodyweight' AS equipment_type
  UNION ALL
  SELECT 'Glute-Ham Raise' AS name, 15 AS primary_muscle_group_id, 16 AS secondary_muscle_group_id, 'machine' AS equipment_type
  UNION ALL
  SELECT 'Slider Leg Curl' AS name, 15 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'bodyweight' AS equipment_type
  UNION ALL
  SELECT 'Stability Ball Leg Curl' AS name, 15 AS primary_muscle_group_id, 21 AS secondary_muscle_group_id, 'bodyweight' AS equipment_type
  UNION ALL
  SELECT 'Barbell Hip Thrust' AS name, 16 AS primary_muscle_group_id, 15 AS secondary_muscle_group_id, 'barbell' AS equipment_type
  UNION ALL
  SELECT 'Dumbbell Hip Thrust' AS name, 16 AS primary_muscle_group_id, 15 AS secondary_muscle_group_id, 'dumbbell' AS equipment_type
  UNION ALL
  SELECT 'Machine Hip Thrust' AS name, 16 AS primary_muscle_group_id, 15 AS secondary_muscle_group_id, 'machine' AS equipment_type
  UNION ALL
  SELECT 'Glute Bridge' AS name, 16 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'bodyweight' AS equipment_type
  UNION ALL
  SELECT 'Single-Leg Glute Bridge' AS name, 16 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'bodyweight' AS equipment_type
  UNION ALL
  SELECT 'Glute Kickback Machine' AS name, 16 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'machine' AS equipment_type
  UNION ALL
  SELECT 'Hip Abduction Machine' AS name, 18 AS primary_muscle_group_id, 16 AS secondary_muscle_group_id, 'machine' AS equipment_type
  UNION ALL
  SELECT 'Banded Hip Abduction' AS name, 18 AS primary_muscle_group_id, 16 AS secondary_muscle_group_id, 'other' AS equipment_type
  UNION ALL
  SELECT 'Sumo Squat' AS name, 16 AS primary_muscle_group_id, 14 AS secondary_muscle_group_id, 'barbell' AS equipment_type
  UNION ALL
  SELECT 'Sumo Deadlift' AS name, 16 AS primary_muscle_group_id, 14 AS secondary_muscle_group_id, 'barbell' AS equipment_type
  UNION ALL
  SELECT 'Cable Pull-Through' AS name, 16 AS primary_muscle_group_id, 15 AS secondary_muscle_group_id, 'cable' AS equipment_type
  UNION ALL
  SELECT 'Standing Calf Raise' AS name, 19 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'machine' AS equipment_type
  UNION ALL
  SELECT 'Seated Calf Raise' AS name, 19 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'machine' AS equipment_type
  UNION ALL
  SELECT 'Leg Press Calf Raise' AS name, 19 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'machine' AS equipment_type
  UNION ALL
  SELECT 'Smith Machine Calf Raise' AS name, 19 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'machine' AS equipment_type
  UNION ALL
  SELECT 'Single-Leg Calf Raise' AS name, 19 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'bodyweight' AS equipment_type
  UNION ALL
  SELECT 'Donkey Calf Raise' AS name, 19 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'machine' AS equipment_type
  UNION ALL
  SELECT 'Bodyweight Calf Raise' AS name, 19 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'bodyweight' AS equipment_type
  UNION ALL
  SELECT 'Tibialis Raise' AS name, 19 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'bodyweight' AS equipment_type
  UNION ALL
  SELECT 'Crunch' AS name, 21 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'bodyweight' AS equipment_type
  UNION ALL
  SELECT 'Cable Crunch' AS name, 21 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'cable' AS equipment_type
  UNION ALL
  SELECT 'Machine Crunch' AS name, 21 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'machine' AS equipment_type
  UNION ALL
  SELECT 'Reverse Crunch' AS name, 21 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'bodyweight' AS equipment_type
  UNION ALL
  SELECT 'Hanging Knee Raise' AS name, 21 AS primary_muscle_group_id, 20 AS secondary_muscle_group_id, 'bodyweight' AS equipment_type
  UNION ALL
  SELECT 'Hanging Leg Raise' AS name, 21 AS primary_muscle_group_id, 20 AS secondary_muscle_group_id, 'bodyweight' AS equipment_type
  UNION ALL
  SELECT 'Captain''s Chair Knee Raise' AS name, 21 AS primary_muscle_group_id, 20 AS secondary_muscle_group_id, 'bodyweight' AS equipment_type
  UNION ALL
  SELECT 'Captain''s Chair Leg Raise' AS name, 21 AS primary_muscle_group_id, 20 AS secondary_muscle_group_id, 'bodyweight' AS equipment_type
  UNION ALL
  SELECT 'Ab Wheel Rollout' AS name, 21 AS primary_muscle_group_id, 4 AS secondary_muscle_group_id, 'other' AS equipment_type
  UNION ALL
  SELECT 'Plank' AS name, 23 AS primary_muscle_group_id, 21 AS secondary_muscle_group_id, 'bodyweight' AS equipment_type
  UNION ALL
  SELECT 'Side Plank' AS name, 22 AS primary_muscle_group_id, 23 AS secondary_muscle_group_id, 'bodyweight' AS equipment_type
  UNION ALL
  SELECT 'Weighted Plank' AS name, 23 AS primary_muscle_group_id, 21 AS secondary_muscle_group_id, 'other' AS equipment_type
  UNION ALL
  SELECT 'Dead Bug' AS name, 21 AS primary_muscle_group_id, 23 AS secondary_muscle_group_id, 'bodyweight' AS equipment_type
  UNION ALL
  SELECT 'Bird Dog' AS name, 23 AS primary_muscle_group_id, 7 AS secondary_muscle_group_id, 'bodyweight' AS equipment_type
  UNION ALL
  SELECT 'Mountain Climbers' AS name, 21 AS primary_muscle_group_id, 14 AS secondary_muscle_group_id, 'bodyweight' AS equipment_type
  UNION ALL
  SELECT 'Bicycle Crunch' AS name, 21 AS primary_muscle_group_id, 22 AS secondary_muscle_group_id, 'bodyweight' AS equipment_type
  UNION ALL
  SELECT 'V-Ups' AS name, 21 AS primary_muscle_group_id, 20 AS secondary_muscle_group_id, 'bodyweight' AS equipment_type
  UNION ALL
  SELECT 'Toe Touches' AS name, 21 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'bodyweight' AS equipment_type
  UNION ALL
  SELECT 'Russian Twist' AS name, 22 AS primary_muscle_group_id, 21 AS secondary_muscle_group_id, 'bodyweight' AS equipment_type
  UNION ALL
  SELECT 'Pallof Press' AS name, 22 AS primary_muscle_group_id, 23 AS secondary_muscle_group_id, 'cable' AS equipment_type
  UNION ALL
  SELECT 'Hollow Body Hold' AS name, 21 AS primary_muscle_group_id, 23 AS secondary_muscle_group_id, 'bodyweight' AS equipment_type
  UNION ALL
  SELECT 'Leg Raise' AS name, 21 AS primary_muscle_group_id, 20 AS secondary_muscle_group_id, 'bodyweight' AS equipment_type
  UNION ALL
  SELECT 'Flutter Kicks' AS name, 21 AS primary_muscle_group_id, 20 AS secondary_muscle_group_id, 'bodyweight' AS equipment_type
  UNION ALL
  SELECT 'Cable Woodchop' AS name, 22 AS primary_muscle_group_id, 21 AS secondary_muscle_group_id, 'cable' AS equipment_type
  UNION ALL
  SELECT 'High-to-Low Woodchop' AS name, 22 AS primary_muscle_group_id, 21 AS secondary_muscle_group_id, 'cable' AS equipment_type
  UNION ALL
  SELECT 'Low-to-High Woodchop' AS name, 22 AS primary_muscle_group_id, 21 AS secondary_muscle_group_id, 'cable' AS equipment_type
  UNION ALL
  SELECT 'Side Bend' AS name, 22 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'dumbbell' AS equipment_type
  UNION ALL
  SELECT 'Hanging Oblique Knee Raise' AS name, 22 AS primary_muscle_group_id, 21 AS secondary_muscle_group_id, 'bodyweight' AS equipment_type
  UNION ALL
  SELECT 'Cross-Body Mountain Climber' AS name, 22 AS primary_muscle_group_id, 21 AS secondary_muscle_group_id, 'bodyweight' AS equipment_type
  UNION ALL
  SELECT '45-Degree Back Extension' AS name, 7 AS primary_muscle_group_id, 15 AS secondary_muscle_group_id, 'bodyweight' AS equipment_type
  UNION ALL
  SELECT 'Reverse Hyperextension' AS name, 7 AS primary_muscle_group_id, 16 AS secondary_muscle_group_id, 'machine' AS equipment_type
  UNION ALL
  SELECT 'Good Morning' AS name, 7 AS primary_muscle_group_id, 15 AS secondary_muscle_group_id, 'barbell' AS equipment_type
  UNION ALL
  SELECT 'Superman' AS name, 7 AS primary_muscle_group_id, 16 AS secondary_muscle_group_id, 'bodyweight' AS equipment_type
  UNION ALL
  SELECT 'Clean' AS name, 25 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'barbell' AS equipment_type
  UNION ALL
  SELECT 'Power Clean' AS name, 25 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'barbell' AS equipment_type
  UNION ALL
  SELECT 'Clean & Press' AS name, 25 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'barbell' AS equipment_type
  UNION ALL
  SELECT 'Push Press' AS name, 8 AS primary_muscle_group_id, 14 AS secondary_muscle_group_id, 'barbell' AS equipment_type
  UNION ALL
  SELECT 'Thruster' AS name, 25 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'barbell' AS equipment_type
  UNION ALL
  SELECT 'Kettlebell Swing' AS name, 16 AS primary_muscle_group_id, 15 AS secondary_muscle_group_id, 'other' AS equipment_type
  UNION ALL
  SELECT 'Turkish Get-Up' AS name, 25 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'other' AS equipment_type
  UNION ALL
  SELECT 'Burpee' AS name, 25 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'bodyweight' AS equipment_type
  UNION ALL
  SELECT 'Sled Push' AS name, 14 AS primary_muscle_group_id, 16 AS secondary_muscle_group_id, 'other' AS equipment_type
  UNION ALL
  SELECT 'Sled Pull' AS name, 15 AS primary_muscle_group_id, 16 AS secondary_muscle_group_id, 'other' AS equipment_type
  UNION ALL
  SELECT 'Battle Rope' AS name, 25 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'other' AS equipment_type
  UNION ALL
  SELECT 'Bear Crawl' AS name, 25 AS primary_muscle_group_id, NULL AS secondary_muscle_group_id, 'bodyweight' AS equipment_type
) AS new_exercises
WHERE NOT EXISTS (
  SELECT 1 FROM exercises existing WHERE existing.name = new_exercises.name AND existing.is_custom = 0
);
