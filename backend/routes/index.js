const express = require('express');
const authRoutes = require('./authRoutes');
const projectRoutes = require('./projectRoutes');
const activityRoutes = require('./activityRoutes');
const progressRoutes = require('./progressRoutes');
const dashboardRoutes = require('./dashboardRoutes');
const evidenceRoutes = require('./evidenceRoutes');
const predictionRoutes = require('./predictionRoutes');
const reportRoutes = require('./reportRoutes');
const alertRoutes = require('./alertRoutes');
const publicRoutes = require('./publicRoutes');
const { getDbStatus } = require('../config/db');
const { isCloudinaryConfigured } = require('../services/cloudinaryService');
const { isGeminiConfigured } = require('../services/geminiService');
const { isTwilioConfigured } = require('../services/notificationService');
const env = require('../config/env');

const router = express.Router();

router.get('/health', (_req, res) => {
  res.json({
    success: true,
    status: 'ok',
    service: 'InfraTrack Backend API',
    environment: env.nodeEnv,
    timestamp: new Date().toISOString(),
    database: getDbStatus(),
    integrations: {
      cloudinary: isCloudinaryConfigured() ? 'configured' : 'local-fallback',
      gemini: isGeminiConfigured() ? 'configured' : 'not-configured',
      twilio: isTwilioConfigured() ? 'configured' : 'not-configured',
      mlServiceUrl: env.mlService.url,
    },
  });
});

router.use('/auth', authRoutes);
router.use('/projects', projectRoutes);
router.use('/activities', activityRoutes);
router.use('/progress', progressRoutes);
router.use('/dashboard', dashboardRoutes);
router.use('/evidence', evidenceRoutes);
router.use('/predictions', predictionRoutes);
router.use('/reports', reportRoutes);
router.use('/alerts', alertRoutes);
router.use('/public', publicRoutes);

module.exports = router;
