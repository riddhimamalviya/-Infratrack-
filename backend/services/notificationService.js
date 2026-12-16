const Alert = require('../models/Alert');
const Project = require('../models/Project');
const Activity = require('../models/Activity');
const Prediction = require('../models/Prediction');

const MS_PER_DAY = 1000 * 60 * 60 * 24;

const getDateBucket = () => new Date().toISOString().slice(0, 10);

/**
 * Create a persistent MongoDB in-app notification with eventKey deduplication.
 */
const createAndDispatchAlert = async ({
  project,
  activity = null,
  alertType = 'Schedule Deviation',
  severity = 'Warning',
  title,
  message,
  eventKey = '',
  targetRoles = ['Admin', 'Project Manager'],
  recipientUser = null,
}) => {
  const projectId = project?._id || project;

  if (eventKey) {
    const existingByKey = await Alert.findOne({ project: projectId, eventKey });
    if (existingByKey) {
      return existingByKey;
    }
  }

  const deliveryLog = [
    {
      channel: 'inApp',
      status: 'delivered',
      recipient: targetRoles.join(', '),
      sidOrDetail: 'Stored in MongoDB alerts collection',
      sentAt: new Date(),
    },
  ];

  const alert = await Alert.create({
    project: projectId,
    activity: activity ? activity._id || activity : null,
    alertType,
    severity,
    title: String(title || 'InfraTrack Notification').slice(0, 180),
    message,
    eventKey,
    targetRoles,
    recipientUser: recipientUser || project?.manager || null,
    notificationChannels: {
      inApp: true,
    },
    deliveryLog,
  });

  return alert;
};

// --------------------------------------------------
// 1. ML DELAY RISK NOTIFICATION
// --------------------------------------------------

const triggerHighDelayRiskAlert = async ({ project, prediction }) => {
  if (!project || !prediction) return null;
  if (project.status === 'Completed') return null;

  const isHighOrCritical = ['High', 'Critical'].includes(prediction.riskLevel);
  const isMediumWithDelay =
    prediction.riskLevel === 'Medium' && Number(prediction.predictedDelayDays || 0) > 0;

  if (!isHighOrCritical && !isMediumWithDelay) return null;

  const eventKey = `delay-risk:${project._id}:${prediction.riskLevel}:${getDateBucket()}`;
  const factorsList = (prediction.contributingFactors || [])
    .slice(0, 3)
    .map((f) => (typeof f === 'string' ? f : f.detail || f.factor))
    .filter(Boolean);
  const factorsSummary = factorsList.length
    ? factorsList.join('; ')
    : 'Schedule deviation and activity progress indicators.';

  const severity =
    prediction.riskLevel === 'Critical'
      ? 'Critical'
      : prediction.riskLevel === 'High'
        ? 'High'
        : 'Warning';

  return createAndDispatchAlert({
    project,
    alertType: 'Delay Risk',
    severity,
    title: `${prediction.riskLevel} Delay Risk (${prediction.delayRiskScore}/100) — ${project.title}`,
    message: `ML model predicts ${prediction.predictedDelayDays ?? 0} day(s) delay. ${factorsSummary.slice(0, 220)}`,
    eventKey,
    targetRoles: ['Admin', 'Project Manager', 'Site Engineer'],
    recipientUser: project.manager,
  });
};

// --------------------------------------------------
// 2. PROJECT & ACTIVITY SCHEDULE DELAY ALERTS
// --------------------------------------------------

const triggerDeviationAlertIfNeeded = async ({ project, activity }) => {
  if (!project || !activity) return null;
  if (activity.status === 'Completed' || (activity.actualProgress || 0) >= 100) return null;

  const deviation = Number(activity.scheduleDeviationDays || 0);
  const isDelayedOrBlocked =
    activity.status === 'Delayed' || activity.status === 'Blocked';
  const lagsBehind = (activity.plannedProgress || 0) > (activity.actualProgress || 0);

  if ((deviation < 5 || !lagsBehind) && !isDelayedOrBlocked) return null;

  const existingUnread = await Alert.findOne({
    project: project._id,
    activity: activity._id,
    alertType: 'Schedule Deviation',
    status: 'Unread',
  });
  if (existingUnread) return existingUnread;

  const severity = deviation >= 14 || activity.status === 'Blocked' ? 'Critical' : 'High';
  const eventKey = `activity-delay:${project._id}:${activity._id}:${getDateBucket()}`;

  return createAndDispatchAlert({
    project,
    activity,
    alertType: 'Schedule Deviation',
    severity,
    title: `Schedule delay on ${activity.title}`,
    message: `${activity.title} in ${project.title} is ${deviation} days behind schedule (${activity.actualProgress}% actual vs ${activity.plannedProgress}% planned).`,
    eventKey,
    targetRoles: ['Admin', 'Project Manager', 'Site Engineer'],
    recipientUser: project.manager,
  });
};

