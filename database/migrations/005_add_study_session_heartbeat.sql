-- =============================================================================
-- Migration 005: Add heartbeat, target duration, and lifecycle status to study_sessions
-- Database: student_life_os
-- =============================================================================

USE student_life_os;

ALTER TABLE study_sessions
ADD COLUMN last_heartbeat_at DATETIME NULL AFTER duration_minutes,
ADD COLUMN target_duration_minutes INT UNSIGNED NULL AFTER last_heartbeat_at,
ADD COLUMN status ENUM('active', 'completed', 'interrupted', 'cancelled') NOT NULL DEFAULT 'completed' AFTER productivity_rating;

-- Mark any existing open sessions as active
UPDATE study_sessions
SET status = 'active'
WHERE end_time IS NULL;

-- Index for efficient active and stale session queries
CREATE INDEX idx_study_user_status ON study_sessions (user_id, status);
