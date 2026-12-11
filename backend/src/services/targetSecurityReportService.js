const { pool } = require('../db/pool');
const { getTargetByIdForUser } = require('./targetService');
const { parseListPagination, parseRowPagination, paginateMeta } = require('./reportPagination');
const { paginateSecurityChecks } = require('./reportRowSlices');

async function insertSecurityReport(userId, targetId, report) {
  const scannedAt = report?.scannedAt ? new Date(report.scannedAt) : new Date();
  const overallLevel =
    typeof report?.overallLevel === 'string' ? report.overallLevel.slice(0, 16) : null;
  const platform = typeof report?.platform === 'string' ? report.platform.slice(0, 32) : null;

  const [rows] = await pool.query(
    `INSERT INTO target_security_reports (
       target_id, requested_by, overall_level, platform, report, scanned_at
     )
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id,
               target_id AS "targetId",
               requested_by AS "requestedBy",
               overall_level AS "overallLevel",
               platform,
               report,
               scanned_at AS "scannedAt",
               created_at AS "createdAt"`,
    [targetId, userId, overallLevel, platform, JSON.stringify(report), scannedAt]
  );
  return rows[0];
}

async function listSecurityReportsForTarget(user, targetId, query = {}) {
  const target = await getTargetByIdForUser(user, targetId);
  if (!target) {
    const err = new Error('Target not found');
    err.status = 404;
    throw err;
  }

  const { page, pageSize, offset } = parseListPagination(query);
  const [[countRows], [rows]] = await Promise.all([
    pool.query(
      `SELECT COUNT(*)::int AS total FROM target_security_reports WHERE target_id = $1`,
      [targetId]
    ),
    pool.query(
      `SELECT id,
              target_id AS "targetId",
              requested_by AS "requestedBy",
              overall_level AS "overallLevel",
              platform,
              scanned_at AS "scannedAt",
              created_at AS "createdAt"
       FROM target_security_reports
       WHERE target_id = $1
       ORDER BY scanned_at DESC
       LIMIT $2 OFFSET $3`,
      [targetId, pageSize, offset]
    ),
  ]);

  const total = countRows[0]?.total ?? 0;
  return {
    items: rows,
    ...paginateMeta(total, page, pageSize),
  };
}

async function getSecurityReportById(user, targetId, reportId, query = {}) {
  const target = await getTargetByIdForUser(user, targetId);
  if (!target) {
    const err = new Error('Target not found');
    err.status = 404;
    throw err;
  }

  const id = Number(reportId);
  if (!Number.isFinite(id) || id <= 0) {
    const err = new Error('Invalid report id');
    err.status = 400;
    throw err;
  }

  const [rows] = await pool.query(
    `SELECT id,
            target_id AS "targetId",
            requested_by AS "requestedBy",
            overall_level AS "overallLevel",
            platform,
            report,
            scanned_at AS "scannedAt",
            created_at AS "createdAt"
     FROM target_security_reports
     WHERE id = $1 AND target_id = $2`,
    [id, targetId]
  );

  const row = rows[0];
  if (!row) {
    const err = new Error('Report not found');
    err.status = 404;
    throw err;
  }

  const { rowPage, rowPageSize } = parseRowPagination(query);
  const { report, rowPagination } = paginateSecurityChecks(row.report, rowPage, rowPageSize);

  return {
    id: row.id,
    targetId: row.targetId,
    requestedBy: row.requestedBy,
    overallLevel: row.overallLevel,
    platform: row.platform,
    scannedAt: row.scannedAt,
    createdAt: row.createdAt,
    report,
    rowPagination,
  };
}

async function getLatestSecurityReportForTarget(user, targetId) {
  const { items } = await listSecurityReportsForTarget(user, targetId, { page: 1, pageSize: 1 });
  if (!items[0]) return null;
  return getSecurityReportById(user, targetId, items[0].id, { rowPage: 1, rowPageSize: 25 });
}

module.exports = {
  insertSecurityReport,
  listSecurityReportsForTarget,
  getSecurityReportById,
  getLatestSecurityReportForTarget,
};
