
const Project = require('../models/Project');
const Activity = require('../models/Activity');
const ProgressUpdate = require('../models/ProgressUpdate');
const Evidence = require('../models/Evidence');
const Prediction = require('../models/Prediction');
const Alert = require('../models/Alert');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { recalculateProjectMetrics } = require('../services/deviationService');
const {
  triggerProjectDelayAlertIfNeeded,
  triggerProjectStatusAlertIfNeeded,
  triggerApproachingDeadlineAlertIfNeeded,
  triggerProjectCompletionAlertIfNeeded,
} = require('../services/notificationService');

// Remove sensitive information before sending project data to Public Viewers.
const sanitizeProjectForViewer = (projectDoc) => {
  const obj = projectDoc.toObject
    ? projectDoc.toObject()
    : { ...projectDoc };

  delete obj.internalNotes;
  delete obj.contractorContact;

  return obj;
};

// Check whether a user owns, manages, or is assigned to a project.
const hasProjectAccess = (project, user) => {
  const userId = String(user._id);

  const createdById = project.createdBy?._id || project.createdBy;
  const managerId = project.manager?._id || project.manager;

  const isOwner = String(createdById || '') === userId;
  const isManager = String(managerId || '') === userId;

  const isAssignedEngineer = (project.assignedEngineers || []).some(
    (engineer) => {
      const engineerId = engineer?._id || engineer;
      return String(engineerId || '') === userId;
    }
  );

  return isOwner || isManager || isAssignedEngineer;
};

// Restrict access to projects belonging to the logged-in user.
const checkProjectAccess = (project, user) => {
  if (!hasProjectAccess(project, user)) {
    throw new ApiError(
      403,
      'You do not have permission to access this project.'
    );
  }
};

// GET ALL PROJECTS
const getProjects = asyncHandler(async (req, res) => {
  const { status, sector, search, isPublic } = req.query;

  // Every user can only see projects they own, manage, or are assigned to.
  const conditions = [
    {
      $or: [
        { createdBy: req.user._id },
        { manager: req.user._id },
        { assignedEngineers: req.user._id },
      ],
    },
  ];

  // Public Viewers can only see their own public projects.
  if (req.user.role === 'Public Viewer') {
    conditions.push({ isPublic: true });
  } else if (isPublic === 'true' || isPublic === 'false') {
    conditions.push({ isPublic: isPublic === 'true' });
  }

  // Apply status filter.
  if (status && status !== 'All') {
    conditions.push({ status });
  }

  // Apply sector filter.
  if (sector && sector !== 'All') {
    conditions.push({ sector });
  }

  // Apply search without replacing the ownership condition.
  if (search && search.trim()) {
    const searchRegex = new RegExp(
      search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
      'i'
    );

    conditions.push({
      $or: [
        { title: searchRegex },
        { projectCode: searchRegex },
        { 'location.city': searchRegex },
        { contractorName: searchRegex },
      ],
    });
  }

  const filter = { $and: conditions };

  const projects = await Project.find(filter)
    .populate('manager', 'name email role')
    .populate('assignedEngineers', 'name email role')
    .sort({ updatedAt: -1 });

  const result =
    req.user.role === 'Public Viewer'
      ? projects.map(sanitizeProjectForViewer)
      : projects;

  res.json({
    success: true,
    count: result.length,
    projects: result,
  });
});

