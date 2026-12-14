const mongoose = require('mongoose');

const VERIFICATION_STATUSES = ['Pending', 'Approved', 'Rejected'];

const evidenceSchema = new mongoose.Schema(
  {
    project: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: [true, 'Project reference is required'],
    },
    activity: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Activity',
      default: null,
    },
    progressUpdate: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ProgressUpdate',
      default: null,
    },
    submittedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Submitting user is required'],
    },
    title: {
      type: String,
      required: [true, 'Evidence title is required'],
      trim: true,
      maxlength: [160, 'Title cannot exceed 160 characters'],
    },
    description: {
      type: String,
      trim: true,
      default: '',
    },
    imageUrl: {
      type: String,
      required: [true, 'Evidence image URL is required'],
      trim: true,
    },
    cloudinaryPublicId: {
      type: String,
      trim: true,
      default: '',
    },
    storageProvider: {
      type: String,
      enum: ['cloudinary', 'local', 'external-url'],
      default: 'local',
    },
    fileMimeType: {
      type: String,
      default: 'image/jpeg',
    },
    fileSizeBytes: {
      type: Number,
      default: 0,
    },
    geoTag: {
      lat: { type: Number, min: -90, max: 90, default: null },
      lng: { type: Number, min: -180, max: 180, default: null },
      locationName: { type: String, trim: true, default: '' },
    },
    capturedAt: {
      type: Date,
      default: Date.now,
    },
    verificationStatus: {
      type: String,
      enum: VERIFICATION_STATUSES,
      default: 'Pending',
    },
    verifiedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    verifiedAt: {
      type: Date,
      default: null,
    },
    verificationRemarks: {
      type: String,
      trim: true,
      default: '',
    },
  },
  { timestamps: true }
);

evidenceSchema.index({ project: 1, verificationStatus: 1, createdAt: -1 });
evidenceSchema.index({ activity: 1 });
evidenceSchema.index({ submittedBy: 1 });

module.exports = mongoose.model('Evidence', evidenceSchema);
module.exports.VERIFICATION_STATUSES = VERIFICATION_STATUSES;
