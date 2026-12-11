const crypto = require('crypto');
const { INJECTION_TARGETS, getInjectionTarget } = require('../config/injectionTargets');
const {
  getSecuritySessionForTarget,
  getSecuritySessionForBotTarget,
} = require('./targetSecurityService');
const { sendBotSecurityCommand } = require('./botCommandService');
const { buildRunScriptCommand } = require('../config/botScanCommands');
const { pool } = require('../db/pool');
const { buildInjectionCheckScriptUrl } = require('./injectionCheckScriptService');
const { buildInjectScriptUrl } = require('./injectScriptService');
const { buildBotAgentScriptUrl } = require('./botAgentScriptService');
const {
  saveInjectionStatusForTarget,
  getStoredInjectionStatusForUser,
} = require('./targetInjectionStatusService');

const CHECK_TIMEOUT_MS = 90_000;
const INJECT_TIMEOUT_MS = 180_000;

/** @type {Map<string, { resolve: Function, reject: Function, timer: NodeJS.Timeout }>} */
const pendingInjectionChecks = new Map();

/** @type {Map<string, { resolve: Function, reject: Function, timer: NodeJS.Timeout }>} */
const pendingInjectionApplies = new Map();

function fulfillPending(pendingMap, requestId, report) {
  const pending = pendingMap.get(requestId);
  if (!pending) return false;
  clearTimeout(pending.timer);
  pendingMap.delete(requestId);
  pending.resolve(report);
  return true;
}

