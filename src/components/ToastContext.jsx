import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

const ToastContext = createContext(null);

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}

function SwipeableToast({ toast, onDismiss }) {
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [phase, setPhase] = useState('enter'); // 'enter' | 'idle' | 'exit'
  const [paused, setPaused] = useState(false);
  const startRef = useRef(null);
  const remainingRef = useRef(toast.duration || 3600);
  const lastTickRef = useRef(Date.now());

  const triggerDismiss = useCallback(
    (vx = 0, vy = 0) => {
      if (phase === 'exit') return;
      setPhase('exit');
      if (vx !== 0 || vy !== 0) {
        setOffset({ x: vx, y: vy });
      }
      setTimeout(() => onDismiss(toast.id), 240);
    },
    [onDismiss, phase, toast.id]
  );

  // Smooth enter transition
  useEffect(() => {
    const raf = requestAnimationFrame(() => setPhase('idle'));
    return () => cancelAnimationFrame(raf);
  }, []);

  // Auto-dismiss timer with pause on hover/drag
  useEffect(() => {
    if (!toast.duration || toast.duration <= 0 || phase === 'exit') return undefined;
    if (paused || dragging) return undefined;

    lastTickRef.current = Date.now();
    const timer = setTimeout(() => triggerDismiss(0, 0), remainingRef.current);

    return () => {
      clearTimeout(timer);
      const elapsed = Date.now() - lastTickRef.current;
      remainingRef.current = Math.max(0, remainingRef.current - elapsed);
    };
  }, [paused, dragging, phase, toast.duration, triggerDismiss]);

  const handlePointerDown = (e) => {
    if (phase === 'exit' || (e.pointerType === 'mouse' && e.button !== 0)) return;
    if (e.target.closest('button')) return;
    startRef.current = { id: e.pointerId, x: e.clientX, y: e.clientY, axis: null };
  };

  const handlePointerMove = (e) => {
    const start = startRef.current;
    if (!start || start.id !== e.pointerId || phase === 'exit') return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;

    if (!start.axis) {
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
      start.axis = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y';
      setDragging(true);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }

    if (start.axis === 'x') {
      setOffset({ x: dx, y: 0 });
    } else {
      // Allow upward swipe to flick dismiss cleanly on mobile
      setOffset({ x: 0, y: dy < 0 ? dy : dy * 0.25 });
    }
  };

  const handlePointerEnd = (e) => {
    const start = startRef.current;
    if (!start || start.id !== e.pointerId) return;
    startRef.current = null;
    setDragging(false);

    if (Math.abs(offset.x) >= 56) {
      triggerDismiss(offset.x > 0 ? 320 : -320, 0);
    } else if (offset.y <= -38) {
      triggerDismiss(0, -140);
    } else {
      setOffset({ x: 0, y: 0 });
    }
  };

  const isError = toast.type === 'error';
  const isInfo = toast.type === 'info';
  const Icon = isError ? AlertCircle : isInfo ? Info : CheckCircle2;

  const isEntering = phase === 'enter';
  const isExiting = phase === 'exit';
  const dragOpacity = Math.max(0.2, 1 - Math.abs(offset.x) / 220 - Math.abs(Math.min(0, offset.y)) / 120);
  const rotateDeg = Math.max(-6, Math.min(6, offset.x * 0.025));

  return (
    <div
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      style={{
        transform: isEntering
          ? 'translate3d(0, 14px, 0) scale(0.95)'
          : `translate3d(${offset.x}px, ${offset.y}px, 0) rotate(${rotateDeg}deg) scale(${isExiting ? 0.92 : 1})`,
        opacity: isEntering || isExiting ? 0 : dragOpacity,
        transition: dragging
          ? 'none'
          : isExiting
          ? 'transform 240ms cubic-bezier(0.4, 0, 1, 1), opacity 220ms ease'
          : 'transform 340ms cubic-bezier(0.22, 1, 0.36, 1), opacity 260ms ease',
        willChange: 'transform, opacity',
      }}
      role="status"
      aria-live="polite"
      className={`pointer-events-auto relative overflow-hidden touch-none select-none flex items-center justify-between gap-2.5 px-3.5 py-3 rounded-2xl border backdrop-blur-2xl text-[13px] font-semibold cursor-grab active:cursor-grabbing ${
        isError
          ? 'bg-rose-50/92 border-rose-200/90 text-rose-900 shadow-[0_14px_34px_rgba(225,29,72,0.16)]'
          : 'bg-white/90 border-white/85 text-[#26363A] shadow-[0_16px_38px_rgba(38,54,58,0.15),0_4px_12px_rgba(56,126,137,0.08),inset_0_1px_0_rgba(255,255,255,0.95)]'
      }`}
    >
      {/* Top soothing gradient bar */}
      <div
        aria-hidden="true"
        className={`absolute top-0 inset-x-0 h-[2.5px] ${
          isError
            ? 'bg-gradient-to-r from-rose-400 via-rose-500 to-amber-400'
            : 'll-gradient-bar'
        }`}
      />

      <div className="flex items-center gap-2.5 min-w-0">
        <span
          className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 shadow-sm ${
            isError
              ? 'bg-rose-100 text-rose-600'
              : isInfo
              ? 'bg-[#EEF6FB] text-[#387E89]'
              : 'bg-[#EAF6F4] text-[#2D6D76]'
          }`}
        >
          <Icon className="h-4 w-4" />
        </span>
        <span className="leading-snug line-clamp-2">{toast.message}</span>
      </div>

      <button
        type="button"
        onClick={() => triggerDismiss(0, 0)}
        className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100/80 shrink-0 transition-colors"
        aria-label="Dismiss notification"
      >
        <X className="h-3.5 w-3.5" />
      </button>

      {/* Auto-dismiss progress bar (pauses on hover/drag) */}
      {toast.duration > 0 && (
        <div
          aria-hidden="true"
          className={`absolute bottom-0 left-0 h-[2px] origin-left ${
            isError ? 'bg-rose-400/70' : 'll-gradient-bar opacity-70'
          }`}
          style={{
            width: '100%',
            animation: `ll-toast-progress ${toast.duration}ms linear forwards`,
            animationPlayState: paused || dragging || isExiting ? 'paused' : 'running',
          }}
        />
      )}
    </div>
  );
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const show = useCallback(
    (message, type = 'info', duration = 3600) => {
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.filter((t) => t.message !== message).slice(-2), { id, message, type, duration }]);
    },
    []
  );

  const value = {
    success: (msg) => show(msg, 'success'),
    error: (msg) => show(msg, 'error', 4800),
    info: (msg) => show(msg, 'info'),
  };

  return (
    <ToastContext.Provider value={value}>
      {children}
      {typeof document !== 'undefined' &&
        createPortal(
          <div
            aria-label="Notifications"
            className="fixed z-[220] pointer-events-none flex flex-col gap-2.5
              top-4 inset-x-4 mx-auto max-w-sm
              md:top-auto md:inset-x-auto md:bottom-6 md:right-6 md:mx-0 md:w-[360px]"
          >
            {toasts.map((t) => (
              <SwipeableToast key={t.id} toast={t} onDismiss={dismiss} />
            ))}
          </div>,
          document.body
        )}
    </ToastContext.Provider>
  );
}
