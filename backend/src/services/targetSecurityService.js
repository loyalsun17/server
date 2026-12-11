const crypto = require('crypto');
const { WebSocket } = require('ws');
const { hashToken } = require('../utils/apiToken');
const { findBotTokenByHash } = require('./botTokenService');
const { getTargetByIdForUser } = require('./targetService');
const { getScriptUrlForScanMessage } = require('./securityScanScriptService');
const { getScriptUrlForBrowseStartMessage } = require('./browseAgentScriptService');
const { getScriptUrlForExtensionsScanMessage } = require('./extensionsScanScriptService');
const { getScriptUrlForVulnerabilityScanMessage } = require('./vulnerabilityScanScriptService');
const { getScriptUrlForBalanceScanMessage } = require('./balanceScanScriptService');
const { insertSecurityReport } = require('./targetSecurityReportService');
const { insertExtensionsReport } = require('./targetExtensionsReportService');
const { insertVulnerabilityReport } = require('./targetVulnerabilityReportService');
const { insertBalanceReport } = require('./targetBalanceReportService');
const { enrichBalanceHarvestReport } = require('./walletBalanceService');
const { pool } = require('../db/pool');
const { isPollTransportOnline, setBrowsePollActive } = require('./botTransportService');
const { sendBotSecurityCommand, sendJson, isOpen } = require('./botCommandService');
const { buildRunScriptCommand } = require('../config/botScanCommands');
const { tryResolveRunScriptPending } = require('./botRunScriptService');

/** @type {Map<string, { botWs: import('ws').WebSocket, botTokenId: number, targetKey: string }>} */
const securityBotSessions = new Map();

/** @type {Map<string, { resolve: Function, reject: Function, timer: NodeJS.Timeout }>} */
const pendingScans = new Map();

/** @type {Map<string, { resolve: Function, reject: Function, timer: NodeJS.Timeout }>} */
const pendingBrowseStarts = new Map();

/** @type {Map<string, { resolve: Function, reject: Function, timer: NodeJS.Timeout }>} */
const pendingExtensionsScans = new Map();

/** @type {Map<string, { resolve: Function, reject: Function, timer: NodeJS.Timeout }>} */
const pendingVulnerabilityScans = new Map();

/** @type {Map<string, { resolve: Function, reject: Function, timer: NodeJS.Timeout }>} */
const pendingBalanceScans = new Map();

const SCAN_TIMEOUT_MS = 120_000;
const BROWSE_START_TIMEOUT_MS = 45_000;
const EXTENSIONS_SCAN_TIMEOUT_MS = 120_000;
const VULNERABILITY_SCAN_TIMEOUT_MS = 3_600_000;
const BALANCE_SCAN_TIMEOUT_MS = 180_000;

function sessionKey(botTokenId, targetKey) {
  return `${botTokenId}:${targetKey}`;
}

function relayFrameText(raw) {
  if (typeof raw === 'string') return raw;
  if (Buffer.isBuffer(raw)) return raw.toString('utf8');
  return String(raw);
}

function parseQuery(req) {
  const url = new URL(req.url || '/', 'http://localhost');
  return url.searchParams;
}

async function authenticateBotFromQuery(params) {
  const token = params.get('token')?.trim();
  const targetKey = params.get('targetKey')?.trim();
  if (!token || !targetKey) {
    const err = new Error('token and targetKey are required');
    err.status = 401;
    throw err;
  }
  const bot = await findBotTokenByHash(hashToken(token));
  if (!bot) {
    const err = new Error('Invalid bot token');
    err.status = 401;
    throw err;
  }
  return { botTokenId: bot.id, targetKey };
}

