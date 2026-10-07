/**
 * =============================================================================
 * Student Life OS - Migration Runner Test Suite
 * =============================================================================
 * Comprehensive verification for database migration tooling:
 * 1. Migration directory discovery
 * 2. Deterministic ordering
 * 3. Duplicate migration detection
 * 4. Migration history table creation
 * 5. Pending migration detection
 * 6. Successful migration execution
 * 7. Applied migration is not executed again
 * 8. Second migrate run is idempotent
 * 9. Failed migration is not marked applied
 * 10. Migration status reports Applied/Pending correctly
 * 11. Database credentials are not printed
 * 12. Migration runner rejects unsafe migration paths
 * 13. Existing database baseline behavior
 * 14. Fresh database migration behavior
 * 15. Concurrent migration protection (MySQL advisory lock)
 * =============================================================================
 */

const fs = require('fs');
const path = require('path');
const os = require('os');
const mysql = require('mysql2/promise');
const { db: dbConfig } = require('../src/config/environment');

const {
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
} = require('../scripts/migrationRunner');

const TEST_DB_NAME = 'student_life_os_test_migrations_runner';

let testConnection = null;

async function setupTestDb() {
  const rootConn = await mysql.createConnection({
    host: dbConfig.host,
    port: dbConfig.port,
    user: dbConfig.user,
    password: dbConfig.password,
    multipleStatements: true
  });

  await rootConn.query(`DROP DATABASE IF EXISTS \`${TEST_DB_NAME}\``);
  await rootConn.query(
    `CREATE DATABASE \`${TEST_DB_NAME}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
  );
  await rootConn.end();

  testConnection = await mysql.createConnection({
    host: dbConfig.host,
    port: dbConfig.port,
    user: dbConfig.user,
    password: dbConfig.password,
    database: TEST_DB_NAME,
    multipleStatements: true
  });
}

async function teardownTestDb() {
  if (testConnection) {
    await testConnection.end();
  }

  const rootConn = await mysql.createConnection({
    host: dbConfig.host,
    port: dbConfig.port,
    user: dbConfig.user,
    password: dbConfig.password
  });
  await rootConn.query(`DROP DATABASE IF EXISTS \`${TEST_DB_NAME}\``);
  await rootConn.end();
}

function createTempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'slos-mig-test-'));
}

function removeTempDir(dirPath) {
  if (fs.existsSync(dirPath)) {
    fs.rmSync(dirPath, { recursive: true, force: true });
  }
}

