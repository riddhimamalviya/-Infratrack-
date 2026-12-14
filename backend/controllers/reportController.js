const Report = require('../models/Report');
const Project = require('../models/Project');
const Activity = require('../models/Activity');
const ProgressUpdate = require('../models/ProgressUpdate');
const Evidence = require('../models/Evidence');
const Prediction = require('../models/Prediction');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const {
  generateProjectReportNarrative,
  isGeminiConfigured,
} = require('../services/geminiService');


const getReports = asyncHandler(async (req, res) => {
  const { projectId, reportType } = req.query;
  const filter = {};

  if (reportType && reportType !== 'All') {
    filter.reportType = reportType;
  }

  if (req.user.role !== 'Admin') {
    let projectAccessFilter = {};

    if (req.user.role === 'Public Viewer') {
      projectAccessFilter = { isPublic: true };
      filter.isPublicReport = true;
    } else {
      projectAccessFilter = {
        $or: [
          { createdBy: req.user._id },
          { manager: req.user._id },
          { assignedEngineers: req.user._id },
        ],
      };
    }

    const allowedProjectIds = await Project.find(projectAccessFilter)
      .distinct('_id');

    if (projectId) {
      const isAllowed = allowedProjectIds.some(
        (id) => id.toString() === projectId.toString()
      );

      if (!isAllowed) {
        throw new ApiError(403, 'Access denied to project reports.');
      }

      filter.project = projectId;
    } else {
      filter.project = { $in: allowedProjectIds };
    }
  } else if (projectId) {
    filter.project = projectId;
  }

  const reports = await Report.find(filter)
    .populate('project', 'title projectCode sector status overallProgress plannedProgress')
    .populate('generatedBy', 'name email role')
    .sort({ createdAt: -1 });

  res.json({
    success: true,
    count: reports.length,
    geminiConfigured: isGeminiConfigured(),
    reports,
  });
});

const generateReport = asyncHandler(async (req, res) => {
  const { projectId, title, reportType, periodStart, periodEnd, isPublicReport } = req.body;
  const project = await Project.findById(projectId);
  if (!project) {
    throw new ApiError(404, 'Project not found.');
  }

  const [activities, recentUpdates, totalEvidence, verifiedEvidence, latestPrediction] =
    await Promise.all([
      Activity.find({ project: project._id }),
      ProgressUpdate.find({ project: project._id }).sort({ updateDate: -1 }).limit(8),
      Evidence.countDocuments({ project: project._id }),
      Evidence.countDocuments({ project: project._id, verificationStatus: 'Approved' }),
      Prediction.findOne({ project: project._id }).sort({ predictedAt: -1 }),
    ]);

  const metrics = {
    overallProgress: project.overallProgress,
    plannedProgress: project.plannedProgress,
    scheduleDeviationDays: project.scheduleDeviationDays,
    totalActivities: activities.length,
    completedActivities: activities.filter((a) => a.status === 'Completed').length,
    delayedActivities: activities.filter(
      (a) => a.status === 'Delayed' || a.status === 'Blocked'
    ).length,
    totalEvidence,
    verifiedEvidence,
    budgetPlanned: project.budgetPlanned,
    budgetSpent: project.budgetSpent,
    budgetUtilizationPct:
      project.budgetPlanned > 0
        ? Math.round((project.budgetSpent / project.budgetPlanned) * 100)
        : 0,
  };

  const { aiNarrative, generationEngine } = await generateProjectReportNarrative({
    project,
    reportType: reportType || 'Executive Summary',
    metrics,
    recentUpdates,
    latestPrediction,
  });

  const summaryText = `${project.title} (${project.projectCode}): ${project.overallProgress}% actual vs ${project.plannedProgress}% planned (${project.scheduleDeviationDays}d deviation), status ${project.status}.`;

  const report = await Report.create({
    project: project._id,
    title:
      title ||
      `${reportType || 'Executive Summary'} — ${project.title} (${new Date().toISOString().slice(0, 10)})`,
    reportType: reportType || 'Executive Summary',
    periodStart: periodStart ? new Date(periodStart) : project.plannedStartDate,
    periodEnd: periodEnd ? new Date(periodEnd) : new Date(),
    summaryText,
    aiNarrative,
    keyMetricsSnapshot: metrics,
    recommendations:
      latestPrediction?.recommendations?.length
        ? latestPrediction.recommendations
        : [
          'Monitor lagging critical-path activities weekly.',
          'Ensure timely verification of site evidence.',
        ],
    generatedBy: req.user._id,
    generationEngine,
    isPublicReport: Boolean(isPublicReport && project.isPublic),
  });

  const populated = await Report.findById(report._id)
    .populate('project', 'title projectCode sector status overallProgress plannedProgress')
    .populate('generatedBy', 'name email role');

  res.status(201).json({
    success: true,
    report: populated,
  });
});

const getReportById = asyncHandler(async (req, res) => {
  const report = await Report.findById(req.params.id)
    .populate('project', 'title projectCode isPublic sector status')
    .populate('generatedBy', 'name email role');

  if (!report) {
    throw new ApiError(404, 'Report not found.');
  }

  if (
    req.user.role === 'Public Viewer' &&
    (!report.isPublicReport || !report.project?.isPublic)
  ) {
    throw new ApiError(403, 'Access denied to private report.');
  }

  res.json({ success: true, report });
});

module.exports = { getReports, generateReport, getReportById };
