import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useUser } from '../context/UserContext';
import TodayPanel, { useToday } from '../components/TodayPanel';

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

function weekLabel(start, end) {
  if (!start || !end) return '';
  const f = (iso) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
  const opts = { month: 'short', day: 'numeric' };
  return `Week of ${f(start).toLocaleDateString('en-US', opts)} – ${f(end).toLocaleDateString('en-US', opts)}`;
}

/** New leads waiting for review, shown on My Week after Generate leads runs. */
function LeadsForWeek({ leads, busy, note }) {
  if (!busy && leads.length === 0 && !note) return null;
  return (
    <section className="bg-white rounded-xl border border-brand-200 shadow-sm">
      <header className="px-4 pt-3.5 pb-2 flex items-baseline justify-between gap-2">
        <h2 className="text-sm font-bold text-gray-900">
          New leads for your week
          {leads.length > 0 && <span className="ml-1.5 text-xs font-semibold text-gray-400">{leads.length}</span>}
        </h2>
        <Link to="/leads" className="text-xs font-semibold text-brand-600 hover:text-brand-700">Review all →</Link>
      </header>
      {busy ? (
        <p className="px-4 pb-4 text-xs text-gray-500">Finding good opportunities in your area…</p>
      ) : leads.length === 0 ? (
        <p className="px-4 pb-4 text-xs text-gray-500">{note}</p>
      ) : (
        <div className="grid md:grid-cols-2 xl:grid-cols-3">
          {leads.slice(0, 6).map(l => (
            <Link key={l.id} to="/leads" className="block px-4 py-2.5 border-t border-gray-50 hover:bg-brand-50/40">
              <p className="text-xs font-semibold text-brand-700">{l.account_name}</p>
              <p className="text-sm font-semibold text-gray-900 leading-snug">{l.title}</p>
              {l.pitch && <p className="text-xs text-gray-500 mt-0.5 line-clamp-2">{l.pitch}</p>}
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}

// Rep home screen: "what's on my week?". The goal-vs-actual scoreboard lives at
// /scoreboard; Recap My Day lives in the top bar.
export default function Today() {
  const { currentUser } = useUser();
  const { data, loading, error, reload } = useToday();
  const firstName = currentUser?.name?.split(' ')[0] ?? '';
  const [leads, setLeads] = useState([]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');

  const loadLeads = useCallback(() => {
    if (currentUser?.role !== 'rep') return;
    api.getLeads({ user_id: currentUser.id })
      .then(d => setLeads((d.leads || []).filter(l => l.status === 'new')))
      .catch(() => setLeads([]));
  }, [currentUser?.id, currentUser?.role]);
  useEffect(() => { loadLeads(); }, [loadLeads]);

  async function generate() {
    setBusy(true); setNote('');
    try {
      const r = await api.generateLeads({ user_id: currentUser.id });
      await loadLeads();
      setNote(r?.warning || 'No new leads right now. Your quarter looks covered.');
      reload();
    } catch (e) {
      setNote(e.message || 'Could not generate leads.');
    } finally { setBusy(false); }
  }

  return (
    <div className="p-6 space-y-5 max-w-7xl">
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <p className="font-mono text-[10px] font-medium uppercase tracking-[0.1em] text-gray-500">{weekLabel(data?.week_start, data?.week_end)}</p>
          <h1 className="font-display text-2xl font-bold text-gray-900 mt-0.5">
            {greeting()}{firstName ? `, ${firstName}` : ''}. Here's your week.
          </h1>
        </div>
        {currentUser?.role === 'rep' && (
          <button onClick={generate} disabled={busy} className="btn-primary disabled:opacity-60">
            {busy ? 'Generating…' : '✦ Generate leads'}
          </button>
        )}
      </div>

      <LeadsForWeek leads={leads} busy={busy} note={note} />
      <TodayPanel data={data} loading={loading} error={error} />
    </div>
  );
}
