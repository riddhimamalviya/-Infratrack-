
const Prediction = require('../models/Prediction');
const Project = require('../models/Project');
const Activity = require('../models/Activity');
const ProgressUpdate = require('../models/ProgressUpdate');
const Evidence = require('../models/Evidence');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

const {
  getMlContractSpec,
  checkMlServiceHealth,
  requestDelayPrediction,
} = require('../services/mlService');

const {
  generatePredictionExplanation,
  generateProjectAiInsights,
  isGeminiConfigured,
} = require('../services/geminiService');

const {
  triggerHighDelayRiskAlert,
} = require('../services/notificationService');

const hasProjectAccess = (project, user) => {
  if (user.role === 'Admin') return true;
  if (user.role === 'Public Viewer') return Boolean(project.isPublic);
  const userId = String(user._id);
  const createdById = project.createdBy?._id || project.createdBy;
  const managerId = project.manager?._id || project.manager;
  const isAssigned = (project.assignedEngineers || []).some(
    (eng) => String(eng?._id || eng) === userId
  );
  return (
    String(createdById || '') === userId ||
    String(managerId || '') === userId ||
    isAssigned
  );
};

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

  const recentUpdates = await ProgressUpdate.find({ project: project._id })
    .sort({ updateDate: -1 })
    .limit(6);

  // Generate AI explanation using Gemini or fallback
  const { explanation, engine } = await generatePredictionExplanation({
    project,
    predictionData: mlResult,
    activities: mlResult.activities || [],
    recentUpdates,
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

  // Create persistent in-app notification when ML predicts delay risk
  try {
    await triggerHighDelayRiskAlert({ project, prediction });
  } catch (alertErr) {
    console.warn('[Alert] Delay risk notification error:', alertErr.message);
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

  try {
    await triggerHighDelayRiskAlert({ project, prediction });
  } catch (alertErr) {
    console.warn('[Alert] External prediction notification error:', alertErr.message);
  }

  res.status(201).json({
    success: true,
    prediction,
  });
});

// Generate Gemini AI project insights (using actual MongoDB project & ML data)
const generateProjectInsights = asyncHandler(async (req, res) => {
  const projectId = req.body?.projectId || req.query?.projectId;
  if (!projectId) {
    throw new ApiError(400, 'projectId is required.');
  }

  const project = await Project.findById(projectId);
  if (!project) {
    throw new ApiError(404, 'Project not found.');
  }

  if (!hasProjectAccess(project, req.user)) {
    throw new ApiError(403, 'Access denied to insights for this project.');
  }

  const [activities, recentUpdates, latestPrediction, totalEvidence, verifiedEvidence, pendingEvidence] =
    await Promise.all([
      Activity.find({ project: project._id }).sort({ sequenceOrder: 1, createdAt: 1 }),
      ProgressUpdate.find({ project: project._id }).sort({ updateDate: -1 }).limit(8),
      Prediction.findOne({ project: project._id }).sort({ predictedAt: -1 }),
      Evidence.countDocuments({ project: project._id }),
      Evidence.countDocuments({ project: project._id, verificationStatus: 'Approved' }),
      Evidence.countDocuments({ project: project._id, verificationStatus: 'Pending' }),
    ]);

  const insights = await generateProjectAiInsights({
    project,
    activities,
    recentUpdates,
    latestPrediction,
    evidenceStats: {
      total: totalEvidence,
      verified: verifiedEvidence,
      pending: pendingEvidence,
    },
  });

  res.json({
    success: true,
    geminiConfigured: isGeminiConfigured(),
    project: {
      _id: project._id,
      projectCode: project.projectCode,
      title: project.title,
      sector: project.sector,
      status: project.status,
      overallProgress: project.overallProgress,
      plannedProgress: project.plannedProgress,
      scheduleDeviationDays: project.scheduleDeviationDays,
    },
    latestPrediction,
    insights,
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
  generateProjectInsights,
  getMlIntegrationInfo,
};
