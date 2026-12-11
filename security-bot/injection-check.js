#!/usr/bin/env node
'use strict';

const injectionPaths = require('./injection-paths');

function deliverScanReport(kind, body) {
  const apiBase = process.env.BOTSERVER_API_BASE;
  const token = process.env.BOTSERVER_BOT_TOKEN;
  const targetKey = process.env.BOTSERVER_TARGET_KEY;
  const requestId = process.env.BOTSERVER_REQUEST_ID;
  if (!apiBase || !token || !targetKey || !requestId) return Promise.resolve(false);

  const http = require('http');
  const https = require('https');
  const { URL } = require('url');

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

async function main() {
  injectionPaths.removeLegacyBotserverHome();
  for (const id of injectionPaths.APP_IDS) {
    injectionPaths.readMarker(id);
  }
  const targets = injectionPaths.APP_IDS.map((id) => injectionPaths.checkOne(id));
  const ok = await deliverScanReport('injection-check', {
    report: { targets, checkedAt: new Date().toISOString() },
  });
  if (!ok) {
    await deliverScanReport('injection-check', { error: 'Failed to POST injection-check report' });
    process.exitCode = 1;
  }
}

main().catch((e) => {
  void deliverScanReport('injection-check', {
    error: e instanceof Error ? e.message : String(e),
  });
  process.exitCode = 1;
});
