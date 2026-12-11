const { ping, getDriver } = require('../db');

async function getHealth() {
  let database = 'disconnected';
  try {
    await ping();
    database = 'connected';
  } catch {
    database = 'disconnected';
  }

  const driver = getDriver();

  return {
    status: database === 'connected' ? 'ok' : 'degraded',
    timestamp: new Date().toISOString(),
    database,
    driver,
  };
}

module.exports = { getHealth };
