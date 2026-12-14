const mongoose = require('mongoose');

const RISK_LEVELS = ['Low', 'Medium', 'High', 'Critical'];

const contributingFactorSchema = new mongoose.Schema(
  {
    factor: { type: String, required: true, trim: true },
    impact: { type: Number, default: 0 },
    detail: { type: String, trim: true, default: '' },
  },
  { _id: false }
);

const predictionSchema = new mongoose.Schema(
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
    source: {
      type: String,
      enum: ['ml-fastapi', 'demo-sample', 'manual-import'],
      default: 'ml-fastapi',
    },
    mlModelVersion: {
      type: String,
      trim: true,
      default: 'fastapi-contract-v1',
    },
    delayRiskScore: {
      type: Number,
      required: true,
      min: 0,
      max: 100,
    },
    delayProbability: {
      type: Number,
      min: 0,
      max: 1,
      default: 0,
    },
    predictedDelayDays: {
      type: Number,
      min: 0,
      default: 0,
    },
    riskLevel: {
      type: String,
      enum: RISK_LEVELS,
      required: true,
    },
    confidenceScore: {
      type: Number,
      min: 0,
      max: 1,
      default: 0.75,
    },
    contributingFactors: [contributingFactorSchema],
    inputSnapshot: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    llmExplanation: {
      type: String,
      trim: true,
      default: '',
    },
    recommendations: [{ type: String, trim: true }],
    requestedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    predictedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

predictionSchema.index({ project: 1, predictedAt: -1 });
predictionSchema.index({ riskLevel: 1, predictedAt: -1 });

module.exports = mongoose.model('Prediction', predictionSchema);
module.exports.RISK_LEVELS = RISK_LEVELS;
