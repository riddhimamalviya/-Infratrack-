const axios = require('axios');
const env = require('../config/env');

const isGeminiConfigured = () => Boolean(env.gemini.apiKey && env.gemini.apiKey.trim());

const extractSafeGeminiError = (err) => {
  const apiMsg = err?.response?.data?.error?.message;
  if (apiMsg) return apiMsg;
  const raw = err?.message || 'Gemini request failed';
  // Strip any API key query parameter if present in error strings
  return raw.replace(/key=[^&\s]+/gi, 'key=[REDACTED]');
};

const callGemini = async (promptText, options = {}) => {
  if (!isGeminiConfigured()) return null;

  const model = env.gemini.model || 'gemini-2.5-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

  const generationConfig = {
    temperature: options.temperature ?? 0.3,
    maxOutputTokens: options.maxOutputTokens ?? 2048,
  };

  if (options.jsonMode) {
    generationConfig.responseMimeType = 'application/json';
  }

  const response = await axios.post(
    url,
    {
      contents: [{ parts: [{ text: promptText }] }],
      generationConfig,
    },
    {
      timeout: options.timeoutMs ?? 18000,
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': env.gemini.apiKey.trim(),
      },
    }
  );

  const text =
    response.data?.candidates?.[0]?.content?.parts
      ?.map((part) => part.text || '')
      .join('\n')
      .trim() || '';

  return text || null;
};

const parseJsonSafely = (rawText) => {
  if (!rawText || typeof rawText !== 'string') return null;
  const cleaned = rawText
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
};

const formatDateShort = (value) => {
  if (!value) return 'Not specified';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? 'Not specified' : d.toISOString().slice(0, 10);
};

const moneyINR = (value) => `INR ${Number(value || 0).toLocaleString('en-IN')}`;

const buildProjectContextPayload = ({
  project,
  activities = [],
  recentUpdates = [],
  latestPrediction = null,
  metrics = {},
  includeInternalNotes = true,
}) => {
  const completedActivities = activities
    .filter((a) => a.status === 'Completed' || a.actualProgress >= 100)
    .map((a) => ({
      title: a.title,
      isMilestone: Boolean(a.isMilestone),
      actualProgress: a.actualProgress,
    }));

  const pendingOrDelayedActivities = activities
    .filter((a) => a.status !== 'Completed' && (a.actualProgress || 0) < 100)
    .map((a) => ({
      title: a.title,
      status: a.status,
      isMilestone: Boolean(a.isMilestone),
      plannedProgress: a.plannedProgress,
      actualProgress: a.actualProgress,
      scheduleDeviationDays: a.scheduleDeviationDays,
      plannedEndDate: formatDateShort(a.plannedEndDate),
    }));

  const budgetPlanned = Number(project.budgetPlanned || 0);
  const budgetSpent = Number(project.budgetSpent || 0);
  const budgetUtilizationPct =
    budgetPlanned > 0 ? Math.round((budgetSpent / budgetPlanned) * 100) : null;

  return {
    project: {
      title: project.title,
      projectCode: project.projectCode,
      sector: project.sector,
      status: project.status,
      description: project.description || 'Not provided',
      location: {
        city: project.location?.city || 'N/A',
        state: project.location?.state || 'N/A',
      },
      plannedStartDate: formatDateShort(project.plannedStartDate),
      plannedEndDate: formatDateShort(project.plannedEndDate),
      actualStartDate: formatDateShort(project.actualStartDate),
      actualEndDate: formatDateShort(project.actualEndDate),
      overallProgressPct: project.overallProgress ?? 0,
      plannedProgressPct: project.plannedProgress ?? 0,
      progressGapPct: Number(
        ((project.plannedProgress ?? 0) - (project.overallProgress ?? 0)).toFixed(1)
      ),
      scheduleDeviationDays: project.scheduleDeviationDays ?? 0,
      budgetPlanned,
      budgetSpent,
      budgetRemaining: Math.max(0, budgetPlanned - budgetSpent),
      budgetUtilizationPct,
      ...(includeInternalNotes && project.internalNotes
        ? { internalNotes: project.internalNotes }
        : {}),
    },
    metrics,
    completedActivities,
    pendingOrDelayedActivities,
    recentFieldUpdates: recentUpdates.slice(0, 8).map((u) => ({
      date: formatDateShort(u.updateDate),
      previousProgress: u.previousProgress,
      reportedProgress: u.reportedProgress,
      progressDelta: u.progressDelta,
      workSummary: u.workSummary || 'No summary provided',
      issuesFaced: u.issuesFaced || 'None reported',
      weatherOrSiteCondition: u.weatherOrSiteCondition || 'Normal',
      workersOnSite: u.workersOnSite ?? 0,
    })),
    latestMlPrediction: latestPrediction
      ? {
        riskLevel: latestPrediction.riskLevel,
        delayRiskScore: latestPrediction.delayRiskScore,
        delayProbability: latestPrediction.delayProbability,
        predictedDelayDays: latestPrediction.predictedDelayDays,
        source: latestPrediction.source,
        predictedAt: formatDateShort(latestPrediction.predictedAt),
        contributingFactors: latestPrediction.contributingFactors || [],
        recommendations: latestPrediction.recommendations || [],
      }
      : null,
  };
};

