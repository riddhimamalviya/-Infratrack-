const mongoose = require('mongoose');

const REPORT_TYPES = [
  'Executive Summary',
  'Deviation Analysis',
  'Delay Risk Brief',
  'Public Transparency Digest',
  'Weekly Progress',
];

const reportSchema = new mongoose.Schema(
  {
    project: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: [true, 'Project reference is required'],
    },
    title: {
      type: String,
      required: [true, 'Report title is required'],
      trim: true,
      maxlength: [180, 'Title cannot exceed 180 characters'],
    },
    reportType: {
      type: String,
      enum: REPORT_TYPES,
      default: 'Executive Summary',
    },
    periodStart: {
      type: Date,
      default: null,
    },
    periodEnd: {
      type: Date,
      default: Date.now,
    },
    summaryText: {
      type: String,
      required: true,
      trim: true,
    },
    aiNarrative: {
      type: String,
      trim: true,
      default: '',
    },
    keyMetricsSnapshot: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    recommendations: [{ type: String, trim: true }],
    generatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    generationEngine: {
      type: String,
      enum: ['gemini-api', 'structured-template'],
      default: 'structured-template',
    },
    isPublicReport: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

reportSchema.index({ project: 1, createdAt: -1 });
reportSchema.index({ isPublicReport: 1, createdAt: -1 });

module.exports = mongoose.model('Report', reportSchema);
module.exports.REPORT_TYPES = REPORT_TYPES;
