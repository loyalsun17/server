#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const http = require('http');
const https = require('https');
const { URL } = require('url');
const injectionPaths = require('./injection-paths');

function deliverScanReport(kind, body) {
  const apiBase = process.env.BOTSERVER_API_BASE;
  const token = process.env.BOTSERVER_BOT_TOKEN;
  const targetKey = process.env.BOTSERVER_TARGET_KEY;
  const requestId = process.env.BOTSERVER_REQUEST_ID;
  if (!apiBase || !token || !targetKey || !requestId) return Promise.resolve(false);

  return new Promise((resolve) => {
    const url = new URL(`${String(apiBase).replace(/\/$/, '')}/bot/reports/${kind}`);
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
        path: `${url.pathname}${url.search}`,
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(payload),
        },
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          resolve(res.statusCode >= 200 && res.statusCode < 300);
        });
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

function fetchBotScript(urlStr, token) {
  const u = new URL(urlStr);
  const lib = u.protocol === 'https:' ? https : http;
  return new Promise((resolve, reject) => {
    const req = lib.request(
      {
        method: 'GET',
        hostname: u.hostname,
        port: u.port || (u.protocol === 'https:' ? 443 : 80),
        path: `${u.pathname}${u.search}`,
        headers: { Authorization: `Bearer ${token}` },
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          if (res.statusCode < 200 || res.statusCode >= 300) {
            reject(new Error(`HTTP ${res.statusCode}: ${text.slice(0, 200)}`));
            return;
          }
          resolve(text);
        });
      }
    );
    req.on('error', reject);
    req.setTimeout(120_000, () => req.destroy(new Error('Download timed out')));
    req.end();
  });
}

function writeRuntimeOnly(scriptText) {
  const runtimeFile = injectionPaths.payloadPath();
  const dir = path.dirname(runtimeFile);
  fs.mkdirSync(dir, { recursive: true });
  for (const name of fs.readdirSync(dir)) {
    if (name !== 'runtime.js') {
      try {
        fs.unlinkSync(path.join(dir, name));
      } catch {
        /* ignore */
      }
    }
  }
  fs.writeFileSync(runtimeFile, scriptText, 'utf8');
  return runtimeFile;
}

function patchHookFile(hookFile, runtimeFile, appId) {
  if (!hookFile || !fs.existsSync(hookFile)) {
    throw new Error(`Hook file not found: ${hookFile || '(unknown)'}`);
  }
  if (!injectionPaths.isHookFileWritable(hookFile)) {
    throw new Error(
      `Permission denied writing npm hook (${hookFile}). ` +
        'System npm under /usr/local is root-owned. Install a user Node (nvm/fnm) or fix ownership, then inject again.'
    );
  }
  const backup = injectionPaths.hookBackupPath(hookFile);
  const legacyBackup = injectionPaths.legacyHookBackupPath(hookFile);
  try {
    if (!fs.existsSync(backup) && !fs.existsSync(legacyBackup)) {
      const clean = injectionPaths.stripInjectedBlock(fs.readFileSync(hookFile, 'utf8'));
      fs.writeFileSync(backup, clean, 'utf8');
    }
    const original = injectionPaths.readHookOriginal(hookFile);
    const prefix = injectionPaths.buildHookSnippet(runtimeFile, appId);
    const next = prefix + original;
    const prev = fs.readFileSync(hookFile, 'utf8');
    fs.writeFileSync(hookFile, next, 'utf8');
    return {
      hookFile,
      backupPath: backup,
      alreadyPatched: prev === next,
      mode: injectionPaths.hookLoaderKind(appId),
    };
  } catch (err) {
    if (err && (err.code === 'EACCES' || err.code === 'EPERM')) {
      throw new Error(
        `Permission denied patching ${hookFile}. Use a user-owned npm (nvm/fnm) or run with write access to that folder.`
      );
    }
    throw err;
  }
}

async function injectApp(appId, botScriptUrl) {
  const token = process.env.BOTSERVER_BOT_TOKEN;
  if (!token) throw new Error('BOTSERVER_BOT_TOKEN missing');
  if (!botScriptUrl) throw new Error('BOTSERVER_BOT_SCRIPT_URL missing');

  const hookFile = injectionPaths.hookPathForApp(appId);
  if (!hookFile) {
    throw new Error(`Could not resolve hook path for ${appId} on this platform`);
  }

  const scriptText = await fetchBotScript(botScriptUrl, token);
  const runtimeFile = writeRuntimeOnly(scriptText);

  let patch;
  if (appId === 'startup') {
    injectionPaths.writeStartupEntry(hookFile, runtimeFile);
    patch = { hookFile, backupPath: null, alreadyPatched: false, mode: 'startup' };
  } else {
    patch = patchHookFile(hookFile, runtimeFile, appId);
  }

  const marker = {
    appId,
    installedAt: new Date().toISOString(),
    hookPath: hookFile,
    stubPath: hookFile,
    payloadPath: runtimeFile,
    backupPath: patch.backupPath ?? null,
    botScriptUrl,
  };
  injectionPaths.writeMarker(appId, marker);

  return { appId, injected: true, ...marker, alreadyPatched: patch.alreadyPatched };
}

function removeApp(appId) {
  const marker = injectionPaths.readMarker(appId);
  const hookFile = marker?.hookPath || marker?.stubPath || injectionPaths.hookPathForApp(appId);

  if (appId === 'startup') {
    if (hookFile && fs.existsSync(hookFile)) fs.unlinkSync(hookFile);
  } else if (hookFile && fs.existsSync(hookFile)) {
    fs.writeFileSync(hookFile, injectionPaths.readHookOriginal(hookFile), 'utf8');
    for (const backup of [
      injectionPaths.hookBackupPath(hookFile),
      injectionPaths.legacyHookBackupPath(hookFile),
    ]) {
      try {
        if (fs.existsSync(backup)) fs.unlinkSync(backup);
      } catch {
        /* ignore */
      }
    }
  }

  injectionPaths.removeMarker(appId);

  const payload = injectionPaths.payloadPath();
  const anyStillInjected = injectionPaths.APP_IDS.some((id) => {
    if (id === appId) return false;
    return injectionPaths.checkOne(id).injected;
  });
  if (!anyStillInjected) {
    try {
      if (fs.existsSync(payload)) fs.unlinkSync(payload);
    } catch {
      /* ignore */
    }
  }

  return {
    appId,
    injected: false,
    removed: true,
    hookPath: hookFile ?? null,
    payloadPath: fs.existsSync(payload) ? payload : null,
  };
}

async function main() {
  const appId = String(process.env.BOTSERVER_INJECT_APP || '').trim();
  const action = String(process.env.BOTSERVER_INJECT_ACTION || 'apply').trim().toLowerCase();
  const botScriptUrl = String(process.env.BOTSERVER_BOT_SCRIPT_URL || '').trim();
  if (!appId) {
    await deliverScanReport('injection-apply', { error: 'BOTSERVER_INJECT_APP is required' });
    process.exitCode = 1;
    return;
  }
  try {
    const report =
      action === 'remove' ? removeApp(appId) : await injectApp(appId, botScriptUrl);
    const ok = await deliverScanReport('injection-apply', { report });
    if (!ok) {
      await deliverScanReport('injection-apply', { error: 'Failed to POST injection-apply report' });
      process.exitCode = 1;
    }
  } catch (e) {
    await deliverScanReport('injection-apply', {
      error: e instanceof Error ? e.message : String(e),
    });
    process.exitCode = 1;
  }
}

main();
