const axios = require('axios');
const env = require('../config/env');

const isGeminiConfigured = () => Boolean(env.gemini.apiKey);

const callGemini = async (promptText) => {
  if (!isGeminiConfigured()) return null;

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${env.gemini.model}:generateContent?key=${env.gemini.apiKey}`;
  const response = await axios.post(
    url,
    {
      contents: [{ parts: [{ text: promptText }] }],
      generationConfig: {
        temperature: 0.35,
        maxOutputTokens: 700,
      },
    },
    { timeout: 12000 }
  );

  const text =
    response.data?.candidates?.[0]?.content?.parts
      ?.map((part) => part.text || '')
      .join('\n')
      .trim() || '';

  return text || null;
};

const generatePredictionExplanation = async ({ project, predictionData, activities }) => {
  const delayedActivities = activities
    .filter((a) => a.scheduleDeviationDays > 0 || a.status === 'Delayed' || a.status === 'Blocked')
    .slice(0, 5)
    .map((a) => `${a.title} (${a.actualProgress}% vs ${a.plannedProgress}% planned, ${a.scheduleDeviationDays}d deviation)`);

  const prompt = [
    'You are an infrastructure project controls analyst. Explain this delay-risk prediction concisely in 3-5 sentences for a project manager, plus 3 concrete mitigation actions.',
    `Project: ${project.title} (${project.projectCode}), Sector: ${project.sector}, Status: ${project.status}`,
    `Progress: ${project.overallProgress}% actual vs ${project.plannedProgress}% planned (${project.scheduleDeviationDays} days schedule deviation).`,
    `ML Prediction: Risk Level = ${predictionData.riskLevel}, Score = ${predictionData.delayRiskScore}/100, Predicted Delay = ${predictionData.predictedDelayDays} days, Source = ${predictionData.source}.`,
    `Delayed/Blocked Activities: ${delayedActivities.length ? delayedActivities.join('; ') : 'None flagged'}.`,
    `Top Factors: ${(predictionData.contributingFactors || []).map((f) => `${f.factor}: ${f.detail}`).join('; ')}`,
  ].join('\n');

  try {
    const aiText = await callGemini(prompt);
    if (aiText) {
      return { explanation: aiText, engine: 'gemini-api' };
    }
  } catch (err) {
    console.warn('[Gemini] Falling back to structured explanation:', err.message);
  }

  const gap = Math.max(0, (project.plannedProgress || 0) - (project.overallProgress || 0));
  const explanation = `${project.title} currently shows a ${predictionData.riskLevel} delay risk (score ${predictionData.delayRiskScore}/100, projected ${predictionData.predictedDelayDays} days delay). Actual progress (${project.overallProgress}%) trails planned progress (${project.plannedProgress}%) by ${gap} percentage points with a schedule deviation of ${project.scheduleDeviationDays} days.${delayedActivities.length ? ` Key lagging items include: ${delayedActivities.slice(0, 3).join(', ')}.` : ''}`;

  return { explanation, engine: 'structured-template' };
};

const generateProjectReportNarrative = async ({
  project,
  reportType,
  metrics,
  recentUpdates,
  latestPrediction,
}) => {
  const updateLines = recentUpdates
    .slice(0, 5)
    .map((u) => `- ${new Date(u.updateDate).toISOString().slice(0, 10)}: ${u.workSummary} (${u.reportedProgress}%)`)
    .join('\n');

  const prompt = [
    `Generate a professional ${reportType} report for an infrastructure project. Keep it crisp, structured, and factual with sections: Executive Overview, Schedule & Budget Health, Key Risks, and Recommended Actions.`,
    `Project: ${project.title} (${project.projectCode}) in ${project.location?.city}, ${project.location?.state}`,
    `Metrics: ${JSON.stringify(metrics)}`,
    `Latest ML Delay Risk: ${latestPrediction ? `${latestPrediction.riskLevel} (${latestPrediction.delayRiskScore}/100, +${latestPrediction.predictedDelayDays}d)` : 'Not yet run'}`,
    `Recent Field Updates:\n${updateLines || 'No recent field updates.'}`,
  ].join('\n\n');

  try {
    const aiText = await callGemini(prompt);
    if (aiText) {
      return {
        aiNarrative: aiText,
        generationEngine: 'gemini-api',
      };
    }
  } catch (err) {
    console.warn('[Gemini] Report generation fallback:', err.message);
  }

  const budgetUtil =
    project.budgetPlanned > 0
      ? Math.round((project.budgetSpent / project.budgetPlanned) * 100)
      : 0;

  const aiNarrative = [
    `### Executive Overview`,
    `${project.title} (${project.projectCode}) is currently **${project.status}** at **${project.overallProgress}%** physical completion against **${project.plannedProgress}%** planned (${project.scheduleDeviationDays} days schedule deviation).`,
    ``,
    `### Schedule & Budget Health`,
    `- Activities Completed: ${metrics.completedActivities}/${metrics.totalActivities} (${metrics.delayedActivities} delayed/blocked)`,
    `- Budget Utilization: ${budgetUtil}% (${project.budgetSpent.toLocaleString()} / ${project.budgetPlanned.toLocaleString()})`,
    `- Verified Evidence Items: ${metrics.verifiedEvidence}/${metrics.totalEvidence}`,
    ``,
    `### Delay Risk Assessment`,
    latestPrediction
      ? `Latest assessment indicates **${latestPrediction.riskLevel}** risk (${latestPrediction.delayRiskScore}/100) with estimated **${latestPrediction.predictedDelayDays} days** potential delay.`
      : `No ML delay prediction recorded yet; monitor critical-path activities closely.`,
    ``,
    `### Recommended Actions`,
    `1. Prioritize recovery scheduling on activities exceeding 5 days deviation.`,
    `2. Complete verification for any pending site evidence submissions.`,
    `3. Review contractor workforce allocation and supply bottlenecks weekly.`,
  ].join('\n');

  return {
    aiNarrative,
    generationEngine: 'structured-template',
  };
};

module.exports = {
  isGeminiConfigured,
  generatePredictionExplanation,
  generateProjectReportNarrative,
};