// --------------------------------------------------
// ML PREDICTION EXPLANATION
// --------------------------------------------------

const generatePredictionExplanation = async ({
  project,
  predictionData,
  activities = [],
  recentUpdates = [],
}) => {
  const delayedActivities = activities
    .filter(
      (a) =>
        a.scheduleDeviationDays > 0 ||
        a.status === 'Delayed' ||
        a.status === 'Blocked'
    )
    .slice(0, 5)
    .map(
      (a) =>
        `${a.title} (${a.actualProgress}% actual vs ${a.plannedProgress}% planned, ${a.scheduleDeviationDays}d deviation, status: ${a.status})`
    );

  const recentIssues = recentUpdates
    .filter((u) => u.issuesFaced || (u.weatherOrSiteCondition && !['Clear', 'Normal'].includes(u.weatherOrSiteCondition)))
    .slice(0, 4)
    .map((u) => `${formatDateShort(u.updateDate)}: ${u.issuesFaced || u.weatherOrSiteCondition}`);

  const prompt = [
    'You are an infrastructure project controls analyst.',
    'Explain this existing ML delay-risk prediction in simple, clear language for a project manager using ONLY the actual data below.',
    'Do NOT invent numbers, activities, budgets, or risks.',
    'Write 4-6 concise sentences covering: (1) what the ML risk level, score, and predicted delay mean, (2) the project progress trend (planned vs actual), (3) the main contributing factors in plain language, and (4) 2-3 concrete, practical mitigation actions.',
    '',
    `Project: ${project.title} (${project.projectCode}), Sector: ${project.sector}, Status: ${project.status}`,
    `Progress: ${project.overallProgress ?? 0}% actual vs ${project.plannedProgress ?? 0}% planned (${project.scheduleDeviationDays ?? 0} days schedule deviation).`,
    `ML Prediction: Risk Level = ${predictionData.riskLevel}, Score = ${predictionData.delayRiskScore}/100, Predicted Delay = ${predictionData.predictedDelayDays} days, Source = ${predictionData.source || 'ml-fastapi'}.`,
    `Delayed/Blocked Activities: ${delayedActivities.length ? delayedActivities.join('; ') : 'None flagged'}.`,
    `Recent Field Issues: ${recentIssues.length ? recentIssues.join('; ') : 'None reported'}.`,
    `Top ML Contributing Factors: ${(predictionData.contributingFactors || []).map((f) => `${f.factor}: ${f.detail}`).join('; ') || 'None specified'}`,
    `ML Recommendations: ${(predictionData.recommendations || []).join('; ') || 'None specified'}`,
  ].join('\n');

  try {
    const aiText = await callGemini(prompt, { maxOutputTokens: 700 });
    if (aiText) {
      return {
        explanation: aiText,
        engine: 'gemini-api',
      };
    }
  } catch (err) {
    console.warn(
      '[Gemini] Falling back to structured prediction explanation:',
      extractSafeGeminiError(err)
    );
  }

  const gap = Math.max(
    0,
    (project.plannedProgress || 0) - (project.overallProgress || 0)
  );

  const factorSummary = (predictionData.contributingFactors || [])
    .slice(0, 2)
    .map((f) => f.detail || f.factor)
    .filter(Boolean)
    .join(' ');

  const explanation = `${project.title} currently shows a ${predictionData.riskLevel} delay risk (score ${predictionData.delayRiskScore}/100, projected ${predictionData.predictedDelayDays} days delay). Actual progress (${project.overallProgress || 0}%) trails planned progress (${project.plannedProgress || 0}%) by ${gap} percentage points with a schedule deviation of ${project.scheduleDeviationDays || 0} days.${delayedActivities.length ? ` Key lagging items include: ${delayedActivities.slice(0, 3).join(', ')}.` : ''}${factorSummary ? ` Contributing factors: ${factorSummary}` : ''}`;

  return {
    explanation,
    engine: 'structured-template',
  };
};

