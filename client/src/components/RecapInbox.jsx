import { useEffect, useState, useCallback } from 'react';
import { api } from '../api';
import { useUser } from '../context/UserContext';

const SOURCE_ICON = { app: '⌨️', voice: '🎙️', email: '✉️', sms: '💬' };
const SOURCE_TEXT = { app: 'Typed', voice: 'Dictated', email: 'Emailed', sms: 'Texted' };

function when(ts) {
  if (!ts) return '';
  const d = new Date(ts.replace(' ', 'T') + 'Z');
  const mins = Math.round((Date.now() - d.getTime()) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  if (mins < 24 * 60) return `${Math.round(mins / 60)}h ago`;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export const RECAPS_CHANGED = 'recaps:changed';
export const announceRecapsChanged = () => window.dispatchEvent(new Event(RECAPS_CHANGED));

/** Load the rep's open recaps (waiting for review). Re-polls while any are still being drafted. */
export function useRecapInbox(refreshKey = 0) {
  const { currentUser } = useUser();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    if (!currentUser?.id) return Promise.resolve();
    return api.getRecaps({ user_id: currentUser.id, status: 'open' })
      .then(d => setItems(Array.isArray(d) ? d : []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [currentUser?.id]);

  useEffect(() => { load(); }, [load, refreshKey]);

  // Any Recap My Day modal announces saves/new recaps so every list and badge stays in sync.
  useEffect(() => {
    window.addEventListener(RECAPS_CHANGED, load);
    return () => window.removeEventListener(RECAPS_CHANGED, load);
  }, [load]);

  // Texted recaps are drafted in the background; check again until they're ready.
  const anyParsing = items.some(i => i.status === 'parsing');
  useEffect(() => {
    if (!anyParsing) return undefined;
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [anyParsing, load]);

  return { items, loading, reload: load };
}

/** "Waiting for review" list: recaps that came in by email, text, or were saved for later. */
export default function RecapInbox({ items, loading, onReview, compact = false }) {
  if (loading) {
    return <div className="bg-white rounded-xl h-14 animate-pulse" />;
  }
  if (!items.length) {
    return compact ? null : (
      <div className="bg-white rounded-xl p-5 text-center text-sm text-gray-400 border" style={{ borderColor: '#DDDBDA' }}>
        Nothing waiting. Recaps you email or text in will show up here to review.
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      {items.map(item => {
        const n = item.logs?.length || 0;
        const status = item.status === 'parsing'
          ? <span className="text-gray-500">Drafting…</span>
          : item.status === 'failed'
          ? <span className="text-red-600">Couldn't read it. Tap to retry</span>
          : <span className="text-green-700 font-semibold">{n} call{n === 1 ? '' : 's'} ready to review</span>;
        return (
          <button
            key={item.id}
            onClick={() => item.status !== 'parsing' && onReview(item)}
            disabled={item.status === 'parsing'}
            className="w-full text-left bg-white rounded-xl px-4 py-3 shadow-sm border flex items-start gap-3 hover:border-blue-300 transition-colors disabled:opacity-70"
            style={{ borderColor: '#DDDBDA' }}
          >
            <span className="text-xl mt-0.5" title={SOURCE_TEXT[item.source]}>{SOURCE_ICON[item.source] || '📝'}</span>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-[#032D60] truncate">
                  {item.subject || item.raw_text?.split('\n')[0]}
                </p>
                <span className="text-xs text-gray-400 flex-shrink-0">{SOURCE_TEXT[item.source]} · {when(item.created_at)}</span>
              </div>
              <p className="text-xs mt-0.5">{status}</p>
            </div>
          </button>
        );
      })}
    </div>
  );
}
