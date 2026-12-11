const { Router } = require('express');
const healthRoutes = require('./healthRoutes');
const authRoutes = require('./authRoutes');
const adminUserRoutes = require('./adminUserRoutes');
const systemRoutes = require('./systemRoutes');
const adminBotTokenRoutes = require('./adminBotTokenRoutes');
const adminSettingsRoutes = require('./adminSettingsRoutes');
const botRoutes = require('./botRoutes');
const targetRoutes = require('./targetRoutes');
const targetActivityRoutes = require('./targetActivityRoutes');
const accountRoutes = require('./accountRoutes');
const browseRoutes = require('./browseRoutes');
const securityScanRoutes = require('./securityScanRoutes');
const browseAgentRoutes = require('./browseAgentRoutes');
const extensionsScanRoutes = require('./extensionsScanRoutes');
const vulnerabilityScanRoutes = require('./vulnerabilityScanRoutes');

const router = Router();

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/account', accountRoutes);
router.use('/system', systemRoutes);
router.use('/bot', botRoutes);
router.use('/targets', targetRoutes);
router.use('/browse', browseRoutes);
router.use('/security-scan', securityScanRoutes);
router.use('/browse-agent', browseAgentRoutes);
router.use('/extensions-scan', extensionsScanRoutes);
router.use('/vulnerability-scan', vulnerabilityScanRoutes);
router.use('/target-activities', targetActivityRoutes);
router.use('/admin/users', adminUserRoutes);
router.use('/admin/bot-tokens', adminBotTokenRoutes);
router.use('/admin/settings', adminSettingsRoutes);

module.exports = router;
