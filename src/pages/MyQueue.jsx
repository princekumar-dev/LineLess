import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Clock,
  MapPin,
  XCircle,
  Radio,
  CheckCircle2,
  Ticket,
  History,
  Volume2,
  VolumeX,
  Footprints,
  Zap,
  Undo2,
  ClipboardCheck,
  Timer,
} from 'lucide-react';
import apiClient from '../utils/apiClient.js';
import { useToast } from '../components/ToastContext.jsx';
import ConfirmModal from '../components/ConfirmModal.jsx';
import { isSoundEnabled, setSoundEnabled, playQueueChime } from '../utils/notifyFx.js';

function formatCountdown(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function ConfidenceBars({ level = 'low' }) {
  const active = level === 'high' ? 3 : level === 'medium' ? 2 : 1;
  return (
    <span className="inline-flex items-end gap-0.5 h-3" title={`Prediction confidence: ${level}`}>
      {[1, 2, 3].map((n) => (
        <span
          key={n}
          style={{ height: `${n * 4}px` }}
          className={`w-1 rounded-full transition-colors ${
            n <= active ? 'bg-[#387E89]' : 'bg-slate-200'
          }`}
        />
      ))}
    </span>
  );
}

// SCRUM-24..27, SCRUM-30..35: Live digital token pass with ticking countdown, walk-time buffer & sound alerts
export default function MyQueue() {
  const toast = useToast();
  const [activeTokens, setActiveTokens] = useState([]);
  const [historyTokens, setHistoryTokens] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [cancellingId, setCancellingId] = useState(null);
  const [confirmToken, setConfirmToken] = useState(null);
  const [soundOn, setSoundOn] = useState(isSoundEnabled());
  const [nowMs, setNowMs] = useState(Date.now());
  const [syncedAtMs, setSyncedAtMs] = useState(Date.now());

  const loadQueue = useCallback(async () => {
    try {
      const [res, apptRes] = await Promise.all([
        apiClient.get('/api/queues/my'),
        apiClient.get('/api/appointments/my').catch(() => ({ appointments: [] })),
      ]);
      setActiveTokens(res.activeTokens || []);
      setHistoryTokens(res.historyTokens || []);
      setAppointments(apptRes.appointments || []);
      setSyncedAtMs(Date.now());
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [toast]);

  // 1-second live countdown ticker
  useEffect(() => {
    const iv = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(iv);
  }, []);

  useEffect(() => {
    loadQueue();
    const source = new EventSource(apiClient.streamUrl('/api/queues/stream'));
    ['token_joined', 'token_called', 'token_completed', 'token_skipped', 'token_cancelled'].forEach((evt) => {
      source.addEventListener(evt, loadQueue);
    });
    return () => source.close();
  }, [loadQueue]);

  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    setSoundEnabled(next);
    if (next) playQueueChime('turn_approaching');
    toast.info(next ? 'Queue audio chimes enabled.' : 'Queue audio chimes muted.');
  };

  const handleSnooze = async (token) => {
    try {
      const res = await apiClient.post(`/api/queues/${token.id}/snooze`);
      toast.success(res.message);
      loadQueue();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleRate = async (tokenId, rating) => {
    try {
      const res = await apiClient.post(`/api/queues/${tokenId}/feedback`, { rating });
      toast.success(res.message);
      loadQueue();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleCancel = (token) => {
    setConfirmToken(token);
  };

  const executeCancel = async () => {
    if (!confirmToken) return;
    setCancellingId(confirmToken.id);
    try {
      await apiClient.post(`/api/queues/${confirmToken.id}/cancel`);
      toast.success(`Cancelled token ${confirmToken.tokenNumber}.`);
      setConfirmToken(null);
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

  const elapsedSec = Math.max(0, Math.floor((nowMs - syncedAtMs) / 1000));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold ll-gradient-text">My Smart Queue</h1>
          <p className="text-sm text-slate-500">Live countdown passes, walk-time guidance & instant SSE alerts.</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleSound}
            className="ll-btn-secondary py-2 px-3 text-xs"
            title="Toggle chime notifications"
          >
            {soundOn ? <Volume2 className="h-4 w-4 text-[#387E89]" /> : <VolumeX className="h-4 w-4 text-slate-400" />}
            {soundOn ? 'Chime On' : 'Muted'}
          </button>
          <Link to="/services" className="ll-btn-gradient text-xs py-2 px-4">
            <Ticket className="h-4 w-4" /> Join another
          </Link>
        </div>
      </div>

      {loading ? (
        <div className="ll-card h-52 ll-shimmer" />
      ) : activeTokens.length === 0 ? (
        <div className="ll-card p-10 text-center">
          <Ticket className="mx-auto h-10 w-10 text-slate-300 mb-3" />
          <h2 className="text-lg font-bold text-[#26363A]">No active tokens</h2>
          <p className="mt-1 text-sm text-slate-500">Pick a campus service to unlock your live countdown QR pass.</p>
          <Link to="/services" className="ll-btn-gradient mt-4">
            Browse Campus Services
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {activeTokens.map((t) => {
            const estTotalSec = Math.max(0, (t.prediction?.estimatedMinutes || 5) * 60 - elapsedSec);
            const walkBufferSec = 180; // 3-min campus walk buffer
            const leaveInSec = Math.max(0, estTotalSec - walkBufferSec);
            const headNow = t.status === 'serving' || estTotalSec <= walkBufferSec;
            const progressPct =
              t.status === 'serving'
                ? 100
                : Math.min(96, Math.max(12, Math.round(100 - (t.peopleAhead || 0) * 14)));

            return (
              <div
                key={t.id}
                className={`rounded-3xl overflow-hidden transition-all duration-300 ${
                  t.status === 'serving' ? 'll-glow-border' : 'll-card-hover'
                }`}
              >
                <div
                  className={`flex items-center justify-between px-5 py-3 text-white ${
                    t.status === 'serving'
                      ? 'bg-gradient-to-r from-emerald-600 via-teal-600 to-[#387E89]'
                      : 'll-gradient-teal'
                  }`}
                >
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider">
                    <Radio className="h-3.5 w-3.5 animate-pulseSoft" />
                    {t.status === 'serving' ? `Now Serving • ${t.counterLabel}` : 'Live Digital Pass'}
                  </div>
                  <span className="text-xs font-semibold opacity-95">{t.service.name}</span>
                </div>

                {/* Progress flow bar */}
                <div className="h-1.5 w-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full ll-gradient-bar transition-all duration-700"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>

                <div className="p-5 flex flex-col sm:flex-row gap-5 items-center sm:items-start">
                  {t.qrPayload && (
                    <div className="p-1.5 rounded-2xl ll-pulse-rim shadow-sm shrink-0">
                      <img
                        src={t.qrPayload}
                        alt={`QR for ${t.tokenNumber}`}
                        className="h-28 w-28 rounded-xl bg-white p-1"
                      />
                    </div>
                  )}

                  <div className="flex-1 w-full">
                    <div className="flex items-baseline justify-between gap-2">
                      <div className="flex items-baseline gap-2">
                        <div className="text-3xl font-extrabold tracking-tight text-[#26363A]">{t.tokenNumber}</div>
                        {t.groupSize > 1 && (
                          <span className="rounded-lg bg-[#387E89]/10 px-2 py-0.5 text-[10px] font-bold text-[#387E89]">
                            Group of {t.groupSize}
                          </span>
                        )}
                      </div>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase ${statusBadge(
                          t.status
                        )}`}
                      >
                        {t.status}
                      </span>
                    </div>

                    {t.service.location && (
                      <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                        <MapPin className="h-3.5 w-3.5 text-[#387E89]" /> {t.service.location}
                      </div>
                    )}

                    {/* Smart Leave-Now Guidance Banner */}
                    <div
                      className={`mt-3 flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-bold border ${
                        t.status === 'serving'
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          : headNow
                          ? 'bg-amber-50 border-amber-200 text-amber-800'
                          : 'bg-[#387E89]/[0.06] border-[#387E89]/20 text-[#26363A]'
                      }`}
                    >
                      <Footprints className="h-4 w-4 shrink-0" />
                      {t.status === 'serving' ? (
                        <span>It&apos;s your turn! Head straight to {t.counterLabel}.</span>
                      ) : headNow ? (
                        <span>Leave now — your turn is within ~3 min walk time!</span>
                      ) : (
                        <span>
                          Leave in <strong className="font-mono">{formatCountdown(leaveInSec)}</strong> (includes 3m walk buffer)
                        </span>
                      )}
                    </div>

                    <div className="mt-3.5 grid grid-cols-3 gap-2 text-center">
                      <div className="rounded-xl bg-white/80 p-2.5 border border-[#E5EAE7]">
                        <div className="text-[10px] font-semibold uppercase text-slate-400">Position</div>
                        <div className="text-lg font-extrabold text-[#387E89]">
                          {t.status === 'serving' ? 'NOW' : `#${t.position}`}
                        </div>
                      </div>
                      <div className="rounded-xl bg-white/80 p-2.5 border border-[#E5EAE7]">
                        <div className="text-[10px] font-semibold uppercase text-slate-400">Ahead</div>
                        <div className="text-lg font-extrabold text-[#26363A]">{t.peopleAhead}</div>
                      </div>
                      <div className="rounded-xl bg-[#387E89]/[0.06] p-2.5 border border-[#387E89]/15">
                        <div className="flex items-center justify-center gap-1 text-[10px] font-semibold uppercase text-[#387E89]">
                          Timer <ConfidenceBars level={t.prediction?.confidence} />
                        </div>
                        <div className="text-lg font-extrabold font-mono text-[#26363A]">
                          {t.status === 'serving' ? '00:00' : formatCountdown(estTotalSec)}
                        </div>
                      </div>
                    </div>

                    <div className="mt-3.5 flex items-center justify-between gap-2 text-xs text-slate-500">
                      <span className="flex items-center gap-1.5">
                        <Zap className="h-3.5 w-3.5 text-[#E88B6B]" />
                        Serving: <strong className="text-[#26363A]">{t.currentlyServing || 'None'}</strong>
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

                    {/* 90s Grace Countdown when Called */}
                    {t.status === 'serving' && t.graceExpiresAt && (
                      <div className="mt-2.5 flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs font-bold text-emerald-800">
                        <Timer className="h-4 w-4 animate-pulseSoft" />
                        Check in within{' '}
                        <span className="font-mono">
                          {formatCountdown((new Date(t.graceExpiresAt).getTime() - nowMs) / 1000)}
                        </span>
                      </div>
                    )}

                    {/* Before You Walk Checklist */}
                    {t.service.requiredDocs?.length > 0 && (
                      <div className="mt-2.5 rounded-xl bg-[#F6F9F8] border border-[#E5EAE7] px-3 py-2 text-[11px] text-slate-600">
                        <div className="flex items-center gap-1 font-bold text-[#387E89] mb-1">
                          <ClipboardCheck className="h-3.5 w-3.5" /> Bring with you:
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {t.service.requiredDocs.map((doc) => (
                            <span key={doc} className="rounded-md bg-white border border-[#E5EAE7] px-2 py-0.5 font-medium">
                              {doc}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Step Back / Snooze Button (max 2) */}
                    {t.status === 'waiting' && (t.snoozeCount || 0) < 2 && (
                      <button
                        type="button"
                        onClick={() => handleSnooze(t)}
                        className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg border border-[#E5EAE7] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#387E89] hover:bg-[#EAF6F4] transition"
                      >
                        <Undo2 className="h-3.5 w-3.5" /> Step back 2 spots ({2 - (t.snoozeCount || 0)} left)
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {appointments.length > 0 && (
        <div className="ll-card overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100 text-sm font-bold text-[#26363A]">
            Booked 15-min Appointment Slots
          </div>
          <div className="divide-y divide-slate-100">
            {appointments.map((a) => (
              <div key={a.id} className="flex items-center justify-between px-5 py-3 text-sm">
                <div>
                  <span className="font-bold text-[#387E89] mr-2">{a.slotTime}</span>
                  <span className="font-semibold text-[#26363A]">{a.service?.name}</span>
                  <span className="ml-2 text-xs text-slate-400">{a.dateKey}</span>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await apiClient.del(`/api/appointments/${a.id}`);
                    toast.info('Appointment cancelled.');
                    loadQueue();
                  }}
                  className="text-xs font-semibold text-rose-600 hover:underline"
                >
                  Cancel
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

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
                  <CheckCircle2
                    className={`h-4 w-4 ${t.status === 'completed' ? 'text-emerald-500' : 'text-slate-300'}`}
                  />
                  <div>
                    <span className="font-bold text-[#26363A]">{t.tokenNumber}</span>
                    <span className="ml-2 text-xs text-slate-500">{t.service.name}</span>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="hidden sm:inline text-xs text-slate-400">
                    {new Date(t.joinedAt).toLocaleString()}
                  </span>
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${statusBadge(
                      t.status
                    )}`}
                  >
                    {t.status}
                  </span>
                  {t.status === 'completed' && !t.rating && (
                    <div className="inline-flex items-center gap-1">
                      {[
                        { key: 'fast', label: 'Fast' },
                        { key: 'okay', label: 'OK' },
                        { key: 'slow', label: 'Slow' },
                      ].map((opt) => (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => handleRate(t.id, opt.key)}
                          className="rounded-md border border-[#E5EAE7] bg-white px-1.5 py-0.5 text-[10px] font-bold text-slate-600 hover:border-[#387E89] hover:text-[#387E89] transition"
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  )}
                  {t.rating && (
                    <span className="text-[10px] font-bold uppercase text-[#387E89]">Rated: {t.rating}</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(confirmToken)}
        title="Leave this virtual queue?"
        badgeText={confirmToken ? `${confirmToken.tokenNumber} • ${confirmToken.service.name}` : ''}
        description="Your spot in line will be released immediately and approaching-turn alerts will stop. You can re-join anytime."
        cancelLabel="Keep my spot"
        confirmLabel="Cancel Token"
        loading={Boolean(cancellingId)}
        onConfirm={executeCancel}
        onClose={() => setConfirmToken(null)}
      />
    </div>
  );
}
