const mongoose = require('mongoose');

const ALERT_TYPES = [
  'Schedule Deviation',
  'Delay Risk',
  'Activity Completed',
  'Milestone Reached',
  'Evidence Pending',
  'Budget Overrun',
  'Milestone Missed',
  'System',
];
const ALERT_SEVERITIES = ['Info', 'Warning', 'High', 'Critical'];
const ALERT_STATUSES = ['Unread', 'Acknowledged', 'Resolved'];

const deliveryLogSchema = new mongoose.Schema(
  {
    channel: { type: String, enum: ['inApp', 'whatsapp', 'sms'], required: true },
    status: { type: String, required: true },
    recipient: { type: String, default: '' },
    sidOrDetail: { type: String, default: '' },
    sentAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const alertSchema = new mongoose.Schema(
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
    alertType: {
      type: String,
      enum: ALERT_TYPES,
      default: 'Schedule Deviation',
    },
    severity: {
      type: String,
      enum: ALERT_SEVERITIES,
      default: 'Warning',
    },
    title: {
      type: String,
      required: [true, 'Alert title is required'],
      trim: true,
      maxlength: [180, 'Alert title cannot exceed 180 characters'],
    },
    message: {
      type: String,
      required: [true, 'Alert message is required'],
      trim: true,
    },
    targetRoles: [
      {
        type: String,
        enum: ['Admin', 'Project Manager', 'Site Engineer', 'Public Viewer'],
      },
    ],
    recipientUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    status: {
      type: String,
      enum: ALERT_STATUSES,
      default: 'Unread',
    },
    acknowledgedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    acknowledgedAt: {
      type: Date,
      default: null,
    },
    resolvedAt: {
      type: Date,
      default: null,
    },
    notificationChannels: {
      inApp: { type: Boolean, default: true },
      whatsapp: { type: Boolean, default: false },
      sms: { type: Boolean, default: false },
    },
    deliveryLog: [deliveryLogSchema],
  },
  { timestamps: true }
);

alertSchema.index({ project: 1, status: 1, createdAt: -1 });
alertSchema.index({ severity: 1, status: 1 });
alertSchema.index({ recipientUser: 1, status: 1 });

module.exports = mongoose.model('Alert', alertSchema);
module.exports.ALERT_TYPES = ALERT_TYPES;
module.exports.ALERT_SEVERITIES = ALERT_SEVERITIES;
module.exports.ALERT_STATUSES = ALERT_STATUSES;
