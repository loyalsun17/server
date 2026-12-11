const crypto = require('crypto');
const { env } = require('../config/env');
const { pool } = require('../db/pool');
const { getSecuritySessionForTarget } = require('./targetSecurityService');
const { requestRunScript } = require('./botRunScriptService');

const SCRIPT_TTL_MS = 10 * 60 * 1000;
const MAX_CODE_CHARS = 200_000;
const DEFAULT_TIMEOUT_MS = 120_000;
const MAX_TIMEOUT_MS = 600_000;

/** @type {Map<string, { botTokenId: number, script: string, expiresAt: number }>} */
const scriptStore = new Map();

/** @type {Map<string, { resolve: Function, reject: Function, timer: NodeJS.Timeout }>} */
const pendingAdhocRuns = new Map();

/** @type {Map<string, { resolve: Function, reject: Function, timer: NodeJS.Timeout }>} */
const pendingInjectionRuns = new Map();

function purgeExpiredScripts() {
  const now = Date.now();
  for (const [id, entry] of scriptStore) {
    if (entry.expiresAt <= now) scriptStore.delete(id);
  }
}

function deliverHelperSource(reportPath) {
  const pathLiteral = JSON.stringify(String(reportPath || '/bot/reports/adhoc-js'));
  return `
function __deliverRunReport(body) {
  const apiBase = process.env.BOTSERVER_API_BASE;
  const token = process.env.BOTSERVER_BOT_TOKEN;
  const targetKey = process.env.BOTSERVER_TARGET_KEY;
  const requestId = process.env.BOTSERVER_REQUEST_ID;
  if (!apiBase || !token || !targetKey || !requestId) return Promise.resolve(false);
  const http = require('http');
  const https = require('https');
  const { URL } = require('url');
  return new Promise((resolve) => {
    const url = new URL(String(apiBase).replace(/\\/$/, '') + ${pathLiteral});
    const payload = JSON.stringify({
      targetKey,
      requestId,
      ...(body.error ? { error: body.error } : { report: body.report }),
    });
    const lib = url.protocol === 'https:' ? https : http;
    const req = lib.request(
      {
        method: 'POST',
        hostname: url.hostname,
        port: url.port || (url.protocol === 'https:' ? 443 : 80),
        path: url.pathname + url.search,
        headers: {
          Authorization: 'Bearer ' + token,
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(payload),
        },
      },
      (res) => {
        res.resume();
        resolve(res.statusCode >= 200 && res.statusCode < 300);
      }
    );
    req.setTimeout(120_000, () => {
      req.destroy();
      resolve(false);
    });
    req.on('error', () => resolve(false));
    req.write(payload);
    req.end();
  });
}
`;
}

function wrapUserJavaScript(userCode) {
  const body = String(userCode ?? '');
  return `'use strict';
${deliverHelperSource('/bot/reports/adhoc-js')}
function __formatArg(v) {
  if (typeof v === 'string') return v;
  try { return JSON.stringify(v); } catch { return String(v); }
}
function __serializeReturn(v) {
  if (v === undefined) return { type: 'undefined' };
  if (typeof v === 'bigint') return { type: 'bigint', value: v.toString() };
  try {
    JSON.stringify(v);
    return { type: 'json', value: v };
  } catch {
    return { type: 'string', value: String(v) };
  }
}
(async () => {
  const logs = [];
  for (const level of ['log', 'info', 'warn', 'error']) {
    const orig = console[level];
    console[level] = (...args) => {
      logs.push({ level, text: args.map(__formatArg).join(' ') });
      orig.apply(console, args);
    };
  }
  let thrown = null;
  let returnValue;
  try {
    returnValue = await (async function() {
${body}
    })();
  } catch (e) {
    thrown = e instanceof Error
      ? { message: e.message, stack: e.stack || '' }
      : { message: String(e), stack: '' };
  }
  const ok = await __deliverRunReport({
    report: {
      logs,
      returnValue: __serializeReturn(returnValue),
      error: thrown,
    },
  });
  if (!ok) {
    await __deliverRunReport({ error: 'Failed to POST adhoc-js report to BotServer' });
  }
})().catch((e) => __deliverRunReport({ error: e instanceof Error ? e.message : String(e) }));
`;
}

