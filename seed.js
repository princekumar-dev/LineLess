import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { connectToDatabase } from './lib/mongo.js';
import { User, Service, QueueCounter, QueueToken } from './models.js';
import { getTodayDateKey } from './api/queueHelpers.js';

async function seed() {
  await connectToDatabase();
  console.log('🌱 Seeding LineLess database...');

  const passwordHash = await bcrypt.hash('lineless123', 10);

  const users = [
    {
      name: 'Admin Controller',
      email: 'admin@lineless.edu',
      password: passwordHash,
      role: 'admin',
      department: 'Campus Operations',
    },
    {
      name: 'Desk Staff',
      email: 'staff@lineless.edu',
      password: passwordHash,
      role: 'staff',
      department: 'Student Services',
    },
    {
      name: 'Prince Kumar',
      email: 'student@lineless.edu',
      password: passwordHash,
      role: 'student',
      studentId: 'CS2026-001',
      department: 'Computer Science',
    },
  ];

  const createdUsers = [];
  for (const u of users) {
    const doc = await User.findOneAndUpdate(
      { email: u.email },
      { $setOnInsert: u },
      { upsert: true, new: true }
    );
    createdUsers.push(doc);
  }

  const admin = createdUsers[0];
  const student = createdUsers[2];

  const servicesData = [
    {
      name: 'Admissions & Registrar',
      code: 'ADM',
      category: 'Administration',
      description: 'Transcript requests, enrollment verification, bonafide certificates & ID renewals.',
      location: 'Admin Block, Ground Floor',
      avgServiceMinutes: 6,
      activeCounters: 2,
      openingHours: '09:00 AM - 04:30 PM',
    },
    {
      name: 'Central Library Desk',
      code: 'LIB',
      category: 'Library',
      description: 'Book check-out/return, thesis submission, and reading room passes.',
      location: 'Library Building, Counter A',
      avgServiceMinutes: 4,
      activeCounters: 2,
      openingHours: '08:30 AM - 06:00 PM',
    },
    {
      name: 'Accounts & Fee Counter',
      code: 'FEE',
      category: 'Finance',
      description: 'Tuition receipts, scholarship clearance, and exam fee verification.',
      location: 'Finance Wing, Room 104',
      avgServiceMinutes: 7,
      activeCounters: 1,
      openingHours: '09:30 AM - 04:00 PM',
    },
    {
      name: 'Campus Cafeteria Pickup',
      code: 'CAN',
      category: 'Cafeteria',
      description: 'Skip the lunch rush — grab a digital token for express meal pickup.',
      location: 'Main Food Court, Counter 3',
      avgServiceMinutes: 2,
      activeCounters: 3,
      openingHours: '08:00 AM - 07:00 PM',
    },
    {
      name: 'IT & LMS Helpdesk',
      code: 'IT',
      category: 'Support',
      description: 'Campus Wi-Fi access, portal login resets, and laptop support.',
      location: 'Tech Block, Room 202',
      avgServiceMinutes: 8,
      activeCounters: 1,
      openingHours: '09:00 AM - 05:00 PM',
    },
    {
      name: 'Health Center OPD',
      code: 'MED',
      category: 'Health',
      description: 'Routine campus clinic consultations and medical fitness certificates.',
      location: 'Wellness Wing, Block C',
      avgServiceMinutes: 10,
      activeCounters: 1,
      openingHours: '09:00 AM - 05:00 PM',
    },
  ];

  const services = [];
  for (const s of servicesData) {
    const doc = await Service.findOneAndUpdate(
      { code: s.code },
      { $setOnInsert: { ...s, createdBy: admin._id } },
      { upsert: true, new: true }
    );
    services.push(doc);
  }

  // Seed historical completed tokens so Smart Prediction Engine has data
  const dateKey = getTodayDateKey();
  const existingCount = await QueueToken.countDocuments();
  if (existingCount === 0) {
    const historyTokens = [];
    for (const svc of services) {
      for (let i = 1; i <= 8; i += 1) {
        const joinedAt = new Date(Date.now() - (i * 25 + 10) * 60 * 1000);
        const waitSec = (svc.avgServiceMinutes * 60) + Math.floor(Math.random() * 180);
        const calledAt = new Date(joinedAt.getTime() + waitSec * 1000);
        const serviceSec = Math.max(90, svc.avgServiceMinutes * 60 + Math.floor((Math.random() - 0.5) * 120));
        const completedAt = new Date(calledAt.getTime() + serviceSec * 1000);

        historyTokens.push({
          serviceId: svc._id,
          userId: student._id,
          dateKey,
          sequenceNumber: i,
          tokenNumber: `${svc.code}-${String(i).padStart(3, '0')}`,
          status: 'completed',
          joinedAt,
          calledAt,
          completedAt,
          waitDurationSec: waitSec,
          serviceDurationSec: serviceSec,
        });
      }
      await QueueCounter.findOneAndUpdate(
        { serviceId: svc._id, dateKey },
        { $set: { seq: 8 } },
        { upsert: true }
      );
    }
    await QueueToken.insertMany(historyTokens);
    console.log(`✅ Seeded ${historyTokens.length} historical tokens for Smart Prediction Engine.`);
  }

  console.log('🎉 Seed complete!');
  console.log('   Admin login:   admin@lineless.edu / lineless123');
  console.log('   Staff login:   staff@lineless.edu / lineless123');
  console.log('   Student login: student@lineless.edu / lineless123');
  process.exit(0);
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
