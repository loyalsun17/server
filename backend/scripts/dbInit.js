#!/usr/bin/env node
/**
 * Create the application database (if needed) and apply schema.
 */
require('dotenv').config({ path: require('path').join(__dirname, '../.env') });

const { initDatabase } = require('../src/db');

async function main() {
  await initDatabase();
  console.log('Database ready.');
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
