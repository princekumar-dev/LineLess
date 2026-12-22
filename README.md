<div align="center">
  <img src="public/images/logo.svg" alt="LineLess Logo" width="210" />
  <p><strong>Smart Campus Queue Management System</strong></p>
  <p>
    <img src="https://img.shields.io/badge/React-18-387E89?style=for-the-badge&logo=react&logoColor=white" alt="React 18" />
    <img src="https://img.shields.io/badge/Vite-4-26363A?style=for-the-badge&logo=vite&logoColor=FFD62E" alt="Vite 4" />
    <img src="https://img.shields.io/badge/Express-5-26363A?style=for-the-badge&logo=express&logoColor=white" alt="Express 5" />
    <img src="https://img.shields.io/badge/MongoDB-Mongoose_8-2A636D?style=for-the-badge&logo=mongodb&logoColor=4ADE80" alt="MongoDB" />
    <img src="https://img.shields.io/badge/SSE-Real--Time-E88B6B?style=for-the-badge" alt="SSE Real-Time" />
  </p>
</div>

---

**LineLess** transforms physical campus lines into fast, transparent virtual queues. Students grab digital QR tokens from their phone, track live queue positions and currently serving tokens in real time, receive approaching-turn alerts, and see adaptive wait-time predictions powered by historical service data.

## Sprint 1: LineLess MVP (1-Day)

- **Dates:** `22 Dec 2026` → `23 Dec 2026` (24-hour sprint)
- **Goal:** Transform the codebase into LineLess Smart Campus Queue Management System with Auth, Services, Virtual QR Queues, SSE Live Tracking, Adaptive Prediction, Alerts, Admin Dashboard, and premium teal–mint–coral gradient UI.

| Epic | Stories & Tasks | Implementation |
| :--- | :--- | :--- |
| **SCRUM-2** User Authentication & Access | `SCRUM-9` Student Registration, `SCRUM-10` Student & Staff Login, `SCRUM-11` User Management, `SCRUM-13` Forgot & Reset Password | `api/auth.js`, `api/users.js`, `lib/auth.js`, `src/pages/Login.jsx`, `Signup.jsx`, `ForgotPassword.jsx` |
| **SCRUM-3** Campus Service Management | `SCRUM-15` View Available Campus Services, `SCRUM-19` Add Campus Service, `SCRUM-21` Update Campus Service, `SCRUM-22` Disable / Enable Campus Service | `api/services.js`, `src/pages/Services.jsx`, `src/pages/AdminDashboard.jsx` |
| **SCRUM-4** Virtual Queue System | `SCRUM-12` Queue Management Core, `SCRUM-14` Atomic Token Generation, `SCRUM-23` Join Virtual Queue, `SCRUM-24` Generate Digital Token (QR), `SCRUM-25` Cancel Queue Entry, `SCRUM-26` View Queue Status & History | `models.js`, `api/queues.js`, `src/pages/MyQueue.jsx` |
| **SCRUM-5** Live Queue Tracking (SSE) | `SCRUM-16` Live Queue Tracking Infrastructure, `SCRUM-27` Track Live Queue Position, `SCRUM-28` View Currently Serving Token, `SCRUM-29` Real-Time Queue Updates (SSE) | `lib/sse.js`, `api/queues.js`, `src/pages/LiveBoard.jsx`, `MyQueue.jsx` |
| **SCRUM-6** Smart Prediction Engine | `SCRUM-30` View Estimated Waiting Time, `SCRUM-31` Calculate Basic Waiting Time, `SCRUM-32` Analyze Historical Queue Data, `SCRUM-33` Improve Waiting Time Prediction | `lib/predictionEngine.js`, `lib/predictionEngine.test.js` |
| **SCRUM-7** Notification System | `SCRUM-17` Notifications Core, `SCRUM-34` Notify Student When Turn Approaches, `SCRUM-35` Notify When Token Is Called, `SCRUM-36` View Notification History | `api/notifications.js`, `api/queueHelpers.js`, `src/pages/Notifications.jsx` |
| **SCRUM-8** Admin Dashboard & Analytics | `SCRUM-18` Admin Dashboard Console, `SCRUM-20` Reports & Analytics, `SCRUM-37` View Active Queues, `SCRUM-38` Call Next Token, `SCRUM-39` Mark Token as Completed, `SCRUM-40` Skip Queue Token | `api/admin.js`, `src/pages/AdminDashboard.jsx` |

## Tech Stack

- **Frontend:** React 18, React Router 6, Tailwind CSS 3, Lucide Icons, Recharts, Vite 4
- **Backend:** Node.js, Express 5, Mongoose 8 (MongoDB), Server-Sent Events (`SSE`), JWT, bcryptjs, QRCode, LRUCache, Helmet
- **Testing:** Vitest

## Getting Started

```bash
# 1. Install dependencies
npm install

# 2. Configure environment
cp .env.example .env
# Update MONGODB_URI and JWT_SECRET in .env

# 3. Seed demo users, campus services & historical queue data
npm run seed

# 4. Run backend + frontend together
npm run dev:full
```

### Demo Accounts (after `npm run seed`)
- **Admin:** `admin@lineless.edu` / `lineless123`
- **Staff:** `staff@lineless.edu` / `lineless123`
- **Student:** `student@lineless.edu` / `lineless123`
