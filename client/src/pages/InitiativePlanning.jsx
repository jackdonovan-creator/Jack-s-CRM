import { useState, useEffect, useCallback } from 'react';
import { api } from '../api';
import { useUser } from '../context/UserContext';

const YEARS    = [2025, 2026, 2027];
const Q_LABELS = { 1: 'Q1 (Jan–Mar)', 2: 'Q2 (Apr–Jun)', 3: 'Q3 (Jul–Sep)', 4: 'Q4 (Oct–Dec)' };
const Q_LAST_DAY = { 1: '03-31', 2: '06-30', 3: '09-30', 4: '12-31' };

const fmt = n => Number(n || 0).toLocaleString();

/** The quarter being planned: the next one, since planning happens before it starts. */
function nextQuarter() {
  const d = new Date();
  const q = Math.ceil((d.getMonth() + 1) / 3);
  return q === 4 ? { year: d.getFullYear() + 1, quarter: 1 } : { year: d.getFullYear(), quarter: q + 1 };
}

function TierPill({ tier }) {
  return tier === 'KH'
    ? <span className="text-[10px] px-1.5 py-0.5 rounded-full font-semibold bg-amber-200 text-amber-900">KEY</span>
    : <span className="text-[10px] px-1.5 py-0.5 rounded-full font-semibold bg-blue-100 text-blue-700">T1</span>;
}

