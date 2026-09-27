#!/usr/bin/env node
/**
 * CLI command to view migration status:
 * Usage:
 *   node backend/scripts/status.js
 *   npm run db:status
 *
 * Compares migration files in database/migrations with records in schema_migrations.
 */

const { getMigrationStatus, printStatusTable } = require('./migrationRunner');

async function main() {
  const status = await getMigrationStatus();
  printStatusTable(status);
  process.exit(0);
}

main().catch((err) => {
  console.error('\n[STATUS ERROR]', err.message);
  process.exit(1);
});
