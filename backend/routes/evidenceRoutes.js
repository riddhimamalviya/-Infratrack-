const express = require('express');
const {
  getEvidence,
  submitEvidence,
  verifyEvidence,
} = require('../controllers/evidenceController');
const { protect } = require('../middleware/authMiddleware');
const { authorize } = require('../middleware/roleMiddleware');
const { upload } = require('../middleware/uploadMiddleware');

const router = express.Router();

router.use(protect);

router
  .route('/')
  .get(getEvidence)
  .post(
    authorize('Admin', 'Project Manager', 'Site Engineer'),
    upload.single('image'),
    submitEvidence
  );

router.patch(
  '/:id/verify',
  authorize('Admin', 'Project Manager'),
  verifyEvidence
);

module.exports = router;
