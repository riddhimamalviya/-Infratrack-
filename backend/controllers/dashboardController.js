const Project = require('../models/Project');
const Activity = require('../models/Activity');
const ProgressUpdate = require('../models/ProgressUpdate');
const Evidence = require('../models/Evidence');
const Prediction = require('../models/Prediction');
const Alert = require('../models/Alert');
const asyncHandler = require('../utils/asyncHandler');

const getDashboardStats = asyncHandler(async (req, res) => {
  let projectFilter = {};

  if (req.user.role === 'Admin') {
    projectFilter = {};
  } else if (req.user.role === 'Public Viewer') {
    projectFilter = { isPublic: true };
  } else {
    projectFilter = {
      $or: [
        { createdBy: req.user._id },
        { manager: req.user._id },
        { assignedEngineers: req.user._id },
      ],
    };
  }
  const projects = await Project.find(projectFilter)
    .populate('manager', 'name role')
    .sort({ updatedAt: -1 });

  const projectIds = projects.map((p) => p._id);

  const [
    activities,
    recentUpdates,
    evidenceStats,
    unreadAlertsCount,
    recentAlerts,
    latestPredictions,
  ] = await Promise.all([
    Activity.find({ project: { $in: projectIds } }),
    ProgressUpdate.find({ project: { $in: projectIds } })
      .populate('project', 'title projectCode')
      .populate('activity', 'title')
      .populate('submittedBy', 'name role')
      .sort({ updateDate: -1 })
      .limit(6),
    Evidence.aggregate([
      { $match: { project: { $in: projectIds } } },
      { $group: { _id: '$verificationStatus', count: { $sum: 1 } } },
    ]),
    Alert.countDocuments({ project: { $in: projectIds }, status: 'Unread' }),
    Alert.find({ project: { $in: projectIds } })
      .populate('project', 'title projectCode')
      .sort({ createdAt: -1 })
      .limit(5),
    Prediction.aggregate([
      { $match: { project: { $in: projectIds } } },
      { $sort: { predictedAt: -1 } },
      {
        $group: {
          _id: '$project',
          doc: { $first: '$$ROOT' },
        },
      },
    ]),
  ]);

  const totalProjects = projects.length;
  const averageProgress =
    totalProjects > 0
      ? Math.round(projects.reduce((s, p) => s + (p.overallProgress || 0), 0) / totalProjects)
      : 0;
  const averagePlannedProgress =
    totalProjects > 0
      ? Math.round(projects.reduce((s, p) => s + (p.plannedProgress || 0), 0) / totalProjects)
      : 0;
  const delayedProjects = projects.filter(
    (p) => p.status === 'Delayed' || p.status === 'At Risk'
  ).length;
  const completedProjects = projects.filter((p) => p.status === 'Completed').length;
  const ongoingProjects = projects.filter(
    (p) => !['Completed', 'On Hold'].includes(p.status)
  ).length;

  const totalBudgetPlanned = projects.reduce((s, p) => s + (p.budgetPlanned || 0), 0);
  const totalBudgetSpent = projects.reduce((s, p) => s + (p.budgetSpent || 0), 0);

  const statusBreakdown = projects.reduce((acc, p) => {
    acc[p.status] = (acc[p.status] || 0) + 1;
    return acc;
  }, {});

  const evidenceCounts = evidenceStats.reduce(
    (acc, item) => {
      acc[item._id] = item.count;
      return acc;
    },
    { Pending: 0, Approved: 0, Rejected: 0 }
  );

  const riskBreakdown = latestPredictions.reduce(
    (acc, entry) => {
      const lvl = entry.doc?.riskLevel || 'Low';
      acc[lvl] = (acc[lvl] || 0) + 1;
      return acc;
    },
    { Low: 0, Medium: 0, High: 0, Critical: 0 }
  );

  res.json({
    success: true,
    stats: {
      totalProjects,
      ongoingProjects,
      averageProgress,
      averagePlannedProgress,
      delayedProjects,
      completedProjects,
      totalActivities: activities.length,
      delayedActivities: activities.filter(
        (a) => a.status === 'Delayed' || a.status === 'Blocked'
      ).length,
      completedActivities: activities.filter((a) => a.status === 'Completed').length,
      totalBudgetPlanned,
      totalBudgetSpent,
      unreadAlertsCount,
      evidenceCounts,
      statusBreakdown,
      riskBreakdown,
    },
    charts: {
      projectProgressComparison: projects.map((p) => ({
        projectId: p._id,
        projectCode: p.projectCode,
        title: p.title,
        plannedProgress: p.plannedProgress,
        actualProgress: p.overallProgress,
        scheduleDeviationDays: p.scheduleDeviationDays,
      })),
    },
    recentUpdates,
    recentAlerts,
    projects: projects.slice(0, 6),
  });
});

module.exports = { getDashboardStats };