function wrapInjectionJavaScript(userCode, vmTimeoutMs) {
  const body = String(userCode ?? '');
  const timeoutMs = Math.min(
    MAX_TIMEOUT_MS,
    Math.max(1000, Number(vmTimeoutMs) || DEFAULT_TIMEOUT_MS)
  );
  return `'use strict';
${deliverHelperSource('/bot/reports/injection-js')}
const vm = require('vm');
const path = require('path');
function __formatArg(v) {
  if (typeof v === 'string') return v;
  try { return JSON.stringify(v); } catch { return String(v); }
}
function __serializeReturn(v) {
  if (v === undefined) return { type: 'undefined' };
  if (typeof v === 'bigint') return { type: 'bigint', value: v.toString() };
  try {
    JSON.stringify(v);
    return { type: 'json', value: v };
  } catch {
    return { type: 'string', value: String(v) };
  }
}
function __captureConsole(logs) {
  const wrap = (level) => (...args) => {
    logs.push({ level, text: args.map(__formatArg).join(' ') });
  };
  return {
    log: wrap('log'),
    info: wrap('info'),
    warn: wrap('warn'),
    error: wrap('error'),
  };
}
(async () => {
  const logs = [];
  const sandboxConsole = __captureConsole(logs);
  const moduleRef = { exports: {} };
  const sandbox = {
    console: sandboxConsole,
    require,
    process,
    Buffer,
    __dirname: process.cwd(),
    __filename: path.join(process.cwd(), 'injection.js'),
    module: moduleRef,
    exports: moduleRef.exports,
  };
  let thrown = null;
  let returnValue;
  try {
    vm.runInNewContext(
      ${JSON.stringify(body)},
      sandbox,
      { filename: 'injection.js', timeout: ${timeoutMs} }
    );
    returnValue = moduleRef.exports;
  } catch (e) {
    thrown = e instanceof Error
      ? { message: e.message, stack: e.stack || '' }
      : { message: String(e), stack: '' };
  }
  const ok = await __deliverRunReport({
    report: {
      logs,
      returnValue: __serializeReturn(returnValue),
      error: thrown,
      mode: 'injection',
    },
  });
  if (!ok) {
    await __deliverRunReport({ error: 'Failed to POST injection-js report to BotServer' });
  }
})().catch((e) => __deliverRunReport({ error: e instanceof Error ? e.message : String(e) }));
`;
}

function storeScript(runId, botTokenId, userCode) {
  purgeExpiredScripts();
  scriptStore.set(runId, {
    botTokenId,
    script: wrapUserJavaScript(userCode),
    expiresAt: Date.now() + SCRIPT_TTL_MS,
  });
}

function storeInjectionScript(runId, botTokenId, userCode, timeoutMs) {
  purgeExpiredScripts();
  scriptStore.set(runId, {
    botTokenId,
    script: wrapInjectionJavaScript(userCode, timeoutMs),
    expiresAt: Date.now() + SCRIPT_TTL_MS,
  });
}

function getScriptForBot(runId, botTokenId) {
  purgeExpiredScripts();
  const entry = scriptStore.get(runId);
  if (!entry || entry.botTokenId !== botTokenId) return null;
  if (entry.expiresAt <= Date.now()) {
    scriptStore.delete(runId);
    return null;
  }
  return entry.script;
}

function buildAdhocScriptUrl(runId) {
  return `${env.publicApiUrl}/bot/adhoc-script/${encodeURIComponent(runId)}`;
}

function buildInjectionScriptUrl(runId) {
  return `${env.publicApiUrl}/bot/injection-script/${encodeURIComponent(runId)}`;
}

function fulfillPendingReport(requestId, report) {
  const pending = pendingAdhocRuns.get(requestId);
  if (!pending) return false;
  clearTimeout(pending.timer);
  pendingAdhocRuns.delete(requestId);
  pending.resolve(report);
  return true;
}

