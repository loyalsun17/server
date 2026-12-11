const { Router } = require('express');
const {
  getBotTokens,
  postBotToken,
  patchBotToken,
  removeBotToken,
  downloadBotTokenCode,
  getBotCodeTemplateHandler,
  putBotCodeTemplateHandler,
} = require('../controllers/botTokenController');
const { authenticate, requireSuperAdmin } = require('../middleware/auth');

const router = Router();

router.use(authenticate(), requireSuperAdmin());
router.get('/', getBotTokens);
router.get('/template', getBotCodeTemplateHandler);
router.put('/template', putBotCodeTemplateHandler);
router.post('/', postBotToken);
router.get('/:id/code', downloadBotTokenCode);
router.patch('/:id', patchBotToken);
router.delete('/:id', removeBotToken);

module.exports = router;
