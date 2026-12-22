import { useEffect, useState, useCallback } from 'react';
import { Bell, CheckCheck, Clock, Radio, XCircle, CheckCircle2, Volume2 } from 'lucide-react';
import apiClient from '../utils/apiClient.js';
import { useToast } from '../components/ToastContext.jsx';
import { playQueueChime, requestAlertPermission } from '../utils/notifyFx.js';

// SCRUM-34, SCRUM-35, SCRUM-36: Notifications & History
export default function Notifications({ onReadChange }) {
  const toast = useToast();
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const res = await apiClient.get('/api/notifications');
      setNotifications(res.notifications || []);
      onReadChange?.();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [toast, onReadChange]);

  useEffect(() => {
    load();
  }, [load]);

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
    if (type === 'token_called') return <Radio className="h-5 w-5 text-emerald-600" />;
    if (type === 'turn_approaching') return <Clock className="h-5 w-5 text-amber-600" />;
    if (type === 'token_completed') return <CheckCircle2 className="h-5 w-5 text-[#387E89]" />;
    if (type === 'token_skipped' || type === 'token_cancelled') return <XCircle className="h-5 w-5 text-rose-500" />;
    return <Bell className="h-5 w-5 text-[#387E89]" />;
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-[#26363A]">Notifications</h1>
          <p className="text-sm text-slate-500">Alerts for approaching turns, called tokens, and queue updates.</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={async () => {
              const perm = await requestAlertPermission();
              playQueueChime('token_called');
              toast.success(
                perm === 'granted'
                  ? 'Desktop alerts & sound chime enabled!'
                  : 'Test chime played!'
              );
            }}
            className="ll-btn-secondary text-xs py-2"
          >
            <Volume2 className="h-4 w-4 text-[#387E89]" /> Enable Alerts & Test Chime
          </button>
          {notifications.some((n) => !n.read) && (
            <button type="button" onClick={markAllRead} className="ll-btn-secondary text-xs py-2">
              <CheckCheck className="h-4 w-4 text-[#387E89]" /> Mark all read
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="ll-card h-48 ll-shimmer" />
      ) : notifications.length === 0 ? (
        <div className="ll-card p-10 text-center">
          <Bell className="mx-auto h-10 w-10 text-slate-300 mb-3" />
          <p className="text-sm font-semibold text-slate-600">No notifications yet.</p>
        </div>
      ) : (
        <div className="ll-card divide-y divide-slate-100 overflow-hidden">
          <div aria-hidden="true" className="h-[2.5px] w-full ll-gradient-bar" />
          {notifications.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => !n.read && markRead(n.id)}
              className={`w-full text-left flex items-start gap-3.5 px-5 py-4 transition hover:bg-slate-50 ${
                n.read ? 'bg-white' : 'bg-[#387E89]/[0.04]'
              }`}
            >
              <div className="mt-0.5 shrink-0">{iconFor(n.type)}</div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <h3 className={`text-sm ${n.read ? 'font-semibold text-[#26363A]' : 'font-extrabold text-[#26363A]'}`}>
                    {n.title}
                  </h3>
                  {!n.read && <span className="h-2 w-2 rounded-full bg-[#E88B6B] shrink-0" />}
                </div>
                <p className="mt-0.5 text-xs text-slate-600">{n.message}</p>
                <p className="mt-1 text-[11px] text-slate-400">{new Date(n.createdAt).toLocaleString()}</p>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
