-- =============================================================================
-- Migration 028: Durable Idempotency Table for Meals
-- Prevents duplicate meal creation across container restarts and multi-instance deployments.
-- Enforces uniqueness per (user_id, idempotency_key) and guards against payload tampering.
-- =============================================================================

CREATE TABLE IF NOT EXISTS meal_idempotency (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  idempotency_key VARCHAR(100) NOT NULL,
  meal_id BIGINT UNSIGNED NOT NULL,
  request_hash VARCHAR(64) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_meal_idemp_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_meal_idemp_meal FOREIGN KEY (meal_id) REFERENCES meals(id) ON DELETE CASCADE,
  UNIQUE KEY uq_meal_idemp_user_key (user_id, idempotency_key),
  INDEX idx_meal_idemp_key (idempotency_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