// --------------------------------------------------
// AI PROJECT INSIGHTS (PROJECT-SCOPED)
// --------------------------------------------------

const buildFallbackProjectInsights = ({
  project,
  activities = [],
  recentUpdates = [],
  latestPrediction = null,
  evidenceStats = {},
}) => {
  const actual = project.overallProgress ?? 0;
  const planned = project.plannedProgress ?? 0;
  const gap = Number((planned - actual).toFixed(1));
  const deviation = project.scheduleDeviationDays ?? 0;

  const delayedOrBlocked = activities.filter(
    (a) => a.status === 'Delayed' || a.status === 'Blocked' || a.scheduleDeviationDays > 0
  );
  const completedCount = activities.filter(
    (a) => a.status === 'Completed' || a.actualProgress >= 100
  ).length;
  const pendingCount = Math.max(0, activities.length - completedCount);

  const budgetPlanned = Number(project.budgetPlanned || 0);
  const budgetSpent = Number(project.budgetSpent || 0);
  const budgetUtilPct =
    budgetPlanned > 0 ? Math.round((budgetSpent / budgetPlanned) * 100) : null;

  const avgDelta =
    recentUpdates.length > 0
      ? Number(
        (
          recentUpdates.reduce((sum, u) => sum + (Number(u.progressDelta) || 0), 0) /
          recentUpdates.length
        ).toFixed(1)
      )
      : null;

  const performanceTrends = [
    `${project.title} is at ${actual}% actual progress against ${planned}% planned progress (${gap > 0 ? `${gap}% behind schedule` : `${Math.abs(gap)}% ahead or on schedule`}).`,
    `Out of ${activities.length} tracked activities, ${completedCount} are completed and ${pendingCount} remain pending (${delayedOrBlocked.length} delayed or blocked).`,
    avgDelta !== null
      ? `Across the last ${recentUpdates.length} field update(s), average reported progress gain per update is ${avgDelta} percentage points.`
      : 'No field progress updates have been logged yet to compute velocity trends.',
    budgetUtilPct !== null
      ? `Budget utilization stands at ${budgetUtilPct}% (${moneyINR(budgetSpent)} spent of ${moneyINR(budgetPlanned)} planned).`
      : 'Budget plan figures are not yet specified.',
  ].join(' ');

  const risks = [];
  if (deviation >= 5) {
    risks.push(`Schedule deviation of ${deviation} days indicates ongoing timeline slippage.`);
  }
  if (delayedOrBlocked.length > 0) {
    risks.push(
      `${delayedOrBlocked.length} activity/activities need attention: ${delayedOrBlocked
        .slice(0, 3)
        .map((a) => `${a.title} (${a.status}, ${a.scheduleDeviationDays || 0}d deviation)`)
        .join('; ')}.`
    );
  }
  const issueUpdates = recentUpdates.filter((u) => u.issuesFaced);
  if (issueUpdates.length > 0) {
    risks.push(`Recent site issues reported: ${issueUpdates.slice(0, 2).map((u) => u.issuesFaced).join('; ')}.`);
  }
  if (budgetUtilPct !== null && budgetUtilPct > actual + 15) {
    risks.push(`Budget utilization (${budgetUtilPct}%) is outpacing physical completion (${actual}%).`);
  }
  if ((evidenceStats.pending || 0) > 0) {
    risks.push(`${evidenceStats.pending} uploaded evidence item(s) are pending verification.`);
  }
  if (risks.length === 0) {
    risks.push('No major schedule or budget anomalies detected in the currently recorded project metrics.');
  }

  const mlPredictionExplanation = latestPrediction
    ? `The ML delay-risk model assessed this project as ${latestPrediction.riskLevel} risk (score ${latestPrediction.delayRiskScore}/100, estimated delay ${latestPrediction.predictedDelayDays} days, assessed on ${formatDateShort(latestPrediction.predictedAt)}). ${latestPrediction.llmExplanation || ''}`.trim()
    : 'No ML delay-risk prediction has been recorded for this project yet. Run a Delay-Risk Assessment to generate an ML score.';

  const contributingFactorsExplained = latestPrediction?.contributingFactors?.length
    ? latestPrediction.contributingFactors.map(
      (f) => `${f.factor}: ${f.detail || 'Identified as a driver by the ML model.'}`
    )
    : delayedOrBlocked.length > 0
      ? delayedOrBlocked.slice(0, 3).map(
        (a) => `${a.title}: currently ${a.status} at ${a.actualProgress}% vs ${a.plannedProgress}% planned.`
      )
      : ['No negative contributing factors recorded in current project data.'];

  const mitigationStrategies = latestPrediction?.recommendations?.length
    ? [...latestPrediction.recommendations]
    : [];
  if (delayedOrBlocked.length > 0 && mitigationStrategies.length < 3) {
    mitigationStrategies.push(
      `Prioritize recovery plan for ${delayedOrBlocked.slice(0, 2).map((a) => a.title).join(' and ')}.`
    );
  }
  if (gap > 5 && mitigationStrategies.length < 4) {
    mitigationStrategies.push('Increase weekly progress review cadence and address field blockers early.');
  }
  if (mitigationStrategies.length === 0) {
    mitigationStrategies.push('Maintain current execution pace and verify milestone evidence on schedule.');
  }

  const recommendations = [
    gap > 0
      ? `Close the ${gap} percentage point progress gap by focusing resources on pending critical activities.`
      : 'Maintain current schedule alignment and monitor upcoming milestones.',
    'Ensure site engineers submit regular field updates with photographic evidence for verification.',
    budgetUtilPct !== null
      ? `Review expenditure (${moneyINR(budgetSpent)}) against physical output (${actual}%) during weekly reviews.`
      : 'Record planned and spent budget figures to enable cost-vs-progress tracking.',
  ];

  return {
    summary: `${project.title} (${project.projectCode}) is currently "${project.status}" with ${actual}% actual progress vs ${planned}% planned (${deviation} days schedule deviation).`,
    performanceTrends,
    potentialRisks: risks,
    mlPredictionExplanation,
    contributingFactorsExplained,
    mitigationStrategies,
    recommendations,
    engine: 'structured-template',
  };
};

