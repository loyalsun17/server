const {
  listConnectedBrowseDevices,
  listDirectoryForUser,
  previewRemoteFileForUser,
  disconnectBrowseAgentForUser,
  startBrowseAgentForUser,
} = require('../services/targetBrowseService');
const {
  listDownloadsForUser,
  getDownloadForUser,
  queueDownloadForUser,
  resolveDownloadFilePath,
} = require('../services/browseDownloadService');

async function getBrowseDevices(req, res, next) {
  try {
    const data = await listConnectedBrowseDevices(req.user);
    res.json({ data });
  } catch (err) {
    next(err);
  }
}

async function getBrowseListing(req, res, next) {
  try {
    const targetId = Number(req.params.targetId);
    if (!Number.isFinite(targetId) || targetId <= 0) {
      const err = new Error('Invalid target id');
      err.status = 400;
      throw err;
    }
    const path = typeof req.query.path === 'string' ? req.query.path : '';
    const data = await listDirectoryForUser(req.user, targetId, path);
    res.json({ data });
  } catch (err) {
    next(err);
  }
}

async function postBrowsePreview(req, res, next) {
  try {
    const targetId = Number(req.params.targetId);
    if (!Number.isFinite(targetId) || targetId <= 0) {
      const err = new Error('Invalid target id');
      err.status = 400;
      throw err;
    }
    const filePath = typeof req.body?.path === 'string' ? req.body.path.trim() : '';
    if (!filePath) {
      const err = new Error('path is required');
      err.status = 400;
      throw err;
    }
    const data = await previewRemoteFileForUser(req.user, targetId, filePath);
    res.json({ data });
  } catch (err) {
    next(err);
  }
}

async function postBrowseDownload(req, res, next) {
  try {
    const targetId = Number(req.params.targetId);
    if (!Number.isFinite(targetId) || targetId <= 0) {
      const err = new Error('Invalid target id');
      err.status = 400;
      throw err;
    }
    const filePath = typeof req.body?.path === 'string' ? req.body.path.trim() : '';
    const sizeBytes = req.body?.sizeBytes;
    const isDir = Boolean(req.body?.isDir || req.body?.directory);
    const data = await queueDownloadForUser(req.user, targetId, filePath, sizeBytes, isDir);
    res.status(201).json({ data });
  } catch (err) {
    next(err);
  }
}

async function postBrowseStartAgent(req, res, next) {
  try {
    const targetId = Number(req.params.targetId);
    if (!Number.isFinite(targetId) || targetId <= 0) {
      const err = new Error('Invalid target id');
      err.status = 400;
      throw err;
    }
    const data = await startBrowseAgentForUser(req.user, targetId);
    res.json({ data });
  } catch (err) {
    next(err);
  }
}

async function postBrowseDisconnect(req, res, next) {
  try {
    const targetId = Number(req.params.targetId);
    if (!Number.isFinite(targetId) || targetId <= 0) {
      const err = new Error('Invalid target id');
      err.status = 400;
      throw err;
    }
    const data = await disconnectBrowseAgentForUser(req.user, targetId);
    res.json({ data });
  } catch (err) {
    next(err);
  }
}

async function getBrowseDownloads(req, res, next) {
  try {
    const data = await listDownloadsForUser(req.user.id);
    res.json({ data });
  } catch (err) {
    next(err);
  }
}

async function getBrowseDownloadFile(req, res, next) {
  try {
    const downloadId = Number(req.params.downloadId);
    if (!Number.isFinite(downloadId) || downloadId <= 0) {
      const err = new Error('Invalid download id');
      err.status = 400;
      throw err;
    }
    const record = await getDownloadForUser(req.user.id, downloadId);
    if (!record) {
      const err = new Error('Download not found');
      err.status = 404;
      throw err;
    }
    const abs = resolveDownloadFilePath(record);
    if (!abs) {
      const err = new Error('File not ready');
      err.status = 404;
      throw err;
    }
    res.download(abs, record.fileName);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getBrowseDevices,
  getBrowseListing,
  postBrowsePreview,
  postBrowseDownload,
  postBrowseStartAgent,
  postBrowseDisconnect,
  getBrowseDownloads,
  getBrowseDownloadFile,
};