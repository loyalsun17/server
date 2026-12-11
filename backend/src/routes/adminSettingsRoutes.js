const { Router } = require('express');
const { getAdminSettings, patchAdminSettings } = require('../controllers/adminSettingsController');
const { authenticate, requireSuperAdmin } = require('../middleware/auth');

const router = Router();

router.use(authenticate(), requireSuperAdmin());
router.get('/', getAdminSettings);
router.patch('/', patchAdminSettings);

module.exports = router;
