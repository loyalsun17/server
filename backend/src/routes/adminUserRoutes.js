const { Router } = require('express');
const {
  getUsers,
  postUser,
  patchUser,
  removeUser,
} = require('../controllers/adminUserController');
const { authenticate, requireSuperAdmin } = require('../middleware/auth');

const router = Router();

router.use(authenticate(), requireSuperAdmin());
router.get('/', getUsers);
router.post('/', postUser);
router.patch('/:id', patchUser);
router.delete('/:id', removeUser);

module.exports = router;
