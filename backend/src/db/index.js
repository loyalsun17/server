const pg = require('./pgPool');

/** @type {'postgres' | null} */
let driver = null;

function getDriver() {
  return driver;
}

function getPool() {
  return pg.getPool();
}

async function initDatabase() {
  await pg.initPg();
  driver = 'postgres';
  console.log('[db] Connected to PostgreSQL');
}

async function ping() {
  return pg.ping();
}

module.exports = { initDatabase, getPool, getDriver, ping };
