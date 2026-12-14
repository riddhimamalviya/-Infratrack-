const express = require('express');
const { register, login, getMe, listUsers } = require('../controllers/authController');
const { protect } = require('../middleware/authMiddleware');
const { authorize } = require('../middleware/roleMiddleware');

const router = express.Router();

router.post('/register', register);
router.post('/login', login);
router.get('/me', protect, getMe);
router.get(
  '/users',
  protect,
  authorize('Admin', 'Project Manager', 'Site Engineer'),
  listUsers
);

module.exports = router;
