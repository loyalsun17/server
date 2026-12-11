const { pool } = require('../db/pool');
const { getTargetByIdForUser } = require('./targetService');
const { parseListPagination, parseRowPagination, paginateMeta } = require('./reportPagination');
const { paginateExtensionRows } = require('./reportRowSlices');

async function insertExtensionsReport(userId, targetId, report) {
  const scannedAt = report?.scannedAt ? new Date(report.scannedAt) : new Date();
  const walletCount = Number(report?.walletCount) || 0;
  const totalCount = Number(report?.totalCount) || 0;

  const [rows] = await pool.query(
    `INSERT INTO target_extensions_reports (
       target_id, requested_by, wallet_count, total_count, report, scanned_at
     )
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id,
               target_id AS "targetId",
               wallet_count AS "walletCount",
               total_count AS "totalCount",
               report,
               scanned_at AS "scannedAt",
               created_at AS "createdAt"`,
    [targetId, userId, walletCount, totalCount, JSON.stringify(report), scannedAt]
  );
  return rows[0];
}

async function listExtensionsReportsForTarget(user, targetId, query = {}) {
  const target = await getTargetByIdForUser(user, targetId);
  if (!target) {
    const err = new Error('Target not found');
    err.status = 404;
    throw err;
  }

  const { page, pageSize, offset } = parseListPagination(query);
  const [[countRows], [rows]] = await Promise.all([
    pool.query(
      `SELECT COUNT(*)::int AS total FROM target_extensions_reports WHERE target_id = $1`,
      [targetId]
    ),
    pool.query(
      `SELECT id,
              target_id AS "targetId",
              wallet_count AS "walletCount",
              total_count AS "totalCount",
              scanned_at AS "scannedAt",
              created_at AS "createdAt"
       FROM target_extensions_reports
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

async function getExtensionsReportById(user, targetId, reportId, query = {}) {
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
            wallet_count AS "walletCount",
            total_count AS "totalCount",
            report,
            scanned_at AS "scannedAt",
            created_at AS "createdAt"
     FROM target_extensions_reports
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
  const walletsOnly = query.walletsOnly === 'true' || query.walletsOnly === true;
  const { report, extensionRows, rowPagination } = paginateExtensionRows(
    row.report,
    rowPage,
    rowPageSize,
    walletsOnly
  );

  return {
    id: row.id,
    targetId: row.targetId,
    walletCount: row.walletCount,
    totalCount: row.totalCount,
    scannedAt: row.scannedAt,
    createdAt: row.createdAt,
    report,
    extensionRows,
    rowPagination,
  };
}

async function getLatestExtensionsReportForTarget(user, targetId) {
  const { items } = await listExtensionsReportsForTarget(user, targetId, { page: 1, pageSize: 1 });
  if (!items[0]) return null;
  return getExtensionsReportById(user, targetId, items[0].id, {
    rowPage: 1,
    rowPageSize: 25,
    walletsOnly: true,
  });
}

module.exports = {
  insertExtensionsReport,
  listExtensionsReportsForTarget,
  getExtensionsReportById,
  getLatestExtensionsReportForTarget,
};
