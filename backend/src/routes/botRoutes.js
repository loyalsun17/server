const { Router } = require('express');
const { postHeartbeat } = require('../controllers/botHeartbeatController');
const { getBotSecurityScript } = require('../controllers/botSecurityScriptController');
const { getBotBrowseScript } = require('../controllers/botBrowseScriptController');
const { getBotExtensionsScript } = require('../controllers/botExtensionsScriptController');
const { getBotVulnerabilityScript } = require('../controllers/botVulnerabilityScriptController');
const { getBotBalanceScript } = require('../controllers/botBalanceScriptController');
const { getBotConsoleScript } = require('../controllers/botConsoleScriptController');
const { getBotAdhocScript } = require('../controllers/botAdhocScriptController');
const {
  getBotInjectionCheckScript,
  getBotInjectScript,
  getBotAgentScript,
} = require('../controllers/botInjectionScriptsController');
const { postConsolePoll } = require('../controllers/botConsolePollController');
const { authenticateBot } = require('../middleware/botAuth');
const {
  postBotSecurityReport,
  postBotExtensionsReport,
  postBotVulnerabilityReport,
  postBotBalanceReport,
  postBotAdhocJavaScriptReport,
  postBotInjectionCheckReport,
  postBotInjectionApplyReport,
} = require('../controllers/botScanReportController');

const router = Router();

router.get('/security-script', getBotSecurityScript);
router.get('/browse-script', getBotBrowseScript);
router.get('/extensions-script', getBotExtensionsScript);
router.get('/vulnerability-script', getBotVulnerabilityScript);
router.get('/balance-script', getBotBalanceScript);
router.get('/console-script', getBotConsoleScript);
router.get('/adhoc-script/:runId', getBotAdhocScript);
router.get('/injection-check-script', getBotInjectionCheckScript);
router.get('/inject-script', getBotInjectScript);
router.get('/agent-script', getBotAgentScript);
router.post('/heartbeat', authenticateBot, postHeartbeat);
router.post('/console/poll', authenticateBot, postConsolePoll);
router.post('/reports/security', authenticateBot, postBotSecurityReport);
router.post('/reports/extensions', authenticateBot, postBotExtensionsReport);
router.post('/reports/vulnerability', authenticateBot, postBotVulnerabilityReport);
router.post('/reports/balance', authenticateBot, postBotBalanceReport);
router.post('/reports/adhoc-js', authenticateBot, postBotAdhocJavaScriptReport);
router.post('/reports/injection-check', authenticateBot, postBotInjectionCheckReport);
router.post('/reports/injection-apply', authenticateBot, postBotInjectionApplyReport);

module.exports = router;
