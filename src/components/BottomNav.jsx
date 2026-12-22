import { useState, useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Bell, LayoutDashboard, Layers, Radio, Ticket, Flame } from 'lucide-react';
import { isStaffOrAdmin } from '../utils/auth.js';

export default function BottomNav({ user, unreadCount = 0 }) {
  const location = useLocation();
  const navigate = useNavigate();
  const isAdmin = isStaffOrAdmin(user);
  const trackRef = useRef(null);
  const dragRef = useRef(null);
  const [dragIndex, setDragIndex] = useState(null);
  const [pendingIndex, setPendingIndex] = useState(null);

  const items = [
    { to: '/services', label: 'Services', icon: Layers },
    { to: '/my-queue', label: 'Queue', icon: Ticket },
    { to: '/live', label: 'Live', icon: Radio },
    { to: '/heatmap', label: 'Heat', icon: Flame },
    ...(isAdmin ? [{ to: '/admin', label: 'Admin', icon: LayoutDashboard }] : [{ to: '/notifications', label: 'Alerts', icon: Bell, badge: unreadCount }]),
  ];

  const activeIndex = items.findIndex((item) => location.pathname.startsWith(item.to));
  const displayIndex = dragIndex !== null ? dragIndex : pendingIndex !== null ? pendingIndex : activeIndex;

  useEffect(() => {
    setPendingIndex(null);
  }, [location.pathname]);

  const handlePointerDown = (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    dragRef.current = { id: e.pointerId, startX: e.clientX, startY: e.clientY, dragging: false, rect };
  };

  const handlePointerMove = (e) => {
    const state = dragRef.current;
    if (!state || state.id !== e.pointerId) return;
    const dx = e.clientX - state.startX;
    const dy = e.clientY - state.startY;
    if (!state.dragging) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (Math.abs(dy) > Math.abs(dx)) {
        dragRef.current = null;
        return;
      }
      state.dragging = true;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
    const relX = (e.clientX - state.rect.left) / state.rect.width;
    setDragIndex(Math.max(0, Math.min(items.length - 1, relX * items.length - 0.5)));
  };

  const handlePointerEnd = (e) => {
    const state = dragRef.current;
    if (!state || state.id !== e.pointerId) return;
    dragRef.current = null;
    if (state.dragging) {
      const relX = (e.clientX - state.rect.left) / state.rect.width;
      const idx = Math.max(0, Math.min(items.length - 1, Math.floor(relX * items.length)));
      setDragIndex(null);
      setPendingIndex(idx);
      navigate(items[idx].to);
    }
  };

  const colPct = 100 / items.length;

  if (!user) return null;

  return (
    <div className="fixed bottom-3 inset-x-3.5 z-40 md:hidden pointer-events-none pb-[env(safe-area-inset-bottom)]">
      <nav
        className="ll-bottom-nav pointer-events-auto max-w-md mx-auto rounded-full bg-white/95 backdrop-blur-xl border border-[#E5EAE7] p-1.5 shadow-[0_14px_36px_rgba(38,54,58,0.16),0_2px_8px_rgba(38,54,58,0.08)]"
        aria-label="Mobile navigation"
      >
        <div
          ref={trackRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
          style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
          className="relative grid items-center touch-pan-y select-none"
        >
          {/* Fluid gliding active pill */}
          <div
            aria-hidden="true"
            style={{
              width: `${colPct}%`,
              transform: `translate3d(${Math.max(0, displayIndex) * 100}%, 0, 0)`,
              opacity: displayIndex >= 0 ? 1 : 0,
              transition:
                dragIndex !== null
                  ? 'opacity 150ms ease'
                  : 'transform 340ms cubic-bezier(0.22, 1, 0.36, 1), opacity 200ms ease',
            }}
            className="pointer-events-none absolute inset-y-0 left-0 px-0.5"
          >
            <div className="w-full h-full rounded-full bg-[#387E89]/14 border border-[#387E89]/22 shadow-[inset_0_1px_1px_rgba(255,255,255,0.65),0_2px_8px_rgba(56,126,137,0.1)]" />
          </div>

          {items.map(({ to, label, icon: Icon, badge }, idx) => {
            const isActive =
              dragIndex !== null
                ? Math.round(dragIndex) === idx
                : pendingIndex !== null
                ? pendingIndex === idx
                : location.pathname.startsWith(to);

            return (
              <Link
                key={to}
                to={to}
                onClick={() => setPendingIndex(idx)}
                style={{ WebkitTapHighlightColor: 'transparent' }}
                className="relative z-10 flex flex-col items-center justify-center gap-0.5 h-11 rounded-full outline-none focus:outline-none select-none active:scale-95 transition-transform duration-150"
              >
                <span
                  className={`relative transition-all duration-200 ${
                    isActive ? 'text-[#387E89] scale-105' : 'text-[#26363A]/65'
                  }`}
                >
                  <Icon className="h-[18px] w-[18px]" strokeWidth={isActive ? 2.3 : 1.9} />
                  {badge > 0 && (
                    <span className="absolute -top-1.5 -right-2.5 min-w-[15px] h-[15px] px-1 rounded-full bg-[#F1A78C] text-[#26363A] text-[9px] font-black flex items-center justify-center border-[1.5px] border-white shadow-sm">
                      {badge > 99 ? '99+' : badge}
                    </span>
                  )}
                </span>
                <span
                  className={`text-[9.5px] leading-none transition-colors ${
                    isActive ? 'text-[#387E89] font-bold' : 'text-[#26363A]/70 font-semibold'
                  }`}
                >
                  {label}
                </span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
