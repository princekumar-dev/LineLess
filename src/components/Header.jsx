import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Bell, LayoutDashboard, LogOut, Radio, Ticket, Layers, Flame, Moon, Sun } from 'lucide-react';
import { isStaffOrAdmin, getRoleLabel } from '../utils/auth.js';
import NotificationsModal from './NotificationsModal.jsx';

export default function Header({ user, unreadCount = 0, onLogout, onReadChange }) {
  const location = useLocation();
  const bellRef = useRef(null);
  const [notifOpen, setNotifOpen] = useState(false);
  const [bellRect, setBellRect] = useState(null);
  const [dark, setDark] = useState(() => {
    try {
      return localStorage.getItem('lineless_theme') === 'dark';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    document.documentElement.classList.toggle('ll-dark', dark);
    try {
      localStorage.setItem('lineless_theme', dark ? 'dark' : 'light');
    } catch {
      // ignore
    }
  }, [dark]);

  const isAuthPage = ['/login', '/signup', '/forgot-password'].includes(location.pathname);
  if (isAuthPage || !user) return null;

  const openNotifications = () => {
    if (bellRef.current) {
      setBellRect(bellRef.current.getBoundingClientRect());
    }
    setNotifOpen(true);
  };

  const isAdminView = isStaffOrAdmin(user);

  const navItems = [
    { to: '/services', label: 'Services', icon: Layers },
    { to: '/my-queue', label: 'My Queue', icon: Ticket },
    { to: '/live', label: 'Live Board', icon: Radio },
    { to: '/heatmap', label: 'Heatmap', icon: Flame },
    ...(isAdminView ? [{ to: '/admin', label: 'Admin', icon: LayoutDashboard }] : []),
  ];

  const initials = (user?.name || user?.email || 'U')
    .split(' ')
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <header className="sticky top-0 z-40 px-3 pt-3 sm:px-6">
      <div className="mx-auto max-w-7xl ll-header-panel relative overflow-hidden">
        <div aria-hidden="true" className="absolute top-0 inset-x-0 h-[2.5px] ll-gradient-bar opacity-90" />

        <Link to="/services" className="flex items-center gap-2 shrink-0">
          <img src="/images/logo.svg" alt="LineLess" className="h-9 w-auto" />
        </Link>

        {user && (
          <nav className="hidden md:flex items-center gap-1 rounded-full bg-[#F3F6F4] p-1 border border-[#E5EAE7]">
            {navItems.map(({ to, label, icon: Icon }) => {
              const active = location.pathname.startsWith(to);
              return (
                <Link
                  key={to}
                  to={to}
                  className={`flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-semibold transition-all duration-200 ${
                    active
                      ? 'll-gradient-teal text-white shadow-sm'
                      : 'text-[#26363A]/75 hover:bg-white hover:text-[#387E89]'
                  }`}
                >
                  <Icon className="h-4 w-4" strokeWidth={active ? 2.3 : 1.9} />
                  {label}
                </Link>
              );
            })}
          </nav>
        )}

        <div className="flex items-center gap-2">
          {user ? (
            <>
              <button
                type="button"
                onClick={() => setDark((d) => !d)}
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#E5EAE7] bg-white text-[#26363A]/80 hover:border-[#387E89]/40 hover:text-[#387E89] transition"
                aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
                title={dark ? 'Light mode' : 'Dark mode'}
              >
                {dark ? <Sun className="h-4.5 w-4.5 text-amber-400" /> : <Moon className="h-4.5 w-4.5" />}
              </button>

              <button
                ref={bellRef}
                type="button"
                onClick={openNotifications}
                className={`relative flex h-10 w-10 items-center justify-center rounded-xl border bg-white text-[#26363A]/80 transition ${
                  notifOpen
                    ? 'border-[#387E89]/60 text-[#387E89] shadow-sm scale-95'
                    : 'border-[#E5EAE7] hover:border-[#387E89]/40 hover:text-[#387E89]'
                }`}
                aria-label="Notifications"
                aria-expanded={notifOpen}
              >
                <Bell className="h-4.5 w-4.5" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#F1A78C] px-1 text-[10px] font-black text-[#26363A] border border-white shadow-sm">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              <Link
                to="/profile"
                className="hidden sm:flex items-center gap-2.5 rounded-xl border border-[#E5EAE7] bg-white/80 pl-1.5 pr-3 py-1.5 text-sm hover:border-[#387E89]/40 transition"
              >
                <span className="h-8 w-8 rounded-full p-[1.5px] ll-pulse-rim">
                  <span className="flex h-full w-full items-center justify-center rounded-full bg-[#387E89] text-[11px] font-extrabold text-white">
                    {initials}
                  </span>
                </span>
                <div className="leading-tight">
                  <div className="font-bold text-[#26363A] max-w-[110px] truncate text-xs">{user.name}</div>
                  <div className="text-[10.5px] font-semibold text-[#387E89]">{getRoleLabel(user.role)}</div>
                </div>
              </Link>

              <button
                type="button"
                onClick={onLogout}
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#E5EAE7] bg-white text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 transition"
                title="Sign out"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </>
          ) : (
            <div className="flex items-center gap-2">
              <Link to="/login" className="ll-btn-secondary py-2 px-3.5 text-xs">
                Sign in
              </Link>
              <Link to="/signup" className="ll-btn-gradient py-2 px-4 text-xs">
                Register
              </Link>
            </div>
          )}
        </div>
      </div>

      <NotificationsModal
        open={notifOpen}
        anchorRect={bellRect}
        onClose={() => setNotifOpen(false)}
        onReadChange={onReadChange}
      />
    </header>
  );
}
