import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Radio, Clock, Users, RefreshCw, Tv } from 'lucide-react';
import apiClient from '../utils/apiClient.js';
import { getToken } from '../utils/auth.js';

// SCRUM-28, SCRUM-29: View Currently Serving Token & Real-Time Queue Updates
export default function LiveBoard() {
  const [board, setBoard] = useState([]);
  const [updatedAt, setUpdatedAt] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadBoard = useCallback(async () => {
    try {
      const res = await apiClient.get('/api/queues/live');
      setBoard(res.board || []);
      setUpdatedAt(res.updatedAt);
    } catch {
      // ignore transient errors
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBoard();
    let source = null;
    if (getToken()) {
      source = new EventSource(apiClient.streamUrl('/api/queues/stream'));
      ['token_joined', 'token_called', 'token_completed', 'token_skipped', 'token_cancelled', 'service_updated'].forEach(
        (evt) => source.addEventListener(evt, loadBoard)
      );
    }
    const interval = setInterval(loadBoard, 10000);
    return () => {
      source?.close();
      clearInterval(interval);
    };
  }, [loadBoard]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-bold text-emerald-700">
            <Radio className="h-3.5 w-3.5 animate-pulseSoft" /> Live Campus Board
          </div>
          <h1 className="mt-2 text-2xl font-extrabold text-[#26363A]">Currently Serving</h1>
          <p className="text-sm text-slate-500">
            Real-time queue status across all active campus counters.
            {updatedAt && ` Updated ${new Date(updatedAt).toLocaleTimeString()}.`}
          </p>
        </div>
        <div className="flex items-center gap-2 self-start">
          <Link to="/kiosk" className="ll-btn-gradient text-xs py-2 px-3.5">
            <Tv className="h-4 w-4" /> TV Kiosk Mode
          </Link>
          <button type="button" onClick={loadBoard} className="ll-btn-secondary text-xs py-2">
            <RefreshCw className="h-4 w-4" /> Refresh
          </button>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="ll-card h-48 ll-shimmer" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {board.map((item) => (
            <div
              key={item.serviceId}
              className={`rounded-3xl overflow-hidden transition-all duration-300 ${
                item.currentlyServing ? 'll-glow-border' : 'll-card-hover'
              }`}
            >
              <div aria-hidden="true" className="h-[2.5px] w-full ll-gradient-bar" />
              <div className="ll-gradient-teal px-5 py-3 text-white flex items-center justify-between">
                <div>
                  <div className="text-xs font-semibold text-teal-200">{item.code}</div>
                  <h2 className="text-base font-bold leading-snug">{item.name}</h2>
                </div>
                <span className="rounded-lg bg-white/15 px-2 py-1 text-[11px] font-semibold">
                  {item.activeCounters} counter{item.activeCounters > 1 ? 's' : ''}
                </span>
              </div>
              <div className="p-5">
                <div className="rounded-2xl bg-[#387E89]/5 border border-[#387E89]/15 p-4 text-center">
                  <div className="text-[11px] font-bold uppercase tracking-widest text-[#387E89]">Now Serving</div>
                  <div className="mt-1 text-4xl font-extrabold tracking-tight text-[#26363A]">
                    {item.currentlyServing || '—'}
                  </div>
                  {item.servingTokens?.[0]?.counterLabel && (
                    <div className="mt-1 text-xs font-semibold text-slate-500">
                      {item.servingTokens[0].counterLabel}
                    </div>
                  )}
                </div>

                <div className="mt-4 flex items-center justify-between text-xs text-slate-600">
                  <span className="flex items-center gap-1.5 font-semibold">
                    <Users className="h-4 w-4 text-[#387E89]" /> {item.waitingCount} waiting
                  </span>
                  <span className="flex items-center gap-1.5 font-semibold">
                    <Clock className="h-4 w-4 text-[#E88B6B]" /> ~{item.prediction?.estimatedMinutes ?? 5} min wait
                  </span>
                </div>

                {item.nextTokens?.length > 0 && (
                  <div className="mt-3 pt-3 border-t border-slate-100">
                    <div className="text-[11px] font-semibold text-slate-400 mb-1.5">Up Next</div>
                    <div className="flex flex-wrap gap-1.5">
                      {item.nextTokens.map((tok) => (
                        <span
                          key={tok}
                          className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold text-[#26363A]"
                        >
                          {tok}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
