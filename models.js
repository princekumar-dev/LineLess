import mongoose from 'mongoose';

const { Schema } = mongoose;

// 1. User Model (SCRUM-2: SCRUM-9, SCRUM-10, SCRUM-11, SCRUM-13)
const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true },
    role: { type: String, enum: ['student', 'staff', 'admin'], default: 'student' },
    studentId: { type: String, default: '', trim: true },
    department: { type: String, default: '', trim: true },
    phoneNumber: { type: String, default: '', trim: true },
    isActive: { type: Boolean, default: true },
    classSchedule: {
      type: [
        {
          label: { type: String, trim: true },
          startTime: { type: String, trim: true }, // HH:MM
          endTime: { type: String, trim: true }, // HH:MM
        },
      ],
      default: [],
    },
    resetTokenHash: { type: String, default: null },
    resetTokenExpiresAt: { type: Date, default: null },
  },
  { timestamps: true }
);

userSchema.index({ role: 1, isActive: 1 });

// 2. Campus Service Model (SCRUM-3: SCRUM-15, SCRUM-19, SCRUM-21, SCRUM-22)
const serviceSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, unique: true, uppercase: true, trim: true }, // e.g. ADM, LIB, FEE
    category: {
      type: String,
      enum: ['Academics', 'Administration', 'Library', 'Finance', 'Cafeteria', 'Health', 'Support', 'Other'],
      default: 'Administration',
    },
    description: { type: String, default: '', trim: true },
    location: { type: String, default: '', trim: true },
    avgServiceMinutes: { type: Number, default: 5, min: 1, max: 120 },
    activeCounters: { type: Number, default: 1, min: 1, max: 20 },
    openCounters: { type: [String], default: ['Counter 1'] },
    requiredDocs: { type: [String], default: [] },
    openingHours: { type: String, default: '09:00 AM - 05:00 PM', trim: true },
    isActive: { type: Boolean, default: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

serviceSchema.index({ isActive: 1, category: 1 });

// 3. Atomic Daily Counter per Service (SCRUM-14, SCRUM-24)
const queueCounterSchema = new Schema(
  {
    serviceId: { type: Schema.Types.ObjectId, ref: 'Service', required: true },
    dateKey: { type: String, required: true }, // YYYY-MM-DD
    seq: { type: Number, default: 0 },
  },
  { timestamps: true }
);

queueCounterSchema.index({ serviceId: 1, dateKey: 1 }, { unique: true });

// 4. Queue Token Model (SCRUM-4, SCRUM-5, SCRUM-6, SCRUM-8)
const queueTokenSchema = new Schema(
  {
    serviceId: { type: Schema.Types.ObjectId, ref: 'Service', required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    dateKey: { type: String, required: true, index: true },
    sequenceNumber: { type: Number, required: true },
    tokenNumber: { type: String, required: true, trim: true }, // e.g. ADM-001
    status: {
      type: String,
      enum: ['waiting', 'serving', 'completed', 'skipped', 'cancelled'],
      default: 'waiting',
      index: true,
    },
    counterLabel: { type: String, default: 'Counter 1', trim: true },
    notes: { type: String, default: '', trim: true },
    qrPayload: { type: String, default: '' },
    joinedAt: { type: Date, default: Date.now },
    calledAt: { type: Date, default: null },
    graceExpiresAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
    cancelledAt: { type: Date, default: null },
    snoozeCount: { type: Number, default: 0 },
    groupSize: { type: Number, default: 1, min: 1, max: 4 },
    rating: { type: String, enum: ['fast', 'okay', 'slow', null], default: null },
    ratingComment: { type: String, default: '', trim: true },
    waitDurationSec: { type: Number, default: null }, // calledAt - joinedAt
    serviceDurationSec: { type: Number, default: null }, // completedAt - calledAt
    approachingNotified: { type: Boolean, default: false },
    calledNotified: { type: Boolean, default: false },
  },
  { timestamps: true }
);

queueTokenSchema.index({ serviceId: 1, dateKey: 1, status: 1, sequenceNumber: 1 });
queueTokenSchema.index({ serviceId: 1, status: 1, completedAt: -1 });
queueTokenSchema.index({ userId: 1, status: 1, joinedAt: -1 });

// 5. Notification Model (SCRUM-7: SCRUM-17, SCRUM-34, SCRUM-35, SCRUM-36)
const notificationSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    tokenId: { type: Schema.Types.ObjectId, ref: 'QueueToken', default: null },
    serviceId: { type: Schema.Types.ObjectId, ref: 'Service', default: null },
    type: {
      type: String,
      enum: ['token_joined', 'turn_approaching', 'token_called', 'token_completed', 'token_skipped', 'token_cancelled', 'system'],
      default: 'system',
    },
    title: { type: String, required: true, trim: true },
    message: { type: String, required: true, trim: true },
    read: { type: Boolean, default: false },
  },
  { timestamps: true }
);

notificationSchema.index({ userId: 1, read: 1, createdAt: -1 });

// 6. Crowd Heatmap Reports — auto-expire after 60 minutes (exponential decay)
const crowdReportSchema = new Schema(
  {
    serviceId: { type: Schema.Types.ObjectId, ref: 'Service', required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    level: { type: String, enum: ['free', 'moderate', 'busy', 'packed'], required: true },
    reportedWaitMin: { type: Number, default: null, min: 0, max: 120 },
    createdAt: { type: Date, default: Date.now, expires: 3600 },
  },
  { versionKey: false }
);

crowdReportSchema.index({ serviceId: 1, createdAt: -1 });

// 7. Express 15-min Appointment Slots
const appointmentSchema = new Schema(
  {
    serviceId: { type: Schema.Types.ObjectId, ref: 'Service', required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    dateKey: { type: String, required: true, index: true }, // YYYY-MM-DD
    slotTime: { type: String, required: true }, // e.g. "14:00"
    status: { type: String, enum: ['booked', 'completed', 'cancelled'], default: 'booked' },
    notes: { type: String, default: '', trim: true },
  },
  { timestamps: true }
);

appointmentSchema.index({ serviceId: 1, dateKey: 1, slotTime: 1 });

// 8. Live Counter / Service Announcements (auto-expire after 24h)
const announcementSchema = new Schema(
  {
    message: { type: String, required: true, trim: true, maxlength: 220 },
    tone: { type: String, enum: ['info', 'warning', 'urgent'], default: 'info' },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    createdAt: { type: Date, default: Date.now, expires: 86400 },
  },
  { versionKey: false }
);

export const User = mongoose.models.User || mongoose.model('User', userSchema);
export const Service = mongoose.models.Service || mongoose.model('Service', serviceSchema);
export const QueueCounter = mongoose.models.QueueCounter || mongoose.model('QueueCounter', queueCounterSchema);
export const QueueToken = mongoose.models.QueueToken || mongoose.model('QueueToken', queueTokenSchema);
export const Notification = mongoose.models.Notification || mongoose.model('Notification', notificationSchema);
export const CrowdReport = mongoose.models.CrowdReport || mongoose.model('CrowdReport', crowdReportSchema);
export const Appointment = mongoose.models.Appointment || mongoose.model('Appointment', appointmentSchema);
export const Announcement = mongoose.models.Announcement || mongoose.model('Announcement', announcementSchema);
