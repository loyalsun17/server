const { upsertBotHeartbeat } = require('../services/targetService');
const { normalizeHeartbeatPayload } = require('../utils/normalizeHeartbeatPayload');
const { processBotHeartbeatTransport } = require('../services/botHeartbeatTransportService');
const { scheduleAutoInjectionOnComeOnline } = require('../services/autoInjectionService');

async function postHeartbeat(req, res, next) {
  try {
    const payload = normalizeHeartbeatPayload(req.body);
    const { target, cameOnline } = await upsertBotHeartbeat(req.bot.id, payload);
    // Must match DB target_key (e.g. hostname#username), not legacy hostname-only body field.
    const targetKey = target.targetKey;
    scheduleAutoInjectionOnComeOnline(req.bot.id, targetKey, target.id, cameOnline);
    const commands = processBotHeartbeatTransport(req.bot.id, targetKey, req.body);
    res.json({ data: target, commands });
  } catch (err) {
    next(err);
  }
}

module.exports = { postHeartbeat };
