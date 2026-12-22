import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Clock, MapPin, Users, Ticket, Sparkles, Search, RefreshCw } from 'lucide-react';
import apiClient from '../utils/apiClient.js';
import { getToken } from '../utils/auth.js';
import { useToast } from '../components/ToastContext.jsx';

// SCRUM-15, SCRUM-23, SCRUM-30: View Available Campus Services, Join Virtual Queue & Estimated Wait
export default function Services() {
  const navigate = useNavigate();
  const toast = useToast();
  const [services, setServices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [joiningId, setJoiningId] = useState(null);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');

  const fetchServices = useCallback(async () => {
    try {
      const res = await apiClient.get('/api/services');
      setServices(res.services || []);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    fetchServices();
    const interval = setInterval(fetchServices, 15000);
    return () => clearInterval(interval);
  }, [fetchServices]);

  const handleJoin = async (service) => {
    if (!getToken()) {
      toast.info('Please sign in to join a virtual queue.');
      navigate('/login');
      return;
    }
    setJoiningId(service.id);
    try {
      const res = await apiClient.post('/api/queues/join', { serviceId: service.id });
      toast.success(`Token ${res.token.tokenNumber} issued for ${service.name}!`);
      navigate('/my-queue');
    } catch (err) {
      toast.error(err.message);
      if (err.status === 409) navigate('/my-queue');
    } finally {
      setJoiningId(null);
    }
  };

  const categories = ['All', ...new Set(services.map((s) => s.category).filter(Boolean))];
  const filtered = services.filter((s) => {
    const matchesCat = category === 'All' || s.category === category;
    const q = search.trim().toLowerCase();
    const matchesQuery =
      !q || s.name.toLowerCase().includes(q) || s.code.toLowerCase().includes(q) || (s.location || '').toLowerCase().includes(q);
    return matchesCat && matchesQuery;
  });

  return (
    <div className="space-y-6">
      {/* Hero Banner with signature S-gradient mesh */}
      <div className="relative overflow-hidden rounded-3xl p-6 sm:p-8 text-white shadow-[0_18px_42px_rgba(38,54,58,0.16)]"
        style={{ background: 'linear-gradient(135deg, #26363A 0%, #2A636D 46%, #387E89 78%, #48B0A8 100%)' }}>
        <div aria-hidden="true" className="absolute -right-16 -top-16 h-64 w-64 rounded-full bg-[#F1A78C]/25 blur-3xl" />
        <div aria-hidden="true" className="absolute -left-16 -bottom-20 h-64 w-64 rounded-full bg-[#66C7C0]/25 blur-3xl" />
        <div aria-hidden="true" className="absolute top-0 inset-x-0 h-[3px] ll-gradient-bar" />
        <div className="relative flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-teal-100">
              <Sparkles className="h-3.5 w-3.5" /> Smart Campus Queues
            </span>
            <h1 className="mt-3 text-2xl sm:text-3xl font-extrabold tracking-tight">
              Skip the wait, keep your day moving.
            </h1>
            <p className="mt-1.5 max-w-xl text-sm text-teal-50/90">
              Pick a campus service to grab an instant digital token, track your live queue position, and see AI-assisted wait time estimates.
            </p>
          </div>
          <button
            type="button"
            onClick={fetchServices}
            className="inline-flex items-center gap-2 self-start rounded-xl bg-white/15 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/25 transition"
          >
            <RefreshCw className="h-4 w-4" /> Refresh live counts
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-xs">
          <Search className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search services or locations..."
            className="ll-input pl-10"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                category === cat
                  ? 'bg-[#387E89] text-white shadow-sm'
                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Service Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="ll-card h-56 ll-shimmer" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="ll-card p-10 text-center text-sm text-slate-500">
          No campus services match your filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((svc) => {
            const crowd =
              svc.waitingCount === 0
                ? { label: 'Quiet • Go Now', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200', bar: 18 }
                : svc.waitingCount <= 3
                ? { label: 'Fast Moving', cls: 'bg-teal-50 text-teal-700 border-teal-200', bar: 42 }
                : svc.waitingCount <= 7
                ? { label: 'Moderate', cls: 'bg-amber-50 text-amber-700 border-amber-200', bar: 70 }
                : { label: 'Peak Traffic', cls: 'bg-rose-50 text-rose-700 border-rose-200', bar: 94 };

            return (
            <div key={svc.id} className="ll-card-hover overflow-hidden flex flex-col justify-between p-5">
              <div aria-hidden="true" className="absolute top-0 inset-x-0 h-[2.5px] ll-gradient-bar opacity-80" />
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-block rounded-lg bg-[#387E89]/10 px-2.5 py-0.5 text-[11px] font-bold text-[#387E89]">
                        {svc.code} • {svc.category}
                      </span>
                      <span className={`inline-block rounded-full border px-2 py-0.5 text-[10px] font-bold ${crowd.cls}`}>
                        {crowd.label}
                      </span>
                    </div>
                    <h2 className="mt-2 text-lg font-bold text-[#26363A]">{svc.name}</h2>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Serving</div>
                    <div className="text-sm font-extrabold text-[#387E89]">
                      {svc.currentlyServing || '—'}
                    </div>
                  </div>
                </div>

                {/* Live crowd meter bar */}
                <div className="mt-3 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                  <div className="h-full ll-gradient-bar transition-all duration-700" style={{ width: `${crowd.bar}%` }} />
                </div>

                {svc.description && (
                  <p className="mt-2 text-xs text-slate-500 line-clamp-2">{svc.description}</p>
                )}

                {svc.location && (
                  <div className="mt-3 flex items-center gap-1.5 text-xs text-slate-500">
                    <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                    <span className="truncate">{svc.location}</span>
                  </div>
                )}

                <div className="mt-4 grid grid-cols-2 gap-2.5">
                  <div className="rounded-xl bg-slate-50 p-3 border border-slate-100">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                      <Users className="h-3.5 w-3.5 text-[#387E89]" /> Waiting
                    </div>
                    <div className="mt-1 text-xl font-extrabold text-[#26363A]">{svc.waitingCount}</div>
                  </div>
                  <div className="rounded-xl bg-[#387E89]/5 p-3 border border-[#387E89]/10">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#387E89]">
                      <Clock className="h-3.5 w-3.5" /> Est. Wait
                    </div>
                    <div className="mt-1 flex items-baseline gap-1">
                      <span className="text-xl font-extrabold text-[#26363A]">
                        ~{svc.prediction?.estimatedMinutes ?? svc.avgServiceMinutes}
                      </span>
                      <span className="text-xs font-semibold text-slate-500">min</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between gap-2 pt-3 border-t border-slate-100">
                <span className="text-[11px] text-slate-400">
                  Confidence: <strong className="capitalize text-slate-600">{svc.prediction?.confidence || 'low'}</strong>
                </span>
                <button
                  type="button"
                  disabled={joiningId === svc.id}
                  onClick={() => handleJoin(svc)}
                  className="ll-btn-gradient py-2 px-4 text-xs"
                >
                  <Ticket className="h-3.5 w-3.5" />
                  {joiningId === svc.id ? 'Joining...' : 'Join Queue'}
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
