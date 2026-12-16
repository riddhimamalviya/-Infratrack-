
const Activity = require('../models/Activity');
const Project = require('../models/Project');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

const {
  calculatePlannedProgress,
  calculateScheduleDeviationDays,
  deriveActivityStatus,
  recalculateProjectMetrics,
} = require('../services/deviationService');

const {
  triggerDeviationAlertIfNeeded,
  triggerProjectDelayAlertIfNeeded,
  triggerCompletionAlertIfNeeded,
  triggerApproachingMilestoneAlerts,
  triggerOverdueMilestoneAlerts,
  triggerApproachingDeadlineAlertIfNeeded,
  triggerProjectCompletionAlertIfNeeded,
} = require('../services/notificationService');


// GET ALL ACTIVITIES
const getActivities = asyncHandler(async (req, res) => {
  const { projectId, status, isMilestone } = req.query;
  const filter = {};

  if (status && status !== 'All') {
    filter.status = status;
  }

  if (isMilestone === 'true' || isMilestone === 'false') {
    filter.isMilestone = isMilestone === 'true';
  }

  // Admin can see all activities
  if (req.user.role !== 'Admin') {
    let projectAccessFilter = {};

    // Public Viewer can only see public projects
    if (req.user.role === 'Public Viewer') {
      projectAccessFilter = { isPublic: true };
    } else {
      // Other users can see only their assigned projects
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
        throw new ApiError(403, 'Access denied to project activities.');
      }

      filter.project = projectId;
    } else {
      filter.project = { $in: allowedProjectIds };
    }
  } else if (projectId) {
    filter.project = projectId;
  }

  const activities = await Activity.find(filter)
    .populate('project', 'title projectCode status isPublic')
    .populate('assignedTo', 'name email role')
    .sort({ project: 1, sequenceOrder: 1, createdAt: 1 });

  res.json({
    success: true,
    count: activities.length,
    activities,
  });
});


// GET SINGLE ACTIVITY
const getActivityById = asyncHandler(async (req, res) => {
  const activity = await Activity.findById(req.params.id)
    .populate('project', 'title projectCode isPublic')
    .populate('assignedTo', 'name email role');

  if (!activity) {
    throw new ApiError(404, 'Activity not found.');
  }

  if (req.user.role === 'Public Viewer' && !activity.project?.isPublic) {
    throw new ApiError(403, 'Access denied to private project activity.');
  }

  res.json({
    success: true,
    activity,
  });
});


// CREATE ACTIVITY
const createActivity = asyncHandler(async (req, res) => {
  const project = await Project.findById(req.body.project);

  if (!project) {
    throw new ApiError(404, 'Parent project not found.');
  }

  const actualProgress = Number(req.body.actualProgress || 0);

  const plannedProgress = calculatePlannedProgress(
    req.body.plannedStartDate,
    req.body.plannedEndDate
  );

  const scheduleDeviationDays = calculateScheduleDeviationDays(
    req.body.plannedStartDate,
    req.body.plannedEndDate,
    actualProgress
  );

  const activity = await Activity.create({
    ...req.body,
    actualProgress,
    plannedProgress,
    scheduleDeviationDays,
    updatedBy: req.user._id,
  });

  activity.status =
    req.body.status === 'Blocked'
      ? 'Blocked'
      : deriveActivityStatus(activity, scheduleDeviationDays);

  await activity.save();

  await recalculateProjectMetrics(project._id);

  const populated = await Activity.findById(activity._id)
    .populate('project', 'title projectCode')
    .populate('assignedTo', 'name email role');

  res.status(201).json({
    success: true,
    activity: populated,
  });
});


// UPDATE ACTIVITY
const updateActivity = asyncHandler(async (req, res) => {
  const activity = await Activity.findById(req.params.id);

  if (!activity) {
    throw new ApiError(404, 'Activity not found.');
  }

  const fields = [
    'title',
    'description',
    'category',
    'isMilestone',
    'milestoneCode',
    'sequenceOrder',
    'weightPercentage',
    'plannedStartDate',
    'plannedEndDate',
    'actualStartDate',
    'actualEndDate',
    'actualProgress',
    'status',
    'assignedTo',
    'dependencies',
  ];

  for (const field of fields) {
    if (req.body[field] !== undefined) {
      activity[field] = req.body[field];
    }
  }

  activity.updatedBy = req.user._id;

  const plannedProgress = calculatePlannedProgress(
    activity.plannedStartDate,
    activity.plannedEndDate
  );

  const deviationDays = calculateScheduleDeviationDays(
    activity.plannedStartDate,
    activity.plannedEndDate,
    activity.actualProgress
  );

  activity.plannedProgress = plannedProgress;
  activity.scheduleDeviationDays = deviationDays;

  if (req.body.status !== 'Blocked') {
    activity.status = deriveActivityStatus(activity, deviationDays);
  }

  await activity.save();

  const updatedProject = await recalculateProjectMetrics(activity.project);

  try {
    const projectActivities = await Activity.find({ project: activity.project });
    await Promise.allSettled([
      triggerDeviationAlertIfNeeded({
        project: updatedProject,
        activity,
      }),
      triggerProjectDelayAlertIfNeeded({
        project: updatedProject,
      }),
      triggerCompletionAlertIfNeeded({
        project: updatedProject,
        activity,
      }),
      triggerApproachingMilestoneAlerts({
        project: updatedProject,
        activities: projectActivities,
      }),
      triggerOverdueMilestoneAlerts({
        project: updatedProject,
        activities: projectActivities,
      }),
      triggerApproachingDeadlineAlertIfNeeded({
        project: updatedProject,
      }),
      triggerProjectCompletionAlertIfNeeded({
        project: updatedProject,
      }),
    ]);
  } catch (notifyErr) {
    console.warn('[Notification] Activity update alert dispatch error:', notifyErr.message);
  }

  const populated = await Activity.findById(activity._id)
    .populate('project', 'title projectCode')
    .populate('assignedTo', 'name email role');

  res.json({
    success: true,
    activity: populated,
  });
});


// DELETE ACTIVITY
const deleteActivity = asyncHandler(async (req, res) => {
  const activity = await Activity.findById(req.params.id);

  if (!activity) {
    throw new ApiError(404, 'Activity not found.');
  }

  const projectId = activity.project;

  await activity.deleteOne();

  await recalculateProjectMetrics(projectId);

  res.json({
    success: true,
    message: 'Activity deleted and project metrics updated.',
  });
});


// EXPORT FUNCTIONS
module.exports = {
  getActivities,
  getActivityById,
  createActivity,
  updateActivity,
  deleteActivity,
};
