import { useEffect, useState, useCallback, lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useNavigate, useLocation } from 'react-router-dom';
import Header from './components/Header.jsx';
import BottomNav from './components/BottomNav.jsx';
import LineLessLoader from './components/LineLessLoader.jsx';
import { ToastProvider, useToast } from './components/ToastContext.jsx';
import { getToken, getUser, clearAuth, isStaffOrAdmin } from './utils/auth.js';
import apiClient from './utils/apiClient.js';
import { playQueueChime, showBrowserNotification } from './utils/notifyFx.js';

const Login = lazy(() => import('./pages/Login.jsx'));
const Signup = lazy(() => import('./pages/Signup.jsx'));
const ForgotPassword = lazy(() => import('./pages/ForgotPassword.jsx'));
const Services = lazy(() => import('./pages/Services.jsx'));
const MyQueue = lazy(() => import('./pages/MyQueue.jsx'));
const LiveBoard = lazy(() => import('./pages/LiveBoard.jsx'));
const KioskDisplay = lazy(() => import('./pages/KioskDisplay.jsx'));
const CrowdHeatmap = lazy(() => import('./pages/CrowdHeatmap.jsx'));
const Notifications = lazy(() => import('./pages/Notifications.jsx'));
const AdminDashboard = lazy(() => import('./pages/AdminDashboard.jsx'));
const Profile = lazy(() => import('./pages/Profile.jsx'));

function HomeRedirect() {
  const token = getToken();
  const user = getUser();
  if (!token || !user) return <Navigate to="/login" replace />;
  return <Navigate to={isStaffOrAdmin(user) ? '/admin' : '/services'} replace />;
}

function ProtectedRoute({ children, staffOnly = false }) {
  const token = getToken();
  const user = getUser();
  if (!token || !user) return <Navigate to="/login" replace />;
  if (staffOnly && !isStaffOrAdmin(user)) return <Navigate to="/services" replace />;
  return children;
}

function AppContent() {
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();
  const [user, setUser] = useState(getUser());
  const [unreadCount, setUnreadCount] = useState(0);
  const isAuthPage = ['/login', '/signup', '/forgot-password'].includes(location.pathname);
  const isKioskPage = location.pathname === '/kiosk';

  const syncAuth = useCallback(() => {
    setUser(getUser());
  }, []);

  const refreshUnread = useCallback(async () => {
    if (!getToken()) {
      setUnreadCount(0);
      return;
    }
    try {
      const res = await apiClient.get('/api/notifications/count');
      if (res?.success) setUnreadCount(res.unreadCount || 0);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    window.addEventListener('authStateChanged', syncAuth);
    return () => window.removeEventListener('authStateChanged', syncAuth);
  }, [syncAuth]);

  useEffect(() => {
    refreshUnread();
  }, [user, refreshUnread]);

  // Real-time SSE notification listener with harmonic chime + desktop alert (SCRUM-29, SCRUM-34, SCRUM-35)
  useEffect(() => {
    if (!user || !getToken()) return;
    const source = new EventSource(apiClient.streamUrl('/api/queues/stream'));
    source.addEventListener('notification', (e) => {
      try {
        const data = JSON.parse(e.data);
        if (data.type === 'token_called' || data.type === 'turn_approaching') {
          playQueueChime(data.type);
          showBrowserNotification(data.title, data.message);
        }
        toast.info(`${data.title} — ${data.message}`);
        setUnreadCount((c) => c + 1);
      } catch {
        // ignore
      }
    });
    return () => source.close();
  }, [user, toast]);

  const handleLogout = () => {
    clearAuth();
    setUnreadCount(0);
    navigate('/login');
  };

  return (
    <div className="min-h-screen flex flex-col text-[#26363A] ll-aurora-bg">
      {!isKioskPage && <Header user={user} unreadCount={unreadCount} onLogout={handleLogout} onReadChange={refreshUnread} />}
      <main
        className={
          isKioskPage
            ? 'flex-1 w-full'
            : isAuthPage
            ? 'flex-1 flex items-center justify-center p-4 sm:p-6 min-h-screen ll-page-enter'
            : 'mx-auto w-full max-w-7xl flex-1 px-4 py-6 pb-28 sm:px-6 md:pb-12 ll-page-enter'
        }
      >
        <Suspense fallback={<LineLessLoader label="Loading LineLess" />}>
          <Routes>
            <Route path="/" element={<HomeRedirect />} />
            <Route path="/login" element={<Login />} />
            <Route path="/signup" element={<Signup />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route
              path="/services"
              element={
                <ProtectedRoute>
                  <Services />
                </ProtectedRoute>
              }
            />
            <Route path="/live" element={<ProtectedRoute><LiveBoard /></ProtectedRoute>} />
            <Route path="/kiosk" element={<KioskDisplay />} />
            <Route
              path="/heatmap"
              element={
                <ProtectedRoute>
                  <CrowdHeatmap />
                </ProtectedRoute>
              }
            />
            <Route
              path="/my-queue"
              element={
                <ProtectedRoute>
                  <MyQueue />
                </ProtectedRoute>
              }
            />
            <Route
              path="/notifications"
              element={
                <ProtectedRoute>
                  <Notifications onReadChange={refreshUnread} />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin"
              element={
                <ProtectedRoute staffOnly>
                  <AdminDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/profile"
              element={
                <ProtectedRoute>
                  <Profile />
                </ProtectedRoute>
              }
            />
            <Route path="*" element={<HomeRedirect />} />
          </Routes>
        </Suspense>
      </main>
      {!isKioskPage && <BottomNav user={user} unreadCount={unreadCount} />}
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AppContent />
      </ToastProvider>
    </BrowserRouter>
  );
}
