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

## Jira SCRUM Mapping

| Epic | Stories & Tasks | Implementation |
| :--- | :--- | :--- |
| **SCRUM-2** User Authentication | `SCRUM-9` Register, `SCRUM-10` Login, `SCRUM-13` Forgot Password, `SCRUM-11` User Management | `api/auth.js`, `api/users.js`, `lib/auth.js`, `src/pages/Login.jsx`, `Signup.jsx`, `ForgotPassword.jsx` |
| **SCRUM-3** Service Management | `SCRUM-15` View Services, `SCRUM-19` Add, `SCRUM-21` Update, `SCRUM-22` Disable | `api/services.js`, `src/pages/Services.jsx`, `src/pages/AdminDashboard.jsx` |
| **SCRUM-4** Virtual Queue System | `SCRUM-12` Queue Mgmt, `SCRUM-14` Token Gen, `SCRUM-23` Join, `SCRUM-24` Digital Token (QR), `SCRUM-25` Cancel, `SCRUM-26` View Status | `models.js`, `api/queues.js`, `src/pages/MyQueue.jsx` |
| **SCRUM-5** Live Queue Tracking | `SCRUM-16` Live Tracking, `SCRUM-27` Live Position, `SCRUM-28` Currently Serving, `SCRUM-29` Real-Time Updates (SSE) | `lib/sse.js`, `api/queues.js`, `src/pages/LiveBoard.jsx`, `MyQueue.jsx` |
| **SCRUM-6** Smart Prediction Engine | `SCRUM-30` View Est. Wait, `SCRUM-31` Basic Calc, `SCRUM-32` Historical Analysis, `SCRUM-33` Improved Prediction | `lib/predictionEngine.js`, `lib/predictionEngine.test.js` |
| **SCRUM-7** Notification System | `SCRUM-17` Notifications, `SCRUM-34` Turn Approaching, `SCRUM-35` Token Called, `SCRUM-36` History | `api/notifications.js`, `api/queueHelpers.js`, `src/pages/Notifications.jsx` |
| **SCRUM-8** Admin Dashboard | `SCRUM-18` Dashboard, `SCRUM-20` Reports & Analytics, `SCRUM-37` Active Queues, `SCRUM-38` Call Next, `SCRUM-39` Complete, `SCRUM-40` Skip | `api/admin.js`, `src/pages/AdminDashboard.jsx` |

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
