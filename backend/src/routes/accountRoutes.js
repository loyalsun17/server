const { Router } = require('express');
const { authenticate } = require('../middleware/auth');
const {
  getSecurity,
  postChangePassword,
  postTwoFactorSetup,
  postTwoFactorConfirm,
  postTwoFactorDisable,
  putTelegramSettings,
  deleteTelegramSettings,
  putNotificationPreferences,
  putThemeAppearance,
} = require('../controllers/accountController');

const router = Router();

router.use(authenticate());

router.get('/security', getSecurity);
router.post('/password', postChangePassword);
router.post('/2fa/setup', postTwoFactorSetup);
router.post('/2fa/confirm', postTwoFactorConfirm);
router.post('/2fa/disable', postTwoFactorDisable);
router.put('/telegram', putTelegramSettings);
router.delete('/telegram', deleteTelegramSettings);
router.put('/notifications', putNotificationPreferences);
router.put('/appearance', putThemeAppearance);

module.exports = router;
