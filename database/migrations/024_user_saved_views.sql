-- =============================================================================
-- Migration: 024_user_saved_views.sql
-- Description: User-scoped Saved Views for Advanced Search & Filters (Module 24)
-- Engine: InnoDB | Character Set: utf8mb4 | Collation: utf8mb4_unicode_ci
-- =============================================================================

USE student_life_os;

CREATE TABLE IF NOT EXISTS user_saved_views (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT UNSIGNED NOT NULL,
    name VARCHAR(100) NOT NULL,
    description VARCHAR(255) NULL,
    search_query VARCHAR(100) NULL,
    entity_type VARCHAR(50) NOT NULL DEFAULT 'all',
    filters JSON NOT NULL,
    sort_by VARCHAR(50) NOT NULL DEFAULT 'created_at',
    sort_order VARCHAR(10) NOT NULL DEFAULT 'desc',
    page_size INT UNSIGNED NOT NULL DEFAULT 20,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_saved_views_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    UNIQUE KEY uk_user_saved_view_name (user_id, name),
    INDEX idx_user_saved_views (user_id, updated_at DESC)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
