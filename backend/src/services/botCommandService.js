const { enqueueCommand, isPollTransportOnline } = require('./botTransportService');

function isOpen(ws) {
  return ws && ws.readyState === 1;
}

function sendJson(ws, obj) {
  if (isOpen(ws)) ws.send(JSON.stringify(obj));
}

function sendBotSecurityCommand(key, botWs, payload) {
  if (botWs && isOpen(botWs)) {
    sendJson(botWs, payload);
    return;
  }
  if (isPollTransportOnline(key)) {
    enqueueCommand(key, payload);
    return;
  }
  const err = new Error('Security agent offline. Ensure bot.js is running on this target.');
  err.status = 503;
  throw err;
}

module.exports = { sendBotSecurityCommand, sendJson, isOpen };