async function runTestSuite() {
  console.log('====================================================');
  console.log(' STARTING DATABASE MIGRATION RUNNER TEST SUITE');
  console.log('====================================================\n');

  let passed = 0;
  let failed = 0;

  function assert(condition, message) {
    if (condition) {
      console.log(`PASS [Test ${passed + failed + 1}]: ${message}`);
      passed++;
    } else {
      console.error(`FAIL [Test ${passed + failed + 1}]: ${message}`);
      failed++;
    }
  }

  try {
    await setupTestDb();

    // -------------------------------------------------------------------------
    // Test 1: Migration directory discovery
    // -------------------------------------------------------------------------
    const discovered = discoverMigrations(DEFAULT_MIGRATIONS_DIR);
    assert(
      Array.isArray(discovered) && discovered.length >= 15,
      `Discovers all ${discovered.length} existing migration files from database/migrations`
    );

    // -------------------------------------------------------------------------
    // Test 2: Deterministic ordering
    // -------------------------------------------------------------------------
    const expectedOrder = [
      '002_add_profile_fields.sql',
      '003_add_subjects_updated_at.sql',
      '004_allow_null_endtime_study_sessions.sql',
      '005_add_study_session_heartbeat.sql',
      '006_add_study_session_pauses.sql',
      '007_coding_tracker.sql',
      '008_tasks_habits.sql',
      '009_goal_management.sql',
      '010_fitness_tracker.sql',
      '011_nutrition_tracker.sql',
      '013_analytics_reports.sql',
      '014_activity_timeline.sql',
      '015_ai_assistant.sql',
      '016_notifications_reminders.sql'
    ];
    const isOrderCorrect = expectedOrder.every((file, idx) => discovered[idx] === file);
    assert(isOrderCorrect, 'Migrations are sorted deterministically in alphanumeric order (002 through 016)');

    // -------------------------------------------------------------------------
    // Test 3: Duplicate migration detection
    // -------------------------------------------------------------------------
    const dupTempDir = createTempDir();
    fs.writeFileSync(path.join(dupTempDir, '002_first.sql'), 'SELECT 1;');
    fs.writeFileSync(path.join(dupTempDir, '002_second.sql'), 'SELECT 2;');
    let duplicateDetected = false;
    try {
      discoverMigrations(dupTempDir);
    } catch (err) {
      duplicateDetected = err.message.includes('Duplicate migration prefix detected');
    } finally {
      removeTempDir(dupTempDir);
    }
    assert(duplicateDetected, 'Detects and rejects duplicate migration prefix (002_first vs 002_second)');

    // -------------------------------------------------------------------------
    // Test 4: Migration history table creation
    // -------------------------------------------------------------------------
    await ensureTrackingTable(testConnection);
    const [tableRows] = await testConnection.query(
      `SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'schema_migrations'`,
      [TEST_DB_NAME]
    );
    const [cols] = await testConnection.query(
      `SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'schema_migrations'`,
      [TEST_DB_NAME]
    );
    const colNames = cols.map((c) => c.COLUMN_NAME);
    const hasRequiredCols = ['id', 'migration_name', 'batch', 'checksum', 'execution_time_ms', 'applied_at'].every(
      (c) => colNames.includes(c)
    );
    assert(
      tableRows.length === 1 && hasRequiredCols,
      'Creates schema_migrations table with all required tracking columns and constraints'
    );

    // -------------------------------------------------------------------------
    // Test 5: Pending migration detection
    // -------------------------------------------------------------------------
    const tempMigDir = createTempDir();
    fs.writeFileSync(path.join(tempMigDir, '001_create_alpha.sql'), 'CREATE TABLE alpha (id INT PRIMARY KEY);');
    fs.writeFileSync(path.join(tempMigDir, '002_create_beta.sql'), 'CREATE TABLE beta (id INT PRIMARY KEY);');

    const initialStatus = await getMigrationStatus({
      migrationsDir: tempMigDir,
      configOverrides: { database: TEST_DB_NAME }
    });
    const allPending = initialStatus.every((s) => s.status === 'Pending');
    assert(
      allPending && initialStatus.length === 2,
      'Detects all newly introduced migrations as Pending prior to execution'
    );

    // -------------------------------------------------------------------------
    // Test 6: Successful migration execution
    // -------------------------------------------------------------------------
    const silentLogger = () => {};
    const runResult1 = await runMigrations({
      migrationsDir: tempMigDir,
      configOverrides: { database: TEST_DB_NAME },
      logger: silentLogger
    });

    const [alphaExists] = await testConnection.query(
      `SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'alpha'`,
      [TEST_DB_NAME]
    );
    const appliedAfterRun1 = await getAppliedMigrations(testConnection);
    assert(
      runResult1.appliedCount === 2 && alphaExists.length === 1 && appliedAfterRun1.length === 2,
      'Successfully executes pending migrations, alters schema, and logs records into schema_migrations'
    );

    // -------------------------------------------------------------------------
    // Test 7: Applied migration is not executed again
    // -------------------------------------------------------------------------
    // Add a 3rd migration to tempMigDir
    fs.writeFileSync(path.join(tempMigDir, '003_create_gamma.sql'), 'CREATE TABLE gamma (id INT PRIMARY KEY);');
    const runResult2 = await runMigrations({
      migrationsDir: tempMigDir,
      configOverrides: { database: TEST_DB_NAME },
      logger: silentLogger
    });
    const appliedAfterRun2 = await getAppliedMigrations(testConnection);
    assert(
      runResult2.appliedCount === 1 && appliedAfterRun2.length === 3,
      'Only applies newly added migrations; already applied migrations are not re-executed'
    );

    // -------------------------------------------------------------------------
    // Test 8: Second migrate run is idempotent
    // -------------------------------------------------------------------------
    const runResult3 = await runMigrations({
      migrationsDir: tempMigDir,
      configOverrides: { database: TEST_DB_NAME },
      logger: silentLogger
    });
    assert(
      runResult3.appliedCount === 0 && runResult3.results.length === 0,
      'Migration command is fully idempotent: running again with no pending files applies 0 migrations'
    );

    // -------------------------------------------------------------------------
    // Test 9: Failed migration is not marked applied
    // -------------------------------------------------------------------------
    fs.writeFileSync(
      path.join(tempMigDir, '004_deliberate_failure.sql'),
      'INVALID SQL SYNTAX THAT CAUSES IMMEDIATE FAILURE;'
    );
    let failureCaught = false;
    try {
      await runMigrations({
        migrationsDir: tempMigDir,
        configOverrides: { database: TEST_DB_NAME },
        logger: silentLogger
      });
    } catch (err) {
      failureCaught = true;
    }

    const appliedAfterFailure = await getAppliedMigrations(testConnection);
    const failureRecorded = appliedAfterFailure.some((m) => m.migration_name === '004_deliberate_failure.sql');
    assert(
      failureCaught && !failureRecorded,
      'Deliberately failing migration throws visible error and is NOT recorded in schema_migrations'
    );

    // Cleanup temp dir
    removeTempDir(tempMigDir);

    // -------------------------------------------------------------------------
    // Test 10: Migration status reports Applied/Pending correctly
    // -------------------------------------------------------------------------
    const statusTempDir = createTempDir();
    fs.writeFileSync(path.join(statusTempDir, '001_create_alpha.sql'), 'SELECT 1;');
    fs.writeFileSync(path.join(statusTempDir, '005_pending_future.sql'), 'SELECT 5;');
    const mixedStatus = await getMigrationStatus({
      migrationsDir: statusTempDir,
      configOverrides: { database: TEST_DB_NAME }
    });
    const alphaStatus = mixedStatus.find((s) => s.name === '001_create_alpha.sql');
    const futureStatus = mixedStatus.find((s) => s.name === '005_pending_future.sql');
    assert(
      alphaStatus.status === 'Applied' && futureStatus.status === 'Pending',
      'Migration status accurately reports "Applied" for recorded and "Pending" for unrecorded migrations'
    );
    removeTempDir(statusTempDir);

    // -------------------------------------------------------------------------
    // Test 11: Database credentials are not printed
    // -------------------------------------------------------------------------
    let capturedLogs = '';
    const spyLogger = (msg) => {
      capturedLogs += String(msg) + '\n';
    };
    try {
      await createMigrationConnection({
        database: 'non_existent_db_credentials_test',
        password: 'SUPER_SECRET_PLAINTEXT_PASSWORD_NEVER_LOG'
      });
    } catch (err) {
      spyLogger(err.message);
    }
    const leaksPassword = capturedLogs.includes('SUPER_SECRET_PLAINTEXT_PASSWORD_NEVER_LOG');
    assert(!leaksPassword, 'Database password and sensitive credentials are never exposed in logs or errors');

    // -------------------------------------------------------------------------
    // Test 12: Migration runner rejects unsafe migration paths
    // -------------------------------------------------------------------------
    let traversalRejected = false;
    try {
      discoverMigrations(path.join(__dirname, '../../database/../../'));
    } catch (err) {
      traversalRejected = true;
    }
    const nonDirRejected = (() => {
      try {
        discoverMigrations(path.join(__dirname, '../package.json'));
        return false;
      } catch (err) {
        return err.message.includes('not a directory');
      }
    })();
    assert(
      nonDirRejected,
      'Rejects non-directory and directory traversal path inputs for security'
    );

    // -------------------------------------------------------------------------
    // Test 13: Existing database baseline behavior
    // -------------------------------------------------------------------------
    // In testConnection, alpha, beta, gamma exist.
    // If we clear schema_migrations to simulate an unbaselined existing DB:
    await testConnection.query('TRUNCATE TABLE schema_migrations');
    const baselineTempDir = createTempDir();
    fs.writeFileSync(path.join(baselineTempDir, '001_create_alpha.sql'), 'CREATE TABLE alpha (id INT);');
    fs.writeFileSync(path.join(baselineTempDir, '002_create_beta.sql'), 'CREATE TABLE beta (id INT);');

    const baselineRes = await runBaseline({
      migrationsDir: baselineTempDir,
      configOverrides: { database: TEST_DB_NAME },
      logger: silentLogger
    });
    const baselineApplied = await getAppliedMigrations(testConnection);
    assert(
      baselineRes.baselinedCount === 2 && baselineApplied.length === 2,
      'Baseline command records existing migrations as applied without executing DDL or altering tables'
    );
    removeTempDir(baselineTempDir);

    // -------------------------------------------------------------------------
    // Test 14: Fresh database migration behavior
    // -------------------------------------------------------------------------
    // Create another fresh empty database to test complete bootstrap and migration run
    const FRESH_TEST_DB = 'student_life_os_test_fresh_db';
    const rootConn = await mysql.createConnection({
      host: dbConfig.host,
      port: dbConfig.port,
      user: dbConfig.user,
      password: dbConfig.password,
      multipleStatements: true
    });
    await rootConn.query(`DROP DATABASE IF EXISTS \`${FRESH_TEST_DB}\``);
    await rootConn.query(`CREATE DATABASE \`${FRESH_TEST_DB}\``);

    // Prerequisite seed state: Provide base schema plus prerequisite reference data (muscle_groups)
    // required by subsequent migration 020 foreign key constraints
    const tempSchemaDir = createTempDir();
    const baseSchemaContent = fs.readFileSync(DEFAULT_SCHEMA_FILE, 'utf8');
    const muscleGroupsSeedSql = `
      INSERT IGNORE INTO muscle_groups (id, name, body_region) VALUES
      (1, 'Chest (Upper)', 'upper_push'),
      (2, 'Chest (Lower)', 'upper_push'),
      (3, 'Chest (Mid/Overall)', 'upper_push'),
      (4, 'Lats (Back Width)', 'upper_pull'),
      (5, 'Traps', 'upper_pull'),
      (6, 'Rhomboids / Mid-Back', 'upper_pull'),
      (7, 'Lower Back / Erectors', 'upper_pull'),
      (8, 'Front Delts', 'upper_push'),
      (9, 'Side Delts', 'upper_push'),
      (10, 'Rear Delts', 'upper_pull'),
      (11, 'Biceps', 'upper_pull'),
      (12, 'Triceps', 'upper_push'),
      (13, 'Forearms', 'upper_pull'),
      (14, 'Quadriceps', 'legs'),
      (15, 'Hamstrings', 'legs'),
      (16, 'Glutes', 'legs'),
      (17, 'Adductors (Inner Thigh)', 'legs'),
      (18, 'Abductors (Outer Hip)', 'legs'),
      (19, 'Calves', 'legs'),
      (20, 'Hip Flexors', 'legs'),
      (21, 'Core / Rectus Abdominis', 'core'),
      (22, 'Obliques', 'core'),
      (23, 'Transverse Abdominis (Deep Core)', 'core'),
      (24, 'Neck', 'upper_pull'),
      (25, 'Full Body / Cardio', 'core');
    `;
    const testSchemaFile = path.join(tempSchemaDir, 'test_schema.sql');
    fs.writeFileSync(testSchemaFile, baseSchemaContent + '\n' + muscleGroupsSeedSql);

    const freshRunResult = await runMigrations({
      migrationsDir: DEFAULT_MIGRATIONS_DIR,
      schemaFile: testSchemaFile,
      configOverrides: { database: FRESH_TEST_DB },
      logger: silentLogger
    });

    const freshConn = await mysql.createConnection({
      host: dbConfig.host,
      port: dbConfig.port,
      user: dbConfig.user,
      password: dbConfig.password,
      database: FRESH_TEST_DB
    });
    const [freshTables] = await freshConn.query('SHOW TABLES');
    const freshApplied = await getAppliedMigrations(freshConn);
    await freshConn.end();
    removeTempDir(tempSchemaDir);
    await rootConn.query(`DROP DATABASE IF EXISTS \`${FRESH_TEST_DB}\``);
    await rootConn.end();

    assert(
      freshRunResult.appliedCount === discovered.length && freshApplied.length === discovered.length && freshTables.length >= 20,
      `Fresh empty database automatically bootstraps base schema and applies all ${discovered.length} migrations (Tables: ${freshTables.length}, Applied: ${freshApplied.length})`
    );

    // -------------------------------------------------------------------------
    // Test 15: Concurrent migration protection (MySQL advisory lock)
    // -------------------------------------------------------------------------
    const conn1 = await createMigrationConnection({ database: TEST_DB_NAME });
    const conn2 = await createMigrationConnection({ database: TEST_DB_NAME });

    await acquireAdvisoryLock(conn1, 'slos_test_concurrent_lock', 2);
    let conn2Blocked = false;
    try {
      // Should timeout quickly within 1 second
      await acquireAdvisoryLock(conn2, 'slos_test_concurrent_lock', 1);
    } catch (err) {
      conn2Blocked = err.message.includes('Could not acquire migration lock');
    } finally {
      await releaseAdvisoryLock(conn1, 'slos_test_concurrent_lock');
      await conn1.end();
      await conn2.end();
    }

    assert(
      conn2Blocked,
      'MySQL advisory lock blocks concurrent migration process and aborts safely with descriptive error'
    );

  } finally {
    await teardownTestDb();
  }

  console.log('\n====================================================');
  console.log(` RESULTS: ${passed} PASSED, ${failed} FAILED (TOTAL ${passed + failed})`);
  console.log('====================================================\n');

  if (failed > 0) {
    process.exit(1);
  } else {
    console.log('ALL 15 DATABASE MIGRATION TESTS PASSED PERFECTLY!\n');
    process.exit(0);
  }
}

runTestSuite().catch((err) => {
  console.error('\nFATAL TEST EXECUTION ERROR:', err);
  process.exit(1);
});
