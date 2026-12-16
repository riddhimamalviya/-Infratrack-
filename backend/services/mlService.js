const axios = require('axios');
const env = require('../config/env');
const Activity = require('../models/Activity');
const ProgressUpdate = require('../models/ProgressUpdate');
const Evidence = require('../models/Evidence');
const ApiError = require('../utils/ApiError');

const getMlContractSpec = () => ({
  serviceUrl: env.mlService.url,
  healthEndpoint: `${env.mlService.url}/health`,
  predictEndpoint: `${env.mlService.url}/predict/delay-risk`,
  authHeader: 'x-api-key (optional via ML_SERVICE_API_KEY)',
  requestPayloadExample: {
    project_id: 'string',
    project_code: 'string',
    sector: 'Transportation',
    planned_progress_pct: 65,
    actual_progress_pct: 48,
    schedule_deviation_days: 14,
    total_activities: 8,
    delayed_activities: 3,
    blocked_activities: 1,
    milestones_completed: 1,
    milestones_total: 3,
    budget_utilization_pct: 58.4,
    days_remaining: 92,
    total_duration_days: 365,
    recent_progress_velocity_pct: 2.5,
    weather_issue_count_30d: 3,
    pending_evidence_count: 2,
  },
  expectedResponseExample: {
    delay_risk_score: 74,
    delay_probability: 0.74,
    predicted_delay_days: 22,
    risk_level: 'High',
    confidence_score: 0.86,
    model_version: 'xgboost-v1.0',
    contributing_factors: [
      {
        factor: 'Schedule Deviation',
        impact: 0.42,
        detail: 'Actual progress lags planned schedule by 17 percentage points.',
      },
    ],
    recommendations: [
      'Reallocate workforce to lagging critical-path activities.',
    ],
  },
});

const checkMlServiceHealth = async () => {
  try {
    const healthTimeoutMs = Math.min(Math.max(env.mlService.timeoutMs || 15000, 5000), 15000);
    const res = await axios.get(`${env.mlService.url}/health`, {
      timeout: healthTimeoutMs,
      headers: env.mlService.apiKey ? { 'x-api-key': env.mlService.apiKey } : {},
    });
    return {
      reachable: true,
      url: env.mlService.url,
      status: res.data?.status || 'ok',
      details: res.data,
    };
  } catch (err) {
    return {
      reachable: false,
      url: env.mlService.url,
      status: 'unreachable',
      error: err.message,
      fallbackEnabled: env.mlService.fallbackEnabled,
    };
  }
};

const buildFeaturePayload = async (project) => {
  const [activities, recentUpdates, pendingEvidenceCount] = await Promise.all([
    Activity.find({ project: project._id }),
    ProgressUpdate.find({ project: project._id }).sort({ updateDate: -1 }).limit(10),
    Evidence.countDocuments({ project: project._id, verificationStatus: 'Pending' }),
  ]);

  const now = Date.now();
  const start = new Date(project.plannedStartDate).getTime();
  const end = new Date(project.plannedEndDate).getTime();
  const totalDurationDays = Math.max(1, Math.round((end - start) / (1000 * 60 * 60 * 24)));
  const daysRemaining = Math.round((end - now) / (1000 * 60 * 60 * 24));

  const delayedActivities = activities.filter((a) => a.status === 'Delayed' || a.scheduleDeviationDays >= 5).length;
  const blockedActivities = activities.filter((a) => a.status === 'Blocked').length;
  const milestones = activities.filter((a) => a.isMilestone);
  const milestonesCompleted = milestones.filter((m) => m.status === 'Completed').length;

  const avgVelocity =
    recentUpdates.length > 0
      ? Number(
          (
            recentUpdates.reduce((sum, u) => sum + Math.max(0, u.progressDelta || 0), 0) /
            recentUpdates.length
          ).toFixed(2)
        )
      : 0;

  const weatherIssues = recentUpdates.filter(
    (u) => u.weatherOrSiteCondition && !['Clear', 'Normal'].includes(u.weatherOrSiteCondition)
  ).length;

  const budgetUtilPct =
    project.budgetPlanned > 0
      ? Number(((project.budgetSpent / project.budgetPlanned) * 100).toFixed(2))
      : 0;

  return {
    features: {
      project_id: project._id.toString(),
      project_code: project.projectCode,
      sector: project.sector,
      planned_progress_pct: project.plannedProgress || 0,
      actual_progress_pct: project.overallProgress || 0,
      schedule_deviation_days: project.scheduleDeviationDays || 0,
      total_activities: activities.length,
      delayed_activities: delayedActivities,
      blocked_activities: blockedActivities,
      milestones_completed: milestonesCompleted,
      milestones_total: milestones.length,
      budget_utilization_pct: budgetUtilPct,
      days_remaining: daysRemaining,
      total_duration_days: totalDurationDays,
      recent_progress_velocity_pct: avgVelocity,
      weather_issue_count_30d: weatherIssues,
      pending_evidence_count: pendingEvidenceCount,
    },
    activities,
  };
};

