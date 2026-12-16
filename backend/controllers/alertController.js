const Alert = require('../models/Alert');
const Project = require('../models/Project');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const {
  createAndDispatchAlert,
  syncNotificationsForUserProjects,
} = require('../services/notificationService');

// Check whether the logged-in user can access a project.
const hasProjectAccess = (project, user) => {
  if (user.role === 'Admin') return true;
  if (user.role === 'Public Viewer') return Boolean(project.isPublic);

  const userId = user._id.toString();

  return (
    project.createdBy?.toString() === userId ||
    project.manager?.toString() === userId ||
    (project.assignedEngineers || []).some(
      (engineerId) => engineerId.toString() === userId
    )
  );
};

const buildAlertScopeFilter = async (user, projectId) => {
  const filter = {};
  if (user.role !== 'Admin') {
    const projectAccessFilter =
      user.role === 'Public Viewer'
        ? { isPublic: true }
        : {
            $or: [
              { createdBy: user._id },
              { manager: user._id },
              { assignedEngineers: user._id },
            ],
          };

    const allowedProjectIds = await Project.find(projectAccessFilter).distinct('_id');

    if (projectId) {
      const isAllowed = allowedProjectIds.some(
        (id) => id.toString() === projectId.toString()
      );
      if (!isAllowed) {
        throw new ApiError(403, 'Access denied to project alerts.');
      }
      filter.project = projectId;
    } else {
      filter.project = { $in: allowedProjectIds };
    }
  } else if (projectId) {
    filter.project = projectId;
  }
  return filter;
};

const getAlerts = asyncHandler(async (req, res) => {
  const { projectId, status, severity, alertType, sync } = req.query;

  if (sync !== 'false') {
    try {
      await syncNotificationsForUserProjects(req.user);
    } catch (syncErr) {
      console.warn('[Alerts] Sync warning:', syncErr.message);
    }
  }

  const filter = await buildAlertScopeFilter(req.user, projectId);

  if (status && status !== 'All') {
    filter.status = status;
  }

  if (severity && severity !== 'All') {
    filter.severity = severity;
  }

  if (alertType && alertType !== 'All') {
    filter.alertType = alertType;
  }

  const [alerts, unreadCount] = await Promise.all([
    Alert.find(filter)
      .populate('project', 'title projectCode status')
      .populate('activity', 'title')
      .populate('acknowledgedBy', 'name role')
      .sort({ createdAt: -1 }),
    Alert.countDocuments({
      ...(await buildAlertScopeFilter(req.user, projectId)),
      status: 'Unread',
    }),
  ]);

  res.json({
    success: true,
    count: alerts.length,
    unreadCount,
    alerts,
  });
});

const getNotificationSummary = asyncHandler(async (req, res) => {
  try {
    await syncNotificationsForUserProjects(req.user);
  } catch (syncErr) {
    console.warn('[Alerts] Summary sync warning:', syncErr.message);
  }

  const scopeFilter = await buildAlertScopeFilter(req.user);
  const [unreadCount, notifications] = await Promise.all([
    Alert.countDocuments({ ...scopeFilter, status: 'Unread' }),
    Alert.find(scopeFilter)
      .populate('project', 'title projectCode status')
      .populate('activity', 'title')
      .sort({ createdAt: -1 })
      .limit(12),
  ]);

  res.json({
    success: true,
    unreadCount,
    notifications,
  });
});

const createAlert = asyncHandler(async (req, res) => {
  const { projectId, activityId, alertType, severity, title, message } = req.body;

  const project = await Project.findById(projectId);
  if (!project) {
    throw new ApiError(404, 'Project not found.');
  }

  if (!hasProjectAccess(project, req.user)) {
    throw new ApiError(403, 'Access denied to this project.');
  }

  const alert = await createAndDispatchAlert({
    project,
    activity: activityId || null,
    alertType: alertType || 'System',
    severity: severity || 'Warning',
    title,
    message,
    recipientUser: project.manager,
  });

  const populated = await Alert.findById(alert._id)
    .populate('project', 'title projectCode status')
    .populate('activity', 'title')
    .populate('acknowledgedBy', 'name role');

  res.status(201).json({
    success: true,
    alert: populated,
  });
});

const updateAlertStatus = asyncHandler(async (req, res) => {
  const { status } = req.body;
  if (!['Unread', 'Acknowledged', 'Resolved'].includes(status)) {
    throw new ApiError(400, 'Invalid alert status.');
  }

  const alert = await Alert.findById(req.params.id);
  if (!alert) {
    throw new ApiError(404, 'Alert not found.');
  }

  const project = await Project.findById(alert.project);
  if (project && !hasProjectAccess(project, req.user)) {
    throw new ApiError(403, 'Access denied to update this alert.');
  }

  alert.status = status;
  if (status === 'Acknowledged') {
    alert.acknowledgedBy = req.user._id;
    alert.acknowledgedAt = new Date();
  } else if (status === 'Resolved') {
    if (!alert.acknowledgedBy) {
      alert.acknowledgedBy = req.user._id;
      alert.acknowledgedAt = new Date();
    }
    alert.resolvedAt = new Date();
  }
  await alert.save();

  const populated = await Alert.findById(alert._id)
    .populate('project', 'title projectCode status')
    .populate('activity', 'title')
    .populate('acknowledgedBy', 'name role');

  res.json({
    success: true,
    alert: populated,
  });
});

const markAllAsRead = asyncHandler(async (req, res) => {
  const scopeFilter = await buildAlertScopeFilter(req.user);
  const now = new Date();

  const result = await Alert.updateMany(
    { ...scopeFilter, status: 'Unread' },
    {
      $set: {
        status: 'Acknowledged',
        acknowledgedBy: req.user._id,
        acknowledgedAt: now,
      },
    }
  );

  res.json({
    success: true,
    message: 'All unread notifications marked as read.',
    modifiedCount: result.modifiedCount || 0,
  });
});

module.exports = {
  getAlerts,
  getNotificationSummary,
  createAlert,
  updateAlertStatus,
  markAllAsRead,
};
