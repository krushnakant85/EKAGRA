#!/usr/bin/env node
/**
 * CLI command to run database migrations:
 * Usage:
 *   node backend/scripts/migrate.js
 *   npm run db:migrate
 *
 * Options:
 *   --baseline   Mark existing migrations as applied without executing DDL
 *   --status     Display current migration status
 */

const {
  runMigrations,
  runBaseline,
  getMigrationStatus,
  printStatusTable
} = require('./migrationRunner');

async function main() {
  const args = process.argv.slice(2);

  if (args.includes('--status')) {
    const status = await getMigrationStatus();
    printStatusTable(status);
    process.exit(0);
  }

  if (args.includes('--baseline')) {
    await runBaseline();
    process.exit(0);
  }

  await runMigrations();
  process.exit(0);
}

main().catch((err) => {
  console.error('\n[MIGRATION ERROR]', err.message);
  process.exit(1);
});
