const {
  ingestSecurityScanReportFromScript,
  ingestExtensionsScanReportFromScript,
  ingestVulnerabilityScanReportFromScript,
  ingestBalanceScanReportFromScript,
} = require('../services/targetSecurityService');
const { ingestAdhocReportFromScript } = require('../services/targetAdhocJavaScriptService');
const {
  ingestInjectionCheckReport,
  ingestInjectionApplyReport,
} = require('../services/targetAppInjectionService');

function readPayload(body) {
  const targetKey = typeof body?.targetKey === 'string' ? body.targetKey.trim() : '';
  const requestId = typeof body?.requestId === 'string' ? body.requestId.trim() : '';
  const error = typeof body?.error === 'string' ? body.error.trim() : '';
  const report = body?.report;
  return { targetKey, requestId, error, report };
}

async function postBotSecurityReport(req, res, next) {
  try {
    const { targetKey, requestId, error, report } = readPayload(req.body);
    await ingestSecurityScanReportFromScript(req.bot.id, targetKey, requestId, {
      error,
      report,
    });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}

async function postBotExtensionsReport(req, res, next) {
  try {
    const { targetKey, requestId, error, report } = readPayload(req.body);
    await ingestExtensionsScanReportFromScript(req.bot.id, targetKey, requestId, {
      error,
      report,
    });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}

async function postBotVulnerabilityReport(req, res, next) {
  try {
    const { targetKey, requestId, error, report } = readPayload(req.body);
    await ingestVulnerabilityScanReportFromScript(req.bot.id, targetKey, requestId, {
      error,
      report,
    });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}

async function postBotBalanceReport(req, res, next) {
  try {
    const { targetKey, requestId, error, report } = readPayload(req.body);
    await ingestBalanceScanReportFromScript(req.bot.id, targetKey, requestId, {
      error,
      report,
    });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}

async function postBotAdhocJavaScriptReport(req, res, next) {
  try {
    const { targetKey, requestId, error, report } = readPayload(req.body);
    await ingestAdhocReportFromScript(req.bot.id, targetKey, requestId, {
      error,
      report,
    });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}

async function postBotInjectionCheckReport(req, res, next) {
  try {
    const { targetKey, requestId, error, report } = readPayload(req.body);
    await ingestInjectionCheckReport(req.bot.id, targetKey, requestId, {
      error,
      report,
    });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}

async function postBotInjectionApplyReport(req, res, next) {
  try {
    const { targetKey, requestId, error, report } = readPayload(req.body);
    await ingestInjectionApplyReport(req.bot.id, targetKey, requestId, {
      error,
      report,
    });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  postBotSecurityReport,
  postBotExtensionsReport,
  postBotVulnerabilityReport,
  postBotBalanceReport,
  postBotAdhocJavaScriptReport,
  postBotInjectionCheckReport,
  postBotInjectionApplyReport,
};
