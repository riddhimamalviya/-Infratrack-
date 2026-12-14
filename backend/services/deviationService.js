const Activity = require('../models/Activity');
const Project = require('../models/Project');

const MS_PER_DAY = 1000 * 60 * 60 * 24;

const calculatePlannedProgress = (startDate, endDate, referenceDate = new Date()) => {
  if (!startDate || !endDate) return 0;
  const start = new Date(startDate).getTime();
  const end = new Date(endDate).getTime();
  const ref = new Date(referenceDate).getTime();

  if (ref <= start) return 0;
  if (ref >= end || end <= start) return 100;

  const elapsed = ref - start;
  const total = end - start;
  return Math.round((elapsed / total) * 100);
};

const calculateScheduleDeviationDays = (
  startDate,
  endDate,
  actualProgress,
  referenceDate = new Date()
) => {
  if (!startDate || !endDate) return 0;
  const start = new Date(startDate).getTime();
  const end = new Date(endDate).getTime();
  const ref = new Date(referenceDate).getTime();

  const durationDays = Math.max(1, Math.round((end - start) / MS_PER_DAY));
  const plannedProgress = calculatePlannedProgress(startDate, endDate, referenceDate);

  if (actualProgress >= 100) {
    if (ref <= end) return 0;
    return Math.round((ref - end) / MS_PER_DAY);
  }

  if (ref > end && actualProgress < 100) {
    const overdueDays = Math.round((ref - end) / MS_PER_DAY);
    const remainingDays = Math.round(((100 - actualProgress) / 100) * durationDays);
    return overdueDays + Math.max(1, Math.round(remainingDays * 0.5));
  }

  const progressGap = plannedProgress - actualProgress;
  return Math.round((progressGap / 100) * durationDays);
};

const deriveActivityStatus = (activity, deviationDays) => {
  if (activity.status === 'Blocked') return 'Blocked';
  if (activity.actualProgress >= 100) return 'Completed';
  if (activity.actualProgress === 0 && new Date() < new Date(activity.plannedStartDate)) {
    return 'Not Started';
  }
  if (deviationDays >= 7) return 'Delayed';
  if (activity.actualProgress > 0 || new Date() >= new Date(activity.plannedStartDate)) {
    return 'In Progress';
  }
  return 'Not Started';
};

const recalculateProjectMetrics = async (projectId) => {
  const project = await Project.findById(projectId);
  if (!project) return null;

  const activities = await Activity.find({ project: projectId });

  if (activities.length === 0) {
    const plannedProgress = calculatePlannedProgress(
      project.plannedStartDate,
      project.plannedEndDate
    );
    const deviationDays = calculateScheduleDeviationDays(
      project.plannedStartDate,
      project.plannedEndDate,
      project.overallProgress
    );
    project.plannedProgress = plannedProgress;
    project.scheduleDeviationDays = deviationDays;
    await project.save();
    return project;
  }

  let totalWeight = 0;
  let weightedActual = 0;
  let weightedPlanned = 0;

  for (const act of activities) {
    const actPlanned = calculatePlannedProgress(act.plannedStartDate, act.plannedEndDate);
    const actDeviation = calculateScheduleDeviationDays(
      act.plannedStartDate,
      act.plannedEndDate,
      act.actualProgress
    );
    const derivedStatus = deriveActivityStatus(act, actDeviation);

    if (
      act.plannedProgress !== actPlanned ||
      act.scheduleDeviationDays !== actDeviation ||
      act.status !== derivedStatus
    ) {
      act.plannedProgress = actPlanned;
      act.scheduleDeviationDays = actDeviation;
      act.status = derivedStatus;
      if (act.actualProgress >= 100 && !act.actualEndDate) {
        act.actualEndDate = new Date();
      }
      await act.save();
    }

    const weight = act.weightPercentage || 1;
    totalWeight += weight;
    weightedActual += act.actualProgress * weight;
    weightedPlanned += actPlanned * weight;
  }

  const overallProgress = totalWeight > 0 ? Math.round(weightedActual / totalWeight) : 0;
  const plannedProgress = totalWeight > 0 ? Math.round(weightedPlanned / totalWeight) : 0;
  const projectDeviation = calculateScheduleDeviationDays(
    project.plannedStartDate,
    project.plannedEndDate,
    overallProgress
  );

  project.overallProgress = overallProgress;
  project.plannedProgress = plannedProgress;
  project.scheduleDeviationDays = projectDeviation;

  if (project.status !== 'On Hold') {
    if (overallProgress >= 100) {
      project.status = 'Completed';
      if (!project.actualEndDate) project.actualEndDate = new Date();
    } else if (projectDeviation >= 14) {
      project.status = 'Delayed';
    } else if (projectDeviation >= 5) {
      project.status = 'At Risk';
    } else if (overallProgress > 0 || new Date() >= new Date(project.plannedStartDate)) {
      project.status = 'In Progress';
    } else {
      project.status = 'Planned';
    }
  }

  await project.save();
  return project;
};

module.exports = {
  calculatePlannedProgress,
  calculateScheduleDeviationDays,
  deriveActivityStatus,
  recalculateProjectMetrics,
};
