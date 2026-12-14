const mongoose = require('mongoose');

const ACTIVITY_STATUSES = ['Not Started', 'In Progress', 'Delayed', 'Completed', 'Blocked'];

const activitySchema = new mongoose.Schema(
  {
    project: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: [true, 'Project reference is required'],
    },
    title: {
      type: String,
      required: [true, 'Activity title is required'],
      trim: true,
      minlength: [2, 'Title must be at least 2 characters'],
      maxlength: [160, 'Title cannot exceed 160 characters'],
    },
    description: {
      type: String,
      trim: true,
      default: '',
    },
    category: {
      type: String,
      trim: true,
      default: 'Civil Works',
    },
    isMilestone: {
      type: Boolean,
      default: false,
    },
    milestoneCode: {
      type: String,
      trim: true,
      default: '',
    },
    sequenceOrder: {
      type: Number,
      default: 1,
      min: 1,
    },
    weightPercentage: {
      type: Number,
      required: [true, 'Weight percentage is required'],
      min: [1, 'Weight must be at least 1%'],
      max: [100, 'Weight cannot exceed 100%'],
      default: 10,
    },
    plannedStartDate: {
      type: Date,
      required: [true, 'Planned start date is required'],
    },
    plannedEndDate: {
      type: Date,
      required: [true, 'Planned end date is required'],
      validate: {
        validator: function validateActivityDates(value) {
          return !this.plannedStartDate || value >= this.plannedStartDate;
        },
        message: 'Planned end date must be after planned start date',
      },
    },
    actualStartDate: {
      type: Date,
      default: null,
    },
    actualEndDate: {
      type: Date,
      default: null,
    },
    plannedProgress: {
      type: Number,
      min: 0,
      max: 100,
      default: 0,
    },
    actualProgress: {
      type: Number,
      min: 0,
      max: 100,
      default: 0,
    },
    scheduleDeviationDays: {
      type: Number,
      default: 0,
    },
    status: {
      type: String,
      enum: ACTIVITY_STATUSES,
      default: 'Not Started',
    },
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    dependencies: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Activity',
      },
    ],
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  { timestamps: true }
);

activitySchema.index({ project: 1, sequenceOrder: 1 });
activitySchema.index({ project: 1, status: 1 });
activitySchema.index({ project: 1, isMilestone: 1 });
activitySchema.index({ assignedTo: 1 });

module.exports = mongoose.model('Activity', activitySchema);
module.exports.ACTIVITY_STATUSES = ACTIVITY_STATUSES;
