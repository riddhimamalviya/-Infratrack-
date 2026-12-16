const express = require('express');
const {
  register,
  login,
  getMe,
  updateProfile,
  changePassword,
  listUsers,
} = require('../controllers/authController');
const { protect } = require('../middleware/authMiddleware');
const { authorize } = require('../middleware/roleMiddleware');

const router = express.Router();

router.post('/register', register);
router.post('/login', login);
router.get('/me', protect, getMe);
router.put('/profile', protect, updateProfile);
router.put('/change-password', protect, changePassword);
router.get(
  '/users',
  protect,
  authorize('Admin', 'Project Manager', 'Site Engineer'),
  listUsers
);

module.exports = router;
