/**
 * =============================================================================
 * EKAGRA - Migration Runner Engine
 * =============================================================================
 * Lightweight, deterministic, transactional migration runner for MySQL 8+.
 *
 * Responsibilities:
 * - Connect to MySQL using environment configuration.
 * - Concurrency control using MySQL advisory locks (GET_LOCK / RELEASE_LOCK).
 * - Ensure schema_migrations table exists with uniqueness constraints.
 * - Discover, validate, and deterministically sort migration files.
 * - Detect duplicate migration prefixes and reject path traversals.
 * - Clean execution with MySQL 8 compatibility (strip USE, normalize ADD COLUMN).
 * - Safe baseline capability for existing databases.
 * - Automatic base schema bootstrap for fresh databases.
 * - Safe error handling: stop immediately, never record failed migration.
 * =============================================================================
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const mysql = require('mysql2/promise');
const { db: defaultDbConfig } = require('../src/config/environment');

const ADVISORY_LOCK_NAME = 'student_life_os_migrations';
const ADVISORY_LOCK_TIMEOUT = 10; // seconds

const DEFAULT_MIGRATIONS_DIR = path.resolve(__dirname, '../../database/migrations');
const DEFAULT_SCHEMA_FILE = path.resolve(__dirname, '../../database/schema.sql');

/**
 * Creates a dedicated MySQL connection for migration operations.
 * Sets multipleStatements: true to support multi-query migration files.
 */
async function createMigrationConnection(configOverrides = {}) {
  const config = {
    host: configOverrides.host || defaultDbConfig.host,
    port: configOverrides.port || defaultDbConfig.port,
    user: configOverrides.user || defaultDbConfig.user,
    password: configOverrides.password !== undefined ? configOverrides.password : defaultDbConfig.password,
    database: configOverrides.database || defaultDbConfig.database,
    multipleStatements: true,
timezone: '+00:00',
ssl: configOverrides.ssl || defaultDbConfig.ssl
  };

  const conn = await mysql.createConnection(config);
  return conn;
}

/**
 * Acquires a MySQL advisory lock to prevent concurrent migrations.
 */
async function acquireAdvisoryLock(conn, lockName = ADVISORY_LOCK_NAME, timeout = ADVISORY_LOCK_TIMEOUT) {
  const [rows] = await conn.query('SELECT GET_LOCK(?, ?) AS lock_result', [lockName, timeout]);
  const result = rows && rows[0] ? rows[0].lock_result : null;

  if (result === 1) {
    return true;
  }

  if (result === 0) {
    throw new Error(
      `Could not acquire migration lock '${lockName}' within ${timeout}s. Another migration process is running.`
    );
  }

  throw new Error(`Failed to acquire migration lock '${lockName}'. Database lock service returned: ${result}`);
}

/**
 * Releases the MySQL advisory lock.
 */
async function releaseAdvisoryLock(conn, lockName = ADVISORY_LOCK_NAME) {
  try {
    await conn.query('SELECT RELEASE_LOCK(?) AS release_result', [lockName]);
  } catch (err) {
    // Non-fatal if connection is already closing
  }
}

/**
 * Ensures the schema_migrations tracking table exists.
 */
async function ensureTrackingTable(conn) {
  const sql = `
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
  `;
  await conn.query(sql);
}

/**
 * Computes SHA-256 checksum of file content.
 */
function calculateChecksum(content) {
  return crypto.createHash('sha256').update(content, 'utf8').digest('hex');
}

/**
 * Validates and discovers migration files in deterministic alphanumeric order.
 * Strictly verifies no path traversal, ignores non-sql files, and detects duplicate prefixes.
 */
function discoverMigrations(migrationsDir = DEFAULT_MIGRATIONS_DIR) {
  const resolvedDir = path.resolve(migrationsDir);

  if (!fs.existsSync(resolvedDir)) {
    throw new Error(`Migrations directory does not exist: ${resolvedDir}`);
  }

  // Security check: ensure path is a directory and not traversal
  const stat = fs.statSync(resolvedDir);
  if (!stat.isDirectory()) {
    throw new Error(`Migrations path is not a directory: ${resolvedDir}`);
  }

  const entries = fs.readdirSync(resolvedDir);
  const sqlFiles = [];
  const prefixMap = new Map();

  for (const entry of entries) {
    // Security: reject path traversal indicators
    if (entry.includes('..') || entry.includes('/') || entry.includes('\\')) {
      throw new Error(`Invalid migration filename containing path traversal characters: '${entry}'`);
    }

    const fullPath = path.join(resolvedDir, entry);
    const fileStat = fs.statSync(fullPath);

    if (!fileStat.isFile()) {
      continue; // Skip subdirectories
    }

    if (!entry.toLowerCase().endsWith('.sql')) {
      continue; // Skip non-sql files (e.g. .gitkeep, .DS_Store, markdown)
    }

    // Extract prefix if filename follows standard convention (e.g. "002" from "002_add_profile_fields.sql")
    const match = entry.match(/^([0-9]+)_/);
    if (match) {
      const prefix = match[1];
      if (prefixMap.has(prefix)) {
        throw new Error(
          `Duplicate migration prefix detected: '${prefix}' is used by both '${prefixMap.get(prefix)}' and '${entry}'`
        );
      }
      prefixMap.set(prefix, entry);
    }

    sqlFiles.push(entry);
  }

  // Deterministic alphanumeric sort
  sqlFiles.sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));

  return sqlFiles;
}

