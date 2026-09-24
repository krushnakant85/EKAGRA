-- =============================================================================
-- Migration: 010_fitness_tracker.sql
-- Description: Update workouts table schema for Module 7: Fitness Tracker
--              - Add optional distance_km for cardio/running/cycling/sports workouts
--              - Add updated_at timestamp with automatic update
-- =============================================================================

USE student_life_os;

ALTER TABLE workouts
  ADD COLUMN distance_km DECIMAL(6,2) NULL DEFAULT NULL AFTER calories_burned,
  ADD COLUMN updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP;
