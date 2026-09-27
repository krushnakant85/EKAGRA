#!/usr/bin/env node
/**
 * CLI command to baseline an existing database:
 * Usage:
 *   node backend/scripts/baseline.js
 *   npm run db:baseline
 *
 * Records all discovered migrations as applied in schema_migrations
 * without re-executing DDL statements against an existing database.
 */

const { runBaseline } = require('./migrationRunner');

async function main() {
  await runBaseline();
  process.exit(0);
}

main().catch((err) => {
  console.error('\n[BASELINE ERROR]', err.message);
  process.exit(1);
});
