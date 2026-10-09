-- =============================================================================
-- Migration: 023_user_backups.sql
-- Description: User Backups & Restore History (Module 23)
-- Engine: InnoDB | Character Set: utf8mb4 | Collation: utf8mb4_unicode_ci
-- =============================================================================

USE student_life_os;

CREATE TABLE IF NOT EXISTS user_backups (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT UNSIGNED NOT NULL,
    backup_code VARCHAR(64) NOT NULL UNIQUE,
    filename VARCHAR(255) NOT NULL,
    file_size_bytes INT UNSIGNED NOT NULL DEFAULT 0,
    format_version VARCHAR(20) NOT NULL DEFAULT '1.0',
    checksum VARCHAR(64) NOT NULL,
    record_counts JSON NOT NULL,
    backup_data MEDIUMTEXT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_backups_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_user_backups (user_id, created_at DESC)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