/**
 * Sanitizes SQL statements:
 * - Strips hardcoded USE statements so migrations apply to whatever DB_NAME is configured.
 * - Strips CREATE DATABASE IF NOT EXISTS statements.
 * - Normalizes MariaDB-style ADD COLUMN IF NOT EXISTS to standard MySQL 8 ADD COLUMN.
 */
function sanitizeMigrationSql(sql) {
  return sql
    .replace(/^\s*USE\s+[`'"]?[a-zA-Z0-9_]+[`'"]?\s*;/gim, '-- [STRIPPED USE STATEMENT]')
    .replace(/^\s*CREATE\s+DATABASE\s+IF\s+NOT\s+EXISTS\s+[`'"]?[a-zA-Z0-9_]+[`'"]?[^;]*;/gim, '-- [STRIPPED CREATE DATABASE]')
    .replace(/ADD\s+COLUMN\s+IF\s+NOT\s+EXISTS/gi, 'ADD COLUMN');
}

/**
 * Splits SQL text into individual executable statements while respecting strings.
 */
function splitSqlStatements(sql) {
  // Strip single-line comments
  const lines = sql.split(/\r?\n/);
  const strippedLines = lines.map((line) => {
    const trimmed = line.trim();
    if (trimmed.startsWith('--') || trimmed.startsWith('#')) {
      return '';
    }
    return line;
  });
  const cleaned = strippedLines.join('\n');

  const statements = [];
  let current = '';
  let inSingleQuote = false;
  let inDoubleQuote = false;
  let inBacktick = false;

  for (let i = 0; i < cleaned.length; i++) {
    const char = cleaned[i];
    const prev = i > 0 ? cleaned[i - 1] : '';

    if (char === "'" && prev !== '\\' && !inDoubleQuote && !inBacktick) {
      inSingleQuote = !inSingleQuote;
    } else if (char === '"' && prev !== '\\' && !inSingleQuote && !inBacktick) {
      inDoubleQuote = !inDoubleQuote;
    } else if (char === '`' && prev !== '\\' && !inSingleQuote && !inDoubleQuote) {
      inBacktick = !inBacktick;
    } else if (char === ';' && !inSingleQuote && !inDoubleQuote && !inBacktick) {
      const trimmed = current.trim();
      if (trimmed.length > 0) {
        statements.push(trimmed);
      }
      current = '';
      continue;
    }
    current += char;
  }

  const trimmed = current.trim();
  if (trimmed.length > 0) {
    statements.push(trimmed);
  }

  return statements;
}

/**
 * Retrieves the list of already applied migrations from schema_migrations.
 */
async function getAppliedMigrations(conn) {
  await ensureTrackingTable(conn);
  const [rows] = await conn.query(
    'SELECT migration_name, batch, checksum, execution_time_ms, applied_at FROM schema_migrations ORDER BY id ASC'
  );
  return rows;
}

/**
 * Inspects whether any application tables exist in the target database.
 */
async function getExistingTableCount(conn) {
  const [rows] = await conn.query('SHOW TABLES');
  // Filter out schema_migrations if it exists
  const appTables = rows.filter((row) => {
    const tableName = Object.values(row)[0];
    return tableName !== 'schema_migrations';
  });
  return appTables.length;
}

/**
 * Bootstraps a fresh/empty database with the base schema (schema.sql).
 */
async function bootstrapBaseSchema(conn, schemaFile = DEFAULT_SCHEMA_FILE) {
  if (!fs.existsSync(schemaFile)) {
    throw new Error(`Base schema file not found at: ${schemaFile}`);
  }

  const rawSql = fs.readFileSync(schemaFile, 'utf8');
const sanitized = sanitizeMigrationSql(rawSql).replace(
  /^[ \t]*DROP\s+TABLE\s+IF\s+EXISTS\b[^;]*;[ \t]*$/gim,
  '-- [STRIPPED DROP TABLE DURING BOOTSTRAP]'
);

  // Execute with foreign key checks temporarily disabled for schema bootstrap
  await conn.query('SET FOREIGN_KEY_CHECKS = 0');
  await conn.query(sanitized);
  await conn.query('SET FOREIGN_KEY_CHECKS = 1');
}

/**
 * Executes a single migration file and records it in schema_migrations.
 */
async function executeMigration(conn, migrationFile, migrationsDir, batch) {
  const filePath = path.join(migrationsDir, migrationFile);
  const content = fs.readFileSync(filePath, 'utf8');
  const checksum = calculateChecksum(content);
  const sanitized = sanitizeMigrationSql(content);

  const startTime = Date.now();
  const statements = splitSqlStatements(sanitized);

  for (const statement of statements) {
    try {
      await conn.query(statement);
    } catch (err) {
      // Idempotency safety: if column or index was already present in initial snapshot,
      // skip without masking syntax or structural errors.
      if (err.code === 'ER_DUP_FIELDNAME' || err.code === 'ER_DUP_KEYNAME') {
        continue;
      }
      throw new Error(`Error executing migration '${migrationFile}': ${err.message}\nSQL: ${statement}`);
    }
  }

  const executionTimeMs = Date.now() - startTime;

  // Record successful migration in tracking table
  await conn.query(
    'INSERT INTO schema_migrations (migration_name, batch, checksum, execution_time_ms, applied_at) VALUES (?, ?, ?, ?, NOW())',
    [migrationFile, batch, checksum, executionTimeMs]
  );

  return {
    migrationFile,
    batch,
    checksum,
    executionTimeMs
  };
}

/**
 * Main migration execution workflow.
 */
async function runMigrations(options = {}) {
  const migrationsDir = options.migrationsDir || DEFAULT_MIGRATIONS_DIR;
  const schemaFile = options.schemaFile || DEFAULT_SCHEMA_FILE;
  const configOverrides = options.configOverrides || {};
  const logger = options.logger || console.log;

  const conn = await createMigrationConnection(configOverrides);

  try {
    await acquireAdvisoryLock(conn);
    await ensureTrackingTable(conn);

    // Check if target database is empty
    const appTableCount = await getExistingTableCount(conn);
    if (appTableCount === 0) {
      logger('[BOOTSTRAP] Empty database detected. Initializing base schema from database/schema.sql...');
      await bootstrapBaseSchema(conn, schemaFile);
      logger('[BOOTSTRAP] Base schema initialized successfully.');
    }

    const discovered = discoverMigrations(migrationsDir);
    const applied = await getAppliedMigrations(conn);
    const appliedNames = new Set(applied.map((m) => m.migration_name));

    const pending = discovered.filter((m) => !appliedNames.has(m));

    if (pending.length === 0) {
      logger('No pending migrations to apply. Database is up to date.');
      return { appliedCount: 0, results: [] };
    }

    // Determine next batch number
    const [batchRow] = await conn.query('SELECT COALESCE(MAX(batch), 0) + 1 AS next_batch FROM schema_migrations');
    const nextBatch = batchRow[0].next_batch;

    logger(`Applying ${pending.length} pending migration(s) (Batch #${nextBatch}):`);

    const results = [];
    for (const migrationFile of pending) {
      const res = await executeMigration(conn, migrationFile, migrationsDir, nextBatch);
      logger(`  ÃƒÂ¢Ã…â€œÃ¢â‚¬Å“ Applied: ${migrationFile} (${res.executionTimeMs}ms)`);
      results.push(res);
    }

    logger(`Successfully applied ${results.length} migration(s).`);
    return { appliedCount: results.length, results };
  } finally {
    await releaseAdvisoryLock(conn);
    await conn.end();
  }
}

/**
 * Baseline command:
 * Marks all existing historical migrations as applied in schema_migrations
 * without re-executing DDL against an already-configured database.
 */
async function runBaseline(options = {}) {
  const migrationsDir = options.migrationsDir || DEFAULT_MIGRATIONS_DIR;
  const configOverrides = options.configOverrides || {};
  const logger = options.logger || console.log;

  const conn = await createMigrationConnection(configOverrides);

  try {
    await acquireAdvisoryLock(conn);
    await ensureTrackingTable(conn);

    const appTableCount = await getExistingTableCount(conn);
    if (appTableCount === 0) {
      throw new Error(
        'Refusing to baseline an empty database. Use "npm run db:migrate" to initialize a fresh database.'
      );
    }

    const discovered = discoverMigrations(migrationsDir);
    const applied = await getAppliedMigrations(conn);
    const appliedNames = new Set(applied.map((m) => m.migration_name));

    const unrecorded = discovered.filter((m) => !appliedNames.has(m));

    if (unrecorded.length === 0) {
      logger('All discovered migrations are already recorded in schema_migrations. Nothing to baseline.');
      return { baselinedCount: 0 };
    }

    const [batchRow] = await conn.query('SELECT COALESCE(MAX(batch), 0) + 1 AS next_batch FROM schema_migrations');
    const nextBatch = batchRow[0].next_batch;

    logger(`Baselining ${unrecorded.length} historical migration(s) (Batch #${nextBatch}):`);

    for (const migrationFile of unrecorded) {
      const filePath = path.join(migrationsDir, migrationFile);
      const content = fs.readFileSync(filePath, 'utf8');
      const checksum = calculateChecksum(content);

      await conn.query(
        'INSERT INTO schema_migrations (migration_name, batch, checksum, execution_time_ms, applied_at) VALUES (?, ?, ?, 0, NOW())',
        [migrationFile, nextBatch, checksum]
      );
      logger(`  ÃƒÂ¢Ã…â€œÃ¢â‚¬Å“ Baselined: ${migrationFile}`);
    }

    logger(`Successfully baselined ${unrecorded.length} migration(s). No tables or data were altered.`);
    return { baselinedCount: unrecorded.length };
  } finally {
    await releaseAdvisoryLock(conn);
    await conn.end();
  }
}

/**
 * Status command:
 * Compares files in migrations/ with records in schema_migrations.
 */
async function getMigrationStatus(options = {}) {
  const migrationsDir = options.migrationsDir || DEFAULT_MIGRATIONS_DIR;
  const configOverrides = options.configOverrides || {};

  const conn = await createMigrationConnection(configOverrides);

  try {
    await ensureTrackingTable(conn);

    const discovered = discoverMigrations(migrationsDir);
    const applied = await getAppliedMigrations(conn);
    const appliedMap = new Map(applied.map((m) => [m.migration_name, m]));

    const statusList = discovered.map((file) => {
      const rec = appliedMap.get(file);
      if (rec) {
        return {
          name: file,
          status: 'Applied',
          batch: rec.batch,
          checksum: rec.checksum ? rec.checksum.substring(0, 8) : 'N/A',
          appliedAt: rec.applied_at
        };
      }
      return {
        name: file,
        status: 'Pending',
        batch: '-',
        checksum: '-',
        appliedAt: '-'
      };
    });

    return statusList;
  } finally {
    await conn.end();
  }
}

/**
 * Pretty-prints migration status to console.
 */
function printStatusTable(statusList, logger = console.log) {
  logger('================================================================================');
  logger(' EKAGRA ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â DATABASE MIGRATION STATUS');
  logger('================================================================================');
  logger(
    'Migration Name'.padEnd(42) +
    ' | ' +
    'Status'.padEnd(9) +
    ' | ' +
    'Batch'.padEnd(6) +
    ' | ' +
    'Applied At'
  );
  logger('--------------------------------------------------------------------------------');

  let appliedCount = 0;
  let pendingCount = 0;

  for (const item of statusList) {
    if (item.status === 'Applied') appliedCount++;
    if (item.status === 'Pending') pendingCount++;

    const dateStr = item.appliedAt instanceof Date
      ? item.appliedAt.toISOString().replace('T', ' ').substring(0, 19)
      : String(item.appliedAt);

    logger(
      item.name.padEnd(42) +
      ' | ' +
      item.status.padEnd(9) +
      ' | ' +
      String(item.batch).padEnd(6) +
      ' | ' +
      dateStr
    );
  }

  logger('--------------------------------------------------------------------------------');
  logger(`Total Migrations: ${statusList.length} | Applied: ${appliedCount} | Pending: ${pendingCount}`);
  logger('================================================================================');
}

module.exports = {
  createMigrationConnection,
  acquireAdvisoryLock,
  releaseAdvisoryLock,
  ensureTrackingTable,
  calculateChecksum,
  discoverMigrations,
  sanitizeMigrationSql,
  splitSqlStatements,
  getAppliedMigrations,
  getExistingTableCount,
  bootstrapBaseSchema,
  executeMigration,
  runMigrations,
  runBaseline,
  getMigrationStatus,
  printStatusTable,
  DEFAULT_MIGRATIONS_DIR,
  DEFAULT_SCHEMA_FILE
};
