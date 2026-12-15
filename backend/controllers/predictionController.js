
const Prediction = require('../models/Prediction');
const Project = require('../models/Project');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

const {
  getMlContractSpec,
  checkMlServiceHealth,
  requestDelayPrediction,
} = require('../services/mlService');

const {
  generatePredictionExplanation,
  isGeminiConfigured,
} = require('../services/geminiService');

const { createAndDispatchAlert } = require('../services/notificationService');

// Convert ML contributing factors into the format required by MongoDB
const normalizeContributingFactors = (factors = []) => {
  if (!Array.isArray(factors)) {
    return [];
  }

  return factors.map((item) => {
    if (typeof item === 'string') {
      return {
        factor: item,
        impact: 0,
        detail: item,
      };
    }

    return {
      factor: String(item?.factor || 'Unspecified factor'),
      impact: Number(item?.impact) || 0,
      detail: item?.detail || '',
    };
  });
};

// Get predictions
const getPredictions = asyncHandler(async (req, res) => {
  const { projectId, riskLevel } = req.query;
  const filter = {};

  if (riskLevel && riskLevel !== 'All') {
    filter.riskLevel = riskLevel;
  }

  if (req.user.role !== 'Admin') {
    const projectAccessFilter =
      req.user.role === 'Public Viewer'
        ? { isPublic: true }
        : {
            $or: [
              { createdBy: req.user._id },
              { manager: req.user._id },
              { assignedEngineers: req.user._id },
            ],
          };

    const allowedProjectIds = await Project.find(projectAccessFilter)
      .distinct('_id');

    if (projectId) {
      const isAllowed = allowedProjectIds.some(
        (id) => id.toString() === projectId.toString()
      );

      if (!isAllowed) {
        throw new ApiError(403, 'Access denied to project predictions.');
      }

      filter.project = projectId;
    } else {
      filter.project = { $in: allowedProjectIds };
    }
  } else if (projectId) {
    filter.project = projectId;
  }

  const predictions = await Prediction.find(filter)
    .populate(
      'project',
      'title projectCode status overallProgress plannedProgress scheduleDeviationDays'
    )
    .populate('activity', 'title')
    .populate('requestedBy', 'name role')
    .sort({ predictedAt: -1 });

  res.json({
    success: true,
    count: predictions.length,
    predictions,
  });
});

// Generate ML prediction
const triggerPrediction = asyncHandler(async (req, res) => {
  const { projectId, activityId } = req.body;

  const project = await Project.findById(projectId);

  if (!project) {
    throw new ApiError(404, 'Project not found.');
  }

  // Request prediction from Python FastAPI ML service
  const mlResult = await requestDelayPrediction(project);

  // Generate AI explanation using Gemini or fallback
  const { explanation, engine } = await generatePredictionExplanation({
    project,
    predictionData: mlResult,
    activities: mlResult.activities || [],
  });

  // Save prediction in MongoDB
  const prediction = await Prediction.create({
    project: project._id,
    activity: activityId || null,
    source: mlResult.source,
    mlModelVersion: mlResult.mlModelVersion,
    delayRiskScore: mlResult.delayRiskScore,
    delayProbability: mlResult.delayProbability,
    predictedDelayDays: mlResult.predictedDelayDays,
    riskLevel: mlResult.riskLevel,
    confidenceScore: mlResult.confidenceScore,

    // Convert strings into the required MongoDB object format
    contributingFactors: normalizeContributingFactors(
      mlResult.contributingFactors
    ),

    inputSnapshot: mlResult.inputSnapshot,
    llmExplanation: explanation,
    recommendations: mlResult.recommendations || [],
    requestedBy: req.user._id,
    predictedAt: new Date(),
  });

  // Send alert for high-risk predictions
  if (['High', 'Critical'].includes(prediction.riskLevel)) {
    await createAndDispatchAlert({
      project,
      alertType: 'Delay Risk',
      severity:
        prediction.riskLevel === 'Critical' ? 'Critical' : 'High',
      title: `${prediction.riskLevel} Delay Risk (${prediction.delayRiskScore}/100) — ${project.title}`,
      message: `Projected ${prediction.predictedDelayDays} days delay (${prediction.source}). ${explanation.slice(0, 180)}`,
      targetRoles: ['Admin', 'Project Manager'],
      recipientUser: project.manager,
      sendWhatsapp: prediction.riskLevel === 'Critical',
    });
  }

  const populated = await Prediction.findById(prediction._id)
    .populate(
      'project',
      'title projectCode status overallProgress plannedProgress scheduleDeviationDays'
    )
    .populate('requestedBy', 'name role');

  res.status(201).json({
    success: true,
    explanationEngine: engine,
    prediction: populated,
  });
});

// Direct ingestion endpoint for external FastAPI predictions
const storeExternalPrediction = asyncHandler(async (req, res) => {
  const {
    projectId,
    activityId,
    delayRiskScore,
    delayProbability,
    predictedDelayDays,
    riskLevel,
    confidenceScore,
    mlModelVersion,
    contributingFactors,
    recommendations,
    inputSnapshot,
  } = req.body;

  const project = await Project.findById(projectId);

  if (!project) {
    throw new ApiError(404, 'Project not found.');
  }

  const prediction = await Prediction.create({
    project: project._id,
    activity: activityId || null,
    source: 'ml-fastapi',
    mlModelVersion: mlModelVersion || 'fastapi-push-v1',
    delayRiskScore,
    delayProbability: delayProbability ?? delayRiskScore / 100,
    predictedDelayDays: predictedDelayDays || 0,
    riskLevel,
    confidenceScore: confidenceScore ?? 0.8,

    // Normalize incoming contributing factors
    contributingFactors: normalizeContributingFactors(
      contributingFactors
    ),

    recommendations: recommendations || [],
    inputSnapshot: inputSnapshot || {},
    requestedBy: req.user?._id || null,
  });

  res.status(201).json({
    success: true,
    prediction,
  });
});

// Get ML service integration information
const getMlIntegrationInfo = asyncHandler(async (_req, res) => {
  const [health, contract] = await Promise.all([
    checkMlServiceHealth(),
    Promise.resolve(getMlContractSpec()),
  ]);

  res.json({
    success: true,
    health,
    contract,
    geminiConfigured: isGeminiConfigured(),
  });
});

module.exports = {
  getPredictions,
  triggerPrediction,
  storeExternalPrediction,
  getMlIntegrationInfo,
};
