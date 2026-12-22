import { Link, useLocation } from 'react-router-dom';
import { Bell, LayoutDashboard, LogOut, Radio, Ticket, Layers, User } from 'lucide-react';
import { isStaffOrAdmin, getRoleLabel } from '../utils/auth.js';

export default function Header({ user, unreadCount = 0, onLogout }) {
  const location = useLocation();
  const isAdminView = isStaffOrAdmin(user);

  const navItems = [
    { to: '/services', label: 'Services', icon: Layers },
    { to: '/my-queue', label: 'My Queue', icon: Ticket },
    { to: '/live', label: 'Live Board', icon: Radio },
    ...(isAdminView ? [{ to: '/admin', label: 'Admin', icon: LayoutDashboard }] : []),
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
        <Link to="/services" className="flex items-center gap-2.5">
          <img src="/images/logo.svg" alt="LineLess" className="h-9 w-auto" />
        </Link>

        <nav className="hidden md:flex items-center gap-1">
          {navItems.map(({ to, label, icon: Icon }) => {
            const active = location.pathname.startsWith(to);
            return (
              <Link
                key={to}
                to={to}
                className={`flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-semibold transition ${
                  active
                    ? 'bg-[#387E89]/10 text-[#387E89]'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-[#26363A]'
                }`}
              >
                <Icon className="h-4 w-4" />
                {label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          {user ? (
            <>
              <Link
                to="/notifications"
                className="relative rounded-xl p-2 text-slate-600 hover:bg-slate-100 hover:text-[#387E89] transition"
                aria-label="Notifications"
              >
                <Bell className="h-5 w-5" />
                {unreadCount > 0 && (
                  <span className="absolute right-1 top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#E88B6B] px-1 text-[10px] font-bold text-white">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </Link>

              <Link
                to="/profile"
                className="hidden sm:flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm hover:bg-slate-100 transition"
              >
                <User className="h-4 w-4 text-[#387E89]" />
                <div className="leading-tight">
                  <div className="font-semibold text-[#26363A] max-w-[120px] truncate">{user.name}</div>
                  <div className="text-[11px] text-slate-500">{getRoleLabel(user.role)}</div>
                </div>
              </Link>

              <button
                type="button"
                onClick={onLogout}
                className="rounded-xl p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-600 transition"
                title="Sign out"
              >
                <LogOut className="h-5 w-5" />
              </button>
            </>
          ) : (
            <div className="flex items-center gap-2">
              <Link to="/login" className="ll-btn-secondary py-2 px-3.5 text-xs sm:text-sm">
                Sign in
              </Link>
              <Link to="/signup" className="ll-btn-primary py-2 px-3.5 text-xs sm:text-sm">
                Register
              </Link>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
