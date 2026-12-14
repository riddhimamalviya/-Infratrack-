const Project = require('../models/Project');
const Activity = require('../models/Activity');
const Evidence = require('../models/Evidence');
const Report = require('../models/Report');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

// Restricted public transparency payload: never exposes private projects, internal notes,
// contractor phone numbers, user emails, or private reports/alerts.
const toPublicProjectDTO = (p) => ({
  _id: p._id,
  projectCode: p.projectCode,
  title: p.title,
  description: p.publicSummary || p.description,
  sector: p.sector,
  location: {
    city: p.location?.city || '',
    state: p.location?.state || '',
  },
  contractorName: p.contractorName,
  budgetPlanned: p.budgetPlanned,
  plannedStartDate: p.plannedStartDate,
  plannedEndDate: p.plannedEndDate,
  status: p.status,
  overallProgress: p.overallProgress,
  plannedProgress: p.plannedProgress,
  scheduleDeviationDays: p.scheduleDeviationDays,
  updatedAt: p.updatedAt,
});

const getPublicDashboard = asyncHandler(async (_req, res) => {
  const publicProjects = await Project.find({ isPublic: true }).sort({ updatedAt: -1 });
  const publicIds = publicProjects.map((p) => p._id);

  const [milestones, verifiedEvidence, publicReports] = await Promise.all([
    Activity.find({ project: { $in: publicIds }, isMilestone: true })
      .populate('project', 'title projectCode')
      .select('project title milestoneCode plannedEndDate actualProgress plannedProgress status')
      .sort({ plannedEndDate: 1 }),
    Evidence.find({ project: { $in: publicIds }, verificationStatus: 'Approved' })
      .populate('project', 'title projectCode')
      .select('project title imageUrl geoTag capturedAt verificationStatus')
      .sort({ capturedAt: -1 })
      .limit(6),
    Report.find({ project: { $in: publicIds }, isPublicReport: true })
      .populate('project', 'title projectCode')
      .select('project title reportType summaryText createdAt')
      .sort({ createdAt: -1 })
      .limit(6),
  ]);

  const totalPublicProjects = publicProjects.length;
  const avgProgress =
    totalPublicProjects > 0
      ? Math.round(
          publicProjects.reduce((sum, p) => sum + (p.overallProgress || 0), 0) /
            totalPublicProjects
        )
      : 0;

  const totalAllocatedBudget = publicProjects.reduce(
    (sum, p) => sum + (p.budgetPlanned || 0),
    0
  );

  const sectorBreakdown = publicProjects.reduce((acc, p) => {
    acc[p.sector] = (acc[p.sector] || 0) + 1;
    return acc;
  }, {});

  res.json({
    success: true,
    summary: {
      totalPublicProjects,
      averageProgress: avgProgress,
      totalAllocatedBudget,
      completedProjects: publicProjects.filter((p) => p.status === 'Completed').length,
      onTrackProjects: publicProjects.filter((p) => ['In Progress', 'Planned', 'Completed'].includes(p.status)).length,
      delayedProjects: publicProjects.filter((p) => ['Delayed', 'At Risk'].includes(p.status)).length,
      sectorBreakdown,
    },
    projects: publicProjects.map(toPublicProjectDTO),
    milestones,
    verifiedEvidence,
    publicReports,
  });
});

const getPublicProjectById = asyncHandler(async (req, res) => {
  const project = await Project.findOne({ _id: req.params.id, isPublic: true });
  if (!project) {
    throw new ApiError(404, 'Public project not found or restricted.');
  }

  const [activities, verifiedEvidence] = await Promise.all([
    Activity.find({ project: project._id })
      .select('title category isMilestone milestoneCode plannedStartDate plannedEndDate actualProgress plannedProgress status')
      .sort({ sequenceOrder: 1 }),
    Evidence.find({ project: project._id, verificationStatus: 'Approved' })
      .select('title description imageUrl geoTag capturedAt')
      .sort({ capturedAt: -1 }),
  ]);

  res.json({
    success: true,
    project: toPublicProjectDTO(project),
    activities,
    verifiedEvidence,
  });
});

module.exports = { getPublicDashboard, getPublicProjectById };