const triggerProjectDelayAlertIfNeeded = async ({ project }) => {
  if (!project) return null;
  if (project.status === 'Completed' || project.status === 'On Hold') return null;

  const deviation = Number(project.scheduleDeviationDays || 0);
  const planned = Number(project.plannedProgress || 0);
  const actual = Number(project.overallProgress || 0);

  const isDelayedStatus = project.status === 'Delayed';
  const hasRealScheduleLag = deviation >= 5 && planned > actual;

  if (!isDelayedStatus && !hasRealScheduleLag) return null;

  const eventKey = `project-delay:${project._id}:${getDateBucket()}`;
  const severity = isDelayedStatus || deviation >= 14 ? 'Critical' : 'High';

  return createAndDispatchAlert({
    project,
    alertType: 'Schedule Deviation',
    severity,
    title: `Project Delay Alert — ${project.title}`,
    message: `${project.title} (${project.projectCode}) is ${deviation} day(s) behind expected schedule (${actual}% actual vs ${planned}% planned progress).`,
    eventKey,
    targetRoles: ['Admin', 'Project Manager', 'Site Engineer'],
    recipientUser: project.manager,
  });
};

// --------------------------------------------------
// 3. MILESTONE & DEADLINE NOTIFICATIONS
// --------------------------------------------------

const triggerCompletionAlertIfNeeded = async ({ project, activity }) => {
  if (!project || !activity || (activity.actualProgress || 0) < 100) return null;

  const alertType = activity.isMilestone ? 'Milestone Reached' : 'Activity Completed';
  const eventKey = `${activity.isMilestone ? 'milestone-reached' : 'activity-completed'}:${activity._id}`;

  const existing = await Alert.findOne({
    project: project._id,
    activity: activity._id,
    alertType,
  });
  if (existing) return existing;

  return createAndDispatchAlert({
    project,
    activity,
    alertType,
    severity: 'Info',
    title: activity.isMilestone
      ? `Milestone reached: ${activity.title}`
      : `Activity completed: ${activity.title}`,
    message: `${activity.title} in ${project.title} reached 100% completion. Overall project progress is now ${project.overallProgress}%.`,
    eventKey,
    targetRoles: ['Admin', 'Project Manager', 'Site Engineer'],
    recipientUser: project.manager,
  });
};

const triggerApproachingMilestoneAlerts = async ({ project, activities = [] }) => {
  if (!project || !Array.isArray(activities) || activities.length === 0) return [];
  if (project.status === 'Completed') return [];

  const now = Date.now();
  const threeDaysMs = 3 * MS_PER_DAY;
  const results = [];

  for (const act of activities) {
    if (!act.isMilestone || (act.actualProgress || 0) >= 100 || !act.plannedEndDate) continue;
    const dueMs = new Date(act.plannedEndDate).getTime();
    const diffMs = dueMs - now;
    if (diffMs < 0 || diffMs > threeDaysMs) continue;

    const daysLeft = Math.max(0, Math.ceil(diffMs / MS_PER_DAY));
    const eventKey = `milestone-approaching:${act._id}:${getDateBucket()}`;
    const dueDateStr = new Date(act.plannedEndDate).toISOString().slice(0, 10);

    const alert = await createAndDispatchAlert({
      project,
      activity: act,
      alertType: 'Milestone Approaching',
      severity: daysLeft <= 1 ? 'High' : 'Warning',
      title: `Milestone approaching: ${act.title} (due ${dueDateStr})`,
      message: `Milestone "${act.title}" in ${project.title} is due in ${daysLeft} day(s) (${act.actualProgress || 0}% complete).`,
      eventKey,
      targetRoles: ['Admin', 'Project Manager', 'Site Engineer'],
      recipientUser: project.manager,
    });
    results.push(alert);
  }

  return results;
};

