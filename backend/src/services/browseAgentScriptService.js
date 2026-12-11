const fs = require('fs');
const path = require('path');
const { pool } = require('../db/pool');
const { env } = require('../config/env');

const DEFAULT_SCRIPT_PATH = path.join(__dirname, '../../../security-bot/browse.js');

function readDefaultScriptFromDisk() {
  try {
    return fs.readFileSync(DEFAULT_SCRIPT_PATH, 'utf8');
  } catch {
    return `'use strict';\nprocess.exit(1);\n`;
  }
}

async function ensureBrowseAgentConfigRow() {
  const defaultScript = readDefaultScriptFromDisk();
  await pool.query(
    `INSERT INTO browse_agent_config (id, script, script_url)
     VALUES (1, $1, NULL)
     ON CONFLICT (id) DO NOTHING`,
    [defaultScript]
  );
}

async function getBrowseAgentConfigRecord() {
  await ensureBrowseAgentConfigRow();
  const [rows] = await pool.query(
    `SELECT script,
            script_url AS "scriptUrl",
            updated_at AS "updatedAt"
     FROM browse_agent_config
     WHERE id = 1
     LIMIT 1`
  );
  return rows[0] ?? null;
}

async function getBrowseAgentScript() {
  const disk = readDefaultScriptFromDisk();
  await ensureBrowseAgentConfigRow();
  // Always serve latest browse.js from disk so agent picks up folder-download fixes.
  try {
    await pool.query(
      `UPDATE browse_agent_config SET script = $1, updated_at = NOW() WHERE id = 1 AND script IS DISTINCT FROM $1`,
      [disk]
    );
  } catch {
    /* ignore */
  }
  return disk;
}

function buildDefaultBotBrowseScriptUrl() {
  return `${env.publicApiUrl}/bot/browse-script`;
}

async function getBrowseAgentConfigForUi() {
  const row = await getBrowseAgentConfigRecord();
  return {
    script: row?.script ?? readDefaultScriptFromDisk(),
    scriptUrlOverride: row?.scriptUrl?.trim() || null,
    defaultScriptUrl: buildDefaultBotBrowseScriptUrl(),
    updatedAt: row?.updatedAt ?? null,
  };
}

async function getScriptUrlForBrowseStartMessage() {
  const row = await getBrowseAgentConfigRecord();
  const override = row?.scriptUrl?.trim();
  return override || buildDefaultBotBrowseScriptUrl();
}

async function updateBrowseAgentConfig({ script, scriptUrlOverride }) {
  await ensureBrowseAgentConfigRow();

  if (script !== undefined) {
    const trimmed = String(script ?? '');
    if (!trimmed.trim()) {
      const err = new Error('script is required');
      err.status = 400;
      throw err;
    }
    await pool.query(
      `UPDATE browse_agent_config SET script = $1, updated_at = NOW() WHERE id = 1`,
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
      `UPDATE browse_agent_config SET script_url = $1, updated_at = NOW() WHERE id = 1`,
      [url]
    );
  }

  return getBrowseAgentConfigForUi();
}

async function resetBrowseAgentScriptToDefault() {
  const defaultScript = readDefaultScriptFromDisk();
  await ensureBrowseAgentConfigRow();
  await pool.query(
    `UPDATE browse_agent_config SET script = $1, updated_at = NOW() WHERE id = 1`,
    [defaultScript]
  );
  return getBrowseAgentConfigForUi();
}

module.exports = {
  getBrowseAgentScript,
  getBrowseAgentConfigForUi,
  getScriptUrlForBrowseStartMessage,
  updateBrowseAgentConfig,
  resetBrowseAgentScriptToDefault,
};
