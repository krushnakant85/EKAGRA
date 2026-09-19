-- =============================================================================
-- Migration 003: Add updated_at and expand color_hex for subjects table
-- Database: student_life_os
-- =============================================================================

USE student_life_os;

ALTER TABLE subjects
MODIFY COLUMN color_hex VARCHAR(20) NULL,
ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP;
