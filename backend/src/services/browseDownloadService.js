const fs = require('fs');
const path = require('path');
const { pool } = require('../db/pool');
const { fetchRemoteFileForUser } = require('./targetBrowseService');
const { getTargetByIdForUser } = require('./targetService');

const STORAGE_ROOT = path.join(__dirname, '../../data/browse-downloads');

/** @type {Set<number>} */
const activeJobs = new Set();

function ensureStorageRoot() {
  fs.mkdirSync(STORAGE_ROOT, { recursive: true });
}

function safeFileName(name) {
  const base = path.basename(String(name || 'download')).replace(/[^\w.\- ()[\]]+/g, '_');
  return base.slice(0, 200) || 'download';
}

function storageRelPath(userId, downloadId, fileName) {
  return path.join(String(userId), `${downloadId}-${fileName}`);
}

function storageAbsPath(rel) {
  return path.join(STORAGE_ROOT, rel);
}

function toNum(value) {
  if (value == null || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function normalizeDownloadRow(row) {
  return {
    ...row,
    sizeBytes: toNum(row.sizeBytes),
    bytesReceived: toNum(row.bytesReceived) ?? 0,
  };
}

async function listDownloadsForUser(userId) {
  const [rows] = await pool.query(
    `SELECT d.id,
            d.target_id AS "targetId",
            d.source_path AS "sourcePath",
            d.file_name AS "fileName",
            d.size_bytes AS "sizeBytes",
            d.bytes_received AS "bytesReceived",
            d.status,
            d.error_message AS "errorMessage",
            d.created_at AS "createdAt",
            d.completed_at AS "completedAt",
            t.hostname,
            t.display_name AS "displayName"
     FROM browse_downloads d
     JOIN bot_targets t ON t.id = d.target_id
     WHERE d.user_id = $1
     ORDER BY d.created_at DESC
     LIMIT 200`,
    [userId]
  );
  return rows.map(normalizeDownloadRow);
}

async function getDownloadForUser(userId, downloadId) {
  const [rows] = await pool.query(
    `SELECT d.id,
            d.user_id AS "userId",
            d.target_id AS "targetId",
            d.source_path AS "sourcePath",
            d.file_name AS "fileName",
            d.size_bytes AS "sizeBytes",
            d.bytes_received AS "bytesReceived",
            d.status,
            d.error_message AS "errorMessage",
            d.storage_path AS "storagePath",
            d.created_at AS "createdAt",
            d.completed_at AS "completedAt"
     FROM browse_downloads d
     WHERE d.id = $1 AND d.user_id = $2
     LIMIT 1`,
    [downloadId, userId]
  );
  return rows[0] ?? null;
}

async function updateDownloadProgress(id, bytesReceived, sizeBytes) {
  await pool.query(
    `UPDATE browse_downloads
     SET bytes_received = $2,
         size_bytes = COALESCE($3, size_bytes),
         updated_at = NOW()
     WHERE id = $1`,
    [id, bytesReceived, sizeBytes ?? null]
  );
}

async function markDownloadFailed(id, message) {
  await pool.query(
    `UPDATE browse_downloads
     SET status = 'failed',
         error_message = $2,
         updated_at = NOW()
     WHERE id = $1`,
    [id, message.slice(0, 2000)]
  );
}

async function markDownloadCompleted(id, storagePath, sizeBytes) {
  await pool.query(
    `UPDATE browse_downloads
     SET status = 'completed',
         storage_path = $2,
         size_bytes = COALESCE($3, size_bytes),
         bytes_received = COALESCE($3, bytes_received),
         completed_at = NOW(),
         updated_at = NOW()
     WHERE id = $1`,
    [id, storagePath, sizeBytes ?? null]
  );
}

async function runDownloadJob(downloadId, user) {
  if (activeJobs.has(downloadId)) return;
  activeJobs.add(downloadId);
  const userId = user.id;

  try {
    const row = await getDownloadForUser(userId, downloadId);
    if (!row || row.status !== 'queued') return;

    await pool.query(
      `UPDATE browse_downloads SET status = 'downloading', updated_at = NOW() WHERE id = $1`,
      [downloadId]
    );

    ensureStorageRoot();
    const rel = storageRelPath(userId, downloadId, row.fileName);
    const abs = storageAbsPath(rel);
    fs.mkdirSync(path.dirname(abs), { recursive: true });

    const writeStream = fs.createWriteStream(abs);

    try {
      const result = await fetchRemoteFileForUser(
        user,
        row.targetId,
        row.sourcePath,
        writeStream,
        (received, total) => {
          void updateDownloadProgress(downloadId, received, total);
        }
      );
      let finalSize = toNum(result.size) ?? toNum(result.bytes);
      try {
        finalSize = fs.statSync(abs).size;
      } catch {
        /* keep streamed size */
      }
      await markDownloadCompleted(downloadId, rel, finalSize);
    } catch (err) {
      try {
        writeStream.destroy();
      } catch {
        /* ignore */
      }
      try {
        fs.unlinkSync(abs);
      } catch {
        /* ignore */
      }
      await markDownloadFailed(
        downloadId,
        err instanceof Error ? err.message : 'Download failed'
      );
    }
  } finally {
    activeJobs.delete(downloadId);
  }
}

async function queueDownloadForUser(user, targetId, sourcePath, sizeBytesHint, isDir = false) {
  const pathStr = typeof sourcePath === 'string' ? sourcePath.trim() : '';
  if (!pathStr) {
    const err = new Error('path is required');
    err.status = 400;
    throw err;
  }

  const target = await getTargetByIdForUser(user, targetId);
  if (!target) {
    const err = new Error('Target not found');
    err.status = 404;
    throw err;
  }

  let fileName = safeFileName(path.basename(pathStr.replace(/[\\/]+$/, '') || pathStr));
  if (isDir && !/\.zip$/i.test(fileName)) {
    fileName = `${fileName}.zip`;
  }
  const hintedSize = toNum(sizeBytesHint);

  const [rows] = await pool.query(
    `INSERT INTO browse_downloads (user_id, target_id, source_path, file_name, status, size_bytes)
     VALUES ($1, $2, $3, $4, 'queued', $5)
     RETURNING id,
               target_id AS "targetId",
               source_path AS "sourcePath",
               file_name AS "fileName",
               size_bytes AS "sizeBytes",
               bytes_received AS "bytesReceived",
               status,
               created_at AS "createdAt"`,
    [user.id, targetId, pathStr, fileName, hintedSize]
  );

  const created = normalizeDownloadRow(rows[0]);
  setImmediate(() => {
    void runDownloadJob(created.id, user);
  });

  return created;
}

function resolveDownloadFilePath(record) {
  if (!record?.storagePath || record.status !== 'completed') return null;
  const abs = storageAbsPath(record.storagePath);
  if (!abs.startsWith(STORAGE_ROOT)) return null;
  if (!fs.existsSync(abs)) return null;
  return abs;
}

module.exports = {
  listDownloadsForUser,
  getDownloadForUser,
  queueDownloadForUser,
  resolveDownloadFilePath,
};
