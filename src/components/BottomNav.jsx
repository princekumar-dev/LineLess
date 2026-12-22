import { Link, useLocation } from 'react-router-dom';
import { Bell, LayoutDashboard, Layers, Radio, Ticket } from 'lucide-react';
import { isStaffOrAdmin } from '../utils/auth.js';

export default function BottomNav({ user, unreadCount = 0 }) {
  const location = useLocation();
  const isAdmin = isStaffOrAdmin(user);

  const items = [
    { to: '/services', label: 'Services', icon: Layers },
    { to: '/my-queue', label: 'Queue', icon: Ticket },
    { to: '/live', label: 'Live', icon: Radio },
    { to: '/notifications', label: 'Alerts', icon: Bell, badge: unreadCount },
    ...(isAdmin ? [{ to: '/admin', label: 'Admin', icon: LayoutDashboard }] : []),
  ];

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur-md md:hidden">
      <div className="flex items-center justify-around px-1 py-2">
        {items.map(({ to, label, icon: Icon, badge }) => {
          const active = location.pathname.startsWith(to);
          return (
            <Link
              key={to}
              to={to}
              className={`relative flex flex-col items-center gap-0.5 rounded-xl px-3 py-1 text-[11px] font-semibold transition ${
                active ? 'text-[#387E89]' : 'text-slate-500'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span>{label}</span>
              {badge > 0 && (
                <span className="absolute right-1.5 top-0 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#E88B6B] px-1 text-[10px] font-bold text-white">
                  {badge > 9 ? '9+' : badge}
                </span>
              )}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
