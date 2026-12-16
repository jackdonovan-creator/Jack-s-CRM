// Star toggle for a rep's Key 50: the operators they have a close relationship with.
export function KeyBadge({ className = '' }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded border border-amber-200 bg-amber-50 px-1.5 py-px font-mono text-[10px] font-semibold uppercase tracking-wide text-amber-800 ${className}`}>
      ★ Key 50
    </span>
  );
}

export default function KeyStar({ isKey, onToggle, busy, size = 'md', label = false }) {
  const dim = size === 'sm' ? 'h-7 w-7 text-base' : 'h-9 w-9 text-lg';
  const title = isKey ? 'Remove from my Key 50' : 'Add to my Key 50';
  if (label) {
    return (
      <button type="button" onClick={onToggle} disabled={busy} title={title}
        className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-sm font-medium transition-colors disabled:opacity-60 ${
          isKey ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100' : 'border-gray-200 bg-white text-gray-700 hover:border-amber-300 hover:bg-amber-50'}`}>
        <span className={isKey ? 'text-amber-500' : 'text-gray-400'}>{isKey ? '★' : '☆'}</span>
        {isKey ? 'On my Key 50' : 'Add to my Key 50'}
      </button>
    );
  }
  return (
    <button type="button" onClick={(e) => { e.preventDefault(); e.stopPropagation(); onToggle(); }} disabled={busy}
      title={title} aria-label={title} aria-pressed={isKey}
      className={`inline-flex ${dim} items-center justify-center rounded-lg transition-colors disabled:opacity-60 ${
        isKey ? 'text-amber-500 hover:bg-amber-50' : 'text-gray-300 hover:bg-amber-50 hover:text-amber-500'}`}>
      {isKey ? '★' : '☆'}
    </button>
  );
}