const generateProjectAiInsights = async ({
  project,
  activities = [],
  recentUpdates = [],
  latestPrediction = null,
  evidenceStats = {},
}) => {
  const contextPayload = buildProjectContextPayload({
    project,
    activities,
    recentUpdates,
    latestPrediction,
    metrics: {
      totalActivities: activities.length,
      completedActivities: activities.filter((a) => a.status === 'Completed' || a.actualProgress >= 100).length,
      delayedActivities: activities.filter((a) => a.status === 'Delayed' || a.status === 'Blocked').length,
      evidenceTotal: evidenceStats.total ?? 0,
      evidenceVerified: evidenceStats.verified ?? 0,
      evidencePending: evidenceStats.pending ?? 0,
    },
    includeInternalNotes: true,
  });

  const prompt = [
    'You are an expert infrastructure project intelligence analyst for InfraTrack.',
    'Analyze the ACTUAL project data below and return a valid JSON object with the exact keys specified.',
    'STRICT RULES:',
    '- Use ONLY the facts, numbers, activities, field updates, budget figures, and ML prediction data provided below.',
    '- Do NOT invent activities, dates, financial numbers, or ML scores.',
    '- If an ML prediction is null, state clearly in mlPredictionExplanation that no ML prediction has been run yet.',
    '- Keep explanations clear, practical, and easy to understand for project managers and engineers.',
    '',
    'Required JSON schema:',
    '{',
    '  "summary": "2-3 sentence executive insight on project status and condition",',
    '  "performanceTrends": "2-4 sentences analyzing progress trends, planned vs actual gap, velocity, and budget utilization",',
    '  "potentialRisks": ["risk 1", "risk 2"],',
    '  "mlPredictionExplanation": "Plain-language explanation of the existing ML delay risk prediction results (or note if none exists)",',
    '  "contributingFactorsExplained": ["factor explanation in simple language 1", "factor 2"],',
    '  "mitigationStrategies": ["actionable mitigation 1", "actionable mitigation 2"],',
    '  "recommendations": ["performance improvement recommendation 1", "recommendation 2"]',
    '}',
    '',
    `PROJECT DATA:\n${JSON.stringify(contextPayload)}`,
  ].join('\n');

  try {
    const raw = await callGemini(prompt, {
      jsonMode: true,
      maxOutputTokens: 1600,
      temperature: 0.25,
    });
    const parsed = parseJsonSafely(raw);
    if (parsed && parsed.summary && parsed.performanceTrends) {
      return {
        summary: String(parsed.summary),
        performanceTrends: String(parsed.performanceTrends),
        potentialRisks: Array.isArray(parsed.potentialRisks) ? parsed.potentialRisks.map(String) : [],
        mlPredictionExplanation: String(parsed.mlPredictionExplanation || ''),
        contributingFactorsExplained: Array.isArray(parsed.contributingFactorsExplained)
          ? parsed.contributingFactorsExplained.map(String)
          : [],
        mitigationStrategies: Array.isArray(parsed.mitigationStrategies)
          ? parsed.mitigationStrategies.map(String)
          : [],
        recommendations: Array.isArray(parsed.recommendations)
          ? parsed.recommendations.map(String)
          : [],
        engine: 'gemini-api',
      };
    }
  } catch (err) {
    console.warn(
      '[Gemini] Project AI insights fallback:',
      extractSafeGeminiError(err)
    );
  }

  return buildFallbackProjectInsights({
    project,
    activities,
    recentUpdates,
    latestPrediction,
    evidenceStats,
  });
};

