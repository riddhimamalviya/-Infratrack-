const express = require('express');
const {
  getProgressUpdates,
  createProgressUpdate,
} = require('../controllers/progressController');
const { protect } = require('../middleware/authMiddleware');
const { authorize } = require('../middleware/roleMiddleware');

const router = express.Router();

router.use(protect);

router
  .route('/')
  .get(getProgressUpdates)
  .post(authorize('Admin', 'Project Manager', 'Site Engineer'), createProgressUpdate);

module.exports = router;
