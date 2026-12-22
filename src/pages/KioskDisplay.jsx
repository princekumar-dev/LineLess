import { useEffect, useState, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import { Volume2, VolumeX, Radio, ArrowLeft, Clock, Maximize2 } from 'lucide-react';
import apiClient from '../utils/apiClient.js';
import { getToken } from '../utils/auth.js';

function speakCallout(tokenNumber, counterLabel) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const spokenToken = tokenNumber.replace(/-/g, ' ').split('').join(' ');
    const msg = new SpeechSynthesisUtterance(
      `Token ${spokenToken}, please proceed to ${counterLabel || 'Counter 1'}.`
    );
    msg.rate = 0.92;
    msg.pitch = 1.02;
    window.speechSynthesis.speak(msg);
  } catch {
    // ignore
  }
}

export default function KioskDisplay() {
  const [board, setBoard] = useState([]);
  const [voiceOn, setVoiceOn] = useState(true);
  const [clock, setClock] = useState(new Date());
  const lastAnnouncedRef = useRef(new Set());

  const loadBoard = useCallback(async () => {
    try {
      const res = await apiClient.get('/api/queues/live');
      setBoard(res.board || []);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadBoard();
    const clockIv = setInterval(() => setClock(new Date()), 1000);
    const pollIv = setInterval(loadBoard, 8000);
    let source = null;
    if (getToken()) {
      source = new EventSource(apiClient.streamUrl('/api/queues/stream'));
      source.addEventListener('token_called', (e) => {
        try {
          const data = JSON.parse(e.data);
          const key = `${data.tokenNumber}-${data.counterLabel}`;
          if (voiceOn && !lastAnnouncedRef.current.has(key)) {
            lastAnnouncedRef.current.add(key);
            speakCallout(data.tokenNumber, data.counterLabel);
          }
        } catch {
          // ignore
        }
        loadBoard();
      });
      ['token_joined', 'token_completed', 'token_skipped', 'token_cancelled', 'token_snoozed'].forEach((evt) =>
        source.addEventListener(evt, loadBoard)
      );
    }
    return () => {
      clearInterval(clockIv);
      clearInterval(pollIv);
      source?.close();
    };
  }, [loadBoard, voiceOn]);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#0E1A1E] text-white flex flex-col relative overflow-hidden">
      {/* Subtle dark aurora glow */}
      <div aria-hidden="true" className="pointer-events-none absolute -top-24 -left-24 h-96 w-96 rounded-full bg-[#66C7C0]/15 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-24 -right-24 h-96 w-96 rounded-full bg-[#F1A78C]/15 blur-3xl" />
      <div aria-hidden="true" className="h-[3px] w-full ll-gradient-bar shrink-0" />

      {/* Top TV Header */}
      <header className="relative flex items-center justify-between px-6 sm:px-10 py-5 border-b border-white/10">
        <div className="flex items-center gap-4">
          <Link to="/live" className="rounded-xl border border-white/15 bg-white/5 p-2 text-teal-200 hover:bg-white/10 transition">
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <div>
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#66C7C0]">
              <Radio className="h-4 w-4 animate-pulseSoft" /> Live Campus Corridor Display
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">LineLess Queue Board</h1>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setVoiceOn((v) => !v)}
            className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/10 px-3.5 py-2 text-xs font-bold text-white hover:bg-white/15 transition"
          >
            {voiceOn ? <Volume2 className="h-4 w-4 text-[#66C7C0]" /> : <VolumeX className="h-4 w-4 text-slate-400" />}
            {voiceOn ? 'Voice On' : 'Muted'}
          </button>
          <button
            type="button"
            onClick={toggleFullscreen}
            className="rounded-xl border border-white/15 bg-white/10 p-2 text-white hover:bg-white/15 transition"
            title="Fullscreen TV Mode"
          >
            <Maximize2 className="h-4 w-4" />
          </button>
          <div className="hidden sm:flex items-center gap-2 rounded-xl bg-white/10 px-4 py-2 font-mono text-lg font-extrabold text-[#66C7C0]">
            <Clock className="h-4 w-4" />
            {clock.toLocaleTimeString()}
          </div>
        </div>
      </header>

      {/* Main Token Grid */}
      <main className="relative flex-1 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6 p-6 sm:p-10">
        {board.map((item) => (
          <div
            key={item.serviceId}
            className={`rounded-3xl border p-6 flex flex-col justify-between backdrop-blur-xl transition-all ${
              item.currentlyServing
                ? 'border-[#66C7C0]/60 bg-gradient-to-br from-[#173036] to-[#112328] shadow-[0_0_40px_rgba(102,199,192,0.18)]'
                : 'border-white/10 bg-white/[0.04]'
            }`}
          >
            <div className="flex items-start justify-between">
              <div>
                <span className="rounded-lg bg-[#66C7C0]/15 px-2.5 py-1 text-xs font-black text-[#66C7C0]">
                  {item.code}
                </span>
                <h2 className="mt-2.5 text-xl font-extrabold text-white">{item.name}</h2>
              </div>
              <span className="text-xs font-semibold text-slate-400">{item.waitingCount} waiting</span>
            </div>

            <div className="my-6 text-center">
              <div className="text-xs font-bold uppercase tracking-[0.25em] text-[#F1A78C]">Now Serving</div>
              <div className="mt-2 text-5xl sm:text-6xl font-black tracking-tight text-white">
                {item.currentlyServing || '—'}
              </div>
              {item.servingTokens?.[0]?.counterLabel && (
                <div className="mt-2 text-sm font-bold text-[#66C7C0]">{item.servingTokens[0].counterLabel}</div>
              )}
            </div>

            <div className="border-t border-white/10 pt-4 flex items-center justify-between text-xs">
              <span className="text-slate-400">Up Next:</span>
              <div className="flex gap-1.5 flex-wrap justify-end">
                {item.nextTokens?.length > 0 ? (
                  item.nextTokens.slice(0, 4).map((t) => (
                    <span key={t} className="rounded-lg bg-white/10 px-2.5 py-1 font-mono font-bold text-white">
                      {t}
                    </span>
                  ))
                ) : (
                  <span className="text-slate-500">Queue empty</span>
                )}
              </div>
            </div>
          </div>
        ))}
      </main>

      {/* Bottom Ticker */}
      <footer className="relative border-t border-white/10 bg-black/30 px-6 py-3 text-center text-xs font-semibold text-teal-100/80">
        Please keep your QR Digital Pass ready • Turn alerts chime automatically when you are 3 people away • Powered by <strong className="text-white">LineLess</strong>
      </footer>
    </div>
  );
}
