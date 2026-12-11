const { getHealth } = require('../services/healthService');

async function health(req, res, next) {
  try {
    const data = await getHealth();
    const statusCode = data.status === 'ok' ? 200 : 503;
    res.status(statusCode).json(data);
  } catch (err) {
    next(err);
  }
}

module.exports = { health };
