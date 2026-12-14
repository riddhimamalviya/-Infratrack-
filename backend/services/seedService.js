const {
  User,
  Project,
  Activity,
  ProgressUpdate,
  Evidence,
  Prediction,
  Report,
  Alert,
} = require('../models');
const { recalculateProjectMetrics } = require('./deviationService');

const daysFromNow = (offsetDays) => {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d;
};

const seedDemoData = async ({ force = false } = {}) => {
  const existingUsers = await User.countDocuments();
  if (existingUsers > 0 && !force) {
    return { skipped: true, reason: 'Database already populated' };
  }

  if (force) {
    await Promise.all([
      Alert.deleteMany({}),
      Report.deleteMany({}),
      Prediction.deleteMany({}),
      Evidence.deleteMany({}),
      ProgressUpdate.deleteMany({}),
      Activity.deleteMany({}),
      Project.deleteMany({}),
      User.deleteMany({}),
    ]);
  }

  const users = await User.create([
    {
      name: 'Aarav Mehta',
      email: 'admin@infratrack.io',
      password: 'Admin@123',
      role: 'Admin',
      phone: '+919876543210',
      department: 'Central Infrastructure Governance',
      organization: 'InfraTrack Authority',
    },
    {
      name: 'Priya Sharma',
      email: 'pm@infratrack.io',
      password: 'Manager@123',
      role: 'Project Manager',
      phone: '+919876543211',
      department: 'Urban Transit & Civil Works',
      organization: 'Metro Infra Corp',
    },
    {
      name: 'Rohan Kulkarni',
      email: 'engineer@infratrack.io',
      password: 'Engineer@123',
      role: 'Site Engineer',
      phone: '+919876543212',
      department: 'Structural & Field Engineering',
      organization: 'Metro Infra Corp',
    },
    {
      name: 'Neha Verma',
      email: 'public@infratrack.io',
      password: 'Public@123',
      role: 'Public Viewer',
      phone: '',
      department: 'Citizen Oversight',
      organization: 'Public Transparency Portal',
    },
  ]);

  const [adminUser, pmUser, engineerUser] = users;

  const projects = await Project.create([
    {
      projectCode: 'INF-2026-001',
      title: 'Metro Line 4 Elevated Viaduct & Stations',
      description:
        'Construction of a 14.2 km elevated metro rail corridor with 9 stations, traction substation, and automated signaling integration.',
      sector: 'Transportation',
      location: {
        city: 'Pune',
        state: 'Maharashtra',
        address: 'Hinjewadi Phase II - Shivajinagar Corridor',
        coordinates: { lat: 18.5679, lng: 73.7702 },
      },
      contractorName: 'Apex Civil & Rail Consortium',
      contractorContact: '+91-20-44556677',
      budgetPlanned: 145000000,
      budgetSpent: 82400000,
      plannedStartDate: daysFromNow(-120),
      plannedEndDate: daysFromNow(150),
      actualStartDate: daysFromNow(-118),
      status: 'In Progress',
      isPublic: true,
      publicSummary:
        'Elevated corridor civil piers at 78% completion; station concourse erection active across 6 stations.',
      internalNotes: 'Steel girder dispatch from Nashik yard delayed by 9 days due to monsoon freight restrictions.',
      manager: pmUser._id,
      assignedEngineers: [engineerUser._id],
      createdBy: adminUser._id,
      tags: ['metro', 'viaduct', 'urban-transit'],
    },
    {
      projectCode: 'INF-2026-002',
      title: 'Narmada Regional Water Treatment & Pipeline Grid',
      description:
        '250 MLD rapid gravity water treatment plant and 42 km pressurized ductile-iron distribution trunk line serving 18 municipal wards.',
      sector: 'Water & Sanitation',
      location: {
        city: 'Indore',
        state: 'Madhya Pradesh',
        address: 'Zone-4 Pumping Station & Reservoir Site',
        coordinates: { lat: 22.7196, lng: 75.8577 },
      },
      contractorName: 'HydroGrid Engineering Ltd.',
      contractorContact: '+91-731-2244880',
      budgetPlanned: 68000000,
      budgetSpent: 39100000,
      plannedStartDate: daysFromNow(-160),
      plannedEndDate: daysFromNow(60),
      actualStartDate: daysFromNow(-150),
      status: 'Delayed',
      isPublic: true,
      publicSummary:
        'Main filtration tanks structurally complete; trenching along Ward 11-14 awaiting utility shifting clearance.',
      internalNotes: 'Right-of-way utility conflict at NH-52 crossing causing critical-path slippage.',
      manager: pmUser._id,
      assignedEngineers: [engineerUser._id],
      createdBy: adminUser._id,
      tags: ['water', 'pipeline', 'wtp'],
    },
    {
      projectCode: 'INF-2026-003',
      title: 'Solar Microgrid & Substation Modernization',
      description:
        '40 MW utility-scale solar array with 15 MWh BESS battery storage and SCADA smart-grid automation.',
      sector: 'Energy',
      location: {
        city: 'Jaipur',
        state: 'Rajasthan',
        address: 'Sitapura Industrial Energy Park',
        coordinates: { lat: 26.7845, lng: 75.8473 },
      },
      contractorName: 'SunVolt Power Systems',
      contractorContact: '+91-141-3399110',
      budgetPlanned: 52000000,
      budgetSpent: 41200000,
      plannedStartDate: daysFromNow(-140),
      plannedEndDate: daysFromNow(45),
      actualStartDate: daysFromNow(-140),
      status: 'In Progress',
      isPublic: true,
      publicSummary:
        'PV array mounting 90% complete; inverter synchronization and grid protection testing underway.',
      internalNotes: 'On track for commissioning ahead of summer peak load.',
      manager: pmUser._id,
      assignedEngineers: [engineerUser._id],
      createdBy: adminUser._id,
      tags: ['solar', 'smart-grid', 'bess'],
    },
    {
      projectCode: 'INF-2026-004',
      title: 'District Command & Emergency Response Data Center',
      description:
        'Tier-III municipal fiber-optic operations and disaster telemetry bunker with redundant power and traffic sensor feeds.',
      sector: 'Smart City',
      location: {
        city: 'Bengaluru',
        state: 'Karnataka',
        address: 'Secure Civic Tech Enclave',
        coordinates: { lat: 12.9716, lng: 77.5946 },
      },
      contractorName: 'SecureNet Infra Systems',
      contractorContact: '+91-80-66778899',
      budgetPlanned: 34000000,
      budgetSpent: 12500000,
      plannedStartDate: daysFromNow(-45),
      plannedEndDate: daysFromNow(140),
      actualStartDate: daysFromNow(-42),
      status: 'In Progress',
      isPublic: false,
      publicSummary: 'Restricted security infrastructure project.',
      internalNotes: 'Restricted access facility — excluded from public transparency portal.',
      manager: pmUser._id,
      assignedEngineers: [engineerUser._id],
      createdBy: adminUser._id,
      tags: ['smart-city', 'restricted', 'datacenter'],
    },
  ]);

  const [metroProject, waterProject, solarProject, commandProject] = projects;

  const activities = await Activity.create([
    // Metro Project
    {
      project: metroProject._id,
      title: 'Geotechnical Survey & Pile Foundations',
      description: 'Bored cast-in-situ piling across 180 pier locations.',
      category: 'Substructure',
      isMilestone: true,
      milestoneCode: 'MS-M1',
      sequenceOrder: 1,
      weightPercentage: 25,
      plannedStartDate: daysFromNow(-120),
      plannedEndDate: daysFromNow(-40),
      actualStartDate: daysFromNow(-118),
      actualEndDate: daysFromNow(-38),
      actualProgress: 100,
      assignedTo: engineerUser._id,
      updatedBy: engineerUser._id,
    },
    {
      project: metroProject._id,
      title: 'Pier Caps & Precast Segment Erection',
      description: 'Launching gantry erection of precast concrete box-girder spans.',
      category: 'Superstructure',
      isMilestone: true,
      milestoneCode: 'MS-M2',
      sequenceOrder: 2,
      weightPercentage: 35,
      plannedStartDate: daysFromNow(-50),
      plannedEndDate: daysFromNow(30),
      actualStartDate: daysFromNow(-46),
      actualProgress: 64,
      assignedTo: engineerUser._id,
      updatedBy: engineerUser._id,
    },
    {
      project: metroProject._id,
      title: 'Station Concourse Steel Roofing',
      description: 'Structural steel truss assembly for 9 elevated stations.',
      category: 'Stations',
      isMilestone: false,
      sequenceOrder: 3,
      weightPercentage: 25,
      plannedStartDate: daysFromNow(-20),
      plannedEndDate: daysFromNow(90),
      actualStartDate: daysFromNow(-12),
      actualProgress: 28,
      assignedTo: engineerUser._id,
      updatedBy: engineerUser._id,
    },
    {
      project: metroProject._id,
      title: 'Track Laying & CBTC Signaling',
      description: 'Ballastless track plinths and communication-based train control cabling.',
      category: 'Systems',
      isMilestone: true,
      milestoneCode: 'MS-M3',
      sequenceOrder: 4,
      weightPercentage: 15,
      plannedStartDate: daysFromNow(40),
      plannedEndDate: daysFromNow(150),
      actualProgress: 0,
      assignedTo: engineerUser._id,
      updatedBy: pmUser._id,
    },

    // Water Project (Behind schedule)
    {
      project: waterProject._id,
      title: 'Clariflocculator & Filter Beds Civil Works',
      description: 'RCC water-retaining structures and baffle walls.',
      category: 'Civil Works',
      isMilestone: true,
      milestoneCode: 'MS-W1',
      sequenceOrder: 1,
      weightPercentage: 35,
      plannedStartDate: daysFromNow(-160),
      plannedEndDate: daysFromNow(-55),
      actualStartDate: daysFromNow(-150),
      actualEndDate: daysFromNow(-45),
      actualProgress: 100,
      assignedTo: engineerUser._id,
      updatedBy: engineerUser._id,
    },
    {
      project: waterProject._id,
      title: 'Ductile Iron Trunk Main Laying (42 km)',
      description: 'Trench excavation, bedding, pipe lowering, and hydro-testing.',
      category: 'Pipeline',
      isMilestone: true,
      milestoneCode: 'MS-W2',
      sequenceOrder: 2,
      weightPercentage: 40,
      plannedStartDate: daysFromNow(-90),
      plannedEndDate: daysFromNow(15),
      actualStartDate: daysFromNow(-80),
      actualProgress: 42,
      assignedTo: engineerUser._id,
      updatedBy: engineerUser._id,
    },
    {
      project: waterProject._id,
      title: 'High-Lift Pump House & Electromechanical',
      description: 'Installation of 6 vertical turbine pumps and VFD panels.',
      category: 'MEP',
      isMilestone: true,
      milestoneCode: 'MS-W3',
      sequenceOrder: 3,
      weightPercentage: 25,
      plannedStartDate: daysFromNow(-30),
      plannedEndDate: daysFromNow(60),
      actualStartDate: daysFromNow(-15),
      actualProgress: 18,
      status: 'Blocked',
      assignedTo: engineerUser._id,
      updatedBy: pmUser._id,
    },

    // Solar Project (Healthy)
    {
      project: solarProject._id,
      title: 'Module Mounting Structures & PV Panels',
      description: 'Pile ramming and installation of 72,000 bifacial PV modules.',
      category: 'Generation',
      isMilestone: true,
      milestoneCode: 'MS-S1',
      sequenceOrder: 1,
      weightPercentage: 50,
      plannedStartDate: daysFromNow(-140),
      plannedEndDate: daysFromNow(-10),
      actualStartDate: daysFromNow(-140),
      actualProgress: 94,
      assignedTo: engineerUser._id,
      updatedBy: engineerUser._id,
    },
    {
      project: solarProject._id,
      title: 'BESS Battery Containers & 132kV Grid Tie-In',
      description: 'Battery rack integration, transformer bay, and protection relays.',
      category: 'Substation',
      isMilestone: true,
      milestoneCode: 'MS-S2',
      sequenceOrder: 2,
      weightPercentage: 50,
      plannedStartDate: daysFromNow(-45),
      plannedEndDate: daysFromNow(45),
      actualStartDate: daysFromNow(-44),
      actualProgress: 68,
      assignedTo: engineerUser._id,
      updatedBy: engineerUser._id,
    },

    // Private Command Center Project
    {
      project: commandProject._id,
      title: 'Tier-III Bunker Civil & Shielding Works',
      description: 'Reinforced shell and EMI shielding installation.',
      category: 'Security Civil',
      isMilestone: true,
      milestoneCode: 'MS-C1',
      sequenceOrder: 1,
      weightPercentage: 60,
      plannedStartDate: daysFromNow(-45),
      plannedEndDate: daysFromNow(50),
      actualStartDate: daysFromNow(-42),
      actualProgress: 48,
      assignedTo: engineerUser._id,
      updatedBy: engineerUser._id,
    },
    {
      project: commandProject._id,
      title: 'Redundant Fiber & Telemetry Rack Fitout',
      description: 'Dual-path dark fiber termination and server rack deployment.',
      category: 'IT Infrastructure',
      isMilestone: true,
      milestoneCode: 'MS-C2',
      sequenceOrder: 2,
      weightPercentage: 40,
      plannedStartDate: daysFromNow(25),
      plannedEndDate: daysFromNow(140),
      actualProgress: 0,
      assignedTo: engineerUser._id,
      updatedBy: pmUser._id,
    },
  ]);

  // Recalculate accurate plannedProgress, deviationDays, and project statuses
  for (const p of projects) {
    await recalculateProjectMetrics(p._id);
  }

  const refreshedProjects = await Project.find({});
  const refreshedActivities = await Activity.find({});

  const metroSpanAct = refreshedActivities.find((a) =>
    a.title.includes('Pier Caps & Precast Segment')
  );
  const waterPipeAct = refreshedActivities.find((a) =>
    a.title.includes('Ductile Iron Trunk Main')
  );
  const waterPumpAct = refreshedActivities.find((a) =>
    a.title.includes('High-Lift Pump House')
  );
  const solarBessAct = refreshedActivities.find((a) =>
    a.title.includes('BESS Battery Containers')
  );

  const progressUpdates = await ProgressUpdate.create([
    {
      project: metroProject._id,
      activity: metroSpanAct._id,
      submittedBy: engineerUser._id,
      previousProgress: 52,
      reportedProgress: 64,
      progressDelta: 12,
      plannedProgressAtTime: metroSpanAct.plannedProgress,
      scheduleDeviationDays: metroSpanAct.scheduleDeviationDays,
      workSummary:
        'Launched 18 precast box-girder segments between Piers P-42 and P-48; post-tensioning grouting completed.',
      issuesFaced: 'Minor crane scheduling overlap during night window.',
      weatherOrSiteCondition: 'Clear',
      workersOnSite: 142,
      updateDate: daysFromNow(-2),
    },
    {
      project: waterProject._id,
      activity: waterPipeAct._id,
      submittedBy: engineerUser._id,
      previousProgress: 36,
      reportedProgress: 42,
      progressDelta: 6,
      plannedProgressAtTime: waterPipeAct.plannedProgress,
      scheduleDeviationDays: waterPipeAct.scheduleDeviationDays,
      workSummary:
        'Laid 2.1 km of 900mm DI pipeline in Ward 9. Hydro-pressure test passed for Sector B.',
      issuesFaced: 'Underground telecom cable relocation pending near NH-52 junction.',
      weatherOrSiteCondition: 'Supply Delay',
      workersOnSite: 68,
      updateDate: daysFromNow(-3),
    },
    {
      project: waterProject._id,
      activity: waterPumpAct._id,
      submittedBy: engineerUser._id,
      previousProgress: 15,
      reportedProgress: 18,
      progressDelta: 3,
      plannedProgressAtTime: waterPumpAct.plannedProgress,
      scheduleDeviationDays: waterPumpAct.scheduleDeviationDays,
      workSummary:
        'Completed pump foundation anchor bolts; VFD switchgear enclosure delivery pushed by vendor.',
      issuesFaced: 'Awaiting VFD panel customs clearance.',
      weatherOrSiteCondition: 'Equipment Issue',
      workersOnSite: 24,
      updateDate: daysFromNow(-1),
    },
    {
      project: solarProject._id,
      activity: solarBessAct._id,
      submittedBy: engineerUser._id,
      previousProgress: 55,
      reportedProgress: 68,
      progressDelta: 13,
      plannedProgressAtTime: solarBessAct.plannedProgress,
      scheduleDeviationDays: solarBessAct.scheduleDeviationDays,
      workSummary:
        'Placed 4 BESS battery containers on concrete pads and terminated DC busbars to central inverters.',
      issuesFaced: '',
      weatherOrSiteCondition: 'Clear',
      workersOnSite: 56,
      updateDate: daysFromNow(-1),
    },
  ]);

  // Embedded SVG data URLs so demo evidence previews render reliably offline & online
  const makeSiteSvg = (label, color) => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="450"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${color}"/><stop offset="100%" stop-color="#0f172a"/></linearGradient></defs><rect width="800" height="450" fill="url(#g)"/><rect x="32" y="32" width="736" height="386" rx="16" fill="none" stroke="rgba(255,255,255,0.25)" stroke-width="2"/><text x="56" y="210" fill="#ffffff" font-family="Arial,sans-serif" font-size="30" font-weight="bold">${label}</text><text x="56" y="255" fill="#cbd5e1" font-family="Arial,sans-serif" font-size="18">InfraTrack Verified Site Inspection Capture</text></svg>`;
    return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
  };

  await Evidence.create([
    {
      project: metroProject._id,
      activity: metroSpanAct._id,
      progressUpdate: progressUpdates[0]._id,
      submittedBy: engineerUser._id,
      title: 'Pier P-46 Box Girder Launching Inspection',
      description: 'Precast span alignment and bearing pad seating verified with total station.',
      imageUrl: makeSiteSvg('Metro Line 4 — Span P-46 Segment Launching', '#1d4ed8'),
      storageProvider: 'external-url',
      geoTag: { lat: 18.569, lng: 73.772, locationName: 'Hinjewadi Pier P-46' },
      capturedAt: daysFromNow(-2),
      verificationStatus: 'Approved',
      verifiedBy: pmUser._id,
      verifiedAt: daysFromNow(-1),
      verificationRemarks: 'Alignment within 2mm tolerance. Approved.',
    },
    {
      project: waterProject._id,
      activity: waterPipeAct._id,
      progressUpdate: progressUpdates[1]._id,
      submittedBy: engineerUser._id,
      title: 'Ward 9 Ductile Iron Trench & Valve Chamber',
      description: '900mm DI pipe jointing prior to sand cushioning and backfilling.',
      imageUrl: makeSiteSvg('Narmada Pipeline — Ward 9 Trenching', '#0f766e'),
      storageProvider: 'external-url',
      geoTag: { lat: 22.721, lng: 75.861, locationName: 'Indore Ward 9 Trunk Line' },
      capturedAt: daysFromNow(-3),
      verificationStatus: 'Pending',
    },
    {
      project: solarProject._id,
      activity: solarBessAct._id,
      progressUpdate: progressUpdates[3]._id,
      submittedBy: engineerUser._id,
      title: 'BESS Container Pad & Inverter Busbar',
      description: '4x 3.75 MWh lithium iron phosphate battery enclosures anchored.',
      imageUrl: makeSiteSvg('Jaipur Solar Park — BESS Substation Bay', '#b45309'),
      storageProvider: 'external-url',
      geoTag: { lat: 26.785, lng: 75.848, locationName: 'Sitapura Solar Substation' },
      capturedAt: daysFromNow(-1),
      verificationStatus: 'Approved',
      verifiedBy: pmUser._id,
      verifiedAt: daysFromNow(-1),
      verificationRemarks: 'Earthing resistance log attached and approved.',
    },
  ]);

  const waterRefreshed = refreshedProjects.find((p) => p.projectCode === 'INF-2026-002');
  const metroRefreshed = refreshedProjects.find((p) => p.projectCode === 'INF-2026-001');
  const solarRefreshed = refreshedProjects.find((p) => p.projectCode === 'INF-2026-003');

  await Prediction.create([
    {
      project: waterRefreshed._id,
      source: 'demo-sample',
      mlModelVersion: 'demo-sample-preview',
      delayRiskScore: 82,
      delayProbability: 0.82,
      predictedDelayDays: 29,
      riskLevel: 'Critical',
      confidenceScore: 0.84,
      contributingFactors: [
        {
          factor: 'Utility Relocation Bottleneck',
          impact: 0.45,
          detail: 'Trunk main trenching lags planned progress due to NH-52 utility clearance.',
        },
        {
          factor: 'Blocked MEP Procurement',
          impact: 0.37,
          detail: 'High-Lift Pump House VFD panel delivery blocked at customs.',
        },
      ],
      llmExplanation:
        'Narmada Regional Water Treatment & Pipeline Grid carries a Critical delay risk (82/100, +29 projected days) driven by blocked VFD switchgear procurement and unresolved NH-52 utility shifting along the 42 km trunk corridor.',
      recommendations: [
        'Escalate municipal utility-shifting permit with NHAI regional office.',
        'Authorize parallel night-shift pipe laying in cleared Ward 12-15 segments.',
        'Expedite air-freight or alternate domestic sourcing for VFD control panels.',
      ],
      requestedBy: pmUser._id,
      predictedAt: daysFromNow(-1),
    },
    {
      project: metroRefreshed._id,
      source: 'demo-sample',
      mlModelVersion: 'demo-sample-preview',
      delayRiskScore: 44,
      delayProbability: 0.44,
      predictedDelayDays: 9,
      riskLevel: 'Medium',
      confidenceScore: 0.79,
      contributingFactors: [
        {
          factor: 'Steel Truss Dispatch Lag',
          impact: 0.28,
          detail: 'Station concourse steel roofing started 8 days behind baseline.',
        },
        {
          factor: 'Precast Yard Output',
          impact: 0.16,
          detail: 'Box-girder erection cadence steady at 9 segments/week.',
        },
      ],
      llmExplanation:
        'Metro Line 4 shows a Medium delay risk (44/100, +9 projected days). Substructure piling is 100% complete, and current girder launching pace can recover minor station steel dispatch slippage if a second erection crane is deployed.',
      recommendations: [
        'Add secondary mobile crane at Station 4 concourse roof erection.',
        'Lock track-plinth handover milestones ahead of signaling mobilization.',
      ],
      requestedBy: pmUser._id,
      predictedAt: daysFromNow(-2),
    },
    {
      project: solarRefreshed._id,
      source: 'demo-sample',
      mlModelVersion: 'demo-sample-preview',
      delayRiskScore: 16,
      delayProbability: 0.16,
      predictedDelayDays: 0,
      riskLevel: 'Low',
      confidenceScore: 0.89,
      contributingFactors: [
        {
          factor: 'Strong Execution Velocity',
          impact: 0.1,
          detail: 'PV module installation at 94% ahead of summer peak target.',
        },
      ],
      llmExplanation:
        'Solar Microgrid & Substation Modernization is operating at Low delay risk (16/100) with zero projected completion slippage.',
      recommendations: ['Proceed with pre-commissioning grid synchronization checklist.'],
      requestedBy: pmUser._id,
      predictedAt: daysFromNow(-1),
    },
  ]);

  await Report.create([
    {
      project: waterRefreshed._id,
      title: 'Monthly Deviation & Recovery Brief — Narmada Water Grid',
      reportType: 'Deviation Analysis',
      periodStart: daysFromNow(-30),
      periodEnd: new Date(),
      summaryText:
        'Pipeline laying behind baseline due to NH-52 utility clearance; recovery plan initiated for Wards 12-15.',
      aiNarrative:
        '### Executive Overview\nNarmada Regional Water Treatment & Pipeline Grid requires immediate critical-path intervention. Civil treatment tanks are 100% complete, while trunk pipeline laying (42%) and pump house MEP (18%, Blocked) account for the current schedule variance.\n\n### Recommended Actions\n1. Fast-track NH-52 utility shifting approval.\n2. Split pipe-laying crews across two independent ward fronts.\n3. Verify pending Ward 9 trenching evidence.',
      keyMetricsSnapshot: {
        overallProgress: waterRefreshed.overallProgress,
        plannedProgress: waterRefreshed.plannedProgress,
        scheduleDeviationDays: waterRefreshed.scheduleDeviationDays,
        budgetUtilizationPct: 58,
      },
      recommendations: [
        'Fast-track NH-52 utility clearance',
        'Deploy parallel trenching crew in Wards 12-15',
      ],
      generatedBy: pmUser._id,
      generationEngine: 'structured-template',
      isPublicReport: true,
    },
    {
      project: metroRefreshed._id,
      title: 'Public Transparency Progress Digest — Metro Line 4',
      reportType: 'Public Transparency Digest',
      periodStart: daysFromNow(-30),
      periodEnd: new Date(),
      summaryText:
        'Substructure piling 100% complete; precast viaduct segments advancing across Hinjewadi corridor.',
      aiNarrative:
        '### Public Progress Summary\nMetro Line 4 Elevated Viaduct & Stations continues steady progress with all 180 pier foundations completed and 64% of precast superstructure segments erected.',
      keyMetricsSnapshot: {
        overallProgress: metroRefreshed.overallProgress,
        plannedProgress: metroRefreshed.plannedProgress,
        scheduleDeviationDays: metroRefreshed.scheduleDeviationDays,
      },
      recommendations: ['Maintain weekly safety and structural alignment audits.'],
      generatedBy: adminUser._id,
      generationEngine: 'structured-template',
      isPublicReport: true,
    },
  ]);

  await Alert.create([
    {
      project: waterRefreshed._id,
      activity: waterPumpAct._id,
      alertType: 'Delay Risk',
      severity: 'Critical',
      title: 'Critical Delay Risk (82/100) — Narmada Water Grid',
      message:
        'VFD panel delivery is blocked and trunk pipeline lags baseline. Projected delay: 29 days.',
      targetRoles: ['Admin', 'Project Manager'],
      recipientUser: pmUser._id,
      status: 'Unread',
      notificationChannels: { inApp: true, whatsapp: true, sms: false },
      deliveryLog: [
        {
          channel: 'inApp',
          status: 'delivered',
          recipient: 'Admin, Project Manager',
          sidOrDetail: 'Seeded alert',
        },
        {
          channel: 'whatsapp',
          status: 'not-sent-unconfigured',
          recipient: pmUser.phone,
          sidOrDetail: 'Twilio not configured in demo seed',
        },
      ],
    },
    {
      project: waterRefreshed._id,
      activity: waterPipeAct._id,
      alertType: 'Evidence Pending',
      severity: 'Warning',
      title: 'Site Evidence Awaiting Verification',
      message:
        'Ward 9 Ductile Iron Trench & Valve Chamber photo submitted by Rohan Kulkarni awaits PM verification.',
      targetRoles: ['Project Manager'],
      recipientUser: pmUser._id,
      status: 'Unread',
      notificationChannels: { inApp: true, whatsapp: false, sms: false },
      deliveryLog: [
        {
          channel: 'inApp',
          status: 'delivered',
          recipient: 'Project Manager',
          sidOrDetail: 'Seeded alert',
        },
      ],
    },
    {
      project: metroRefreshed._id,
      activity: metroSpanAct._id,
      alertType: 'Schedule Deviation',
      severity: 'Info',
      title: 'Pier P-46 Evidence Verified',
      message:
        'Precast span alignment verification completed for Metro Line 4.',
      targetRoles: ['Project Manager', 'Site Engineer'],
      recipientUser: engineerUser._id,
      status: 'Acknowledged',
      acknowledgedBy: engineerUser._id,
      acknowledgedAt: daysFromNow(-1),
      notificationChannels: { inApp: true, whatsapp: false, sms: false },
      deliveryLog: [
        {
          channel: 'inApp',
          status: 'delivered',
          recipient: 'Site Engineer',
          sidOrDetail: 'Seeded alert',
        },
      ],
    },
  ]);

  return {
    skipped: false,
    counts: {
      users: users.length,
      projects: projects.length,
      activities: activities.length,
      progressUpdates: progressUpdates.length,
      evidence: 3,
      predictions: 3,
      reports: 2,
      alerts: 3,
    },
  };
};

module.exports = { seedDemoData };