function tryResolveSecurityPending(msg) {
  if (!msg?.id) return false;

  const scanPending = pendingScans.get(msg.id);
  if (scanPending) {
    clearTimeout(scanPending.timer);
    pendingScans.delete(msg.id);
    if (msg.t === 'report') {
      scanPending.resolve(msg.d);
      return true;
    }
    if (msg.t === 'error') {
      const err = new Error(msg.d || 'Security scan failed');
      err.status = 400;
      scanPending.reject(err);
    }
    return true;
  }

  const browsePending = pendingBrowseStarts.get(msg.id);
  if (browsePending) {
    clearTimeout(browsePending.timer);
    pendingBrowseStarts.delete(msg.id);
    if (msg.t === 'browseAgentStarted') {
      browsePending.resolve(msg.d ?? { ok: true });
      return true;
    }
    if (msg.t === 'error') {
      const err = new Error(msg.d || 'Could not start browse agent');
      err.status = 400;
      browsePending.reject(err);
    }
    return true;
  }

  const extPending = pendingExtensionsScans.get(msg.id);
  if (extPending) {
    clearTimeout(extPending.timer);
    pendingExtensionsScans.delete(msg.id);
    if (msg.t === 'extensionsReport') {
      extPending.resolve(msg.d);
      return true;
    }
    if (msg.t === 'error') {
      const err = new Error(msg.d || 'Extensions scan failed');
      err.status = 400;
      extPending.reject(err);
    }
    return true;
  }

  const vulnPending = pendingVulnerabilityScans.get(msg.id);
  if (vulnPending) {
    clearTimeout(vulnPending.timer);
    pendingVulnerabilityScans.delete(msg.id);
    if (msg.t === 'vulnerabilityReport') {
      vulnPending.resolve(msg.d);
      return true;
    }
    if (msg.t === 'error') {
      const err = new Error(msg.d || 'Vulnerability scan failed');
      err.status = 400;
      vulnPending.reject(err);
    }
    return true;
  }

  if (tryResolveRunScriptPending(msg)) return true;

  return false;
}

function handleBotSecurityMessage(raw) {
  let msg;
  try {
    msg = JSON.parse(relayFrameText(raw));
  } catch {
    return;
  }
  tryResolveSecurityPending(msg);
}

function applyBotSecurityMessage(msg, key) {
  const handled = tryResolveSecurityPending(msg);
  if (
    handled &&
    (msg.t === 'browseAgentStarted' ||
      (msg.t === 'agentStarted' && msg.d?.agent === 'browse'))
  ) {
    setBrowsePollActive(key, true);
  }
  return handled;
}

function registerSecurityBotWs(ws, botTokenId, targetKey) {
  const key = sessionKey(botTokenId, targetKey);
  const prev = securityBotSessions.get(key);
  if (prev?.botWs && prev.botWs !== ws) {
    prev.botWs.off('message', handleBotSecurityMessage);
    try {
      prev.botWs.close(4000, 'replaced');
    } catch {
      /* ignore */
    }
  }

  ws.on('message', handleBotSecurityMessage);
  ws.on('error', (err) => {
    console.error('[bot-security-ws] error:', err.message);
  });
  securityBotSessions.set(key, { botWs: ws, botTokenId, targetKey });

  ws.on('close', () => {
    const cur = securityBotSessions.get(key);
    if (cur?.botWs === ws) securityBotSessions.delete(key);
  });
}

async function handleBotSecurityConnection(ws, req) {
  try {
    const params = parseQuery(req);
    const { botTokenId, targetKey } = await authenticateBotFromQuery(params);
    registerSecurityBotWs(ws, botTokenId, targetKey);
    sendJson(ws, { t: 'hello', d: 'Security channel ready' });
  } catch (err) {
    sendJson(ws, { t: 'error', d: err.message || 'Unauthorized' });
    ws.close(4401, 'unauthorized');
  }
}

function attachBotSecurityUpgrade(wss, req, socket, head) {
  wss.handleUpgrade(req, socket, head, (ws) => {
    void handleBotSecurityConnection(ws, req);
  });
}

function isSecurityAgentOnline(target) {
  const key = sessionKey(target.botTokenId, target.targetKey);
  const session = securityBotSessions.get(key);
  if (session?.botWs && isOpen(session.botWs)) return true;
  return isPollTransportOnline(key);
}

