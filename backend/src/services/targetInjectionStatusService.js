const { pool } = require('../db/pool');
const { INJECTION_TARGETS } = require('../config/injectionTargets');
const { getTargetByIdForUser } = require('./targetService');

function inferAvailableFromStored(row) {
  const detail = String(row.detail ?? '').toLowerCase();
  if (detail.includes('not found') || detail.includes('not available')) return false;
  if (row.stub_path) return true;
  return row.app_id === 'startup' && detail.length > 0 && !detail.includes('unknown');
}

function rowToStatus(row, meta) {
  return {
    id: row.app_id,
    label: meta?.label ?? row.app_id,
    description: meta?.description ?? '',
    injected: Boolean(row.injected),
    available: inferAvailableFromStored(row),
    detail: row.detail ?? '',
    stubPath: row.stub_path ?? null,
    payloadPath: row.payload_path ?? null,
    markerPath: row.marker_path ?? null,
    installedAt: row.installed_at ? new Date(row.installed_at).toISOString() : null,
    botScriptUrl: row.bot_script_url ?? null,
    checkedAt: row.checked_at ? new Date(row.checked_at).toISOString() : null,
  };
}

async function saveInjectionStatusForTarget(targetId, report) {
  const targets = Array.isArray(report?.targets) ? report.targets : [];
  const defaultCheckedAt = report?.checkedAt
    ? new Date(report.checkedAt)
    : new Date();

  for (const t of targets) {
    const appId = String(t?.id || '').trim();
    if (!appId) continue;
    const checkedAt = t.checkedAt ? new Date(t.checkedAt) : defaultCheckedAt;
    const installedAt = t.installedAt ? new Date(t.installedAt) : null;

    await pool.query(
      `INSERT INTO target_injection_status (
         target_id, app_id, injected, detail,
         stub_path, payload_path, marker_path,
         installed_at, bot_script_url, checked_at, updated_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, NOW())
       ON CONFLICT (target_id, app_id) DO UPDATE SET
         injected = EXCLUDED.injected,
         detail = EXCLUDED.detail,
         stub_path = EXCLUDED.stub_path,
         payload_path = EXCLUDED.payload_path,
         marker_path = EXCLUDED.marker_path,
         installed_at = EXCLUDED.installed_at,
         bot_script_url = EXCLUDED.bot_script_url,
         checked_at = EXCLUDED.checked_at,
         updated_at = NOW()`,
      [
        targetId,
        appId,
        Boolean(t.injected),
        t.detail ?? null,
        t.stubPath ?? null,
        t.payloadPath ?? null,
        t.markerPath ?? null,
        installedAt,
        t.botScriptUrl ?? null,
        checkedAt,
      ]
    );
  }
}

async function getStoredInjectionStatusForUser(user, targetId) {
  const target = await getTargetByIdForUser(user, targetId);
  if (!target) {
    const err = new Error('Target not found');
    err.status = 404;
    throw err;
  }

  const [rows] = await pool.query(
    `SELECT app_id, injected, detail, stub_path, payload_path, marker_path,
            installed_at, bot_script_url, checked_at
     FROM target_injection_status
     WHERE target_id = $1
     ORDER BY app_id ASC`,
    [target.id]
  );

  const metaById = new Map(INJECTION_TARGETS.map((m) => [m.id, m]));
  const byApp = new Map(rows.map((r) => [r.app_id, r]));

  let checkedAt = null;
  for (const r of rows) {
    if (!r.checked_at) continue;
    const ts = new Date(r.checked_at).toISOString();
    if (!checkedAt || ts > checkedAt) checkedAt = ts;
  }

  const targets = INJECTION_TARGETS.map((meta) => {
    const row = byApp.get(meta.id);
    if (!row) {
      return {
        ...meta,
        injected: false,
        available: false,
        detail: 'Not checked yet',
        stubPath: null,
        payloadPath: null,
        markerPath: null,
        installedAt: null,
        botScriptUrl: null,
        checkedAt: null,
      };
    }
    return rowToStatus(row, meta);
  });

  return {
    targetId: target.id,
    checkedAt,
    saved: rows.length > 0,
    targets,
  };
}

module.exports = {
  saveInjectionStatusForTarget,
  getStoredInjectionStatusForUser,
};
