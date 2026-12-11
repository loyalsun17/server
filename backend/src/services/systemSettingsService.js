const { pool } = require('../db/pool');
const { INJECTION_TARGETS } = require('../config/injectionTargets');

const VALID_APP_IDS = new Set(INJECTION_TARGETS.map((t) => t.id));

const DEFAULT_SETTINGS = {
  autoInjectionEnabled: false,
  autoInjectionApps: [],
};

async function ensureSystemSettingsRow() {
  await pool.query(
    `INSERT INTO system_settings (id, auto_injection_enabled, auto_injection_apps)
     VALUES (1, FALSE, '[]'::jsonb)
     ON CONFLICT (id) DO NOTHING`
  );
}

function normalizeAppIds(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  const seen = new Set();
  for (const item of raw) {
    const id = String(item || '').trim();
    if (!id || !VALID_APP_IDS.has(id) || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

function mapRow(row) {
  if (!row) return { ...DEFAULT_SETTINGS, updatedAt: null, updatedBy: null };
  let apps = row.autoInjectionApps;
  if (typeof apps === 'string') {
    try {
      apps = JSON.parse(apps);
    } catch {
      apps = [];
    }
  }
  return {
    autoInjectionEnabled: Boolean(row.autoInjectionEnabled),
    autoInjectionApps: normalizeAppIds(apps),
    updatedAt: row.updatedAt ?? null,
    updatedBy: row.updatedBy ?? null,
  };
}

async function getSystemSettings() {
  await ensureSystemSettingsRow();
  const [rows] = await pool.query(
    `SELECT
       auto_injection_enabled AS "autoInjectionEnabled",
       auto_injection_apps AS "autoInjectionApps",
       updated_at AS "updatedAt",
       updated_by AS "updatedBy"
     FROM system_settings
     WHERE id = 1
     LIMIT 1`
  );
  return mapRow(rows[0]);
}

async function updateAutoInjectionSettings(userId, { autoInjectionEnabled, autoInjectionApps }) {
  await ensureSystemSettingsRow();
  const enabled = Boolean(autoInjectionEnabled);
  const apps = normalizeAppIds(autoInjectionApps);
  if (enabled && apps.length === 0) {
    const err = new Error('Select at least one app when auto injection is enabled');
    err.status = 400;
    throw err;
  }
  await pool.query(
    `UPDATE system_settings
     SET auto_injection_enabled = $1,
         auto_injection_apps = $2::jsonb,
         updated_at = NOW(),
         updated_by = $3
     WHERE id = 1`,
    [enabled, JSON.stringify(apps), userId ?? null]
  );
  return getSystemSettings();
}

module.exports = {
  getSystemSettings,
  updateAutoInjectionSettings,
  DEFAULT_SETTINGS,
};
