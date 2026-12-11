const pg = require('./pgPool');

const pool = {
  query: (...args) => pg.query(...args),
};

module.exports = { pool };
