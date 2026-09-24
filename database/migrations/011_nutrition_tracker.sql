-- =============================================================================
-- Migration: 011_nutrition_tracker.sql
-- Description: Update meals table schema for Module 8: Nutrition Tracker
--              - Add updated_at timestamp with automatic update
-- =============================================================================

USE student_life_os;

ALTER TABLE meals
  ADD COLUMN updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP;
