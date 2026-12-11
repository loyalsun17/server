const { Pool, Client } = require('pg');
const { env } = require('../config/env');
const { runMigrations } = require('./userSchema');

let pool;

function getPoolConfig() {
  if (env.postgres.connectionString) {
    return { connectionString: env.postgres.connectionString };
  }
  return {
    host: env.postgres.host,
    port: env.postgres.port,
    user: env.postgres.user,
    password: env.postgres.password,
    database: env.postgres.database,
  };
}

function getAdminConfig() {
  const base = getPoolConfig();
  if (base.connectionString) {
    const url = new URL(base.connectionString);
    url.pathname = '/postgres';
    return { connectionString: url.toString() };
  }
  return { ...base, database: 'postgres' };
}

async function ensureDatabaseExists() {
  const admin = new Client(getAdminConfig());
  await admin.connect();
  try {
    const name = env.postgres.database;
    const found = await admin.query(
      'SELECT 1 FROM pg_database WHERE datname = $1',
      [name]
    );
    if (found.rowCount === 0) {
      await admin.query(`CREATE DATABASE "${name.replace(/"/g, '""')}"`);
      console.log(`[db] Created database "${name}"`);
    }
  } finally {
    await admin.end();
  }
}

function getPool() {
  if (!pool) {
    pool = new Pool({
      ...getPoolConfig(),
      max: 10,
    });
  }
  return pool;
}

async function ping() {
  const result = await getPool().query('SELECT 1 AS ok');
  return result.rows[0];
}

/** MySQL-style `[rows, meta]` for minimal churn in services. */
async function query(text, params = []) {
  const result = await getPool().query(text, params);
  const meta = { insertId: result.rows[0]?.id, rowCount: result.rowCount };
  return [result.rows, meta];
}

async function initPg() {
  if (env.postgres.autoCreateDatabase) {
    await ensureDatabaseExists();
  }
  await ping();
  await runMigrations(getPool());
}

module.exports = { getPool, ping, query, initPg, ensureDatabaseExists };
