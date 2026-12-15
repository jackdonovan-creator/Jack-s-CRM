import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api';
import { useUser } from '../context/UserContext';

const KIND_LABEL = {
  account: 'Operator', contact: 'Contact', opportunity: 'Deal', manufacturer: 'Manufacturer',
  distributor: 'Distributor', product: 'Product', prospect: 'New client prospect',
};

// Where a search result opens. Pages without a detail view open their list, filtered to the name.
function hrefFor(r) {
  const q = encodeURIComponent(r.label);
  switch (r.kind) {
    case 'account':      return `/accounts/${r.id}`;
    case 'contact':      return `/contacts/${r.id}`;
    case 'opportunity':  return `/opportunities/${r.id}`;
    case 'manufacturer': return `/manufacturers?q=${q}`;
    case 'distributor':  return `/distributors?q=${q}`;
    case 'product':      return `/products?q=${q}`;
    case 'prospect':     return `/business-development?q=${q}`;
    default:             return '/';
  }
}

/** Top-bar search across the records this role works with. Press "/" to jump to it. */
export default function GlobalSearch({ className = '' }) {
  const { currentUser } = useUser();
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [results, setResults] = useState([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const inputRef = useRef(null);
  const boxRef = useRef(null);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) { setResults([]); return; }
    const t = setTimeout(() => {
      api.search(term, currentUser?.role).then(r => { setResults(r); setActive(0); }).catch(() => setResults([]));
    }, 150);
    return () => clearTimeout(t);
  }, [q, currentUser?.role]);

  useEffect(() => {
    function onKey(e) {
      if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    }
    function onClick(e) { if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false); }
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onClick);
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('mousedown', onClick); };
  }, []);

  function go(r) {
    navigate(hrefFor(r));
    setQ(''); setResults([]); setOpen(false);
    inputRef.current?.blur();
  }

  function onKeyDown(e) {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(a => Math.min(a + 1, results.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(a => Math.max(a - 1, 0)); }
    else if (e.key === 'Enter' && results[active]) { e.preventDefault(); go(results[active]); }
    else if (e.key === 'Escape') { setOpen(false); inputRef.current?.blur(); }
  }

  const showPanel = open && q.trim().length >= 2;

  return (
    <div className={`relative ${className}`} ref={boxRef}>
      <div className="flex items-center gap-2 bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 focus-within:ring-2 focus-within:ring-brand-500 focus-within:bg-white">
        <svg className="w-4 h-4 text-gray-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
        </svg>
        <input
          ref={inputRef}
          value={q}
          onChange={e => { setQ(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          placeholder="Search…"
          aria-label="Search the CRM"
          className="flex-1 min-w-0 bg-transparent text-sm text-gray-900 placeholder-gray-400 outline-none"
        />
        <kbd className="hidden md:inline font-mono text-[10px] text-gray-400 border border-gray-200 rounded px-1">/</kbd>
      </div>
      {showPanel && (
        <div className="absolute left-0 right-0 top-full mt-1 bg-white rounded-xl shadow-lg ring-1 ring-black/5 z-50 overflow-hidden max-h-96 overflow-y-auto">
          {results.length === 0 ? (
            <div className="px-4 py-3 text-sm text-gray-500">No matches for “{q.trim()}”.</div>
          ) : results.map((r, i) => (
            <button
              key={`${r.kind}-${r.id}`}
              onMouseEnter={() => setActive(i)}
              onClick={() => go(r)}
              className={`w-full text-left px-4 py-2 flex items-center justify-between gap-3 ${i === active ? 'bg-brand-50' : ''}`}
            >
              <span className="min-w-0">
                <span className="block text-sm font-medium text-gray-900 truncate">{r.label}</span>
                {r.sub && <span className="block text-xs text-gray-500 truncate">{r.sub}</span>}
              </span>
              <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-gray-400 flex-shrink-0">{KIND_LABEL[r.kind]}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
