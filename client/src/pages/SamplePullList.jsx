import { useState, useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../api';
import { useUser } from '../context/UserContext';
import { Stat, when } from '../components/samples/shared';

const SPOTS = [
  { key: 'freezer', label: 'Freezer', icon: '❄️' },
  { key: 'fridge', label: 'Fridge', icon: '🧊' },
  { key: 'warehouse', label: 'Warehouse', icon: '📦' },
  { key: 'missing', label: 'Not in the sample room', icon: '⚠️' },
];
const PULL_ROLES = ['office_manager', 'warehouse_manager', 'manager', 'ceo'];

const shortDay = (iso) => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
const addDays = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

function Check({ checked, onChange, disabled, label }) {
  return (
    <button type="button" onClick={onChange} disabled={disabled} aria-label={label} aria-pressed={checked}
      className={`w-5 h-5 shrink-0 rounded border flex items-center justify-center text-xs font-bold transition-colors print:border-gray-500 ${checked ? 'bg-brand-600 border-brand-600 text-white' : 'bg-white border-gray-300 hover:border-brand-600'} disabled:opacity-50`}>
      {checked ? '✓' : ''}
    </button>
  );
}

export default function SamplePullList() {
  const { currentUser } = useUser();
  const [params, setParams] = useSearchParams();
  const [data, setData] = useState(null);
  const [tab, setTab] = useState('pull');
  const [rep, setRep] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const week = params.get('week') || '';
  const canEdit = PULL_ROLES.includes(currentUser?.role);

  useEffect(() => {
    setData(null);
    api.getPullList(week).then(setData).catch(e => setError(e.message));
  }, [week]);

  const mark = async (lineIds, pulled) => {
    if (!canEdit || !lineIds.length) return;
    setError('');
    try { setData(await api.markPulled({ user_id: currentUser.id, week: data.week_of, line_ids: lineIds, pulled })); }
    catch (e) { setError(e.message); }
  };

  const send = async () => {
    setBusy(true); setError(''); setMsg('');
    try {
      const r = await api.sendPullList({ user_id: currentUser.id, week: data.week_of });
      setData(r.list);
      if (r.sent_to.length) setMsg(`Sent to ${r.sent_to.join(', ')}${r.simulated ? ' (email isn\'t set up on the server yet, so it was only logged)' : ''}.`);
      else setMsg(`Marked as sent. ${r.missing_email.join(', ') || 'The office manager'} has no email address yet, so it's only on this page.`);
    } catch (e) { setError(e.message); }
    setBusy(false);
  };

  const bags = useMemo(() => (data?.bags || []).filter(b => !rep || String(b.rep_id) === rep), [data, rep]);
  const reps = useMemo(() => {
    const m = new Map();
    for (const b of data?.bags || []) m.set(b.rep_id, b.rep_name);
    return [...m.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [data]);

  if (error && !data) return <div className="p-8 text-center text-red-700">{error}</div>;
  if (!data) return <div className="p-8 text-center text-gray-500">Loading…</div>;
  const t = data.totals;
  const inHouse = t.items - t.missing;
  const pct = inHouse ? Math.round(100 * t.pulled / inHouse) : 0;
  const hour = data.schedule.hour;
  const sendTime = `${hour % 12 || 12} ${hour < 12 ? 'AM' : 'PM'}`;

  return (
    <div className="p-4 md:p-6 space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-gray-900">Weekly sample pull list</h1>
          <p className="text-sm text-gray-500">
            Samples for every call from {shortDay(data.window.from)} through {shortDay(data.window.to)}. Pull them Monday afternoon and bag them by rep and day.
          </p>
        </div>
        <div className="flex items-center gap-2 print:hidden">
          <button className="btn-secondary" onClick={() => setParams({ week: addDays(data.week_of, -7) })}>← Last week</button>
          <button className="btn-secondary" onClick={() => setParams({ week: addDays(data.week_of, 7) })}>Next week →</button>
          <button className="btn-secondary" onClick={() => window.print()}>Print</button>
        </div>
      </div>

      <div className="card px-4 py-3 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="text-sm text-gray-700">
          {data.run
            ? <>Sent {when(data.run.sent_at)} {data.run.sent_by && data.run.sent_by !== 'Automatic' ? `by ${data.run.sent_by}` : 'automatically'}{data.run.sent_to ? ` to ${data.run.sent_to}` : ' (shown here; no email address on file)'}.</>
            : <>Goes to {data.recipients.map(r => r.name || r.email).join(', ') || 'the office manager'} on Monday at {sendTime} {data.schedule.timeZone === 'America/Chicago' ? 'Central' : data.schedule.timeZone}.</>}
          {data.recipients.some(r => !r.email) && <span className="text-amber-700"> Add {data.recipients.filter(r => !r.email).map(r => r.name).join(', ')}'s email address to get it by email too.</span>}
        </div>
        {canEdit && <button className="btn-primary" onClick={send} disabled={busy}>{busy ? 'Sending…' : data.run ? 'Send again' : 'Send now'}</button>}
      </div>
      {msg && <div className="text-sm text-green-800 bg-green-50 border border-green-200 rounded px-3 py-2">{msg}</div>}
      {error && <div className="text-sm text-red-700">{error}</div>}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Stat label="Samples to pull" value={t.items} sub={`${t.reps} rep${t.reps === 1 ? '' : 's'}`} />
        <Stat label="Pulled" value={`${t.pulled} of ${inHouse}`} sub={`${pct}% of what's in house`} tone={inHouse && t.pulled === inHouse ? 'green' : undefined} />
        <Stat label="Bags" value={t.bags} sub="one per rep per day" />
        <Stat label="Not in sample room" value={t.missing} sub={t.short ? `${t.short} more running short` : 'everything else is in house'} tone={t.missing ? 'red' : 'green'} />
      </div>

      <div className="flex flex-wrap items-center gap-2 print:hidden">
        {[['pull', '1. Pull by spot'], ['bag', '2. Bag by rep and day']].map(([k, label]) => (
          <button key={k} onClick={() => setTab(k)}
            className={`px-3 py-1.5 rounded-full text-sm font-semibold border ${tab === k ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-gray-700 border-gray-200 hover:border-brand-600'}`}>
            {label}
          </button>
        ))}
        {tab === 'bag' && (
          <select className="input w-auto ml-auto" value={rep} onChange={e => setRep(e.target.value)}>
            <option value="">All reps</option>
            {reps.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        )}
      </div>

      {!t.items && (
        <div className="card p-8 text-center text-gray-500">No samples needed: none of the planned calls in this window have products on them yet.</div>
      )}

      {t.items > 0 && tab === 'pull' && (
        <div className="grid lg:grid-cols-2 gap-4">
          {SPOTS.map(spot => {
            const rows = data.pick.filter(p => p.location === spot.key);
            if (!rows.length) return null;
            const units = rows.reduce((s, p) => s + p.needed, 0);
            return (
              <div key={spot.key} className={`card overflow-hidden ${spot.key === 'missing' ? 'lg:col-span-2' : ''}`}>
                <div className={`px-4 py-2.5 border-b border-gray-100 flex items-center justify-between ${spot.key === 'missing' ? 'bg-red-50' : 'bg-gray-50'}`}>
                  <h3 className="font-semibold text-gray-800 text-sm">{spot.icon} {spot.label}</h3>
                  <span className="text-xs text-gray-500">{units} sample{units === 1 ? '' : 's'} · {rows.length} product{rows.length === 1 ? '' : 's'}</span>
                </div>
                {spot.key === 'missing' && (
                  <p className="px-4 pt-2 text-xs text-gray-600">These products are on calls this week but aren't in the sample room registry. Order them from the manufacturer or let the reps know.</p>
                )}
                <ul className={spot.key === 'missing' ? 'grid md:grid-cols-2 gap-x-6 px-4 py-2' : 'divide-y divide-gray-50'}>
                  {rows.map(p => {
                    const done = p.pulled === p.needed;
                    return (
                      <li key={p.key} className={`flex items-start gap-3 py-2 ${spot.key === 'missing' ? '' : 'px-4'}`}>
                        {spot.key !== 'missing' && <Check checked={done} disabled={!canEdit} label={`Pulled ${p.product}`} onChange={() => mark(p.line_ids, !done)} />}
                        <div className="flex-1 min-w-0">
                          <div className={`text-sm font-medium ${done ? 'text-gray-400 line-through' : 'text-gray-900'}`}>
                            <span className="font-mono font-bold mr-1.5">{p.needed}×</span>{p.product}
                          </div>
                          <div className="text-xs text-gray-500 truncate">{p.manufacturer} · {p.reps.join(', ')}</div>
                        </div>
                        {spot.key !== 'missing' && p.short > 0 && (
                          <span className="badge bg-amber-100 text-amber-800 shrink-0">{p.on_hand ? `only ${p.on_hand} on hand` : 'none on hand'}</span>
                        )}
                        {spot.key !== 'missing' && p.pulled > 0 && !done && <span className="text-xs text-gray-500 shrink-0">{p.pulled} pulled</span>}
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </div>
      )}

      {t.items > 0 && tab === 'bag' && (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
          {bags.map(b => {
            const inRoom = b.calls.flatMap(c => c.lines.filter(l => l.in_room));
            const done = inRoom.length > 0 && inRoom.every(l => l.pulled);
            const ids = inRoom.filter(l => !l.pulled).map(l => l.line_id);
            return (
              <div key={b.key} className={`card overflow-hidden break-inside-avoid ${done ? 'ring-2 ring-green-600/40' : ''}`}>
                <div className="px-4 py-2.5 border-b border-gray-100 bg-gray-50 flex items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-gray-900">{b.rep_name}</div>
                    <div className="text-xs font-mono uppercase tracking-wide text-gray-500">{b.day} · {b.items} sample{b.items === 1 ? '' : 's'}</div>
                  </div>
                  {done
                    ? <span className="badge bg-green-100 text-green-700">Bag ready</span>
                    : canEdit && ids.length > 0 && <button className="text-xs font-semibold text-brand-700 hover:underline print:hidden" onClick={() => mark(ids, true)}>Mark bag ready</button>}
                </div>
                <div className="divide-y divide-gray-50">
                  {b.calls.map(c => (
                    <div key={c.call_id} className="px-4 py-2">
                      <div className="text-sm font-semibold text-gray-800">{c.name}</div>
                      <ul className="mt-1 space-y-1">
                        {c.lines.map(l => (
                          <li key={l.line_id} className="flex items-start gap-2">
                            <Check checked={l.pulled} disabled={!canEdit || !l.in_room} label={`Pulled ${l.product}`} onChange={() => mark([l.line_id], !l.pulled)} />
                            <div className="min-w-0">
                              <div className={`text-sm ${l.pulled ? 'text-gray-400 line-through' : 'text-gray-800'}`}>{l.product}</div>
                              <div className="text-xs text-gray-500">
                                {l.manufacturer}
                                {!l.in_room && <span className="text-red-700 font-semibold"> · not in sample room</span>}
                                {l.added_after_send && <span className="text-amber-700 font-semibold"> · added after the list went out</span>}
                              </div>
                            </div>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