const computeRuleFallbackPrediction = (features) => {
  const progressGap = Math.max(0, features.planned_progress_pct - features.actual_progress_pct);
  const deviationFactor = Math.min(40, Math.max(0, features.schedule_deviation_days) * 1.6);
  const delayedRatio =
    features.total_activities > 0 ? features.delayed_activities / features.total_activities : 0;
  const blockedPenalty = features.blocked_activities * 10;
  const weatherPenalty = features.weather_issue_count_30d * 4;

  const rawScore = Math.round(
    Math.min(
      98,
      Math.max(
        8,
        progressGap * 1.1 + deviationFactor + delayedRatio * 25 + blockedPenalty + weatherPenalty
      )
    )
  );

  let riskLevel = 'Low';
  if (rawScore >= 75) riskLevel = 'Critical';
  else if (rawScore >= 55) riskLevel = 'High';
  else if (rawScore >= 30) riskLevel = 'Medium';

  const predictedDelayDays = Math.max(
    0,
    Math.round(features.schedule_deviation_days * 1.25 + features.blocked_activities * 5)
  );

  const contributingFactors = [
    {
      factor: 'Schedule & Progress Gap',
      impact: Number((progressGap / 100).toFixed(2)),
      detail: `Actual progress (${features.actual_progress_pct}%) vs planned (${features.planned_progress_pct}%) with ${features.schedule_deviation_days}d deviation.`,
    },
    {
      factor: 'Activity Bottlenecks',
      impact: Number((delayedRatio + features.blocked_activities * 0.1).toFixed(2)),
      detail: `${features.delayed_activities} delayed and ${features.blocked_activities} blocked activities out of ${features.total_activities}.`,
    },
    {
      factor: 'Site & Supply Conditions',
      impact: Number(Math.min(1, features.weather_issue_count_30d * 0.15).toFixed(2)),
      detail: `${features.weather_issue_count_30d} adverse weather/supply events in recent field logs.`,
    },
  ];

  const recommendations = [];
  if (features.blocked_activities > 0) {
    recommendations.push('Resolve blocked activity dependencies immediately via site coordination review.');
  }
  if (progressGap >= 10) {
    recommendations.push('Increase shift capacity or parallel work fronts to close the schedule gap.');
  }
  if (features.pending_evidence_count > 0) {
    recommendations.push(`Verify ${features.pending_evidence_count} pending evidence submission(s) to confirm field completion.`);
  }
  if (recommendations.length === 0) {
    recommendations.push('Maintain current cadence and weekly milestone tracking.');
  }

  return {
    source: 'rule-fallback',
    mlModelVersion: 'infratrack-fallback-heuristic-v1',
    delayRiskScore: rawScore,
    delayProbability: Number((rawScore / 100).toFixed(2)),
    predictedDelayDays,
    riskLevel,
    confidenceScore: 0.72,
    contributingFactors,
    recommendations,
  };
};

const requestDelayPrediction = async (project) => {
  const { features, activities } = await buildFeaturePayload(project);

  try {
    const response = await axios.post(
      `${env.mlService.url}/predict/delay-risk`,
      features,
      {
        timeout: env.mlService.timeoutMs,
        headers: {
          'Content-Type': 'application/json',
          ...(env.mlService.apiKey ? { 'x-api-key': env.mlService.apiKey } : {}),
        },
      }
    );

    const data = response.data || {};
    return {
      source: 'ml-fastapi',
      mlModelVersion: data.model_version || 'fastapi-ml-v1',
      delayRiskScore: Number(data.delay_risk_score ?? 0),
      delayProbability: Number(data.delay_probability ?? (data.delay_risk_score || 0) / 100),
      predictedDelayDays: Number(data.predicted_delay_days ?? 0),
      riskLevel: data.risk_level || 'Medium',
      confidenceScore: Number(data.confidence_score ?? 0.8),
      contributingFactors: Array.isArray(data.contributing_factors) ? data.contributing_factors : [],
      recommendations: Array.isArray(data.recommendations) ? data.recommendations : [],
      inputSnapshot: features,
      activities,
    };
  } catch (err) {
    throw new ApiError(
      503,
      `External Python FastAPI ML service at ${env.mlService.url} is currently unavailable (${err.message}). Start the ML service or use POST /api/predictions/external once ready.`,
      { mlServiceUrl: env.mlService.url, reason: err.message }
    );
  }
};

module.exports = {
  getMlContractSpec,
  checkMlServiceHealth,
  buildFeaturePayload,
  requestDelayPrediction,
};
