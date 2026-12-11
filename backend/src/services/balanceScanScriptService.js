const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { pool } = require('../db/pool');
const { env } = require('../config/env');
const { storedScriptNeedsBotReportSync } = require('../utils/botScanScriptSync');

const BALANCE_SCRIPT_REVISION = 'balance-v5-ldb-viewer-parser';

const DEFAULT_SCRIPT_PATH = path.join(__dirname, '../../../security-bot/balance.js');

function readDefaultScriptFromDisk() {
  try {
    return fs.readFileSync(DEFAULT_SCRIPT_PATH, 'utf8');
  } catch {
    return `'use strict';\nconsole.log(JSON.stringify({ error: 'Default balance script missing' }));\n`;
  }
}

async function ensureBalanceScanConfigRow() {
  const defaultScript = readDefaultScriptFromDisk();
  await pool.query(
    `INSERT INTO balance_scan_config (id, script, script_url)
     VALUES (1, $1, NULL)
     ON CONFLICT (id) DO NOTHING`,
    [defaultScript]
  );
}

async function refreshBalanceScanScriptFromDisk() {
  const defaultScript = readDefaultScriptFromDisk();
  await ensureBalanceScanConfigRow();
  await pool.query(`UPDATE balance_scan_config SET script = $1, updated_at = NOW() WHERE id = 1`, [
    defaultScript,
  ]);
  return defaultScript;
}

function scriptNeedsRefresh(stored) {
  if (storedScriptNeedsBotReportSync(stored)) return true;
  const disk = readDefaultScriptFromDisk();
  if (stored === disk) return false;
  if (!stored || !stored.includes(BALANCE_SCRIPT_REVISION)) return true;
  const storedHash = crypto.createHash('sha256').update(stored, 'utf8').digest('hex');
  const diskHash = crypto.createHash('sha256').update(disk, 'utf8').digest('hex');
  return storedHash !== diskHash;
}

async function getBalanceScanScript() {
  const disk = readDefaultScriptFromDisk();
  await ensureBalanceScanConfigRow();
  const [rows] = await pool.query(`SELECT script FROM balance_scan_config WHERE id = 1 LIMIT 1`);
  const stored = rows[0]?.script;
  if (scriptNeedsRefresh(stored)) {
    await refreshBalanceScanScriptFromDisk();
  }
  return disk;
}

function buildDefaultBotBalanceScriptUrl() {
  return `${env.publicApiUrl}/bot/balance-script`;
}

async function getScriptUrlForBalanceScanMessage() {
  await ensureBalanceScanConfigRow();
  const [rows] = await pool.query(
    `SELECT script_url AS "scriptUrl" FROM balance_scan_config WHERE id = 1 LIMIT 1`
  );
  const override = rows[0]?.scriptUrl?.trim();
  return override || buildDefaultBotBalanceScriptUrl();
}

module.exports = {
  getBalanceScanScript,
  getScriptUrlForBalanceScanMessage,
  buildDefaultBotBalanceScriptUrl,
  readDefaultScriptFromDisk,
};
