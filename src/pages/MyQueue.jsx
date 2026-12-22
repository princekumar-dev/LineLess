import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Clock, MapPin, XCircle, Radio, CheckCircle2, Ticket, History } from 'lucide-react';
import apiClient from '../utils/apiClient.js';
import { useToast } from '../components/ToastContext.jsx';

// SCRUM-24, SCRUM-25, SCRUM-26, SCRUM-27, SCRUM-30: Digital Token, Cancel, Queue Status, Live Position & Wait Time
export default function MyQueue() {
  const toast = useToast();
  const [activeTokens, setActiveTokens] = useState([]);
  const [historyTokens, setHistoryTokens] = useState([]);
  const [loading, setLoading] = useState(true);
  const [cancellingId, setCancellingId] = useState(null);

  const loadQueue = useCallback(async () => {
    try {
      const res = await apiClient.get('/api/queues/my');
      setActiveTokens(res.activeTokens || []);
      setHistoryTokens(res.historyTokens || []);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadQueue();
    const source = new EventSource(apiClient.streamUrl('/api/queues/stream'));
    ['token_joined', 'token_called', 'token_completed', 'token_skipped', 'token_cancelled'].forEach((evt) => {
      source.addEventListener(evt, loadQueue);
    });
    return () => source.close();
  }, [loadQueue]);

  const handleCancel = async (token) => {
    if (!window.confirm(`Cancel token ${token.tokenNumber} for ${token.service.name}?`)) return;
    setCancellingId(token.id);
    try {
      await apiClient.post(`/api/queues/${token.id}/cancel`);
      toast.success(`Cancelled token ${token.tokenNumber}.`);
      loadQueue();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setCancellingId(null);
    }
  };

  const statusBadge = (status) => {
    const styles = {
      waiting: 'bg-amber-50 text-amber-700 border-amber-200',
      serving: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      completed: 'bg-teal-50 text-teal-700 border-teal-200',
      skipped: 'bg-orange-50 text-orange-700 border-orange-200',
      cancelled: 'bg-slate-100 text-slate-600 border-slate-200',
    };
    return styles[status] || styles.cancelled;
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-[#26363A]">My Queue</h1>
          <p className="text-sm text-slate-500">Live digital token passes updated automatically in real time.</p>
        </div>
        <Link to="/services" className="ll-btn-secondary text-xs sm:text-sm py-2">
          <Ticket className="h-4 w-4 text-[#387E89]" /> Join another
        </Link>
      </div>

          {loading ? (
        <div className="ll-card h-48 ll-shimmer" />
      ) : activeTokens.length === 0 ? (
        <div className="ll-card p-10 text-center">
          <Ticket className="mx-auto h-10 w-10 text-slate-300 mb-3" />
          <h2 className="text-lg font-bold text-[#26363A]">No active tokens</h2>
          <p className="mt-1 text-sm text-slate-500">Browse campus services and grab a digital token to skip the line.</p>
          <Link to="/services" className="ll-btn-primary mt-4">
            Browse Campus Services
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {activeTokens.map((t) => (
            <div
              key={t.id}
              className={`ll-card-hover overflow-hidden border-2 ${
                t.status === 'serving' ? 'border-emerald-400 shadow-emerald-100' : 'border-[#E5EAE7]'
              }`}
            >
              <div aria-hidden="true" className="h-[2.5px] w-full ll-gradient-bar" />
              <div
                className={`flex items-center justify-between px-5 py-3 text-white ${
                  t.status === 'serving' ? 'bg-emerald-600' : 'bg-[#26363A]'
                }`}
              >
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider">
                  <Radio className="h-3.5 w-3.5 animate-pulseSoft" />
                  {t.status === 'serving' ? `Now Serving at ${t.counterLabel}` : 'In Virtual Queue'}
                </div>
                <span className="text-xs font-semibold opacity-90">{t.service.name}</span>
              </div>

              <div className="p-5 flex flex-col sm:flex-row gap-5 items-center sm:items-start">
                {t.qrPayload && (
                  <img
                    src={t.qrPayload}
                    alt={`QR for ${t.tokenNumber}`}
                    className="h-28 w-28 rounded-xl border border-slate-200 p-1 bg-white shrink-0"
                  />
                )}
                <div className="flex-1 w-full">
                  <div className="flex items-baseline justify-between gap-2">
                    <div className="text-3xl font-extrabold tracking-tight text-[#26363A]">{t.tokenNumber}</div>
                    <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase ${statusBadge(t.status)}`}>
                      {t.status}
                    </span>
                  </div>

                  {t.service.location && (
                    <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                      <MapPin className="h-3.5 w-3.5" /> {t.service.location}
                    </div>
                  )}

                  <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-xl bg-slate-50 p-2.5 border border-slate-100">
                      <div className="text-[10px] font-semibold uppercase text-slate-400">Position</div>
                      <div className="text-lg font-extrabold text-[#387E89]">
                        {t.status === 'serving' ? 'NOW' : `#${t.position}`}
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-2.5 border border-slate-100">
                      <div className="text-[10px] font-semibold uppercase text-slate-400">Ahead</div>
                      <div className="text-lg font-extrabold text-[#26363A]">{t.peopleAhead}</div>
                    </div>
                    <div className="rounded-xl bg-[#387E89]/5 p-2.5 border border-[#387E89]/10">
                      <div className="text-[10px] font-semibold uppercase text-[#387E89]">Est. Wait</div>
                      <div className="text-lg font-extrabold text-[#26363A]">
                        {t.status === 'serving' ? '0m' : `~${t.prediction?.estimatedMinutes || 5}m`}
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-2 text-xs text-slate-500">
                    <span className="flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" /> Serving: <strong className="text-[#26363A]">{t.currentlyServing || 'None'}</strong>
                    </span>
                    <button
                      type="button"
                      disabled={cancellingId === t.id}
                      onClick={() => handleCancel(t)}
                      className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 transition"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      {cancellingId === t.id ? 'Cancelling...' : 'Cancel Entry'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* History */}
      {historyTokens.length > 0 && (
        <div className="ll-card overflow-hidden">
          <div className="flex items-center gap-2 border-b border-slate-100 px-5 py-3.5">
            <History className="h-4 w-4 text-[#387E89]" />
            <h2 className="text-sm font-bold text-[#26363A]">Recent Queue History</h2>
          </div>
          <div className="divide-y divide-slate-100">
            {historyTokens.slice(0, 10).map((t) => (
              <div key={t.id} className="flex items-center justify-between px-5 py-3 text-sm">
                <div className="flex items-center gap-3">
                  <CheckCircle2 className={`h-4 w-4 ${t.status === 'completed' ? 'text-emerald-500' : 'text-slate-300'}`} />
                  <div>
                    <span className="font-bold text-[#26363A]">{t.tokenNumber}</span>
                    <span className="ml-2 text-xs text-slate-500">{t.service.name}</span>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="hidden sm:inline text-xs text-slate-400">
                    {new Date(t.joinedAt).toLocaleString()}
                  </span>
                  <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${statusBadge(t.status)}`}>
                    {t.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
