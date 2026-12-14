const express = require('express');
const {
  getActivities,
  getActivityById,
  createActivity,
  updateActivity,
  deleteActivity,
} = require('../controllers/activityController');
const { protect } = require('../middleware/authMiddleware');
const { authorize } = require('../middleware/roleMiddleware');

const router = express.Router();

router.use(protect);

router
  .route('/')
  .get(getActivities)
  .post(authorize('Admin', 'Project Manager', 'Site Engineer'), createActivity);

router
  .route('/:id')
  .get(getActivityById)
  .put(authorize('Admin', 'Project Manager', 'Site Engineer'), updateActivity)
  .delete(authorize('Admin', 'Project Manager'), deleteActivity);

module.exports = router;
