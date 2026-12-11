const { Router } = require('express');
const { postLogin, postLoginTwoFactor, getMe } = require('../controllers/authController');
const { authenticate } = require('../middleware/auth');

const router = Router();

router.post('/login', postLogin);
router.post('/login/2fa', postLoginTwoFactor);
router.get('/me', authenticate(), getMe);

module.exports = router;