// --------------------------------------------------
// REPORT-SPECIFIC AI INSTRUCTIONS (ALL 6 SECTIONS)
// --------------------------------------------------

const reportTypeFocus = {
  'Executive Summary':
    'Focus on high-level management visibility, overall project health, milestone progress, budget utilization, and strategic recommendations.',
  'Deviation Analysis':
    'Focus on planned versus actual progress gaps, schedule deviation days, lagging or blocked activities, and corrective schedule recovery steps.',
  'Delay Risk Brief':
    'Focus on the latest ML delay risk score, predicted delay days, contributing risk factors, vulnerable activities, and risk mitigation actions. If no ML prediction exists, clearly state that none has been recorded.',
  'Public Transparency Digest':
    'Use clear, citizen-friendly language suitable for public accountability. Do not include private internal notes or sensitive operational details; focus on public progress, work updates, budget spending overview, and verified evidence.',
  'Weekly Progress':
    'Focus on recent field updates in chronological order, work completed during the period, active issues/weather conditions, and immediate priorities for the coming week.',
};

// --------------------------------------------------
// STRUCTURED FALLBACK REPORT (6 REQUIRED SECTIONS)
// --------------------------------------------------

const generateFallbackReport = ({
  project,
  reportType,
  metrics,
  activities = [],
  recentUpdates = [],
  latestPrediction = null,
}) => {
  const actual = project.overallProgress || 0;
  const planned = project.plannedProgress || 0;
  const gap = Number((planned - actual).toFixed(1));
  const deviation = project.scheduleDeviationDays || 0;

  const budgetPlanned = Number(project.budgetPlanned || 0);
  const budgetSpent = Number(project.budgetSpent || 0);
  const budgetRemaining = Math.max(0, budgetPlanned - budgetSpent);
  const budgetUtil =
    budgetPlanned > 0 ? Math.round((budgetSpent / budgetPlanned) * 100) : 0;

  const completedList = activities.filter(
    (a) => a.status === 'Completed' || a.actualProgress >= 100
  );
  const pendingList = activities.filter(
    (a) => a.status !== 'Completed' && (a.actualProgress || 0) < 100
  );
  const delayedList = activities.filter(
    (a) => a.status === 'Delayed' || a.status === 'Blocked' || (a.scheduleDeviationDays || 0) > 0
  );

  const updatesChrono = [...recentUpdates]
    .slice(0, 8)
    .reverse()
    .map(
      (u) =>
        `- ${formatDateShort(u.updateDate)}: ${u.workSummary || 'No summary'} (Progress: ${u.reportedProgress ?? 'N/A'}%${u.issuesFaced ? `; Issues: ${u.issuesFaced}` : ''})`
    );

  const factorLines = latestPrediction?.contributingFactors?.length
    ? latestPrediction.contributingFactors.map(
      (f) => `- ${f.factor || 'Factor'}: ${f.detail || 'No details available'}`
    )
    : [];

  const recLines = latestPrediction?.recommendations?.length
    ? [...latestPrediction.recommendations]
    : [];

  if (delayedList.length > 0) {
    recLines.push(
      `Prioritize recovery actions on delayed/blocked activities: ${delayedList.slice(0, 3).map((a) => a.title).join(', ')}.`
    );
  }
  if (gap > 0) {
    recLines.push(
      `Close the ${gap}% planned-vs-actual progress gap through weekly milestone tracking and resource reallocation.`
    );
  }
  if ((metrics.totalEvidence || 0) > (metrics.verifiedEvidence || 0)) {
    recLines.push(
      `Verify the ${metrics.totalEvidence - metrics.verifiedEvidence} pending site evidence submission(s).`
    );
  }
  if (recLines.length === 0) {
    recLines.push('Maintain current execution pace and continue routine progress and budget monitoring.');
  }

  return [
    `## 1. AI-Generated Project Summary`,
    `- **Project:** ${project.title} (${project.projectCode}) | **Sector:** ${project.sector || 'N/A'} | **Location:** ${project.location?.city || 'N/A'}, ${project.location?.state || 'N/A'}`,
    `- **Condition & Status:** Currently **${project.status}** (${reportType}).`,
    `- **Current Progress & Completion:** ${actual}% actual completion against ${planned}% planned progress (${deviation} days schedule deviation).`,
    `- **Important Observations:** ${metrics.completedActivities ?? completedList.length} of ${metrics.totalActivities ?? activities.length} activities completed; ${metrics.verifiedEvidence ?? 0}/${metrics.totalEvidence ?? 0} evidence items verified.${latestPrediction ? ` Latest ML assessment indicates **${latestPrediction.riskLevel}** delay risk (${latestPrediction.delayRiskScore}/100).` : ' No ML delay-risk prediction recorded yet.'}`,
    '',
    `## 2. Progress Analysis`,
    `- **Planned vs Actual:** Planned progress is ${planned}% while actual progress is ${actual}%, resulting in a progress gap of ${gap} percentage points.`,
    `- **Completed Activities (${completedList.length}):** ${completedList.length ? completedList.map((a) => a.title).join(', ') : 'None completed yet.'}`,
    `- **Pending Activities (${pendingList.length}):** ${pendingList.length ? pendingList.slice(0, 6).map((a) => `${a.title} (${a.actualProgress || 0}% - ${a.status})`).join('; ') : 'No pending activities.'}`,
    updatesChrono.length
      ? `- **Recent Field Updates:**\n${updatesChrono.join('\n')}`
      : '- **Recent Field Updates:** No recent field updates recorded.',
    '',
    `## 3. Delay Analysis`,
    `- **Schedule Deviation:** ${deviation} days overall schedule deviation.`,
    delayedList.length
      ? `- **Activities Affecting Completion:**\n${delayedList.slice(0, 6).map((a) => `  - ${a.title}: ${a.status}, ${a.actualProgress}% actual vs ${a.plannedProgress}% planned (${a.scheduleDeviationDays || 0}d deviation)`).join('\n')}`
      : '- **Activities Affecting Completion:** No delayed or blocked activities flagged.',
    factorLines.length
      ? `- **Contributing Factors (from ML & site logs):**\n${factorLines.join('\n')}`
      : '- **Contributing Factors:** No specific delay risk factors recorded.',
    '',
    `## 4. Budget Analysis`,
    budgetPlanned > 0
      ? `- **Planned Budget:** ${moneyINR(budgetPlanned)}\n- **Total Expenditure:** ${moneyINR(budgetSpent)}\n- **Remaining Budget:** ${moneyINR(budgetRemaining)}\n- **Budget Utilization:** ${budgetUtil}%\n- **Budget Observations:** ${budgetUtil > actual + 15 ? 'Expenditure pace exceeds physical progress; monitor cost efficiency closely.' : 'Budget utilization is aligned with or below current expenditure thresholds.'}`
      : '- Budget figures are not yet recorded for this project.',
    '',
    `## 5. AI Recommendations`,
    ...recLines.map((r, i) => `${i + 1}. ${r}`),
    '',
    `## 6. Report Conclusion`,
    `${project.title} is currently in **${project.status}** status at ${actual}% completion (${gap > 0 ? `${gap}% behind planned progress` : 'on or ahead of planned progress'}). ${delayedList.length > 0 ? `Immediate attention to ${delayedList.length} lagging activity/activities and active risk mitigation will help stabilize delivery.` : 'Continued milestone monitoring and timely evidence verification are recommended to sustain delivery.'}`,
  ].join('\n');
};

