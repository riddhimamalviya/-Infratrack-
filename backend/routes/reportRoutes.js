const express = require('express');
const {
  getReports,
  generateReport,
  regenerateReport,
  getReportById,
  deleteReport,
} = require('../controllers/reportController');
const { protect } = require('../middleware/authMiddleware');
const { authorize } = require('../middleware/roleMiddleware');

const router = express.Router();

router.use(protect);

router.get('/', getReports);
router.get('/:id', getReportById);
router.post(
  '/generate',
  authorize('Admin', 'Project Manager', 'Site Engineer'),
  generateReport
);
router.post(
  '/:id/regenerate',
  authorize('Admin', 'Project Manager', 'Site Engineer'),
  regenerateReport
);
router.delete(
  '/:id',
  authorize('Admin', 'Project Manager', 'Site Engineer'),
  deleteReport
);

module.exports = router;
