const { Router } = require('express');
const { authenticate } = require('../middleware/auth');
const {
  getSecurityScanConfig,
  putSecurityScanConfig,
  postSecurityScanScriptReset,
} = require('../controllers/securityScanController');

const router = Router();

router.use(authenticate());
router.get('/config', getSecurityScanConfig);
router.put('/config', putSecurityScanConfig);
router.post('/config/reset-script', postSecurityScanScriptReset);

module.exports = router;
