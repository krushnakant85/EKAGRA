-- =============================================================================
-- Migration: 008_tasks_habits.sql
-- Description: Expand task schema with description and updated_at, set status
--              to ('pending', 'completed', 'cancelled'), priority to ('low', 'medium', 'high'),
--              and add updated_at to habits.
-- Module: Tasks & Habits (Module 5)
-- =============================================================================

USE student_life_os;

-- 1. Update tasks table
ALTER TABLE tasks
  MODIFY COLUMN status ENUM('pending', 'completed', 'cancelled') NOT NULL DEFAULT 'pending',
  MODIFY COLUMN priority ENUM('low', 'medium', 'high') NOT NULL DEFAULT 'medium',
  ADD COLUMN updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP;

-- 2. Update habits table
ALTER TABLE habits
  ADD COLUMN updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP;