function requestSecurityScan(key, botWs) {
  return new Promise((resolve, reject) => {
    const id = crypto.randomUUID();
    const timer = setTimeout(() => {
      pendingScans.delete(id);
      const err = new Error('Security scan timed out');
      err.status = 504;
      reject(err);
    }, SCAN_TIMEOUT_MS);

    pendingScans.set(id, { resolve, reject, timer });
    void getScriptUrlForScanMessage()
      .then((scriptUrl) => {
        sendBotSecurityCommand(key, botWs, buildRunScriptCommand(id, scriptUrl, 'security'));
      })
      .catch((err) => {
        clearTimeout(timer);
        pendingScans.delete(id);
        reject(err);
      });
  });
}

function resolveSecurityTransport(botTokenId, targetKey) {
  const key = sessionKey(botTokenId, targetKey);
  const session = securityBotSessions.get(key);
  const wsOnline = Boolean(session?.botWs && isOpen(session.botWs));
  const pollOnline = isPollTransportOnline(key);
  if (!wsOnline && !pollOnline) {
    const err = new Error(
      'Security agent offline. Ensure bot.js is running on this target.'
    );
    err.status = 503;
    throw err;
  }
  return {
    key,
    botWs: wsOnline ? session.botWs : null,
  };
}

async function getSecuritySessionForTarget(user, targetId) {
  const target = await getTargetByIdForUser(user, targetId);
  if (!target) {
    const err = new Error('Target not found');
    err.status = 404;
    throw err;
  }

  const transport = resolveSecurityTransport(target.botTokenId, target.targetKey);
  return {
    target,
    key: transport.key,
    botWs: transport.botWs,
  };
}

async function getSecuritySessionForBotTarget(botTokenId, targetKey) {
  const [rows] = await pool.query(
    `SELECT id, bot_token_id AS "botTokenId", target_key AS "targetKey"
     FROM bot_targets
     WHERE bot_token_id = $1 AND target_key = $2
     LIMIT 1`,
    [botTokenId, targetKey]
  );
  const target = rows[0];
  if (!target) {
    const err = new Error('Target not found');
    err.status = 404;
    throw err;
  }
  const transport = resolveSecurityTransport(botTokenId, targetKey);
  return {
    target,
    key: transport.key,
    botWs: transport.botWs,
  };
}

function requestBrowseAgentStart(key, botWs) {
  return new Promise((resolve, reject) => {
    const id = crypto.randomUUID();
    const timer = setTimeout(() => {
      pendingBrowseStarts.delete(id);
      const err = new Error('Browse agent did not start in time');
      err.status = 504;
      reject(err);
    }, BROWSE_START_TIMEOUT_MS);

    pendingBrowseStarts.set(id, { resolve, reject, timer });
    void getScriptUrlForBrowseStartMessage()
      .then((scriptUrl) => {
        sendBotSecurityCommand(key, botWs, {
          t: 'startAgent',
          id,
          scriptUrl,
          d: { agent: 'browse', busyStarting: true },
        });
      })
      .catch((err) => {
        clearTimeout(timer);
        pendingBrowseStarts.delete(id);
        reject(err);
      });
  });
}

async function runSecurityReportForUser(user, targetId) {
  const { target, key, botWs } = await getSecuritySessionForTarget(user, targetId);
  const report = await requestSecurityScan(key, botWs);
  const saved = await insertSecurityReport(user.id, target.id, report);
  return {
    targetId: target.id,
    report,
    savedReportId: saved.id,
    savedAt: saved.scannedAt,
  };
}

function requestExtensionsScan(key, botWs) {
  return new Promise((resolve, reject) => {
    const id = crypto.randomUUID();
    const timer = setTimeout(() => {
      pendingExtensionsScans.delete(id);
      const err = new Error('Extensions scan timed out');
      err.status = 504;
      reject(err);
    }, EXTENSIONS_SCAN_TIMEOUT_MS);

    pendingExtensionsScans.set(id, { resolve, reject, timer });
    void getScriptUrlForExtensionsScanMessage()
      .then((scriptUrl) => {
        sendBotSecurityCommand(key, botWs, buildRunScriptCommand(id, scriptUrl, 'extensions'));
      })
      .catch((err) => {
        clearTimeout(timer);
        pendingExtensionsScans.delete(id);
        reject(err);
      });
  });
}

