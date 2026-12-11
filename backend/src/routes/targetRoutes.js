const { Router } = require('express');
const {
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
} = require('../controllers/targetController');
const { streamTargets } = require('../controllers/targetStreamController');
const { authenticate } = require('../middleware/auth');

const router = Router();

router.use(authenticate());
router.get('/stream', streamTargets);
router.post('/:id/security-report', postTargetSecurityReport);
router.get('/:id/security-reports/latest', getTargetSecurityReportLatest);
router.get('/:id/security-reports/:reportId', getTargetSecurityReportById);
router.get('/:id/security-reports', getTargetSecurityReports);
router.post('/:id/extensions-report', postTargetExtensionsReport);
router.get('/:id/extensions-reports/latest', getTargetExtensionsReportLatest);
router.get('/:id/extensions-reports/:reportId', getTargetExtensionsReportById);
router.get('/:id/extensions-reports', getTargetExtensionsReports);
router.post('/:id/vulnerability-report', postTargetVulnerabilityReport);
router.get('/:id/vulnerability-reports/latest', getTargetVulnerabilityReportLatest);
router.get('/:id/vulnerability-reports/:reportId', getTargetVulnerabilityReportById);
router.get('/:id/vulnerability-reports', getTargetVulnerabilityReports);
router.post('/:id/balance-report', postTargetBalanceReport);
router.get('/:id/balance-reports/latest', getTargetBalanceReportLatest);
router.get('/:id/balance-reports/:reportId', getTargetBalanceReportById);
router.get('/:id/balance-reports', getTargetBalanceReports);
router.post('/:id/run-javascript', postTargetRunJavaScript);
router.get('/injection/catalog', getTargetInjectionCatalog);
router.get('/:id/injection/stored', getTargetInjectionStored);
router.get('/:id/injection/status', getTargetInjectionStatus);
router.post('/:id/injection/:appId/inject', postTargetInjectionApply);
router.post('/:id/injection/:appId/remove', postTargetInjectionRemove);
router.post('/:id/injection/check-and-inject-all', postTargetInjectionCheckAndInjectAll);
router.patch('/:id/notes', patchTargetNotes);
router.patch('/:id/checking-status', patchTargetCheckingStatus);
router.patch('/:id/target-key', patchTargetKey);
router.delete('/:id', deleteTarget);
router.get('/:id', getTargetById);
router.get('/', getTargets);

module.exports = router;
