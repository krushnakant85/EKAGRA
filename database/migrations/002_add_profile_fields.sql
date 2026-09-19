-- =============================================================================
-- Migration 002: Add Personal Profile Fields to Users Table
-- Database: student_life_os
-- Safe ALTER TABLE adding: age, gender, height_cm, target_weight_kg, activity_level
-- Note: current_weight_kg is NOT stored in users - it is tracked historically in daily_metrics.weight_kg
-- =============================================================================

USE student_life_os;

ALTER TABLE users
ADD COLUMN age INT NULL AFTER current_semester,
ADD COLUMN gender VARCHAR(30) NULL AFTER age,
ADD COLUMN height_cm DECIMAL(5,2) NULL AFTER gender,
ADD COLUMN target_weight_kg DECIMAL(5,2) NULL AFTER height_cm,
ADD COLUMN activity_level ENUM(
    'sedentary',
    'light',
    'moderate',
    'very_active',
    'extremely_active'
) NULL AFTER target_weight_kg;
