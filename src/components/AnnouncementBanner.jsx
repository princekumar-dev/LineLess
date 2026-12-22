import { useEffect, useState, useCallback } from 'react';
import { Megaphone, X } from 'lucide-react';
import apiClient from '../utils/apiClient.js';
import { getToken } from '../utils/auth.js';

export default function AnnouncementBanner() {
  const [items, setItems] = useState([]);
  const [dismissedIds, setDismissedIds] = useState(new Set());

  const load = useCallback(async () => {
    if (!getToken()) return;
    try {
      const res = await apiClient.get('/api/announcements');
      setItems(res.announcements || []);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    load();
    const onUpdate = () => load();
    window.addEventListener('lineless:announcement', onUpdate);
    return () => window.removeEventListener('lineless:announcement', onUpdate);
  }, [load]);

  const active = items.find((a) => !dismissedIds.has(a.id));
  if (!active) return null;

  const toneClass =
    active.tone === 'urgent'
      ? 'bg-rose-50/95 border-rose-200 text-rose-900'
      : active.tone === 'warning'
      ? 'bg-amber-50/95 border-amber-200 text-amber-900'
      : 'bg-[#EAF6F4]/95 border-[#66C7C0]/45 text-[#26363A]';

  return (
    <div className={`mb-4 flex items-center justify-between gap-3 rounded-2xl border px-4 py-2.5 text-xs font-semibold shadow-sm backdrop-blur-md ${toneClass}`}>
      <div className="flex items-center gap-2 min-w-0">
        <Megaphone className="h-4 w-4 shrink-0 text-[#387E89]" />
        <span className="truncate">{active.message}</span>
      </div>
      <button
        type="button"
        onClick={() => setDismissedIds((prev) => new Set([...prev, active.id]))}
        className="rounded-lg p-1 opacity-60 hover:opacity-100 transition shrink-0"
        aria-label="Dismiss announcement"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
