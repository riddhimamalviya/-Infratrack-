
const mongoose = require('mongoose');

const coordinatesSchema = new mongoose.Schema(
  {
    lat: { type: Number, default: null },
    lng: { type: Number, default: null },
  },
  { _id: false }
);

const locationSchema = new mongoose.Schema(
  {
    city: { type: String, trim: true, default: '' },
    state: { type: String, trim: true, default: '' },
    address: { type: String, trim: true, default: '' },
    coordinates: {
      type: coordinatesSchema,
      default: () => ({}),
    },
  },
  { _id: false }
);

const projectSchema = new mongoose.Schema(
  {
    projectCode: {
      type: String,
      trim: true,
      uppercase: true,
      required: [true, 'Project code is required'],
    },

    title: {
      type: String,
      trim: true,
      required: [true, 'Project title is required'],
      minlength: 3,
      maxlength: 200,
    },

    description: {
      type: String,
      trim: true,
      default: '',
    },

    sector: {
      type: String,
      trim: true,
      default: 'Other',
    },

    location: {
      type: locationSchema,
      default: () => ({}),
    },

    contractorName: {
      type: String,
      trim: true,
      default: '',
    },

    contractorContact: {
      type: String,
      trim: true,
      default: '',
    },

    budgetPlanned: {
      type: Number,
      min: 0,
      default: 0,
    },

    budgetSpent: {
      type: Number,
      min: 0,
      default: 0,
    },

    plannedStartDate: {
      type: Date,
      default: null,
    },

    plannedEndDate: {
      type: Date,
      default: null,
    },

    actualStartDate: {
      type: Date,
      default: null,
    },

    actualEndDate: {
      type: Date,
      default: null,
    },

    overallProgress: {
      type: Number,
      min: 0,
      max: 100,
      default: 0,
    },

    plannedProgress: {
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
      trim: true,
      default: 'Planned',
    },

    isPublic: {
      type: Boolean,
      default: false,
    },

    publicSummary: {
      type: String,
      trim: true,
      default: '',
    },

    internalNotes: {
      type: String,
      trim: true,
      default: '',
    },

    manager: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },

    assignedEngineers: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },

    tags: {
      type: [String],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

// Indexes for commonly used project filters
projectSchema.index({ status: 1 });
projectSchema.index({ sector: 1 });
projectSchema.index({ manager: 1 });
projectSchema.index({ createdBy: 1 });
projectSchema.index({ isPublic: 1 });

module.exports = mongoose.model('Project', projectSchema);