function Coverage({ rows }) {
  return (
    <section className="card p-4 space-y-3 self-start">
      <div>
        <div className="font-mono text-[11px] uppercase tracking-[0.08em] text-gray-500">Top clients · initiative coverage</div>
        <p className="text-xs text-gray-500 mt-1">Cases planned on initiatives against the case target from step 1.</p>
      </div>
      <div className="space-y-3">
        {rows.map(r => {
          const pct = r.target_cases ? Math.min(100, Math.round((r.planned_cases / r.target_cases) * 100)) : 0;
          const bar = pct >= 90 ? 'bg-brand-600' : pct >= 50 ? 'bg-amber-500' : 'bg-red-400';
          return (
            <div key={r.manufacturer_id} className="text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 min-w-0"><TierPill tier={r.tier} /><span className="truncate">{r.name}</span></span>
                <span className={`text-xs shrink-0 ${r.initiatives ? 'text-gray-500' : 'text-red-600'}`}>
                  {r.initiatives} initiative{r.initiatives === 1 ? '' : 's'}
                </span>
              </div>
              <div className="h-1.5 bg-gray-100 rounded mt-1.5 overflow-hidden">
                {pct > 0 && <div className={`h-1.5 ${bar} rounded`} style={{ width: `${pct}%` }} />}
              </div>
              <div className={`text-xs mt-0.5 ${r.target_cases && !r.planned_cases ? 'text-red-600' : 'text-gray-500'}`}>
                {r.target_cases
                  ? `${fmt(r.planned_cases)} of ${fmt(r.target_cases)} cases${!r.planned_cases ? ' · needs initiatives' : ''}`
                  : `${fmt(r.planned_cases)} cases · no case target set in step 1`}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function SuggestionCard({ s, divisions, year, quarter, onCreated, onSkipped, createdBy }) {
  const [picked, setPicked] = useState(() => new Set(s.clients.map(c => c.manufacturer_id)));
  const [divisionId, setDivisionId] = useState(s.division_id ? String(s.division_id) : '');
  const [due, setDue] = useState(`${year}-${Q_LAST_DAY[quarter]}`);
  const [busy, setBusy] = useState(false);
  const chosen = s.clients.filter(c => picked.has(c.manufacturer_id));
  const cases = chosen.reduce((n, c) => n + c.est_cases, 0);

  const toggle = id => setPicked(prev => {
    const next = new Set(prev);
    next.has(id) ? next.delete(id) : next.add(id);
    return next;
  });

  async function create() {
    setBusy(true);
    try {
      await api.createPlannedInitiative({
        year, quarter, operator_name: s.operator_name, distributor_name: s.distributor_name || null,
        division_id: divisionId || null, due_date: due || null, created_by: createdBy,
        clients: chosen.map(c => ({ manufacturer_id: c.manufacturer_id, products: c.products.map(p => ({ product_id: p.product_id, est_cases: p.est_cases })) })),
      });
      onCreated();
    } finally { setBusy(false); }
  }

  async function skip() {
    setBusy(true);
    try { await api.skipPlanningOperator({ account_id: s.account_id, year, quarter }); onSkipped(); }
    finally { setBusy(false); }
  }

  return (
    <div className="card overflow-hidden">
      <div className="px-4 py-3 bg-brand-50 border-b border-brand-100 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <span className="font-display font-semibold text-gray-900">{s.operator_name}</span>
          <span className="text-xs text-gray-500"> · {[s.city, s.distributor_name && `via ${s.distributor_name}`].filter(Boolean).join(' · ')}</span>
          {s.already_planned.length > 0 && (
            <div className="text-xs text-gray-500 mt-0.5">Already planned here: {s.already_planned.join(', ')}</div>
          )}
        </div>
        <span className="text-xs bg-brand-100 text-brand-800 px-2 py-0.5 rounded-full shrink-0">{s.clients.length} top clients fit</span>
      </div>
      <table className="w-full text-sm">
        <thead className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-gray-400">
          <tr><th className="text-left px-4 py-2 font-medium">Client</th><th className="text-left font-medium">Products</th><th className="text-left font-medium">Why</th><th className="text-right px-4 font-medium">Est. cases/yr</th></tr>
        </thead>
        <tbody>
          {s.clients.map(c => (
            <tr key={c.manufacturer_id} className={`border-t border-gray-100 ${picked.has(c.manufacturer_id) ? '' : 'opacity-40'}`}>
              <td className="px-4 py-2 align-top">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={picked.has(c.manufacturer_id)} onChange={() => toggle(c.manufacturer_id)} className="accent-brand-600" />
                  <span className="font-medium text-gray-900">{c.name}</span>
                </label>
              </td>
              <td className="py-2 pr-3 align-top text-gray-700">{c.products.map(p => p.name).join(', ')}</td>
              <td className="py-2 pr-3 align-top text-xs text-gray-500">{c.products.map(p => `"${p.dish}"`).filter((d, i, a) => a.indexOf(d) === i).join(', ')} on the menu, never shown</td>
              <td className="px-4 py-2 align-top text-right tabular-nums">{fmt(c.est_cases)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="px-4 py-3 border-t border-gray-100 bg-gray-50 flex items-center gap-3 flex-wrap text-sm">
        <span className="text-gray-500">Area</span>
        <select value={divisionId} onChange={e => setDivisionId(e.target.value)} className="border border-gray-200 rounded-lg px-2 py-1 bg-white text-sm">
          {divisions.map(d => <option key={d.id} value={String(d.id)}>{d.name}</option>)}
        </select>
        <span className="text-gray-500">Due</span>
        <input type="date" value={due} onChange={e => setDue(e.target.value)} className="border border-gray-200 rounded-lg px-2 py-1 bg-white text-sm" />
        <span className="text-xs text-gray-400">Rep assigned by the division manager</span>
        <span className="ml-auto font-semibold tabular-nums">{fmt(cases)} cases</span>
        <button onClick={create} disabled={busy || chosen.length === 0} className="btn-primary py-1.5">Create initiative</button>
        <button onClick={skip} disabled={busy} className="text-gray-500 hover:text-gray-800 text-sm">Skip</button>
      </div>
    </div>
  );
}

function PlannedList({ rows }) {
  if (!rows.length) return null;
  return (
    <section className="card overflow-hidden">
      <div className="section-header"><span className="section-title">Planned this quarter</span><span className="text-xs text-gray-500">{rows.length} initiative{rows.length === 1 ? '' : 's'}</span></div>
      <table className="w-full text-sm">
        <thead className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-gray-400">
          <tr><th className="text-left px-4 py-2 font-medium">Operator</th><th className="text-left font-medium">Clients</th><th className="text-left font-medium">Area</th><th className="text-left font-medium">Rep</th><th className="text-right px-4 font-medium">Cases</th></tr>
        </thead>
        <tbody>
          {rows.map(t => {
            const cases = t.clients.reduce((n, c) => n + c.opp_products.reduce((m, p) => m + (p.quantity || 0), 0), 0);
            return (
              <tr key={t.id} className="border-t border-gray-100">
                <td className="px-4 py-2 font-medium text-gray-900">{t.operator_name}</td>
                <td className="py-2 text-gray-700">{t.clients.map(c => c.client_name).join(', ')}</td>
                <td className="py-2 text-gray-500">{t.division_name || '—'}</td>
                <td className="py-2">{t.rep_name || <span className="text-amber-700 bg-amber-50 border border-amber-200 text-xs px-1.5 py-0.5 rounded">Unassigned</span>}</td>
                <td className="px-4 py-2 text-right tabular-nums">{fmt(cases)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

/** Step 2 of quarter planning: the client manager builds shared initiatives for top clients. */
export default function InitiativePlanning() {
  const { currentUser } = useUser();
  const start = nextQuarter();
  const [year, setYear] = useState(String(start.year));
  const [quarter, setQuarter] = useState(String(start.quarter));
  const [data, setData] = useState(null);
  const [divisions, setDivisions] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [d, divs] = await Promise.all([api.getInitiativePlanning({ year, quarter }), api.getDivisions()]);
      setData(d);
      setDivisions(divs || []);
    } finally { setLoading(false); }
  }, [year, quarter]);

  useEffect(() => { load(); }, [load]);

  const refresh = () => api.getInitiativePlanning({ year, quarter }).then(setData);

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h2 className="text-lg font-semibold text-gray-900 mb-0.5">Initiatives</h2>
          <p className="text-gray-500 text-sm max-w-3xl">
            Give top clients initiatives at operators where they share an opening, so one call carries several clients.
            New initiatives go to the Rep targets tab, where the division manager picks the rep.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select value={year} onChange={e => setYear(e.target.value)} className="text-sm border border-gray-300 rounded-lg px-3 py-1.5 bg-white text-gray-700">
            {YEARS.map(y => <option key={y} value={String(y)}>{y}</option>)}
          </select>
          <select value={quarter} onChange={e => setQuarter(e.target.value)} className="text-sm border border-gray-300 rounded-lg px-3 py-1.5 bg-white text-gray-700">
            {[1, 2, 3, 4].map(q => <option key={q} value={String(q)}>{Q_LABELS[q]}</option>)}
          </select>
        </div>
      </div>

      {loading || !data ? (
        <div className="text-gray-400 text-sm py-8 text-center">Loading…</div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-4"><Coverage rows={data.coverage} /></div>
          <div className="lg:col-span-8 space-y-4">
            <PlannedList rows={data.planned} />
            <div>
              <div className="font-semibold text-gray-900">Suggested shared initiatives</div>
              <div className="text-xs text-gray-500">Operators where two or more top clients have a product that fits the menu and has never been shown there.</div>
            </div>
            {data.suggestions.length === 0 && (
              <div className="card p-6 text-sm text-gray-500 text-center">No more operators with openings for two or more top clients. Menus on operator pages feed these suggestions.</div>
            )}
            {data.suggestions.map(s => (
              <SuggestionCard key={`${year}-${quarter}-${s.account_id}`} s={s} divisions={divisions}
                year={parseInt(year, 10)} quarter={parseInt(quarter, 10)} createdBy={currentUser?.id}
                onCreated={refresh} onSkipped={refresh} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
