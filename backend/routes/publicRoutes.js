const express = require('express');
const {
  getPublicDashboard,
  getPublicProjectById,
} = require('../controllers/publicController');

const router = express.Router();

router.get('/dashboard', getPublicDashboard);
router.get('/projects/:id', getPublicProjectById);

module.exports = router;