// GET PROJECT BY ID
const getProjectById = asyncHandler(async (req, res) => {
  const project = await Project.findById(req.params.id)
    .populate('manager', 'name email role phone department')
    .populate('assignedEngineers', 'name email role department')
    .populate('createdBy', 'name email role');

  if (!project) {
    throw new ApiError(404, 'Project not found.');
  }

  // Check ownership and assignment for every role.
  checkProjectAccess(project, req.user);

  // Public Viewers can only access their own public projects.
  if (req.user.role === 'Public Viewer' && !project.isPublic) {
    throw new ApiError(
      403,
      'This project is private and restricted from public viewers.'
    );
  }

  const [
    activities,
    recentUpdates,
    evidenceCount,
    latestPrediction,
    activeAlertsCount,
  ] = await Promise.all([
    Activity.find({ project: project._id })
      .populate('assignedTo', 'name email role')
      .sort({ sequenceOrder: 1, createdAt: 1 }),

    ProgressUpdate.find({ project: project._id })
      .populate('activity', 'title')
      .populate('submittedBy', 'name role')
      .sort({ updateDate: -1 })
      .limit(8),

    Evidence.countDocuments({ project: project._id }),

    Prediction.findOne({ project: project._id })
      .sort({ predictedAt: -1 }),

    Alert.countDocuments({
      project: project._id,
      status: { $ne: 'Resolved' },
    }),
  ]);

  res.json({
    success: true,

    project:
      req.user.role === 'Public Viewer'
        ? sanitizeProjectForViewer(project)
        : project,

    activities,
    recentUpdates,

    summary: {
      activityCount: activities.length,
      milestoneCount: activities.filter((a) => a.isMilestone).length,
      evidenceCount,
      activeAlertsCount,
      latestPrediction,
    },
  });
});

// CREATE PROJECT
const createProject = asyncHandler(async (req, res) => {
  const payload = {
    ...req.body,
    manager: req.body.manager || req.user._id,
    createdBy: req.user._id,
  };

  const project = await Project.create(payload);

  const recalculated = await recalculateProjectMetrics(project._id);

  const populated = await Project.findById(recalculated._id)
    .populate('manager', 'name email role')
    .populate('assignedEngineers', 'name email role');

  res.status(201).json({
    success: true,
    project: populated,
  });
});

// UPDATE PROJECT
const updateProject = asyncHandler(async (req, res) => {
  const project = await Project.findById(req.params.id);

  if (!project) {
    throw new ApiError(404, 'Project not found.');
  }

  // Only the owner, manager, or assigned engineer can update it.
  checkProjectAccess(project, req.user);

  const updatableFields = [
    'projectCode',
    'title',
    'description',
    'sector',
    'location',
    'contractorName',
    'contractorContact',
    'budgetPlanned',
    'budgetSpent',
    'plannedStartDate',
    'plannedEndDate',
    'actualStartDate',
    'actualEndDate',
    'status',
    'isPublic',
    'publicSummary',
    'internalNotes',
    'manager',
    'assignedEngineers',
    'tags',
  ];

  const previousStatus = project.status;

  for (const field of updatableFields) {
    if (req.body[field] !== undefined) {
      project[field] = req.body[field];
    }
  }

  await project.save();

  const recalculated = await recalculateProjectMetrics(project._id);

  try {
    await Promise.allSettled([
      triggerProjectDelayAlertIfNeeded({ project: recalculated }),
      triggerProjectStatusAlertIfNeeded({ project: recalculated, previousStatus }),
      triggerApproachingDeadlineAlertIfNeeded({ project: recalculated }),
      triggerProjectCompletionAlertIfNeeded({ project: recalculated }),
    ]);
  } catch (notifyErr) {
    console.warn('[Notification] Project update alert dispatch error:', notifyErr.message);
  }

  const populated = await Project.findById(recalculated._id)
    .populate('manager', 'name email role')
    .populate('assignedEngineers', 'name email role');

  res.json({
    success: true,
    project: populated,
  });
});

// DELETE PROJECT
const deleteProject = asyncHandler(async (req, res) => {
  const project = await Project.findById(req.params.id);

  if (!project) {
    throw new ApiError(404, 'Project not found.');
  }

  // Only the owner, manager, or assigned engineer can delete it.
  checkProjectAccess(project, req.user);

  await Promise.all([
    Activity.deleteMany({ project: project._id }),
    ProgressUpdate.deleteMany({ project: project._id }),
    Evidence.deleteMany({ project: project._id }),
    Prediction.deleteMany({ project: project._id }),
    Alert.deleteMany({ project: project._id }),
    project.deleteOne(),
  ]);

  res.json({
    success: true,
    message: 'Project and associated records deleted.',
  });
});

module.exports = {
  getProjects,
  getProjectById,
  createProject,
  updateProject,
  deleteProject,
};
