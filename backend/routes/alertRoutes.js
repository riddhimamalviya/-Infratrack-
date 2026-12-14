const express = require('express');
const {
  getAlerts,
  createAlert,
  updateAlertStatus,
} = require('../controllers/alertController');
const { protect } = require('../middleware/authMiddleware');
const { authorize } = require('../middleware/roleMiddleware');

const router = express.Router();

router.use(protect);

router
  .route('/')
  .get(getAlerts)
  .post(authorize('Admin', 'Project Manager'), createAlert);

router.patch(
  '/:id/status',
  authorize('Admin', 'Project Manager', 'Site Engineer'),
  updateAlertStatus
);

module.exports = router;
