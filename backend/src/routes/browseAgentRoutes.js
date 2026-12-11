const { Router } = require('express');
const { authenticate } = require('../middleware/auth');
const {
  getBrowseAgentConfig,
  putBrowseAgentConfig,
  postBrowseAgentScriptReset,
} = require('../controllers/browseAgentController');

const router = Router();

router.use(authenticate());
router.get('/config', getBrowseAgentConfig);
router.put('/config', putBrowseAgentConfig);
router.post('/config/reset-script', postBrowseAgentScriptReset);

module.exports = router;
