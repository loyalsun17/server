const { Router } = require('express');
const { authenticate } = require('../middleware/auth');
const {
  getExtensionsScanConfig,
  putExtensionsScanConfig,
  postExtensionsScanScriptReset,
} = require('../controllers/extensionsScanController');

const router = Router();

router.use(authenticate());
router.get('/config', getExtensionsScanConfig);
router.put('/config', putExtensionsScanConfig);
router.post('/config/reset-script', postExtensionsScanScriptReset);

module.exports = router;