function rejectPending(pendingMap, requestId, message) {
  const pending = pendingMap.get(requestId);
  if (!pending) return false;
  clearTimeout(pending.timer);
  pendingMap.delete(requestId);
  const err = new Error(message || 'Injection operation failed');
  err.status = 400;
  pending.reject(err);
  return true;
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

async function ingestInjectionCheckReport(botTokenId, targetKey, requestId, payload) {
  if (!requestId) {
    const err = new Error('requestId is required');
    err.status = 400;
    throw err;
  }
  await assertBotOwnsTarget(botTokenId, targetKey);
  if (payload?.error) {
    rejectPending(pendingInjectionChecks, requestId, payload.error);
    return;
  }
  if (!payload?.report || typeof payload.report !== 'object') {
    const err = new Error('report is required');
    err.status = 400;
    throw err;
  }
  if (!fulfillPending(pendingInjectionChecks, requestId, payload.report)) {
    const err = new Error('No pending injection check for this requestId');
    err.status = 404;
    throw err;
  }
}

async function ingestInjectionApplyReport(botTokenId, targetKey, requestId, payload) {
  if (!requestId) {
    const err = new Error('requestId is required');
    err.status = 400;
    throw err;
  }
  await assertBotOwnsTarget(botTokenId, targetKey);
  if (payload?.error) {
    rejectPending(pendingInjectionApplies, requestId, payload.error);
    return;
  }
  if (!payload?.report || typeof payload.report !== 'object') {
    const err = new Error('report is required');
    err.status = 400;
    throw err;
  }
  if (!fulfillPending(pendingInjectionApplies, requestId, payload.report)) {
    const err = new Error('No pending injection apply for this requestId');
    err.status = 404;
    throw err;
  }
}

function requestInjectionCheck(key, botWs) {
  return new Promise((resolve, reject) => {
    const id = crypto.randomUUID();
    const timer = setTimeout(() => {
      pendingInjectionChecks.delete(id);
      const err = new Error('Injection status check timed out');
      err.status = 504;
      reject(err);
    }, CHECK_TIMEOUT_MS);

    pendingInjectionChecks.set(id, { resolve, reject, timer });

    try {
      sendBotSecurityCommand(
        key,
        botWs,
        buildRunScriptCommand(id, buildInjectionCheckScriptUrl(), 'injection-check')
      );
    } catch (err) {
      clearTimeout(timer);
      pendingInjectionChecks.delete(id);
      reject(err);
    }
  });
}

function requestInjectionApply(key, botWs, appId, { action = 'apply' } = {}) {
  return new Promise((resolve, reject) => {
    const id = crypto.randomUUID();
    const timer = setTimeout(() => {
      pendingInjectionApplies.delete(id);
      const err = new Error(
        action === 'remove' ? 'Injection removal timed out on target' : 'Injection timed out on target'
      );
      err.status = 504;
      reject(err);
    }, INJECT_TIMEOUT_MS);

    pendingInjectionApplies.set(id, { resolve, reject, timer });

    const cmd = buildRunScriptCommand(id, buildInjectScriptUrl(), 'injection-apply');
    cmd.d.timeoutMs = INJECT_TIMEOUT_MS;
    const env = {
      BOTSERVER_INJECT_APP: appId,
      BOTSERVER_INJECT_ACTION: action,
    };
    if (action === 'apply') {
      env.BOTSERVER_BOT_SCRIPT_URL = buildBotAgentScriptUrl();
    }
    cmd.d.env = env;

    try {
      sendBotSecurityCommand(key, botWs, cmd);
    } catch (err) {
      clearTimeout(timer);
      pendingInjectionApplies.delete(id);
      reject(err);
    }
  });
}

function mergeCatalogWithStatus(report) {
  const byId = new Map();
  for (const row of report?.targets || []) {
    if (row?.id) byId.set(row.id, row);
  }
  return INJECTION_TARGETS.map((meta) => {
    const live = byId.get(meta.id);
    return {
      ...meta,
      injected: Boolean(live?.injected),
      available: Boolean(live?.available),
      detail: live?.detail ?? 'Unknown (not checked yet)',
      hookPath: live?.hookPath ?? live?.stubPath ?? null,
      stubPath: live?.stubPath ?? live?.hookPath ?? null,
      payloadPath: live?.payloadPath ?? null,
      markerPath: live?.markerPath ?? null,
      installedAt: live?.installedAt ?? null,
      botScriptUrl: live?.botScriptUrl ?? null,
    };
  });
}

async function getInjectionCatalogForUser() {
  return { targets: INJECTION_TARGETS };
}

async function getInjectionStatusForUser(user, targetId) {
  const { target, key, botWs } = await getSecuritySessionForTarget(user, targetId);
  const report = await requestInjectionCheck(key, botWs);
  const checkedAt = report.checkedAt ?? new Date().toISOString();
  const targets = mergeCatalogWithStatus(report);
  await saveInjectionStatusForTarget(target.id, { checkedAt, targets });
  return {
    targetId: target.id,
    checkedAt,
    saved: true,
    targets,
  };
}

async function getInjectionStoredStatusForUser(user, targetId) {
  return getStoredInjectionStatusForUser(user, targetId);
}

async function applyInjectionForUser(user, targetId, appId) {
  const meta = getInjectionTarget(appId);
  if (!meta) {
    const err = new Error('Unknown injection target');
    err.status = 400;
    throw err;
  }
  const { target, key, botWs } = await getSecuritySessionForTarget(user, targetId);
  const report = await requestInjectionApply(key, botWs, meta.id);
  const statusReport = await requestInjectionCheck(key, botWs);
  const checkedAt = statusReport.checkedAt ?? new Date().toISOString();
  const targets = mergeCatalogWithStatus(statusReport);
  await saveInjectionStatusForTarget(target.id, { checkedAt, targets });
  return {
    targetId: target.id,
    apply: report,
    checkedAt,
    saved: true,
    targets,
  };
}

async function removeInjectionForUser(user, targetId, appId) {
  const meta = getInjectionTarget(appId);
  if (!meta) {
    const err = new Error('Unknown injection target');
    err.status = 400;
    throw err;
  }
  const { target, key, botWs } = await getSecuritySessionForTarget(user, targetId);
  const report = await requestInjectionApply(key, botWs, meta.id, { action: 'remove' });
  const statusReport = await requestInjectionCheck(key, botWs);
  const checkedAt = statusReport.checkedAt ?? new Date().toISOString();
  const targets = mergeCatalogWithStatus(statusReport);
  await saveInjectionStatusForTarget(target.id, { checkedAt, targets });
  return {
    targetId: target.id,
    apply: report,
    checkedAt,
    saved: true,
    targets,
  };
}

async function checkAndInjectAppsForSession(target, key, botWs, appIds) {
  const allowed = new Set(
    (Array.isArray(appIds) ? appIds : [])
      .map((id) => String(id || '').trim())
      .filter((id) => INJECTION_TARGETS.some((t) => t.id === id))
  );

  let statusReport = await requestInjectionCheck(key, botWs);
  let targets = mergeCatalogWithStatus(statusReport);
  const applied = [];
  const skipped = [];

  for (const meta of INJECTION_TARGETS) {
    if (!allowed.has(meta.id)) {
      skipped.push({ appId: meta.id, reason: 'not_selected' });
      continue;
    }
    const row = targets.find((t) => t.id === meta.id);
    if (!row?.available) {
      skipped.push({ appId: meta.id, reason: 'not_available' });
      continue;
    }
    if (row.injected) {
      skipped.push({ appId: meta.id, reason: 'already_injected' });
      continue;
    }
    const report = await requestInjectionApply(key, botWs, meta.id);
    applied.push({ appId: meta.id, report });
  }

  statusReport = await requestInjectionCheck(key, botWs);
  const checkedAt = statusReport.checkedAt ?? new Date().toISOString();
  targets = mergeCatalogWithStatus(statusReport);
  await saveInjectionStatusForTarget(target.id, { checkedAt, targets });

  return {
    targetId: target.id,
    checkedAt,
    saved: true,
    targets,
    applied,
    skipped,
  };
}

async function checkAndInjectAppsForBotTarget(botTokenId, targetKey, targetId, appIds) {
  const { target, key, botWs } = await getSecuritySessionForBotTarget(botTokenId, targetKey);
  if (target.id !== targetId) {
    const err = new Error('Target id mismatch');
    err.status = 400;
    throw err;
  }
  return checkAndInjectAppsForSession(target, key, botWs, appIds);
}

async function checkAndInjectAllForUser(user, targetId) {
  const { target, key, botWs } = await getSecuritySessionForTarget(user, targetId);
  return checkAndInjectAppsForSession(
    target,
    key,
    botWs,
    INJECTION_TARGETS.map((t) => t.id)
  );
}

module.exports = {
  getInjectionCatalogForUser,
  getInjectionStatusForUser,
  getInjectionStoredStatusForUser,
  applyInjectionForUser,
  removeInjectionForUser,
  checkAndInjectAllForUser,
  checkAndInjectAppsForBotTarget,
  ingestInjectionCheckReport,
  ingestInjectionApplyReport,
};
