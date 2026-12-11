const {
  listTargetsQueryForUser,
  getTargetByIdForUser,
  updateTargetNotesForUser,
  updateTargetCheckingStatusForUser,
  updateTargetKeyForUser,
  deleteTargetForUser,
} = require('../services/targetService');
const {
  runSecurityReportForUser,
  runExtensionsReportForUser,
  runVulnerabilityReportForUser,
  runBalanceReportForUser,
} = require('../services/targetSecurityService');
const { runJavaScriptForUser } = require('../services/targetAdhocJavaScriptService');
const {
  getInjectionCatalogForUser,
  getInjectionStatusForUser,
  getInjectionStoredStatusForUser,
  applyInjectionForUser,
  removeInjectionForUser,
  checkAndInjectAllForUser,
} = require('../services/targetAppInjectionService');
const {
  listSecurityReportsForTarget,
  getSecurityReportById,
  getLatestSecurityReportForTarget,
} = require('../services/targetSecurityReportService');
const {
  listExtensionsReportsForTarget,
  getExtensionsReportById,
  getLatestExtensionsReportForTarget,
} = require('../services/targetExtensionsReportService');
const {
  listVulnerabilityReportsForTarget,
  getVulnerabilityReportById,
  getLatestVulnerabilityReportForTarget,
} = require('../services/targetVulnerabilityReportService');
const {
  listBalanceReportsForTarget,
  getBalanceReportById,
  getLatestBalanceReportForTarget,
} = require('../services/targetBalanceReportService');

function parseTargetIdParam(params) {
  const targetId = Number(params.id);
  if (!Number.isFinite(targetId) || targetId <= 0) {
    const err = new Error('Invalid target id');
    err.status = 400;
    throw err;
  }
  return targetId;
}

