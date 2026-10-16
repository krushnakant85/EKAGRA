# Module 23: Data Backup, Import & Restore

**EKAGRA**
*Track your life. Build your goals. Measure your growth.*

---

## 1. Overview & Architecture

Module 23 provides a complete, production-grade, secure, and transactional personal data backup, preview, validation, and restoration engine for EKAGRA.

### Product Philosophy Alignment
`TRACK Ã¢â€ â€™ PLAN Ã¢â€ â€™ EXECUTE Ã¢â€ â€™ MEASURE Ã¢â€ â€™ ANALYZE Ã¢â€ â€™ IMPROVE Ã¢â€ â€™ ACHIEVE Ã¢â€ â€™ SAFEGUARD`

User data is portable, transparent, verified with SHA-256 integrity checksums, and resilient against data loss.

---

## 2. Supported Domains & Entities

The backup system covers all 15 personal tracking domains in EKAGRA:

| Domain | Entity Table | Primary Business Keys | Foreign Key Dependencies |
| :--- | :--- | :--- | :--- |
| **Academic** | `subjects` | `name` | None |
| **Academic** | `study_sessions` | `subject_id`, `start_time` | Relinked to `subjects.id` |
| **Coding** | `coding_logs` | `date`, `topic` / `duration_minutes` | Independent |
| **Habits** | `habits` | `name` | None |
| **Habits** | `habit_logs` | `habit_id`, `completed_date` | Relinked to `habits.id` |
| **Tasks** | `tasks` | `title`, `due_date` | Independent (status/priority normalized) |
| **Goals** | `goals` | `title` | None |
| **Goals** | `goal_milestones` | `goal_id`, `title` | Relinked to `goals.id` |
| **Fitness** | `workouts` | `date`, `title` | None |
| **Fitness** | `workout_exercises` | `workout_id`, `exercise_name` | Relinked to `workouts.id` |
| **Nutrition** | `meals` | `date`, `meal_type` | None |
| **Nutrition** | `meal_items` | `meal_id`, `food_name` | Relinked to `meals.id` |
| **Health** | `daily_metrics` | `date` | Independent |
| **Reminders** | `reminders` | `title`, `scheduled_at` | Independent |
| **Preferences** | `user_settings` | `user_id` | User-scoped key-value configuration |

---

## 3. Storage & Database Schema

Persistent backup metadata and snapshots are stored in the `user_backups` table (`database/migrations/023_user_backups.sql`):

```sql
CREATE TABLE IF NOT EXISTS user_backups (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  backup_code VARCHAR(64) NOT NULL UNIQUE,
  filename VARCHAR(255) NOT NULL,
  backup_version VARCHAR(16) NOT NULL DEFAULT '1.0',
  schema_version VARCHAR(32) NOT NULL DEFAULT '2026.10',
  checksum VARCHAR(64) NOT NULL,
  file_size_bytes INT NOT NULL DEFAULT 0,
  record_counts JSON NOT NULL,
  supported_entities JSON NOT NULL,
  backup_data LONGTEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_user_backups_user (user_id),
  INDEX idx_user_backups_code (backup_code),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

---

## 4. REST API Endpoints

All endpoints are mounted at `/api/backup` and protected with JWT `authMiddleware` and per-IP/user rate limiting:

| Method | Endpoint | Description | Status Codes |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/backup/create` | Generates a verified snapshot of user's personal data | `201`, `401`, `500` |
| `GET` | `/api/backup/history` | Returns list of persistent backup snapshots for authenticated user | `200`, `401`, `500` |
| `GET` | `/api/backup/:code/download` | Downloads the backup payload as an attached `.json` archive | `200`, `401`, `404`, `500` |
| `DELETE` | `/api/backup/:code` | Deletes a backup snapshot owned by authenticated user | `200`, `401`, `404`, `500` |
| `POST` | `/api/backup/preview` | Dry-run validation of JSON or CSV backup payload; checks duplicates | `200`, `400`, `401`, `413`, `500` |
| `POST` | `/api/backup/restore` | Transactional restoration using `merge` or `replace` strategy | `200`, `400`, `401`, `500` |

---

## 5. Security & Transactional Guarantees

1. **User Scoping & Isolation**:
   - Every read, write, snapshot, and restore operation is filtered strictly by `user_id = ?` parameterized queries.
   - Cross-user IDOR is impossible; attempting to download or delete another user's backup code returns `404 Not Found`.
2. **Credential & Secret Protection**:
   - `password_hash`, auth tokens, session tokens, and system credentials are explicitly stripped and never included in backup payloads.
   - Imported user IDs, ownership overrides, or role claims are ignored; ownership is strictly derived from the authenticated session.
3. **Database Transaction Safety**:
   - Restores run inside MySQL InnoDB transactions (`connection.beginTransaction()`).
   - If any insert or relational integrity check fails, the entire transaction is rolled back (`connection.rollback()`). Zero partial writes.
4. **Relational Consistency**:
   - Parent and child entities are linked using an in-memory ID remapping table during restore (e.g. newly created `subjects.id` replaces parent ID in `study_sessions`).
5. **CSV Formula Injection Mitigation**:
   - Leading formula characters (`=`, `+`, `-`, `@`) in imported strings are neutralized with a leading single apostrophe (`'`).
6. **Double Submission Protection**:
   - Submissions support an `idempotencyKey` cached with a 10-minute TTL to prevent duplicate restore requests.
7. **Post-Restore Re-synchronization**:
   - On successful restore, `achievementService.reconcileUserAchievements(userId)` is triggered to recalculate streaks, totals, and unlocked achievements automatically.