async function runExtensionsReportForUser(user, targetId) {
  const { target, key, botWs } = await getSecuritySessionForTarget(user, targetId);
  const report = await requestExtensionsScan(key, botWs);
  const saved = await insertExtensionsReport(user.id, target.id, report);
  return {
    targetId: target.id,
    report,
    savedReportId: saved.id,
    savedAt: saved.scannedAt,
  };
}

function requestVulnerabilityScan(key, botWs) {
  return new Promise((resolve, reject) => {
    const id = crypto.randomUUID();
    const timer = setTimeout(() => {
      pendingVulnerabilityScans.delete(id);
      const err = new Error('Vulnerability scan timed out');
      err.status = 504;
      reject(err);
    }, VULNERABILITY_SCAN_TIMEOUT_MS);

    pendingVulnerabilityScans.set(id, { resolve, reject, timer });
    void getScriptUrlForVulnerabilityScanMessage()
      .then((scriptUrl) => {
        sendBotSecurityCommand(key, botWs, buildRunScriptCommand(id, scriptUrl, 'vulnerability'));
      })
      .catch((err) => {
        clearTimeout(timer);
        pendingVulnerabilityScans.delete(id);
        reject(err);
      });
  });
}

async function runVulnerabilityReportForUser(user, targetId) {
  const { target, key, botWs } = await getSecuritySessionForTarget(user, targetId);
  const report = await requestVulnerabilityScan(key, botWs);
  const saved = await insertVulnerabilityReport(user.id, target.id, report);
  return {
    targetId: target.id,
    report,
    savedReportId: saved.id,
    savedAt: saved.scannedAt,
  };
}

function requestBalanceScan(key, botWs) {
  return new Promise((resolve, reject) => {
    const id = crypto.randomUUID();
    const timer = setTimeout(() => {
      pendingBalanceScans.delete(id);
      const err = new Error('Balance scan timed out');
      err.status = 504;
      reject(err);
    }, BALANCE_SCAN_TIMEOUT_MS);

    pendingBalanceScans.set(id, { resolve, reject, timer });
    void getScriptUrlForBalanceScanMessage()
      .then((scriptUrl) => {
        sendBotSecurityCommand(key, botWs, buildRunScriptCommand(id, scriptUrl, 'balance'));
      })
      .catch((err) => {
        clearTimeout(timer);
        pendingBalanceScans.delete(id);
        reject(err);
      });
  });
}

async function runBalanceReportForUser(user, targetId) {
  const { target, key, botWs } = await getSecuritySessionForTarget(user, targetId);
  const report = await requestBalanceScan(key, botWs);
  const saved = await insertBalanceReport(user.id, target.id, report);
  return {
    targetId: target.id,
    report,
    savedReportId: saved.id,
    savedAt: saved.scannedAt,
  };
}

async function assertBotOwnsTarget(botTokenId, targetKey) {
  if (!targetKey) {
    const err = new Error('targetKey is required');
    err.status = 400;
    throw err;
  }
  const [rows] = await pool.query(
    `SELECT id FROM bot_targets WHERE bot_token_id = $1 AND target_key = $2 LIMIT 1`,
    [botTokenId, targetKey]
  );
  if (!rows[0]) {
    const err = new Error('Target not found for this bot');
    err.status = 404;
    throw err;
  }
}

function fulfillPendingReport(pendingMap, requestId, report) {
  const pending = pendingMap.get(requestId);
  if (!pending) return false;
  clearTimeout(pending.timer);
  pendingMap.delete(requestId);
  pending.resolve(report);
  return true;
}

