# Database Migration Guide — Student Life OS

## 1. Overview & Architecture

Student Life OS uses a lightweight, deterministic, forward-only migration system built with Node.js and MySQL 8+. 

### Core Components
- **Migrations Directory**: `database/migrations/` containing plain SQL migration files.
- **Tracking Table**: `schema_migrations` inside the target MySQL database.
- **Migration Runner**: `backend/scripts/migrate.js` (supported by `backend/scripts/migrationRunner.js`).
- **Baseline Utility**: `backend/scripts/baseline.js` (`npm run db:baseline`).
- **Status Inspector**: `backend/scripts/status.js` (`npm run db:status`).
- **Initial Bootstrap**: `database/schema.sql`.
- **Seed Catalogs**: `database/seed.sql`.

---

## 2. Migration Tracking Schema

All executed migrations are recorded in the `schema_migrations` table:

```sql
CREATE TABLE IF NOT EXISTS schema_migrations (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    migration_name VARCHAR(255) NOT NULL UNIQUE,
    batch INT UNSIGNED NOT NULL DEFAULT 1,
    checksum VARCHAR(64) NULL,
    execution_time_ms INT UNSIGNED NULL,
    applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_migration_name (migration_name),
    INDEX idx_batch (batch)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

- **`migration_name`**: The exact filename (e.g., `002_add_profile_fields.sql`). A unique constraint guarantees that no migration can be applied twice.
- **`batch`**: Grouping identifier indicating which migrations were applied together in the same execution run.
- **`checksum`**: SHA-256 hash of the migration file content at time of application for drift and tamper detection.
- **`execution_time_ms`**: Duration of execution in milliseconds.
- **`applied_at`**: Precise timestamp of execution.

---

## 3. Migration Commands

Run all commands from the `backend/` directory:

| Command | Script | Purpose |
| :--- | :--- | :--- |
| `npm run db:status` | `node scripts/status.js` | Inspect all migrations, displaying status (`Applied` vs `Pending`), batch, and timestamps. |
| `npm run db:migrate` | `node scripts/migrate.js` | Discover and execute all unapplied migrations deterministically. |
| `npm run db:baseline` | `node scripts/baseline.js` | Mark existing historical migrations as applied without executing DDL (for existing databases). |

---

## 4. Existing Database Workflow vs Fresh Database Workflow

### A. Existing Database Workflow (Baseline)
If you already have a working development or production database where historical schema changes were applied manually:

1. Configure your `.env` in `backend/.env`.
2. Run the baseline command:
   ```bash
   npm run db:baseline
   ```
3. The runner checks that application tables exist and records all discovered migrations (`002_...` through `015_...`) into `schema_migrations` with execution time `0`.
4. Verify with:
   ```bash
   npm run db:status
   ```
   All historical migrations will now show `Applied`.
5. Running `npm run db:migrate` subsequently will be idempotent and apply nothing until a new migration (e.g. `016_...`) is added.

### B. Fresh Database Workflow
If you are provisioning a new environment or spinning up a clean development database:

1. Create an empty database in MySQL:
   ```sql
   CREATE DATABASE student_life_os CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   ```
2. Configure database credentials in `backend/.env`.
3. Run the migration command:
   ```bash
   npm run db:migrate
   ```
4. The migration runner detects that the database is empty (0 application tables), automatically bootstraps the base schema from `database/schema.sql`, and then executes all unapplied migrations from `database/migrations/` in sequence.
5. Populate reference catalogs (muscle groups, exercises, foods) if desired:
   ```bash
   mysql -u root -p student_life_os < ../database/seed.sql
   ```

---

## 5. Migration Numbering & Historical Gaps

The repository currently contains 13 historical migrations:
- `002_add_profile_fields.sql`
- `003_add_subjects_updated_at.sql`
- `004_allow_null_endtime_study_sessions.sql`
- `005_add_study_session_heartbeat.sql`
- `006_add_study_session_pauses.sql`
- `007_coding_tracker.sql`
- `008_tasks_habits.sql`
- `009_goal_management.sql`
- `010_fitness_tracker.sql`
- `011_nutrition_tracker.sql`
- `013_analytics_reports.sql`
- `014_activity_timeline.sql`
- `015_ai_assistant.sql`

### Documented Gaps
- **Missing `001`**: The base schema was historically initialized directly from `database/schema.sql` prior to establishing automated migration tooling.
- **Missing `012`**: Number 012 was skipped during the transition between Module 9 (Nutrition) and Module 10 (Analytics).

> **CRITICAL RULE**: Do **NOT** rename or renumber historical migration files to fill these gaps. Re-numbering breaks compatibility with existing databases and deployment tracking.
> 
> Future migrations must start at **`016`** and increment sequentially:
> - `016_add_user_notification_settings.sql`
> - `017_create_exam_schedule.sql`

---

## 6. How to Create a New Migration

1. **Choose the Next Sequential Prefix**:
   Look at `database/migrations/` and use the next integer prefix (e.g. `016_...`).
2. **Format the File Name**:
   Use snake_case with a clear descriptive purpose:
   `database/migrations/016_add_feature_name.sql`
3. **Write Clean, Target-Agnostic SQL**:
   - Do **NOT** include `USE student_life_os;` or `CREATE DATABASE ...;`. The runner executes against whichever `DB_NAME` is configured in `.env`.
   - Prefer standard MySQL 8+ syntax.
   - Use `ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;` on new tables.
4. **Test the Migration**:
   - Check status: `npm run db:status` (your file will show as `Pending`).
   - Run migration: `npm run db:migrate` (your file will execute and show `✓ Applied`).
   - Re-run status: `npm run db:status` (verify it is `Applied`).
   - Test idempotency: run `npm run db:migrate` again and verify 0 migrations are run.

---

## 7. Rollback Limitations & Forward-Only Policy

Student Life OS enforces a **strict forward-only migration policy**.

### MySQL DDL Limitation
In MySQL (InnoDB engine), Data Definition Language (DDL) statements (`CREATE TABLE`, `ALTER TABLE`, `DROP TABLE`, `CREATE INDEX`, `RENAME TABLE`, etc.) trigger an **implicit commit** immediately before and after execution.
- DDL operations in MySQL **cannot be rolled back** using standard SQL transactions (`ROLLBACK`).
- Automatically generated "down" migrations are fragile and can lead to unintended data loss.

### Corrective Action Strategy
If a migration introduces a bug or requires schema adjustments:
1. Do not edit or delete historical migration files that have already run on other machines.
2. Create a new forward migration that corrects the issue:
   - Example: `017_correct_column_type.sql`
3. Always create database backups (`mysqldump`) before applying schema migrations in production.

---

## 8. Concurrency Protection

To prevent race conditions where two simultaneous deployments attempt to run migrations at the same time:
- The runner uses MySQL advisory locks: `GET_LOCK('student_life_os_migrations', 10)`.
- If another migration worker holds the lock, incoming processes wait up to 10 seconds before aborting safely with an informative error.
- Locks are automatically released upon completion or connection termination.

---

## 9. Relationship Between Schema Files

- **`database/schema.sql`**: Bootstrap baseline artifact. Used by fresh database provisioning to establish core tables prior to running incremental migrations.
- **`database/migrations/*.sql`**: Authoritative source of incremental schema evolution.
- **`database/seed.sql`**: Reference catalogs and lookup data (muscle groups, exercises, and food database). Independent of user tracking tables.