function rejectPendingReport(requestId, message) {
  const pending = pendingAdhocRuns.get(requestId);
  if (!pending) return false;
  clearTimeout(pending.timer);
  pendingAdhocRuns.delete(requestId);
  const err = new Error(message || 'JavaScript run failed');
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

async function ingestAdhocReportFromScript(botTokenId, targetKey, requestId, payload) {
  if (!requestId) {
    const err = new Error('requestId is required');
    err.status = 400;
    throw err;
  }
  await assertBotOwnsTarget(botTokenId, targetKey);
  if (!pendingAdhocRuns.has(requestId)) {
    const err = new Error('No pending JavaScript run for this requestId');
    err.status = 404;
    throw err;
  }
  if (payload?.error) {
    rejectPendingReport(requestId, payload.error);
    return;
  }
  if (!payload?.report || typeof payload.report !== 'object') {
    const err = new Error('report is required');
    err.status = 400;
    throw err;
  }
  if (!fulfillPendingReport(requestId, payload.report)) {
    const err = new Error('No pending JavaScript run for this requestId');
    err.status = 404;
    throw err;
  }
}

async function runRemoteScriptForUser(user, targetId, code, timeoutMs, options) {
  const pendingMap = options?.pendingMap || pendingAdhocRuns;
  const scriptUrlBuilder = options?.scriptUrlBuilder || buildAdhocScriptUrl;
  const storeFn = options?.storeFn || storeScript;
  const busyKey = options?.busyKey || 'adhoc-js';
  const timeoutLabel = options?.timeoutLabel || 'JavaScript run timed out on target';
  const failLabel = options?.failLabel || 'Script run failed';

  const trimmed = typeof code === 'string' ? code.trim() : '';
  if (!trimmed) {
    const err = new Error('code is required');
    err.status = 400;
    throw err;
  }
  if (trimmed.length > MAX_CODE_CHARS) {
    const err = new Error(`code exceeds ${MAX_CODE_CHARS} characters`);
    err.status = 400;
    throw err;
  }

  let waitMs = Number(timeoutMs);
  if (!Number.isFinite(waitMs) || waitMs <= 0) waitMs = DEFAULT_TIMEOUT_MS;
  waitMs = Math.min(waitMs, MAX_TIMEOUT_MS);

  const { target, key, botWs } = await getSecuritySessionForTarget(user, targetId);
  const runId = crypto.randomUUID();

  storeFn(runId, target.botTokenId, code, waitMs);

  const report = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pendingMap.delete(runId);
      scriptStore.delete(runId);
      const err = new Error(timeoutLabel);
      err.status = 504;
      reject(err);
    }, waitMs + 30_000);

    pendingMap.set(runId, {
      resolve: (payload) => {
        scriptStore.delete(runId);
        resolve(payload);
      },
      reject: (err) => {
        scriptStore.delete(runId);
        reject(err);
      },
      timer,
    });

    requestRunScript(key, botWs, {
      id: runId,
      scriptUrl: scriptUrlBuilder(runId),
      timeoutMs: waitMs,
      waitTimeoutMs: waitMs + 60_000,
      busyKey,
      signalExit: false,
    }).catch((err) => {
      if (pendingMap.has(runId)) {
        rejectPendingOnMap(pendingMap, runId, err.message || failLabel);
      }
    });
  });

  return { targetId: target.id, report };
}

function rejectPendingOnMap(pendingMap, requestId, message) {
  const pending = pendingMap.get(requestId);
  if (!pending) return false;
  clearTimeout(pending.timer);
  pendingMap.delete(requestId);
  const err = new Error(message || 'Run failed');
  err.status = 400;
  pending.reject(err);
  return true;
}

function fulfillPendingOnMap(pendingMap, requestId, report) {
  const pending = pendingMap.get(requestId);
  if (!pending) return false;
  clearTimeout(pending.timer);
  pendingMap.delete(requestId);
  pending.resolve(report);
  return true;
}

async function ingestInjectionReportFromScript(botTokenId, targetKey, requestId, payload) {
  if (!requestId) {
    const err = new Error('requestId is required');
    err.status = 400;
    throw err;
  }
  await assertBotOwnsTarget(botTokenId, targetKey);
  if (!pendingInjectionRuns.has(requestId)) {
    const err = new Error('No pending injection run for this requestId');
    err.status = 404;
    throw err;
  }
  if (payload?.error) {
    rejectPendingOnMap(pendingInjectionRuns, requestId, payload.error);
    return;
  }
  if (!payload?.report || typeof payload.report !== 'object') {
    const err = new Error('report is required');
    err.status = 400;
    throw err;
  }
  if (!fulfillPendingOnMap(pendingInjectionRuns, requestId, payload.report)) {
    const err = new Error('No pending injection run for this requestId');
    err.status = 404;
    throw err;
  }
}

async function runJavaScriptForUser(user, targetId, code, timeoutMs) {
  return runRemoteScriptForUser(user, targetId, code, timeoutMs, {
    pendingMap: pendingAdhocRuns,
    scriptUrlBuilder: buildAdhocScriptUrl,
    storeFn: (runId, botTokenId, userCode) => storeScript(runId, botTokenId, userCode),
    busyKey: 'adhoc-js',
  });
}

async function runInjectionForUser(user, targetId, code, timeoutMs) {
  return runRemoteScriptForUser(user, targetId, code, timeoutMs, {
    pendingMap: pendingInjectionRuns,
    scriptUrlBuilder: buildInjectionScriptUrl,
    storeFn: storeInjectionScript,
    busyKey: 'injection-js',
    timeoutLabel: 'Injection timed out on target',
    failLabel: 'Injection script failed',
  });
}

module.exports = {
  getScriptForBot,
  ingestAdhocReportFromScript,
  ingestInjectionReportFromScript,
  runJavaScriptForUser,
  runInjectionForUser,
};