const triggerOverdueMilestoneAlerts = async ({ project, activities = [] }) => {
  if (!project || !Array.isArray(activities) || activities.length === 0) return [];
  if (project.status === 'Completed') return [];

  const now = Date.now();
  const results = [];

  for (const act of activities) {
    if (
      !act.isMilestone ||
      (act.actualProgress || 0) >= 100 ||
      act.status === 'Completed' ||
      !act.plannedEndDate
    ) {
      continue;
    }

    const dueMs = new Date(act.plannedEndDate).getTime();
    if (dueMs >= now) continue;

    const overdueDays = Math.max(1, Math.floor((now - dueMs) / MS_PER_DAY));
    const dueDateStr = new Date(act.plannedEndDate).toISOString().slice(0, 10);
    const eventKey = `milestone-overdue:${act._id}:${getDateBucket()}`;

    const alert = await createAndDispatchAlert({
      project,
      activity: act,
      alertType: 'Milestone Missed',
      severity: overdueDays >= 7 ? 'Critical' : 'High',
      title: `Milestone overdue: ${act.title}`,
      message: `Milestone "${act.title}" in ${project.title} passed its planned date (${dueDateStr}) and is ${overdueDays} day(s) overdue (${act.actualProgress || 0}% complete).`,
      eventKey,
      targetRoles: ['Admin', 'Project Manager', 'Site Engineer'],
      recipientUser: project.manager,
    });
    results.push(alert);
  }

  return results;
};

const triggerApproachingDeadlineAlertIfNeeded = async ({ project }) => {
  if (!project || project.status === 'Completed' || (project.overallProgress || 0) >= 100) {
    return null;
  }
  if (!project.plannedEndDate) return null;

  const now = Date.now();
  const endMs = new Date(project.plannedEndDate).getTime();
  const diffMs = endMs - now;
  const sevenDaysMs = 7 * MS_PER_DAY;

  if (diffMs < 0 || diffMs > sevenDaysMs) return null;

  const daysLeft = Math.max(0, Math.ceil(diffMs / MS_PER_DAY));
  const dueDateStr = new Date(project.plannedEndDate).toISOString().slice(0, 10);
  const eventKey = `project-deadline:${project._id}:${getDateBucket()}`;

  return createAndDispatchAlert({
    project,
    alertType: 'Deadline Approaching',
    severity: daysLeft <= 2 ? 'High' : 'Warning',
    title: `Deadline approaching — ${project.title} (due ${dueDateStr})`,
    message: `${project.title} (${project.projectCode}) is scheduled to finish in ${daysLeft} day(s) with ${project.overallProgress || 0}% completion.`,
    eventKey,
    targetRoles: ['Admin', 'Project Manager', 'Site Engineer'],
    recipientUser: project.manager,
  });
};

// --------------------------------------------------
// 4. SIGNIFICANT PROGRESS UPDATE & STATUS UPDATES
// --------------------------------------------------

const triggerProgressUpdateAlertIfNeeded = async ({
  project,
  activity,
  progressUpdate,
}) => {
  if (!project || !activity || !progressUpdate) return null;

  const delta = Number(progressUpdate.progressDelta || 0);
  const reported = Number(progressUpdate.reportedProgress || 0);
  const hasIssues = Boolean(
    progressUpdate.issuesFaced && String(progressUpdate.issuesFaced).trim().length > 0
  );
  const adverseCondition =
    progressUpdate.weatherOrSiteCondition &&
    !['Clear', 'Normal'].includes(progressUpdate.weatherOrSiteCondition);

  const isSignificant =
    Math.abs(delta) >= 15 || reported >= 100 || hasIssues || adverseCondition;

  if (!isSignificant) return null;

  const eventKey = `progress-update:${progressUpdate._id}`;
  const severity = hasIssues || adverseCondition ? 'Warning' : 'Info';

  return createAndDispatchAlert({
    project,
    activity,
    alertType: 'Progress Update',
    severity,
    title: `Significant update on ${activity.title} (${reported}%)`,
    message: `${activity.title} in ${project.title} updated from ${progressUpdate.previousProgress}% to ${reported}%. ${progressUpdate.workSummary}${hasIssues ? ` | Issues: ${progressUpdate.issuesFaced}` : ''}`,
    eventKey,
    targetRoles: ['Admin', 'Project Manager'],
    recipientUser: project.manager,
  });
};

const triggerProjectStatusAlertIfNeeded = async ({ project, previousStatus }) => {
  if (!project || !previousStatus || project.status === previousStatus) return null;
  if (!['At Risk', 'Delayed', 'On Hold'].includes(project.status)) return null;

  const eventKey = `project-status:${project._id}:${project.status}:${getDateBucket()}`;
  const severity = project.status === 'Delayed' ? 'High' : 'Warning';

  return createAndDispatchAlert({
    project,
    alertType: project.status === 'Delayed' ? 'Schedule Deviation' : 'System',
    severity,
    title: `Project status updated to ${project.status} — ${project.title}`,
    message: `${project.title} (${project.projectCode}) changed status from ${previousStatus} to ${project.status} (${project.overallProgress || 0}% actual vs ${project.plannedProgress || 0}% planned).`,
    eventKey,
    targetRoles: ['Admin', 'Project Manager', 'Site Engineer'],
    recipientUser: project.manager,
  });
};