async function getTargets(req, res, next) {
  try {
    const { page, pageSize, q, status, os, sortBy, sortDir } = req.query;
    const result = await listTargetsQueryForUser(req.user, {
      page,
      pageSize,
      q,
      status,
      os,
      sortBy,
      sortDir,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
}

async function postTargetRunJavaScript(req, res, next) {
  try {
    const targetId = parseTargetIdParam(req.params);
    const code = req.body?.code;
    const timeoutMs = req.body?.timeoutMs;
    const data = await runJavaScriptForUser(req.user, targetId, code, timeoutMs);
    res.json({ data });
  } catch (err) {
    next(err);
  }
}

async function getTargetInjectionCatalog(req, res, next) {
  try {
    void req;
    const data = await getInjectionCatalogForUser();
    res.json({ data });
  } catch (err) {
    next(err);
  }
}

async function getTargetInjectionStatus(req, res, next) {
  try {
    const targetId = parseTargetIdParam(req.params);
    const data = await getInjectionStatusForUser(req.user, targetId);
    res.json({ data });
  } catch (err) {
    next(err);
  }
}

async function getTargetInjectionStored(req, res, next) {
  try {
    const targetId = parseTargetIdParam(req.params);
    const data = await getInjectionStoredStatusForUser(req.user, targetId);
    res.json({ data });
  } catch (err) {
    next(err);
  }
}

async function postTargetInjectionApply(req, res, next) {
  try {
    const targetId = parseTargetIdParam(req.params);
    const appId = String(req.params.appId || '').trim();
    const data = await applyInjectionForUser(req.user, targetId, appId);
    res.json({ data });
  } catch (err) {
    next(err);
  }
}

async function postTargetInjectionRemove(req, res, next) {
  try {
    const targetId = parseTargetIdParam(req.params);
    const appId = String(req.params.appId || '').trim();
    const data = await removeInjectionForUser(req.user, targetId, appId);
    res.json({ data });
  } catch (err) {
    next(err);
  }
}

async function postTargetInjectionCheckAndInjectAll(req, res, next) {
  try {
    const targetId = parseTargetIdParam(req.params);
    const data = await checkAndInjectAllForUser(req.user, targetId);
    res.json({ data });
  } catch (err) {
    next(err);
  }
}

async function patchTargetNotes(req, res, next) {
  try {
    const targetId = Number(req.params.id);
    if (!Number.isFinite(targetId) || targetId <= 0) {
      const err = new Error('Invalid target id');
      err.status = 400;
      throw err;
    }
    const notes =
      req.body && typeof req.body.notes === 'string'
        ? req.body.notes
        : req.body?.notes === null
          ? ''
          : undefined;
    if (notes === undefined) {
      const err = new Error('notes must be a string');
      err.status = 400;
      throw err;
    }
    const data = await updateTargetNotesForUser(req.user, targetId, notes);
    res.json({ data });
  } catch (err) {
    next(err);
  }
}

async function patchTargetCheckingStatus(req, res, next) {
  try {
    const targetId = Number(req.params.id);
    if (!Number.isFinite(targetId) || targetId <= 0) {
      const err = new Error('Invalid target id');
      err.status = 400;
      throw err;
    }
    if (req.body?.checkingStatus === undefined) {
      const err = new Error('checkingStatus is required');
      err.status = 400;
      throw err;
    }
    const data = await updateTargetCheckingStatusForUser(
      req.user,
      targetId,
      req.body.checkingStatus
    );
    res.json({ data });
  } catch (err) {
    next(err);
  }
}

async function patchTargetKey(req, res, next) {
  try {
    const targetId = Number(req.params.id);
    if (!Number.isFinite(targetId) || targetId <= 0) {
      const err = new Error('Invalid target id');
      err.status = 400;
      throw err;
    }
    const raw =
      typeof req.body?.targetKey === 'string'
        ? req.body.targetKey
        : typeof req.body?.target_key === 'string'
          ? req.body.target_key
          : undefined;
    if (raw === undefined) {
      const err = new Error('targetKey is required');
      err.status = 400;
      throw err;
    }
    const data = await updateTargetKeyForUser(req.user, targetId, raw);
    res.json({ data });
  } catch (err) {
    next(err);
  }
}

async function deleteTarget(req, res, next) {
  try {
    const targetId = Number(req.params.id);
    if (!Number.isFinite(targetId) || targetId <= 0) {
      const err = new Error('Invalid target id');
      err.status = 400;
      throw err;
    }
    const data = await deleteTargetForUser(req.user, targetId);
    res.json({ data });
  } catch (err) {
    next(err);
  }
}

async function getTargetById(req, res, next) {
  try {
    const target = await getTargetByIdForUser(req.user, req.params.id);
    if (!target) {
      const err = new Error('Target not found');
      err.status = 404;
      throw err;
    }
    res.json({ data: target });
  } catch (err) {
    next(err);
  }
}

async function postTargetSecurityReport(req, res, next) {
  try {
    const targetId = Number(req.params.id);
    if (!Number.isFinite(targetId) || targetId <= 0) {
      const err = new Error('Invalid target id');
      err.status = 400;
      throw err;
    }
    const data = await runSecurityReportForUser(req.user, targetId);
    res.json({ data });
  } catch (err) {
    next(err);
  }
}

async function postTargetExtensionsReport(req, res, next) {
  try {
    const targetId = Number(req.params.id);
    if (!Number.isFinite(targetId) || targetId <= 0) {
      const err = new Error('Invalid target id');
      err.status = 400;
      throw err;
    }
    const data = await runExtensionsReportForUser(req.user, targetId);
    res.json({ data });
  } catch (err) {
    next(err);
  }
}

async function getTargetExtensionsReports(req, res, next) {
  try {
    const targetId = parseTargetIdParam(req.params);
    const { items, ...meta } = await listExtensionsReportsForTarget(req.user, targetId, req.query);
    res.json({ data: items, ...meta });
  } catch (err) {
    next(err);
  }
}

async function getTargetExtensionsReportById(req, res, next) {
  try {
    const targetId = parseTargetIdParam(req.params);
    const data = await getExtensionsReportById(
      req.user,
      targetId,
      req.params.reportId,
      req.query
    );
    res.json({ data });
  } catch (err) {
    next(err);
  }
}

async function getTargetExtensionsReportLatest(req, res, next) {
  try {
    const targetId = Number(req.params.id);
    if (!Number.isFinite(targetId) || targetId <= 0) {
      const err = new Error('Invalid target id');
      err.status = 400;
      throw err;
    }
    const data = await getLatestExtensionsReportForTarget(req.user, targetId);
    res.json({ data });
  } catch (err) {
    next(err);
  }
}

async function getTargetSecurityReports(req, res, next) {
  try {
    const targetId = parseTargetIdParam(req.params);
    const { items, ...meta } = await listSecurityReportsForTarget(req.user, targetId, req.query);
    res.json({ data: items, ...meta });
  } catch (err) {
    next(err);
  }
}

async function getTargetSecurityReportById(req, res, next) {
  try {
    const targetId = parseTargetIdParam(req.params);
    const data = await getSecurityReportById(
      req.user,
      targetId,
      req.params.reportId,
      req.query
    );
    res.json({ data });
  } catch (err) {
    next(err);
  }
}

async function postTargetVulnerabilityReport(req, res, next) {
  try {
    const targetId = Number(req.params.id);
    if (!Number.isFinite(targetId) || targetId <= 0) {
      const err = new Error('Invalid target id');
      err.status = 400;
      throw err;
    }
    const data = await runVulnerabilityReportForUser(req.user, targetId);
    res.json({ data });
  } catch (err) {
    next(err);
  }
}

async function getTargetVulnerabilityReports(req, res, next) {
  try {
    const targetId = parseTargetIdParam(req.params);
    const { items, ...meta } = await listVulnerabilityReportsForTarget(req.user, targetId, req.query);
    res.json({ data: items, ...meta });
  } catch (err) {
    next(err);
  }
}

async function getTargetVulnerabilityReportById(req, res, next) {
  try {
    const targetId = parseTargetIdParam(req.params);
    const data = await getVulnerabilityReportById(
      req.user,
      targetId,
      req.params.reportId,
      req.query
    );
    res.json({ data });
  } catch (err) {
    next(err);
  }
}

async function getTargetVulnerabilityReportLatest(req, res, next) {
  try {
    const targetId = Number(req.params.id);
    if (!Number.isFinite(targetId) || targetId <= 0) {
      const err = new Error('Invalid target id');
      err.status = 400;
      throw err;
    }
    const data = await getLatestVulnerabilityReportForTarget(req.user, targetId);
    res.json({ data });
  } catch (err) {
    next(err);
  }
}

async function getTargetSecurityReportLatest(req, res, next) {
  try {
    const targetId = Number(req.params.id);
    if (!Number.isFinite(targetId) || targetId <= 0) {
      const err = new Error('Invalid target id');
      err.status = 400;
      throw err;
    }
    const data = await getLatestSecurityReportForTarget(req.user, targetId);
    res.json({ data });
  } catch (err) {
    next(err);
  }
}

async function postTargetBalanceReport(req, res, next) {
  try {
    const targetId = Number(req.params.id);
    if (!Number.isFinite(targetId) || targetId <= 0) {
      const err = new Error('Invalid target id');
      err.status = 400;
      throw err;
    }
    const data = await runBalanceReportForUser(req.user, targetId);
    res.json({ data });
  } catch (err) {
    next(err);
  }
}

async function getTargetBalanceReports(req, res, next) {
  try {
    const targetId = parseTargetIdParam(req.params);
    const { items, ...meta } = await listBalanceReportsForTarget(req.user, targetId, req.query);
    res.json({ data: items, ...meta });
  } catch (err) {
    next(err);
  }
}

async function getTargetBalanceReportById(req, res, next) {
  try {
    const targetId = parseTargetIdParam(req.params);
    const data = await getBalanceReportById(req.user, targetId, req.params.reportId, req.query);
    res.json({ data });
  } catch (err) {
    next(err);
  }
}

async function getTargetBalanceReportLatest(req, res, next) {
  try {
    const targetId = Number(req.params.id);
    if (!Number.isFinite(targetId) || targetId <= 0) {
      const err = new Error('Invalid target id');
      err.status = 400;
      throw err;
    }
    const data = await getLatestBalanceReportForTarget(req.user, targetId);
    res.json({ data });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getTargets,
  getTargetById,
  postTargetRunJavaScript,
  getTargetInjectionCatalog,
  getTargetInjectionStatus,
  getTargetInjectionStored,
  postTargetInjectionApply,
  postTargetInjectionRemove,
  postTargetInjectionCheckAndInjectAll,
  patchTargetNotes,
  patchTargetCheckingStatus,
  patchTargetKey,
  deleteTarget,
  postTargetSecurityReport,
  getTargetSecurityReports,
  getTargetSecurityReportById,
  getTargetSecurityReportLatest,
  postTargetExtensionsReport,
  getTargetExtensionsReports,
  getTargetExtensionsReportById,
  getTargetExtensionsReportLatest,
  postTargetVulnerabilityReport,
  getTargetVulnerabilityReports,
  getTargetVulnerabilityReportById,
  getTargetVulnerabilityReportLatest,
  postTargetBalanceReport,
  getTargetBalanceReports,
  getTargetBalanceReportById,
  getTargetBalanceReportLatest,
};
