const express = require('express');
const {
  getPredictions,
  triggerPrediction,
  storeExternalPrediction,
  getMlIntegrationInfo,
} = require('../controllers/predictionController');
const { protect } = require('../middleware/authMiddleware');
const { authorize } = require('../middleware/roleMiddleware');

const router = express.Router();

router.use(protect);

router.get('/', getPredictions);
router.get('/ml-info', getMlIntegrationInfo);
router.get('/contract', getMlIntegrationInfo);
router.post(
  '/trigger',
  authorize('Admin', 'Project Manager', 'Site Engineer'),
  triggerPrediction
);
router.post(
  '/external',
  authorize('Admin', 'Project Manager'),
  storeExternalPrediction
);

module.exports = router;
