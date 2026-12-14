const mongoose = require('mongoose');

const progressUpdateSchema = new mongoose.Schema(
  {
    project: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: [true, 'Project reference is required'],
    },
    activity: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Activity',
      required: [true, 'Activity reference is required'],
    },
    submittedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Submitting user is required'],
    },
    previousProgress: {
      type: Number,
      min: 0,
      max: 100,
      required: true,
    },
    reportedProgress: {
      type: Number,
      min: 0,
      max: 100,
      required: [true, 'Reported progress percentage is required'],
    },
    progressDelta: {
      type: Number,
      required: true,
    },
    plannedProgressAtTime: {
      type: Number,
      min: 0,
      max: 100,
      default: 0,
    },
    scheduleDeviationDays: {
      type: Number,
      default: 0,
    },
    workSummary: {
      type: String,
      required: [true, 'Work summary is required'],
      trim: true,
      minlength: [5, 'Work summary must be at least 5 characters'],
      maxlength: [2000, 'Work summary cannot exceed 2000 characters'],
    },
    issuesFaced: {
      type: String,
      trim: true,
      default: '',
    },
    weatherOrSiteCondition: {
      type: String,
      enum: ['Clear', 'Rain', 'Extreme Heat', 'Supply Delay', 'Equipment Issue', 'Normal'],
      default: 'Normal',
    },
    workersOnSite: {
      type: Number,
      min: 0,
      default: 0,
    },
    updateDate: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

progressUpdateSchema.index({ project: 1, updateDate: -1 });
progressUpdateSchema.index({ activity: 1, updateDate: -1 });
progressUpdateSchema.index({ submittedBy: 1, createdAt: -1 });

module.exports = mongoose.model('ProgressUpdate', progressUpdateSchema);
