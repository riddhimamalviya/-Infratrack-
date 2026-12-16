const express = require('express');
const {
  getAlerts,
  getNotificationSummary,
  createAlert,
  updateAlertStatus,
  markAllAsRead,
} = require('../controllers/alertController');
const { protect } = require('../middleware/authMiddleware');
const { authorize } = require('../middleware/roleMiddleware');

const router = express.Router();

router.use(protect);

router.get('/summary', getNotificationSummary);

router.patch(
  '/mark-all-read',
  authorize('Admin', 'Project Manager', 'Site Engineer', 'Public Viewer'),
  markAllAsRead
);

router
  .route('/')
  .get(getAlerts)
  .post(authorize('Admin', 'Project Manager'), createAlert);

router.patch(
  '/:id/status',
  authorize('Admin', 'Project Manager', 'Site Engineer', 'Public Viewer'),
  updateAlertStatus
);

module.exports = router;