// --------------------------------------------------
// 5. PROJECT COMPLETION & AI REPORT AVAILABLE
// --------------------------------------------------

const triggerProjectCompletionAlertIfNeeded = async ({ project }) => {
  if (!project || project.status !== 'Completed') return null;

  const eventKey = `project-completed:${project._id}`;
  return createAndDispatchAlert({
    project,
    alertType: 'Project Completed',
    severity: 'Info',
    title: `Project Completed — ${project.title}`,
    message: `${project.title} (${project.projectCode}) has been marked as Completed (${project.overallProgress ?? 100}% progress).`,
    eventKey,
    targetRoles: ['Admin', 'Project Manager', 'Site Engineer'],
    recipientUser: project.manager,
  });
};

const triggerReportAvailableAlertIfNeeded = async ({ project, report, regenerated = false }) => {
  if (!project || !report) return null;

  const eventKey = regenerated
    ? `report-regenerated:${report._id}:${getDateBucket()}`
    : `report-available:${report._id}`;

  return createAndDispatchAlert({
    project,
    alertType: 'Report Available',
    severity: 'Info',
    title: `${regenerated ? 'Updated AI Report Available' : 'New AI Report Available'} — ${report.title}`,
    message: `${report.reportType} (${report.generationEngine}) is ready for ${project.title} (${project.projectCode}).`,
    eventKey,
    targetRoles: ['Admin', 'Project Manager', 'Site Engineer'],
    recipientUser: project.manager,
  });
};

// --------------------------------------------------
// 6. SYNC PROJECT NOTIFICATIONS ON LOGIN / FETCH
// --------------------------------------------------

const syncNotificationsForUserProjects = async (user) => {
  if (!user) return;

  const projectFilter =
    user.role === 'Admin'
      ? { status: { $ne: 'Completed' } }
      : user.role === 'Public Viewer'
        ? { isPublic: true, status: { $ne: 'Completed' } }
        : {
            status: { $ne: 'Completed' },
            $or: [
              { createdBy: user._id },
              { manager: user._id },
              { assignedEngineers: user._id },
            ],
          };

  const projects = await Project.find(projectFilter).select(
    'title projectCode status overallProgress plannedProgress scheduleDeviationDays plannedEndDate manager'
  );
  if (!projects.length) return;

  const projectIds = projects.map((p) => p._id);

  const [allActivities, recentPredictions] = await Promise.all([
    Activity.find({ project: { $in: projectIds } }).select(
      'project title isMilestone plannedEndDate plannedProgress actualProgress scheduleDeviationDays status'
    ),
    Prediction.find({ project: { $in: projectIds } })
      .sort({ predictedAt: -1 })
      .select('project riskLevel delayRiskScore predictedDelayDays contributingFactors'),
  ]);

  const activitiesByProject = new Map();
  for (const act of allActivities) {
    const pid = String(act.project);
    if (!activitiesByProject.has(pid)) activitiesByProject.set(pid, []);
    activitiesByProject.get(pid).push(act);
  }

  const latestPredByProject = new Map();
  for (const pred of recentPredictions) {
    const pid = String(pred.project);
    if (!latestPredByProject.has(pid)) latestPredByProject.set(pid, pred);
  }

  const tasks = [];
  for (const project of projects) {
    const pid = String(project._id);
    const acts = activitiesByProject.get(pid) || [];
    const latestPred = latestPredByProject.get(pid);

    tasks.push(triggerProjectDelayAlertIfNeeded({ project }));
    tasks.push(triggerApproachingDeadlineAlertIfNeeded({ project }));
    tasks.push(triggerApproachingMilestoneAlerts({ project, activities: acts }));
    tasks.push(triggerOverdueMilestoneAlerts({ project, activities: acts }));
    if (latestPred) {
      tasks.push(triggerHighDelayRiskAlert({ project, prediction: latestPred }));
    }
  }

  await Promise.allSettled(tasks);
};

module.exports = {
  createAndDispatchAlert,
  triggerHighDelayRiskAlert,
  triggerDeviationAlertIfNeeded,
  triggerProjectDelayAlertIfNeeded,
  triggerCompletionAlertIfNeeded,
  triggerApproachingMilestoneAlerts,
  triggerOverdueMilestoneAlerts,
  triggerApproachingDeadlineAlertIfNeeded,
  triggerProgressUpdateAlertIfNeeded,
  triggerProjectStatusAlertIfNeeded,
  triggerProjectCompletionAlertIfNeeded,
  triggerReportAvailableAlertIfNeeded,
  syncNotificationsForUserProjects,
};
