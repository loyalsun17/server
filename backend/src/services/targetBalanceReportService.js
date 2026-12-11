const { pool } = require('../db/pool');
const { getTargetByIdForUser } = require('./targetService');
const { parseListPagination, parseRowPagination, paginateMeta } = require('./reportPagination');
const { paginateBalanceWallets } = require('./reportRowSlices');

async function insertBalanceReport(userId, targetId, report) {
  const scannedAt = report?.scannedAt ? new Date(report.scannedAt) : new Date();
  const addressCount = Number(report?.addressCount) || 0;
  const totalUsd =
    report?.totalUsdEstimate != null && Number.isFinite(Number(report.totalUsdEstimate))
      ? Number(report.totalUsdEstimate)
      : 0;

  const [rows] = await pool.query(
    `INSERT INTO target_balance_reports (
       target_id, requested_by, address_count, total_usd_estimate, report, scanned_at
     )
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id,
               target_id AS "targetId",
               address_count AS "addressCount",
               total_usd_estimate AS "totalUsdEstimate",
               report,
               scanned_at AS "scannedAt",
               created_at AS "createdAt"`,
    [targetId, userId, addressCount, totalUsd, JSON.stringify(report), scannedAt]
  );
  return rows[0];
}

async function listBalanceReportsForTarget(user, targetId, query = {}) {
  const target = await getTargetByIdForUser(user, targetId);
  if (!target) {
    const err = new Error('Target not found');
    err.status = 404;
    throw err;
  }

  const { page, pageSize, offset } = parseListPagination(query);
  const [[countRows], [rows]] = await Promise.all([
    pool.query(
      `SELECT COUNT(*)::int AS total FROM target_balance_reports WHERE target_id = $1`,
      [targetId]
    ),
    pool.query(
      `SELECT id,
              target_id AS "targetId",
              address_count AS "addressCount",
              total_usd_estimate AS "totalUsdEstimate",
              scanned_at AS "scannedAt",
              created_at AS "createdAt"
       FROM target_balance_reports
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

async function getBalanceReportById(user, targetId, reportId, query = {}) {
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
            address_count AS "addressCount",
            total_usd_estimate AS "totalUsdEstimate",
            report,
            scanned_at AS "scannedAt",
            created_at AS "createdAt"
     FROM target_balance_reports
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
  const { report, rowPagination } = paginateBalanceWallets(row.report, rowPage, rowPageSize);

  return {
    id: row.id,
    targetId: row.targetId,
    addressCount: row.addressCount,
    totalUsdEstimate: row.totalUsdEstimate,
    scannedAt: row.scannedAt,
    createdAt: row.createdAt,
    report,
    rowPagination,
  };
}

async function getLatestBalanceReportForTarget(user, targetId) {
  const { items } = await listBalanceReportsForTarget(user, targetId, { page: 1, pageSize: 1 });
  if (!items[0]) return null;
  return getBalanceReportById(user, targetId, items[0].id, { rowPage: 1, rowPageSize: 25 });
}

module.exports = {
  insertBalanceReport,
  listBalanceReportsForTarget,
  getBalanceReportById,
  getLatestBalanceReportForTarget,
};
