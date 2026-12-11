const { getSystemMetrics } = require('../services/systemMetricsService');

async function getMetrics(req, res, next) {
  try {
    const data = await getSystemMetrics();
    res.json({ data });
  } catch (err) {
    next(err);
  }
}

module.exports = { getMetrics };
