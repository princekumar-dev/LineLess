import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, X } from 'lucide-react';

export default function ConfirmModal({
  open,
  title = 'Are you sure?',
  description,
  badgeText,
  confirmLabel = 'Confirm',
  cancelLabel = 'Keep it',
  loading = false,
  onConfirm,
  onClose,
}) {
  const [rendered, setRendered] = useState(false);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (open) {
      setRendered(true);
      const raf1 = requestAnimationFrame(() => {
        const raf2 = requestAnimationFrame(() => setVisible(true));
        return () => cancelAnimationFrame(raf2);
      });
      return () => cancelAnimationFrame(raf1);
    }
    if (rendered) {
      setVisible(false);
      const t = setTimeout(() => setRendered(false), 240);
      return () => clearTimeout(t);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape' && !loading) onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, loading, onClose]);

  if (!rendered || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[210] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        onClick={() => !loading && onClose?.()}
        style={{
          opacity: visible ? 1 : 0,
          transition: 'opacity 240ms ease',
        }}
        className="absolute inset-0 bg-[#26363A]/30 backdrop-blur-md"
      />

      <div
        style={{
          opacity: visible ? 1 : 0,
          transform: visible ? 'translate3d(0,0,0) scale(1)' : 'translate3d(0,12px,0) scale(0.94)',
          transition: 'transform 300ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms ease',
        }}
        className="relative z-10 w-full max-w-sm overflow-hidden rounded-3xl border border-white/85 bg-white/92 backdrop-blur-2xl shadow-[0_28px_70px_rgba(38,54,58,0.24),0_8px_20px_rgba(56,126,137,0.1),inset_0_1px_0_rgba(255,255,255,0.95)]"
      >
        <div aria-hidden="true" className="h-[3px] w-full bg-gradient-to-r from-[#F1A78C] via-rose-400 to-[#E88B6B]" />

        <div className="p-6">
          <div className="flex items-start justify-between gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-rose-50 border border-rose-200/80 text-rose-500 shadow-sm shrink-0">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <button
              type="button"
              disabled={loading}
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#E5EAE7] bg-white/80 text-slate-400 hover:text-slate-700 transition disabled:opacity-50"
              aria-label="Close dialog"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <h2 className="mt-4 text-lg font-extrabold text-[#26363A]">{title}</h2>
          {badgeText && (
            <div className="mt-2 inline-flex items-center rounded-xl border border-[#E5EAE7] bg-[#F6F9F8] px-3 py-1 text-xs font-extrabold text-[#387E89]">
              {badgeText}
            </div>
          )}
          {description && <p className="mt-2.5 text-sm text-slate-600 leading-relaxed">{description}</p>}

          <div className="mt-6 flex items-center gap-2.5">
            <button
              type="button"
              disabled={loading}
              onClick={onClose}
              className="ll-btn-secondary flex-1 py-2.5 text-xs"
            >
              {cancelLabel}
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={onConfirm}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-rose-500 to-[#E88B6B] px-4 py-2.5 text-xs font-bold text-white shadow-[0_6px_18px_rgba(225,29,72,0.24)] transition hover:brightness-105 active:scale-[0.97] disabled:opacity-60"
            >
              {loading ? 'Cancelling...' : confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
