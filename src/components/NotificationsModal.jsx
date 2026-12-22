import { useEffect, useState, useCallback, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import { Bell, CheckCheck, Clock, Radio, XCircle, CheckCircle2, Volume2, X, ExternalLink } from 'lucide-react';
import { Link } from 'react-router-dom';
import apiClient from '../utils/apiClient.js';
import { useToast } from './ToastContext.jsx';
import { playQueueChime, requestAlertPermission } from '../utils/notifyFx.js';

export default function NotificationsModal({ open, anchorRect, onClose, onReadChange }) {
  const toast = useToast();
  const [rendered, setRendered] = useState(false);
  const [phase, setPhase] = useState('closed'); // 'from-bell' | 'open' | 'to-bell' | 'closed'
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState('all');

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient.get('/api/notifications');
      setNotifications(res.notifications || []);
      onReadChange?.();
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [onReadChange]);

  useEffect(() => {
    if (open) {
      setRendered(true);
      setPhase('from-bell');
      loadNotifications();
      const raf1 = requestAnimationFrame(() => {
        const raf2 = requestAnimationFrame(() => setPhase('open'));
        return () => cancelAnimationFrame(raf2);
      });
      return () => cancelAnimationFrame(raf1);
    }
    if (rendered) {
      setPhase('to-bell');
      const timer = setTimeout(() => {
        setRendered(false);
        setPhase('closed');
      }, 340);
      return () => clearTimeout(timer);
    }
  }, [open, loadNotifications]);

  // Close on Escape
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useLayoutEffect(() => {
    if (!open) return undefined;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = '';
    };
  }, [open]);

  if (!rendered || typeof document === 'undefined') return null;

  // Compute vector from viewport center to the bell icon center
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const bellCx = anchorRect ? anchorRect.left + anchorRect.width / 2 : vw - 140;
  const bellCy = anchorRect ? anchorRect.top + anchorRect.height / 2 : 44;
  const dx = Math.round(bellCx - vw / 2);
  const dy = Math.round(bellCy - vh / 2);

  const isExpanded = phase === 'open';
  const panelStyle = {
    transform: isExpanded
      ? 'translate3d(0px, 0px, 0px) scale(1)'
      : `translate3d(${dx}px, ${dy}px, 0px) scale(0.14)`,
    opacity: isExpanded ? 1 : 0,
    borderRadius: isExpanded ? '28px' : '999px',
    transition:
      phase === 'open'
        ? 'transform 460ms cubic-bezier(0.22, 1, 0.36, 1), opacity 280ms ease, border-radius 420ms cubic-bezier(0.22, 1, 0.36, 1)'
        : 'transform 320ms cubic-bezier(0.4, 0, 0.2, 1), opacity 220ms ease, border-radius 280ms ease',
    willChange: 'transform, opacity',
  };

  const markAllRead = async () => {
    try {
      await apiClient.patch('/api/notifications/read-all');
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      onReadChange?.();
      toast.success('All notifications marked as read.');
    } catch (err) {
      toast.error(err.message);
    }
  };

  const markRead = async (id) => {
    try {
      await apiClient.patch(`/api/notifications/${id}/read`);
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
      onReadChange?.();
    } catch {
      // ignore
    }
  };

  const iconFor = (type) => {
    if (type === 'token_called') return <Radio className="h-4 w-4 text-emerald-600" />;
    if (type === 'turn_approaching') return <Clock className="h-4 w-4 text-amber-600" />;
    if (type === 'token_completed') return <CheckCircle2 className="h-4 w-4 text-[#387E89]" />;
    if (type === 'token_skipped' || type === 'token_cancelled') return <XCircle className="h-4 w-4 text-rose-500" />;
    return <Bell className="h-4 w-4 text-[#387E89]" />;
  };

  const unreadCount = notifications.filter((n) => !n.read).length;
  const visible = filter === 'unread' ? notifications.filter((n) => !n.read) : notifications;

  return createPortal(
    <div
      className="fixed inset-0 z-[180] flex items-center justify-center p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Notifications"
    >
      {/* Soothing blurred backdrop */}
      <div
        onClick={onClose}
        style={{
          opacity: isExpanded ? 1 : 0,
          transition: isExpanded ? 'opacity 320ms ease' : 'opacity 240ms ease',
        }}
        className="absolute inset-0 bg-[#26363A]/28 backdrop-blur-md"
      />

      {/* Morphing glass modal springing from the bell to center */}
      <div
        style={panelStyle}
        className="relative z-10 w-full max-w-lg max-h-[82vh] flex flex-col overflow-hidden border border-white/80 bg-white/90 backdrop-blur-2xl shadow-[0_30px_80px_rgba(38,54,58,0.22),0_8px_24px_rgba(56,126,137,0.12),inset_0_1px_0_rgba(255,255,255,0.95)]"
      >
        <div aria-hidden="true" className="h-[3px] w-full ll-gradient-bar shrink-0" />

        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[#E5EAE7]/80">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-2xl p-[2px] ll-pulse-rim shadow-sm">
              <div className="flex h-full w-full items-center justify-center rounded-[14px] ll-gradient-teal text-white">
                <Bell className="h-4.5 w-4.5 animate-pulseSoft" />
              </div>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-extrabold ll-gradient-text">Notifications</h2>
                {unreadCount > 0 && (
                  <span className="rounded-full bg-[#F1A78C]/35 px-2 py-0.5 text-[10px] font-black text-[#26363A]">
                    {unreadCount} new
                  </span>
                )}
              </div>
              <p className="text-[11.5px] text-slate-500">Live turn alerts &amp; queue updates</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#E5EAE7] bg-white/80 text-slate-500 hover:border-[#387E89]/40 hover:text-[#26363A] transition"
            aria-label="Close notifications"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Filter & Actions Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-2.5 bg-[#F6F9F8]/80 border-b border-[#E5EAE7]/70">
          <div className="inline-flex items-center rounded-full bg-white p-0.5 border border-[#E5EAE7]">
            {['all', 'unread'].map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`rounded-full px-3 py-1 text-[11px] font-bold capitalize transition ${
                  filter === key ? 'll-gradient-teal text-white shadow-sm' : 'text-slate-500 hover:text-[#26363A]'
                }`}
              >
                {key}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={async () => {
                const perm = await requestAlertPermission();
                playQueueChime('token_called');
                toast.success(perm === 'granted' ? 'Desktop alerts & chime enabled!' : 'Test chime played!');
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-[#E5EAE7] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#387E89] hover:bg-[#EAF6F4]/60 transition"
            >
              <Volume2 className="h-3.5 w-3.5" /> Test Chime
            </button>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllRead}
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-white hover:text-[#387E89] transition"
              >
                <CheckCheck className="h-3.5 w-3.5" /> Read all
              </button>
            )}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto divide-y divide-slate-100/90">
          {loading ? (
            <div className="p-5 space-y-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-16 rounded-2xl ll-shimmer" />
              ))}
            </div>
          ) : visible.length === 0 ? (
            <div className="py-14 px-6 text-center">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#387E89]/10 text-[#387E89]">
                <Bell className="h-6 w-6 opacity-70" />
              </div>
              <p className="text-sm font-bold text-[#26363A]">
                {filter === 'unread' ? 'All caught up!' : 'No notifications yet'}
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Join a virtual queue to get approaching-turn &amp; called-token alerts right here.
              </p>
            </div>
          ) : (
            visible.map((n, idx) => (
              <button
                key={n.id}
                type="button"
                onClick={() => !n.read && markRead(n.id)}
                style={{
                  transitionDelay: isExpanded ? `${Math.min(idx * 35, 220)}ms` : '0ms',
                  opacity: isExpanded ? 1 : 0,
                  transform: isExpanded ? 'translateY(0px)' : 'translateY(10px)',
                  transition: 'opacity 320ms ease, transform 360ms cubic-bezier(0.22, 1, 0.36, 1)',
                }}
                className={`w-full text-left flex items-start gap-3.5 px-5 py-3.5 transition-colors hover:bg-[#EAF6F4]/45 ${
                  n.read ? 'bg-transparent' : 'bg-[#387E89]/[0.05]'
                }`}
              >
                <span className="mt-0.5 flex h-9 w-9 items-center justify-center rounded-xl bg-white border border-[#E5EAE7] shadow-sm shrink-0">
                  {iconFor(n.type)}
                </span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <h3
                      className={`text-sm truncate ${
                        n.read ? 'font-semibold text-[#26363A]' : 'font-extrabold text-[#26363A]'
                      }`}
                    >
                      {n.title}
                    </h3>
                    {!n.read && <span className="h-2 w-2 rounded-full bg-[#E88B6B] shrink-0 animate-pulseSoft" />}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-600 leading-relaxed">{n.message}</p>
                  <p className="mt-1 text-[10.5px] font-medium text-slate-400">
                    {new Date(n.createdAt).toLocaleString()}
                  </p>
                </div>
              </button>
            ))
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-5 py-3 bg-[#F6F9F8]/80 border-t border-[#E5EAE7]/70">
          <span className="text-[11px] font-medium text-slate-400">Real-time SSE connected</span>
          <Link
            to="/notifications"
            onClick={onClose}
            className="inline-flex items-center gap-1 text-xs font-bold text-[#387E89] hover:underline"
          >
            Open full history <ExternalLink className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </div>,
    document.body
  );
}
