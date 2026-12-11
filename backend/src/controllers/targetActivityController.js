const { listActivitiesForUser } = require('../services/targetActivityService');

async function getTargetActivities(req, res, next) {
  try {
    const { page, pageSize, q, kind } = req.query;
    const result = await listActivitiesForUser(req.user, {
      page,
      pageSize,
      q,
      kind,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
}

module.exports = { getTargetActivities };
