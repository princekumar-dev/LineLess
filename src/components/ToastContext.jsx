import { createContext, useCallback, useContext, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

const ToastContext = createContext(null);

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}

function SwipeableToast({ toast, onDismiss }) {
  const [offsetX, setOffsetX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [dismissing, setDismissing] = useState(false);
  const startRef = useRef(null);

  const handlePointerDown = (e) => {
    if (dismissing || (e.pointerType === 'mouse' && e.button !== 0)) return;
    if (e.target.closest('button')) return;
    startRef.current = { id: e.pointerId, x: e.clientX, y: e.clientY, locked: false };
  };

  const handlePointerMove = (e) => {
    const start = startRef.current;
    if (!start || start.id !== e.pointerId || dismissing) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (!start.locked) {
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
      if (Math.abs(dy) > Math.abs(dx)) {
        startRef.current = null;
        return;
      }
      start.locked = true;
      setDragging(true);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
    setOffsetX(dx);
  };

  const handlePointerEnd = (e) => {
    const start = startRef.current;
    if (!start || start.id !== e.pointerId) return;
    startRef.current = null;
    setDragging(false);
    if (Math.abs(offsetX) >= 64) {
      setDismissing(true);
      setOffsetX(offsetX > 0 ? 280 : -280);
      setTimeout(() => onDismiss(toast.id), 160);
    } else {
      setOffsetX(0);
    }
  };

  const isError = toast.type === 'error';
  const isInfo = toast.type === 'info';
  const Icon = isError ? AlertCircle : isInfo ? Info : CheckCircle2;

  return (
    <div
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      style={{
        transform: `translate3d(${offsetX}px, 0, 0)`,
        opacity: dismissing ? 0 : Math.max(0.25, 1 - Math.abs(offsetX) / 220),
        transition: dragging ? 'none' : 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms ease',
      }}
      className={`pointer-events-auto relative overflow-hidden touch-pan-y select-none flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-2xl border backdrop-blur-xl shadow-[0_14px_34px_rgba(38,54,58,0.16)] text-xs font-semibold animate-slideUp ${
        isError
          ? 'bg-rose-50/95 border-rose-200/90 text-rose-900'
          : 'bg-white/95 border-[#CFE2DE] text-[#26363A]'
      }`}
    >
      <div
        aria-hidden="true"
        className={`absolute top-0 inset-x-0 h-[2.5px] ${
          isError
            ? 'bg-gradient-to-r from-rose-400 via-rose-500 to-amber-400'
            : 'bg-gradient-to-r from-[#66C7C0] via-[#387E89] to-[#E88B6B]'
        }`}
      />
      <div className="flex items-center gap-2.5 min-w-0">
        <span
          className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 ${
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
        onClick={() => onDismiss(toast.id)}
        className="w-6 h-6 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 shrink-0 transition-colors"
        aria-label="Dismiss"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const show = useCallback((message, type = 'info', duration = 3400) => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.filter((t) => t.message !== message).slice(-2), { id, message, type }]);
    if (duration > 0) setTimeout(() => dismiss(id), duration);
  }, [dismiss]);

  const value = {
    success: (msg) => show(msg, 'success'),
    error: (msg) => show(msg, 'error', 4400),
    info: (msg) => show(msg, 'info'),
  };

  return (
    <ToastContext.Provider value={value}>
      {children}
      {typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed bottom-24 md:bottom-6 left-1/2 -translate-x-1/2 z-[200] flex flex-col gap-2 w-[calc(100vw-2rem)] max-w-sm pointer-events-none">
            {toasts.map((t) => (
              <SwipeableToast key={t.id} toast={t} onDismiss={dismiss} />
            ))}
          </div>,
          document.body
        )}
    </ToastContext.Provider>
  );
}
