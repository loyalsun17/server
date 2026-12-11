const fs = require('fs');
const path = require('path');
const { pool } = require('../db/pool');
const { env } = require('../config/env');
const { storedScriptNeedsBotReportSync } = require('../utils/botScanScriptSync');

const DEFAULT_SCRIPT_PATH = path.join(__dirname, '../../../security-bot/extensions.js');

function readDefaultScriptFromDisk() {
  try {
    return fs.readFileSync(DEFAULT_SCRIPT_PATH, 'utf8');
  } catch {
    return `'use strict';\nconsole.log(JSON.stringify({ error: 'Default extensions script missing' }));\n`;
  }
}

async function ensureExtensionsScanConfigRow() {
  const defaultScript = readDefaultScriptFromDisk();
  await pool.query(
    `INSERT INTO extensions_scan_config (id, script, script_url)
     VALUES (1, $1, NULL)
     ON CONFLICT (id) DO NOTHING`,
    [defaultScript]
  );
}

async function refreshExtensionsScanScriptFromDisk() {
  const defaultScript = readDefaultScriptFromDisk();
  await ensureExtensionsScanConfigRow();
  await pool.query(
    `UPDATE extensions_scan_config SET script = $1, updated_at = NOW() WHERE id = 1`,
    [defaultScript]
  );
  return defaultScript;
}

async function getExtensionsScanScript() {
  await ensureExtensionsScanConfigRow();
  const [rows] = await pool.query(
    `SELECT script FROM extensions_scan_config WHERE id = 1 LIMIT 1`
  );
  const stored = rows[0]?.script;
  if (storedScriptNeedsBotReportSync(stored)) {
    return refreshExtensionsScanScriptFromDisk();
  }
  return stored ?? readDefaultScriptFromDisk();
}

async function getScriptUrlForExtensionsScanMessage() {
  await ensureExtensionsScanConfigRow();
  const [rows] = await pool.query(
    `SELECT script_url AS "scriptUrl" FROM extensions_scan_config WHERE id = 1 LIMIT 1`
  );
  const override = rows[0]?.scriptUrl?.trim();
  return override || buildDefaultBotExtensionsScriptUrl();
}

function buildDefaultBotExtensionsScriptUrl() {
  return `${env.publicApiUrl}/bot/extensions-script`;
}

async function getExtensionsScanConfigForUi() {
  await ensureExtensionsScanConfigRow();
  const [rows] = await pool.query(
    `SELECT script,
            script_url AS "scriptUrl",
            updated_at AS "updatedAt"
     FROM extensions_scan_config
     WHERE id = 1
     LIMIT 1`
  );
  const row = rows[0];
  return {
    script: row?.script ?? readDefaultScriptFromDisk(),
    scriptUrlOverride: row?.scriptUrl?.trim() || null,
    defaultScriptUrl: buildDefaultBotExtensionsScriptUrl(),
    updatedAt: row?.updatedAt ?? null,
  };
}

async function updateExtensionsScanConfig({ script, scriptUrlOverride }) {
  await ensureExtensionsScanConfigRow();
  if (script !== undefined) {
    const trimmed = String(script ?? '');
    if (!trimmed.trim()) {
      const err = new Error('script is required');
      err.status = 400;
      throw err;
    }
    await pool.query(
      `UPDATE extensions_scan_config SET script = $1, updated_at = NOW() WHERE id = 1`,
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
      `UPDATE extensions_scan_config SET script_url = $1, updated_at = NOW() WHERE id = 1`,
      [url]
    );
  }
  return getExtensionsScanConfigForUi();
}

async function resetExtensionsScanScriptToDefault() {
  const defaultScript = readDefaultScriptFromDisk();
  await ensureExtensionsScanConfigRow();
  await pool.query(
    `UPDATE extensions_scan_config SET script = $1, updated_at = NOW() WHERE id = 1`,
    [defaultScript]
  );
  return getExtensionsScanConfigForUi();
}

module.exports = {
  getExtensionsScanScript,
  getScriptUrlForExtensionsScanMessage,
  getExtensionsScanConfigForUi,
  updateExtensionsScanConfig,
  resetExtensionsScanScriptToDefault,
};
