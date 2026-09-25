-- =============================================================================
-- Migration: 013_analytics_reports.sql
-- Description: Add weight_kg field to daily_analytics_snapshots for cached analytics
-- Database: student_life_os
-- =============================================================================

USE student_life_os;

ALTER TABLE daily_analytics_snapshots
  ADD COLUMN weight_kg DECIMAL(5,2) NULL AFTER workout_minutes_total;
