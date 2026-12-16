const ProgressUpdate = require('../models/ProgressUpdate');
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
  triggerProgressUpdateAlertIfNeeded,
  triggerProjectCompletionAlertIfNeeded,
} = require('../services/notificationService');


const getProgressUpdates = asyncHandler(async (req, res) => {
  const { projectId, activityId } = req.query;
  const filter = {};

  if (activityId) filter.activity = activityId;

  const projectAccessFilter =
    req.user.role === 'Admin'
      ? {}
      : req.user.role === 'Public Viewer'
        ? { isPublic: true }
        : {
          $or: [
            { createdBy: req.user._id },
            { manager: req.user._id },
            { assignedEngineers: req.user._id },
          ],
        };

  if (req.user.role !== 'Admin') {
    const allowedProjectIds = await Project.find(projectAccessFilter)
      .distinct('_id');

    if (projectId) {
      const isAllowed = allowedProjectIds.some(
        (id) => id.toString() === projectId.toString()
      );

      if (!isAllowed) {
        throw new ApiError(403, 'Access denied to project progress history.');
      }

      filter.project = projectId;
    } else {
      filter.project = { $in: allowedProjectIds };
    }
  } else if (projectId) {
    filter.project = projectId;
  }

  const updates = await ProgressUpdate.find(filter)
    .populate('project', 'title projectCode')
    .populate('activity', 'title category isMilestone')
    .populate('submittedBy', 'name email role')
    .sort({ updateDate: -1, createdAt: -1 });

  res.json({
    success: true,
    count: updates.length,
    updates,
  });
});

const createProgressUpdate = asyncHandler(async (req, res) => {
  const {
    project: projectId,
    activity: activityId,
    reportedProgress,
    workSummary,
    issuesFaced,
    weatherOrSiteCondition,
    workersOnSite,
    updateDate,
  } = req.body;

  const activity = await Activity.findById(activityId);
  if (!activity) {
    throw new ApiError(404, 'Activity not found.');
  }

  const project = await Project.findById(projectId || activity.project);
  if (!project) {
    throw new ApiError(404, 'Project not found.');
  }

  if (activity.project.toString() !== project._id.toString()) {
    throw new ApiError(400, 'Activity does not belong to the selected project.');
  }

  const nextProgress = Number(reportedProgress);
  if (Number.isNaN(nextProgress) || nextProgress < 0 || nextProgress > 100) {
    throw new ApiError(400, 'Reported progress must be between 0 and 100.');
  }

  const previousProgress = activity.actualProgress || 0;
  const progressDelta = nextProgress - previousProgress;
  const refDate = updateDate ? new Date(updateDate) : new Date();

  const plannedAtTime = calculatePlannedProgress(
    activity.plannedStartDate,
    activity.plannedEndDate,
    refDate
  );
  const deviationDays = calculateScheduleDeviationDays(
    activity.plannedStartDate,
    activity.plannedEndDate,
    nextProgress,
    refDate
  );

  const progressUpdate = await ProgressUpdate.create({
    project: project._id,
    activity: activity._id,
    submittedBy: req.user._id,
    previousProgress,
    reportedProgress: nextProgress,
    progressDelta,
    plannedProgressAtTime: plannedAtTime,
    scheduleDeviationDays: deviationDays,
    workSummary,
    issuesFaced: issuesFaced || '',
    weatherOrSiteCondition: weatherOrSiteCondition || 'Normal',
    workersOnSite: Number(workersOnSite || 0),
    updateDate: refDate,
  });

  if (!activity.actualStartDate && nextProgress > 0) {
    activity.actualStartDate = refDate;
  }
  activity.actualProgress = nextProgress;
  activity.plannedProgress = plannedAtTime;
  activity.scheduleDeviationDays = deviationDays;
  activity.status = deriveActivityStatus(activity, deviationDays);
  activity.updatedBy = req.user._id;
  if (nextProgress >= 100 && !activity.actualEndDate) {
    activity.actualEndDate = refDate;
  }
  await activity.save();

  const updatedProject = await recalculateProjectMetrics(project._id);
  try {
    const projectActivities = await Activity.find({ project: project._id });
    await Promise.allSettled([
      triggerDeviationAlertIfNeeded({ project: updatedProject, activity }),
      triggerProjectDelayAlertIfNeeded({ project: updatedProject }),
      triggerCompletionAlertIfNeeded({ project: updatedProject, activity }),
      triggerApproachingMilestoneAlerts({
        project: updatedProject,
        activities: projectActivities,
      }),
      triggerOverdueMilestoneAlerts({
        project: updatedProject,
        activities: projectActivities,
      }),
      triggerApproachingDeadlineAlertIfNeeded({ project: updatedProject }),
      triggerProgressUpdateAlertIfNeeded({
        project: updatedProject,
        activity,
        progressUpdate,
      }),
      triggerProjectCompletionAlertIfNeeded({ project: updatedProject }),
    ]);
  } catch (notifyErr) {
    console.warn('[Notification] Progress update alert dispatch error:', notifyErr.message);
  }

  const populated = await ProgressUpdate.findById(progressUpdate._id)
    .populate('project', 'title projectCode overallProgress status scheduleDeviationDays')
    .populate('activity', 'title actualProgress plannedProgress status scheduleDeviationDays')
    .populate('submittedBy', 'name email role');

  res.status(201).json({
    success: true,
    progressUpdate: populated,
    updatedProject: {
      _id: updatedProject._id,
      overallProgress: updatedProject.overallProgress,
      plannedProgress: updatedProject.plannedProgress,
      scheduleDeviationDays: updatedProject.scheduleDeviationDays,
      status: updatedProject.status,
    },
  });
});

module.exports = { getProgressUpdates, createProgressUpdate };