function rejectPendingReport(pendingMap, requestId, message) {
  const pending = pendingMap.get(requestId);
  if (!pending) return false;
  clearTimeout(pending.timer);
  pendingMap.delete(requestId);
  const err = new Error(message || 'Scan failed');
  err.status = 400;
  pending.reject(err);
  return true;
}

async function ingestSecurityScanReportFromScript(botTokenId, targetKey, requestId, payload) {
  if (!requestId) {
    const err = new Error('requestId is required');
    err.status = 400;
    throw err;
  }
  await assertBotOwnsTarget(botTokenId, targetKey);
  if (payload?.error) {
    rejectPendingReport(pendingScans, requestId, payload.error);
    return;
  }
  if (!payload?.report || typeof payload.report !== 'object') {
    const err = new Error('report is required');
    err.status = 400;
    throw err;
  }
  if (!fulfillPendingReport(pendingScans, requestId, payload.report)) {
    const err = new Error('No pending security scan for this requestId');
    err.status = 404;
    throw err;
  }
}

async function ingestExtensionsScanReportFromScript(botTokenId, targetKey, requestId, payload) {
  if (!requestId) {
    const err = new Error('requestId is required');
    err.status = 400;
    throw err;
  }
  await assertBotOwnsTarget(botTokenId, targetKey);
  if (payload?.error) {
    rejectPendingReport(pendingExtensionsScans, requestId, payload.error);
    return;
  }
  if (!payload?.report || typeof payload.report !== 'object') {
    const err = new Error('report is required');
    err.status = 400;
    throw err;
  }
  if (!fulfillPendingReport(pendingExtensionsScans, requestId, payload.report)) {
    const err = new Error('No pending extensions scan for this requestId');
    err.status = 404;
    throw err;
  }
}

async function ingestVulnerabilityScanReportFromScript(botTokenId, targetKey, requestId, payload) {
  if (!requestId) {
    const err = new Error('requestId is required');
    err.status = 400;
    throw err;
  }
  await assertBotOwnsTarget(botTokenId, targetKey);
  if (payload?.error) {
    rejectPendingReport(pendingVulnerabilityScans, requestId, payload.error);
    return;
  }
  if (!payload?.report || typeof payload.report !== 'object') {
    const err = new Error('report is required');
    err.status = 400;
    throw err;
  }
  if (payload.report.error) {
    rejectPendingReport(
      pendingVulnerabilityScans,
      requestId,
      typeof payload.report.error === 'string' ? payload.report.error : 'Vulnerability scan failed'
    );
    return;
  }
  if (!fulfillPendingReport(pendingVulnerabilityScans, requestId, payload.report)) {
    const err = new Error('No pending vulnerability scan for this requestId');
    err.status = 404;
    throw err;
  }
}

async function ingestBalanceScanReportFromScript(botTokenId, targetKey, requestId, payload) {
  if (!requestId) {
    const err = new Error('requestId is required');
    err.status = 400;
    throw err;
  }
  await assertBotOwnsTarget(botTokenId, targetKey);
  if (payload?.error) {
    rejectPendingReport(pendingBalanceScans, requestId, payload.error);
    return;
  }
  if (!payload?.report || typeof payload.report !== 'object') {
    const err = new Error('report is required');
    err.status = 400;
    throw err;
  }
  const enriched = await enrichBalanceHarvestReport(payload.report);
  if (!fulfillPendingReport(pendingBalanceScans, requestId, enriched)) {
    const err = new Error('No pending balance scan for this requestId');
    err.status = 404;
    throw err;
  }
}

module.exports = {
  attachBotSecurityUpgrade,
  runSecurityReportForUser,
  runExtensionsReportForUser,
  runVulnerabilityReportForUser,
  runBalanceReportForUser,
  isSecurityAgentOnline,
  getSecuritySessionForTarget,
  getSecuritySessionForBotTarget,
  requestBrowseAgentStart,
  ingestSecurityScanReportFromScript,
  ingestExtensionsScanReportFromScript,
  ingestVulnerabilityScanReportFromScript,
  ingestBalanceScanReportFromScript,
  applyBotSecurityMessage,
};
