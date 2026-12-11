#!/usr/bin/env node
/**
 * Bootstrap the first super admin (one-time).
 * Usage: npm run create-admin -- --email admin@example.com --name "Super Admin" --password "secret123"
 */
require('dotenv').config({ path: require('path').join(__dirname, '../.env') });

const { initDatabase } = require('../src/db');
const { createSuperAdmin } = require('../src/services/userService');

function readArg(flag) {
  const index = process.argv.indexOf(flag);
  if (index === -1 || !process.argv[index + 1]) return null;
  return process.argv[index + 1];
}

async function main() {
  const email = readArg('--email');
  const name = readArg('--name');
  const password = readArg('--password');

  if (!email || !name || !password) {
    console.error(
      'Usage: npm run create-admin -- --email <email> --name <name> --password <password>'
    );
    process.exit(1);
  }

  if (password.length < 8) {
    console.error('Password must be at least 8 characters.');
    process.exit(1);
  }

  await initDatabase();

  const user = await createSuperAdmin({
    email: email.trim().toLowerCase(),
    name: name.trim(),
    password,
  });

  console.log('Super admin created:');
  console.log(`  id:    ${user.id}`);
  console.log(`  email: ${user.email}`);
  console.log(`  role:  ${user.role}`);
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(err.status || 1);
});
