import 'dotenv/config';
import express from 'express';
import compression from 'compression';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import mongoose from 'mongoose';
import { connectToDatabase } from './lib/mongo.js';
import { authenticate } from './lib/auth.js';

import authHandler from './api/auth.js';
import usersHandler from './api/users.js';
import servicesHandler from './api/services.js';
import queuesHandler from './api/queues.js';
import notificationsHandler from './api/notifications.js';
import adminHandler from './api/admin.js';
import crowdHandler from './api/crowd.js';
import appointmentsHandler from './api/appointments.js';
import announcementsHandler from './api/announcements.js';
import { QueueToken, Service } from './models.js';
import { broadcastEvent } from './lib/sse.js';
import { createAndPushNotification, notifyApproachingStudents } from './api/queueHelpers.js';

const app = express();
const PORT = process.env.PORT || 3001;

app.set('trust proxy', 1);
app.use(helmet({ contentSecurityPolicy: false, crossOriginEmbedderPolicy: false }));
app.use(compression());

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: process.env.NODE_ENV === 'production' ? 600 : 3000,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => ipKeyGenerator(req.ip),
  message: { success: false, error: 'Too many requests, please try again later.' },
});
app.use('/api/', limiter);

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: 'Too many authentication attempts, please try again later.' },
});

const allowedOrigins = [
  'http://localhost:3000',
  'http://localhost:5173',
  ...(process.env.CORS_ORIGINS ? process.env.CORS_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean) : []),
];

app.use(
  cors({
    origin(origin, callback) {
      if (!origin) return callback(null, true);
      if (allowedOrigins.includes(origin)) return callback(null, true);
      try {
        const url = new URL(origin);
        if (
          url.hostname === 'localhost' ||
          url.hostname === '127.0.0.1' ||
          url.hostname.endsWith('.vercel.app') ||
          url.hostname.endsWith('.onrender.com')
        ) {
          return callback(null, true);
        }
      } catch {
        // invalid origin
      }
      return callback(null, false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);

app.use(express.json({ limit: '2mb' }));

// Health check
app.get('/', (req, res) => {
  res.json({ name: 'LineLess API', status: 'running', version: '1.0.0' });
});

app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    service: 'LineLess Smart Campus Queue API',
    dbState: mongoose?.connection?.readyState ?? 0,
    timestamp: new Date().toISOString(),
  });
});

// Public endpoints vs authenticated endpoints
app.use('/api', (req, res, next) => {
  if (req.method === 'OPTIONS') return next();
  if (
    req.method === 'POST' &&
    ['/auth/login', '/auth/signup', '/auth/forgot-password', '/auth/reset-password'].includes(req.path)
  ) {
    return next();
  }
  if (req.method === 'GET' && ['/health', '/queues/live', '/services'].includes(req.path)) {
    return next();
  }
  return authenticate(req, res, next);
});

app.use('/api/auth', authLimiter, authHandler);
app.use('/api/users', usersHandler);
app.use('/api/services', servicesHandler);
app.use('/api/queues', queuesHandler);
app.use('/api/notifications', notificationsHandler);
app.use('/api/admin', adminHandler);
app.use('/api/crowd', crowdHandler);
app.use('/api/appointments', appointmentsHandler);
app.use('/api/announcements', announcementsHandler);

// Auto-No-Show Grace Sweep (runs every 30s)
setInterval(async () => {
  try {
    if (mongoose?.connection?.readyState !== 1) return;
    const expired = await QueueToken.find({
      status: 'serving',
      graceExpiresAt: { $ne: null, $lt: new Date() },
    });
    for (const token of expired) {
      token.status = 'skipped';
      token.graceExpiresAt = null;
      await token.save();
      const service = await Service.findById(token.serviceId).lean();
      if (service) {
        await createAndPushNotification({
          userId: token.userId,
          tokenId: token._id,
          serviceId: service._id,
          type: 'token_skipped',
          title: `Auto-skipped ${token.tokenNumber}`,
          message: `The 90s check-in window passed at ${service.name}. Re-join anytime.`,
        });
        await notifyApproachingStudents(service, token.dateKey);
      }
      broadcastEvent('token_skipped', { serviceId: String(token.serviceId), tokenNumber: token.tokenNumber, dateKey: token.dateKey });
    }
  } catch {
    // ignore transient sweep errors
  }
}, 30000);

connectToDatabase()
  .then(() => {
    console.log('📊 MongoDB connected for LineLess');
  })
  .catch((err) => {
    console.error('❌ MongoDB connection error:', err.message);
  });

app.listen(PORT, () => {
  console.log(`🚀 LineLess API Server listening on http://localhost:${PORT}`);
});

export default app;
