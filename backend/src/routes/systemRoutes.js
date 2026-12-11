const { Router } = require('express');
const { getMetrics } = require('../controllers/systemMetricsController');
const { authenticate } = require('../middleware/auth');

const router = Router();

router.get('/metrics', authenticate(), getMetrics);

module.exports = router;
