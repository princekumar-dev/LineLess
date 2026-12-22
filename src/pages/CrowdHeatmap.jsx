import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Flame, MapPin, Users, Clock, Ticket, RefreshCw, Radio } from 'lucide-react';
import apiClient from '../utils/apiClient.js';
import { useToast } from '../components/ToastContext.jsx';

const LEVEL_META = {
  free: {
    label: 'Free / Quiet',
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    glow: 'from-[#66C7C0]/30 via-[#66C7C0]/10 to-transparent',
    bar: 'from-[#66C7C0] to-[#387E89]',
    waitHint: '0–5m',
  },
  moderate: {
    label: 'Moderate',
    badge: 'bg-teal-50 text-teal-700 border-teal-200',
    glow: 'from-[#387E89]/25 via-[#66C7C0]/10 to-transparent',
    bar: 'from-[#387E89] to-[#66C7C0]',
    waitHint: '5–10m',
  },
  busy: {
    label: 'Busy',
    badge: 'bg-amber-50 text-amber-800 border-amber-200',
    glow: 'from-[#F1A78C]/35 via-[#F1A78C]/12 to-transparent',
    bar: 'from-[#F1A78C] to-[#E88B6B]',
    waitHint: '15m+',
  },
  packed: {
    label: 'Packed',
    badge: 'bg-rose-50 text-rose-700 border-rose-200',
    glow: 'from-rose-400/35 via-[#E88B6B]/15 to-transparent',
    bar: 'from-[#E88B6B] to-rose-500',
    waitHint: '25m+',
  },
};

const QUICK_REPORTS = [
  { level: 'free', label: 'Free', sub: '0–5m' },
  { level: 'moderate', label: 'Moderate', sub: '5–10m' },
  { level: 'busy', label: 'Busy', sub: '15m+' },
  { level: 'packed', label: 'Packed', sub: '25m+' },
];