// --------------------------------------------------
// MAIN PROJECT REPORT GENERATOR
// --------------------------------------------------

const generateProjectReportNarrative = async ({
  project,
  reportType,
  metrics,
  activities = [],
  recentUpdates = [],
  latestPrediction = null,
}) => {
  const selectedType = reportTypeFocus[reportType]
    ? reportType
    : 'Executive Summary';

  const isPublicDigest = selectedType === 'Public Transparency Digest';

  const contextPayload = buildProjectContextPayload({
    project,
    activities,
    recentUpdates,
    latestPrediction,
    metrics,
    includeInternalNotes: !isPublicDigest,
  });

  const prompt = [
    'You are an experienced infrastructure project reporting analyst for InfraTrack.',
    `REPORT TYPE: ${selectedType}`,
    `REPORT EMPHASIS: ${reportTypeFocus[selectedType]}`,
    '',
    'REQUIRED REPORT STRUCTURE (include ALL 6 numbered sections with clear Markdown headings):',
    '1. ## 1. AI-Generated Project Summary (overall project condition, current progress, completion status, important observations)',
    '2. ## 2. Progress Analysis (planned vs actual progress, progress gaps, completed and pending activities, recent field updates)',
    '3. ## 3. Delay Analysis (possible reasons for delays from actual project/field/ML data, contributing factors, activities affecting completion)',
    '4. ## 4. Budget Analysis (total budget and expenditure if available, budget utilization, possible budget concerns)',
    '5. ## 5. AI Recommendations (practical steps to improve progress, ways to reduce delays, project management recommendations)',
    '6. ## 6. Report Conclusion (short professional conclusion summarizing overall project condition)',
    '',
    'STRICT ACCURACY RULES:',
    '- Use ONLY the actual project, activity, progress update, budget, evidence, and ML prediction data provided below.',
    '- NEVER invent activities, dates, progress percentages, budget values, or risk scores.',
    '- If any data is missing or zero, state clearly that it is unavailable or not yet recorded.',
    isPublicDigest
      ? '- This is a public digest: use accessible citizen-friendly language and do not reveal private internal notes or personal contacts.'
      : '- Keep tone professional, analytical, and actionable for project stakeholders.',
    '',
    `ACTUAL PROJECT DATA:\n${JSON.stringify(contextPayload)}`,
  ].join('\n');

  try {
    const aiText = await callGemini(prompt, {
      maxOutputTokens: 2400,
      temperature: 0.3,
    });

    if (aiText) {
      return {
        aiNarrative: aiText,
        generationEngine: 'gemini-api',
      };
    }
  } catch (err) {
    console.warn(
      '[Gemini] Report generation fallback:',
      extractSafeGeminiError(err)
    );
  }

  const aiNarrative = generateFallbackReport({
    project,
    reportType: selectedType,
    metrics,
    activities,
    recentUpdates,
    latestPrediction,
  });

  return {
    aiNarrative,
    generationEngine: 'structured-template',
  };
};

module.exports = {
  isGeminiConfigured,
  generatePredictionExplanation,
  generateProjectAiInsights,
  generateProjectReportNarrative,
};
