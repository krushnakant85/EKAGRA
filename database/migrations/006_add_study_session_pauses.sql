-- =============================================================================
-- Migration 006: Add study session pauses and update status enum
-- Database: student_life_os
-- =============================================================================

USE student_life_os;

-- 1. Modify study_sessions status enum to include 'paused' and add paused_duration_minutes
ALTER TABLE study_sessions
  MODIFY COLUMN status ENUM('active', 'paused', 'completed', 'interrupted', 'cancelled') NOT NULL DEFAULT 'completed',
  ADD COLUMN IF NOT EXISTS paused_duration_minutes INT UNSIGNED NOT NULL DEFAULT 0 AFTER duration_minutes;

-- 2. Create study_session_pauses table
CREATE TABLE IF NOT EXISTS study_session_pauses (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  study_session_id BIGINT UNSIGNED NOT NULL,
  paused_at DATETIME NOT NULL,
  resumed_at DATETIME NULL,
  pause_type ENUM('manual', 'system_interruption') NOT NULL DEFAULT 'manual',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_study_session_pauses_session
    FOREIGN KEY (study_session_id) REFERENCES study_sessions(id)
    ON DELETE CASCADE,
  INDEX idx_session_pauses_session_id (study_session_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