export default function CrowdHeatmap() {
  const toast = useToast();
  const navigate = useNavigate();
  const [heatmap, setHeatmap] = useState([]);
  const [loading, setLoading] = useState(true);
  const [reportingKey, setReportingKey] = useState(null);

  const loadHeatmap = useCallback(async () => {
    try {
      const res = await apiClient.get('/api/crowd/heatmap');
      setHeatmap(res.heatmap || []);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadHeatmap();
    const source = new EventSource(apiClient.streamUrl('/api/queues/stream'));
    ['crowd_updated', 'token_joined', 'token_called', 'token_completed', 'token_skipped', 'token_cancelled'].forEach(
      (evt) => source.addEventListener(evt, loadHeatmap)
    );
    const iv = setInterval(loadHeatmap, 20000);
    return () => {
      source.close();
      clearInterval(iv);
    };
  }, [loadHeatmap]);

  const handleReport = async (serviceId, level) => {
    setReportingKey(`${serviceId}:${level}`);
    try {
      const res = await apiClient.post('/api/crowd/report', { serviceId, level });
      toast.success(res.message);
      loadHeatmap();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setReportingKey(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <div
        className="relative overflow-hidden rounded-3xl p-6 sm:p-8 text-white shadow-[0_18px_42px_rgba(38,54,58,0.16)]"
        style={{ background: 'linear-gradient(135deg, #26363A 0%, #2A636D 48%, #E88B6B 120%)' }}
      >
        <div aria-hidden="true" className="absolute -right-12 -top-12 h-56 w-56 rounded-full bg-[#F1A78C]/25 blur-3xl" />
        <div aria-hidden="true" className="absolute -left-12 -bottom-16 h-56 w-56 rounded-full bg-[#66C7C0]/25 blur-3xl" />
        <div aria-hidden="true" className="absolute top-0 inset-x-0 h-[3px] ll-gradient-bar" />
        <div className="relative flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-teal-100">
              <Flame className="h-3.5 w-3.5" /> Crowd Heatmap • Is it busy?
            </span>
            <h1 className="mt-3 text-2xl sm:text-3xl font-extrabold tracking-tight">
              Check the pulse before you walk.
            </h1>
            <p className="mt-1.5 max-w-xl text-sm text-teal-50/90">
              Live queue counts blended with one-tap student crowd reports that automatically decay over time (20-min half-life, auto-expiring at 60 min).
            </p>
          </div>
          <button
            type="button"
            onClick={loadHeatmap}
            className="inline-flex items-center gap-2 self-start rounded-xl bg-white/15 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/25 transition"
          >
            <RefreshCw className="h-4 w-4" /> Refresh
          </button>
        </div>
      </div>

      {/* Heatmap Legend */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="inline-flex items-center gap-1.5 font-semibold text-slate-500 mr-1">
          <Radio className="h-3.5 w-3.5 text-[#387E89] animate-pulseSoft" /> Live intensity:
        </span>
        {Object.entries(LEVEL_META).map(([key, m]) => (
          <span key={key} className={`rounded-full border px-2.5 py-0.5 font-bold ${m.badge}`}>
            {m.label} ({m.waitHint})
          </span>
        ))}
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="ll-card h-60 ll-shimmer" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {heatmap.map((item) => {
            const meta = LEVEL_META[item.level] || LEVEL_META.free;
            return (
              <div key={item.serviceId} className="ll-card-hover overflow-hidden flex flex-col justify-between p-5">
                <div aria-hidden="true" className={`pointer-events-none absolute inset-0 bg-gradient-to-br ${meta.glow}`} />
                <div aria-hidden="true" className="absolute top-0 inset-x-0 h-[2.5px] ll-gradient-bar opacity-85" />

                <div className="relative">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="inline-block rounded-lg bg-white/80 border border-[#E5EAE7] px-2 py-0.5 text-[11px] font-bold text-[#387E89]">
                        {item.code} • {item.category}
                      </span>
                      <h2 className="mt-2 text-lg font-extrabold text-[#26363A]">{item.name}</h2>
                    </div>
                    <span className={`rounded-full border px-2.5 py-0.5 text-[10.5px] font-bold shrink-0 ${meta.badge}`}>
                      {meta.label}
                    </span>
                  </div>

                  {item.location && (
                    <div className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-500">
                      <MapPin className="h-3.5 w-3.5 text-[#387E89]" /> {item.location}
                    </div>
                  )}

                  {/* Heat Intensity Meter */}
                  <div className="mt-4">
                    <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 mb-1">
                      <span>Crowd Heat</span>
                      <span className="font-extrabold text-[#26363A]">{item.score}%</span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-white/90 border border-[#E5EAE7] overflow-hidden">
                      <div
                        className={`h-full rounded-full bg-gradient-to-r ${meta.bar} transition-all duration-700`}
                        style={{ width: `${Math.max(8, item.score)}%` }}
                      />
                    </div>
                  </div>

                  {/* Stats */}
                  <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-xl bg-white/75 border border-[#E5EAE7] px-3 py-2">
                      <div className="flex items-center gap-1 text-slate-500 font-semibold">
                        <Users className="h-3.5 w-3.5 text-[#387E89]" /> Live Queue
                      </div>
                      <div className="mt-0.5 font-extrabold text-[#26363A] text-sm">{item.waitingCount} waiting</div>
                    </div>
                    <div className="rounded-xl bg-white/75 border border-[#E5EAE7] px-3 py-2">
                      <div className="flex items-center gap-1 text-slate-500 font-semibold">
                        <Clock className="h-3.5 w-3.5 text-[#E88B6B]" /> Crowd Pulse
                      </div>
                      <div className="mt-0.5 font-extrabold text-[#26363A] text-sm">
                        {item.reportCount > 0
                          ? `~${item.avgReportedWaitMin}m (${item.freshnessMinutes === 0 ? 'just now' : `${item.freshnessMinutes}m ago`})`
                          : 'No reports yet'}
                      </div>
                    </div>
                  </div>

                  {/* One-tap Crowd Report */}
                  <div className="mt-4">
                    <div className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                      One-tap report
                    </div>
                    <div className="grid grid-cols-4 gap-1.5">
                      {QUICK_REPORTS.map((r) => {
                        const busy = reportingKey === `${item.serviceId}:${r.level}`;
                        return (
                          <button
                            key={r.level}
                            type="button"
                            disabled={busy}
                            onClick={() => handleReport(item.serviceId, r.level)}
                            className="rounded-xl border border-[#E5EAE7] bg-white/85 px-1.5 py-1.5 text-center transition hover:border-[#387E89]/50 hover:bg-[#EAF6F4] active:scale-95 disabled:opacity-50"
                          >
                            <div className="text-[10.5px] font-extrabold text-[#26363A]">{r.label}</div>
                            <div className="text-[9.5px] text-slate-400">{r.sub}</div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="relative mt-4 pt-3 border-t border-[#E5EAE7]/70 flex items-center justify-between">
                  <span className="text-[11px] text-slate-500">
                    {item.reportCount} report{item.reportCount === 1 ? '' : 's'} (last 60m)
                  </span>
                  <button
                    type="button"
                    onClick={() => navigate('/services')}
                    className="ll-btn-primary py-1.5 px-3 text-xs"
                  >
                    <Ticket className="h-3.5 w-3.5" /> Skip Line
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
