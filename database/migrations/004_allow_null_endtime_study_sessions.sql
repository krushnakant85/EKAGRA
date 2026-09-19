-- =============================================================================
-- Migration 004: Allow NULL end_time and duration_minutes for active study sessions
-- Database: student_life_os
-- =============================================================================

USE student_life_os;

ALTER TABLE study_sessions
MODIFY COLUMN end_time DATETIME NULL,
MODIFY COLUMN duration_minutes INT UNSIGNED NULL;
