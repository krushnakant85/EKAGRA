-- =============================================================================
-- Migration: 009_goal_management.sql
-- Description: Update goals table schema for Module 6: Goal Management
--              - Rename target_date to end_date
--              - Add initial_value for directional goals (e.g. weight gain/loss)
--              - Expand status enum to support active, completed, cancelled, expired, paused, abandoned
--              - Add updated_at timestamp
-- =============================================================================

USE student_life_os;

ALTER TABLE goals
  CHANGE COLUMN target_date end_date DATE NOT NULL,
  ADD COLUMN initial_value DECIMAL(10,2) NULL DEFAULT 0.00 AFTER target_value,
  MODIFY COLUMN status ENUM('active', 'completed', 'cancelled', 'expired', 'paused', 'abandoned') NOT NULL DEFAULT 'active',
  ADD COLUMN updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP;
