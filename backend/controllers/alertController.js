const Alert = require('../models/Alert');
const Project = require('../models/Project');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const {
  createAndDispatchAlert,
  isTwilioConfigured,
} = require('../services/notificationService');


const getAlerts = asyncHandler(async (req, res) => {
  const { projectId, status, severity } = req.query;
  const filter = {};

  if (status && status !== 'All') {
    filter.status = status;
  }

  if (severity && severity !== 'All') {
    filter.severity = severity;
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
        throw new ApiError(403, 'Access denied to project alerts.');
      }

      filter.project = projectId;
    } else {
      filter.project = { $in: allowedProjectIds };
    }
  } else if (projectId) {
    filter.project = projectId;
  }

  const alerts = await Alert.find(filter)
    .populate('project', 'title projectCode status')
    .populate('activity', 'title')
    .populate('acknowledgedBy', 'name role')
    .sort({ createdAt: -1 });

  res.json({
    success: true,
    count: alerts.length,
    twilioConfigured: isTwilioConfigured(),
    alerts,
  });
});

const createAlert = asyncHandler(async (req, res) => {
  const {
    projectId,
    activityId,
    alertType,
    severity,
    title,
    message,
    sendWhatsapp,
    sendSms,
    recipientPhone,
  } = req.body;

  const project = await Project.findById(projectId);
  if (!project) {
    throw new ApiError(404, 'Project not found.');
  }

  const alert = await createAndDispatchAlert({
    project,
    activity: activityId || null,
    alertType: alertType || 'System',
    severity: severity || 'Warning',
    title,
    message,
    sendWhatsapp: Boolean(sendWhatsapp),
    sendSms: Boolean(sendSms),
    recipientPhone: recipientPhone || '',
    recipientUser: project.manager,
  });

  const populated = await Alert.findById(alert._id)
    .populate('project', 'title projectCode')
    .populate('activity', 'title');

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
    .populate('project', 'title projectCode')
    .populate('activity', 'title')
    .populate('acknowledgedBy', 'name role');

  res.json({
    success: true,
    alert: populated,
  });
});

module.exports = { getAlerts, createAlert, updateAlertStatus };
