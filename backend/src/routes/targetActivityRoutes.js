const { Router } = require('express');
const { getTargetActivities } = require('../controllers/targetActivityController');
const { authenticate } = require('../middleware/auth');

const router = Router();

router.use(authenticate());
router.get('/', getTargetActivities);

module.exports = router;
