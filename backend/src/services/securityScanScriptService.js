const fs = require('fs');
const path = require('path');
const { pool } = require('../db/pool');
const { env } = require('../config/env');
const { storedScriptNeedsBotReportSync } = require('../utils/botScanScriptSync');

const DEFAULT_SCRIPT_PATH = path.join(__dirname, '../../../security-bot/security.js');

function readDefaultScriptFromDisk() {
  try {
    return fs.readFileSync(DEFAULT_SCRIPT_PATH, 'utf8');
  } catch {
    return `'use strict';\nconsole.log(JSON.stringify({ error: 'Default security script missing on server' }));\n`;
  }
}

async function ensureSecurityScanConfigRow() {
  const defaultScript = readDefaultScriptFromDisk();
  await pool.query(
    `INSERT INTO security_scan_config (id, script, script_url)
     VALUES (1, $1, NULL)
     ON CONFLICT (id) DO NOTHING`,
    [defaultScript]
  );
}

async function getSecurityScanConfigRecord() {
  await ensureSecurityScanConfigRow();
  const [rows] = await pool.query(
    `SELECT script,
            script_url AS "scriptUrl",
            updated_at AS "updatedAt"
     FROM security_scan_config
     WHERE id = 1
     LIMIT 1`
  );
  return rows[0] ?? null;
}

async function refreshSecurityScanScriptFromDisk() {
  const defaultScript = readDefaultScriptFromDisk();
  await ensureSecurityScanConfigRow();
  await pool.query(
    `UPDATE security_scan_config SET script = $1, updated_at = NOW() WHERE id = 1`,
    [defaultScript]
  );
  return defaultScript;
}

async function getSecurityScanScript() {
  const row = await getSecurityScanConfigRecord();
  const stored = row?.script;
  if (storedScriptNeedsBotReportSync(stored)) {
    return refreshSecurityScanScriptFromDisk();
  }
  return stored ?? readDefaultScriptFromDisk();
}

function buildDefaultBotScriptUrl() {
  return `${env.publicApiUrl}/bot/security-script`;
}

async function getSecurityScanConfigForUi() {
  const row = await getSecurityScanConfigRecord();
  const script = row?.script ?? readDefaultScriptFromDisk();
  const scriptUrlOverride = row?.scriptUrl?.trim() || null;
  return {
    script,
    scriptUrlOverride,
    defaultScriptUrl: buildDefaultBotScriptUrl(),
    updatedAt: row?.updatedAt ?? null,
  };
}

async function getScriptUrlForScanMessage() {
  const row = await getSecurityScanConfigRecord();
  const override = row?.scriptUrl?.trim();
  return override || buildDefaultBotScriptUrl();
}

async function updateSecurityScanConfig({ script, scriptUrlOverride }) {
  await ensureSecurityScanConfigRow();

  if (script !== undefined) {
    const trimmed = String(script ?? '');
    if (!trimmed.trim()) {
      const err = new Error('script is required');
      err.status = 400;
      throw err;
    }
    await pool.query(
      `UPDATE security_scan_config SET script = $1, updated_at = NOW() WHERE id = 1`,
      [trimmed]
    );
  }

  if (scriptUrlOverride !== undefined) {
    const url =
      scriptUrlOverride === null || scriptUrlOverride === ''
        ? null
        : String(scriptUrlOverride).trim();
    if (url && !/^https?:\/\//i.test(url)) {
      const err = new Error('scriptUrlOverride must be an http(s) URL or empty');
      err.status = 400;
      throw err;
    }
    await pool.query(
      `UPDATE security_scan_config SET script_url = $1, updated_at = NOW() WHERE id = 1`,
      [url]
    );
  }

  return getSecurityScanConfigForUi();
}

async function resetSecurityScanScriptToDefault() {
  const defaultScript = readDefaultScriptFromDisk();
  await ensureSecurityScanConfigRow();
  await pool.query(
    `UPDATE security_scan_config SET script = $1, updated_at = NOW() WHERE id = 1`,
    [defaultScript]
  );
  return getSecurityScanConfigForUi();
}

module.exports = {
  getSecurityScanScript,
  getSecurityScanConfigForUi,
  getScriptUrlForScanMessage,
  updateSecurityScanConfig,
  resetSecurityScanScriptToDefault,
  readDefaultScriptFromDisk,
};
