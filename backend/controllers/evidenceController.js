const Evidence = require('../models/Evidence');
const Project = require('../models/Project');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { uploadEvidenceImage } = require('../services/cloudinaryService');
const { createAndDispatchAlert } = require('../services/notificationService');


const getEvidence = asyncHandler(async (req, res) => {
  const { projectId, verificationStatus } = req.query;
  const filter = {};

  if (verificationStatus && verificationStatus !== 'All') {
    filter.verificationStatus = verificationStatus;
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
        throw new ApiError(403, 'Access denied to project evidence.');
      }

      filter.project = projectId;
    } else {
      filter.project = { $in: allowedProjectIds };
    }

    // Public viewers can only see approved evidence
    if (req.user.role === 'Public Viewer') {
      filter.verificationStatus = 'Approved';
    }
  } else if (projectId) {
    filter.project = projectId;
  }

  const evidenceList = await Evidence.find(filter)
    .populate('project', 'title projectCode isPublic')
    .populate('activity', 'title category')
    .populate('submittedBy', 'name email role')
    .populate('verifiedBy', 'name email role')
    .sort({ createdAt: -1 });

  res.json({
    success: true,
    count: evidenceList.length,
    evidence: evidenceList,
  });
});

const submitEvidence = asyncHandler(async (req, res) => {
  const {
    project: projectId,
    activity,
    progressUpdate,
    title,
    description,
    imageUrl: externalImageUrl,
    lat,
    lng,
    locationName,
    capturedAt,
  } = req.body;

  const project = await Project.findById(projectId);
  if (!project) {
    throw new ApiError(404, 'Project not found.');
  }

  let uploadMeta;
  if (req.file) {
    const baseUrl = `${req.protocol}://${req.get('host')}`;
    uploadMeta = await uploadEvidenceImage(req.file, baseUrl);
  } else if (externalImageUrl) {
    uploadMeta = {
      imageUrl: externalImageUrl,
      cloudinaryPublicId: '',
      storageProvider: 'external-url',
      fileMimeType: 'image/jpeg',
      fileSizeBytes: 0,
    };
  } else {
    throw new ApiError(400, 'Please upload an evidence image file or provide an image URL.');
  }

  const evidence = await Evidence.create({
    project: project._id,
    activity: activity || null,
    progressUpdate: progressUpdate || null,
    submittedBy: req.user._id,
    title,
    description: description || '',
    ...uploadMeta,
    geoTag: {
      lat: lat !== undefined && lat !== '' ? Number(lat) : null,
      lng: lng !== undefined && lng !== '' ? Number(lng) : null,
      locationName: locationName || '',
    },
    capturedAt: capturedAt ? new Date(capturedAt) : new Date(),
  });

  await createAndDispatchAlert({
    project,
    activity: activity || null,
    alertType: 'Evidence Pending',
    severity: 'Info',
    title: `New evidence submitted: ${title}`,
    message: `${req.user.name} submitted site evidence for ${project.title}. Verification is pending.`,
    targetRoles: ['Admin', 'Project Manager'],
    recipientUser: project.manager,
  });

  const populated = await Evidence.findById(evidence._id)
    .populate('project', 'title projectCode')
    .populate('activity', 'title')
    .populate('submittedBy', 'name email role');

  res.status(201).json({
    success: true,
    evidence: populated,
  });
});

const verifyEvidence = asyncHandler(async (req, res) => {
  const { verificationStatus, verificationRemarks } = req.body;
  if (!['Approved', 'Rejected', 'Pending'].includes(verificationStatus)) {
    throw new ApiError(400, 'Invalid verification status. Must be Pending, Approved, or Rejected.');
  }

  const evidence = await Evidence.findById(req.params.id);
  if (!evidence) {
    throw new ApiError(404, 'Evidence record not found.');
  }

  evidence.verificationStatus = verificationStatus;
  evidence.verificationRemarks = verificationRemarks || '';
  evidence.verifiedBy = req.user._id;
  evidence.verifiedAt = new Date();
  await evidence.save();

  const populated = await Evidence.findById(evidence._id)
    .populate('project', 'title projectCode')
    .populate('activity', 'title')
    .populate('submittedBy', 'name email role')
    .populate('verifiedBy', 'name email role');

  res.json({
    success: true,
    evidence: populated,
  });
});

module.exports = { getEvidence, submitEvidence, verifyEvidence };
