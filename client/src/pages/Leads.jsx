import { useEffect, useState, useCallback, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api';
import { useUser } from '../context/UserContext';

const SOURCE_STYLES = {
  key50:        { label: 'Key 50',       cls: 'bg-amber-50 text-amber-800 border-amber-300' },
  sales:        { label: 'Real sales',   cls: 'bg-green-50 text-green-700 border-green-200' },
  menu:         { label: 'Menu',         cls: 'bg-orange-50 text-orange-700 border-orange-200' },
  interactions: { label: 'Past visits',  cls: 'bg-blue-50 text-blue-700 border-blue-200' },
  trade_show:   { label: 'Trade show',   cls: 'bg-purple-50 text-purple-700 border-purple-200' },
  initiative:   { label: 'Initiative',   cls: 'bg-amber-50 text-amber-800 border-amber-200' },
};

const TIER_CLS = { KH: 'bg-amber-100 text-amber-800', '1': 'bg-blue-100 text-blue-700', '2': 'bg-gray-100 text-gray-600' };

function GenerateButton({ onClick, busy, size = 'lg' }) {
  return (
    <button
      onClick={onClick}
      disabled={busy}
      className={`inline-flex items-center gap-2 rounded-xl bg-brand-600 text-white font-semibold shadow-sm hover:bg-brand-700 disabled:opacity-60 ${size === 'lg' ? 'px-5 py-2.5 text-sm' : 'px-3 py-1.5 text-xs'}`}
    >
      {busy ? (
        <>
          <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" fill="none">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
          </svg>
          Finding leads…
        </>
      ) : <>✦ Generate Leads</>}
    </button>
  );
}

function GapStrip({ gaps, daysLeft, quarter }) {
  if (!gaps?.length) {
    return (
      <div className="card p-4 text-sm text-gray-500">
        No targets are set for you in Q{quarter}. Leads will be ranked on account evidence only.
      </div>
    );
  }
  return (
    <div className="card p-4">
      <div className="flex items-baseline justify-between mb-3">
        <h2 className="text-sm font-semibold text-gray-800">Your Q{quarter} gaps</h2>
        <span className="text-xs text-gray-500">{daysLeft} days left in the quarter</span>
      </div>
      <div className="flex gap-2 overflow-x-auto pb-1">
        {gaps.slice(0, 10).map(g => {
          const callPct = g.call_target ? Math.min(100, Math.round((g.calls_logged / g.call_target) * 100)) : null;
          return (
            <div key={g.manufacturer_id} className="shrink-0 w-44 rounded-lg border border-gray-200 p-2.5">
              <div className="flex items-center gap-1.5">
                <span className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${TIER_CLS[g.tier] || TIER_CLS['2']}`}>{g.tier === 'KH' ? 'KEY' : `T${g.tier}`}</span>
                <span className="text-xs font-semibold text-gray-800 truncate" title={g.name}>{g.name}</span>
              </div>
              {g.call_target > 0 && (
                <>
                  <div className="mt-2 text-[11px] text-gray-600">Calls {g.calls_logged} / {g.call_target}</div>
                  <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden mt-0.5">
                    <div className={`h-full ${callPct >= 100 ? 'bg-green-500' : callPct >= 50 ? 'bg-yellow-400' : 'bg-red-400'}`} style={{ width: `${callPct}%` }} />
                  </div>
                </>
              )}
              {g.case_target > 0 && (
                <div className="mt-1.5 text-[11px] text-gray-600">Cases {Math.round(g.cases_won).toLocaleString()} / {g.case_target.toLocaleString()} <span className="text-gray-400">(division)</span></div>
              )}
              {g.open_initiatives.length > 0 && (
                <div className="mt-1 text-[11px] text-amber-700">{g.open_initiatives.length} open initiative{g.open_initiatives.length === 1 ? '' : 's'}</div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function LeadCard({ lead, onAccepted, onDismissed }) {
  const [lines, setLines] = useState(() => lead.lines.map(l => ({ ...l, keep: true, cases: l.est_annual_cases ?? '' })));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const reviewed = lead.status !== 'new';
  const kept = lines.filter(l => l.keep);

  const accept = async () => {
    setBusy(true); setError(null);
    try {
      const r = await api.acceptLead(lead.id, {
        lines: kept.map(l => ({ manufacturer_id: l.manufacturer_id, est_annual_cases: l.cases === '' ? null : Number(l.cases) })),
      });
      onAccepted(lead.id, r);
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  const dismiss = async () => {
    setBusy(true); setError(null);
    try { await api.dismissLead(lead.id); onDismissed(lead.id); }
    catch (e) { setError(e.message); } finally { setBusy(false); }
  };

  return (
    <div className={`card p-4 ${lead.status === 'dismissed' ? 'opacity-50' : ''}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <Link to={`/accounts/${lead.account_id}`} className="text-xs font-semibold text-brand-600 hover:underline">{lead.account_name}</Link>
          <h3 className="font-semibold text-gray-900 leading-snug">{lead.title}</h3>
        </div>
        <div className="flex flex-col items-end gap-1 shrink-0">
          <span className="text-[11px] font-semibold text-gray-500">{lines.length} manufacturers</span>
          {lead.status === 'accepted' && (
            <Link to={`/opportunities/${lead.opportunity_id}`} className="text-[11px] font-semibold text-green-700 bg-green-50 border border-green-200 rounded-full px-2 py-0.5">✓ In pipeline</Link>
          )}
          {lead.status === 'dismissed' && <span className="text-[11px] text-gray-500">Dismissed</span>}
        </div>
      </div>

      {lead.pitch && <p className="text-sm text-gray-700 mt-2">{lead.pitch}</p>}

      <div className="mt-3 border border-gray-100 rounded-lg divide-y divide-gray-100">
        {lines.map((l, i) => (
          <div key={l.manufacturer_id} className={`px-3 py-2 flex items-start gap-3 ${l.keep ? '' : 'bg-gray-50 opacity-60'}`}>
            {!reviewed && (
              <input type="checkbox" className="mt-1" checked={l.keep} aria-label={`Include ${l.manufacturer}`}
                onChange={e => setLines(ls => ls.map((x, j) => j === i ? { ...x, keep: e.target.checked } : x))} />
            )}
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${TIER_CLS[l.tier] || TIER_CLS['2']}`}>{l.tier === 'KH' ? 'KEY' : `T${l.tier}`}</span>
                <span className="text-sm font-semibold text-gray-800">{l.manufacturer}</span>
                {l.gap && <span className="text-[11px] text-red-600">· {l.gap}</span>}
              </div>
              <div className="text-xs text-gray-600 mt-0.5">{l.products.map(p => p.name).join(', ')}</div>
              {l.why && <div className="text-xs text-gray-500 italic mt-0.5">{l.why}</div>}
            </div>
            <div className="shrink-0 text-right">
              {reviewed ? (
                <span className="text-xs text-gray-600">{l.est_annual_cases ? `${l.est_annual_cases} cs/yr` : '—'}</span>
              ) : (
                <label className="text-[11px] text-gray-500 flex items-center gap-1">
                  <input type="number" min="0" className="w-16 border border-gray-300 rounded px-1.5 py-0.5 text-xs text-right"
                    value={l.cases} placeholder="?" disabled={!l.keep}
                    onChange={e => setLines(ls => ls.map((x, j) => j === i ? { ...x, cases: e.target.value } : x))} />
                  cs/yr
                </label>
              )}
            </div>
          </div>
        ))}
      </div>

      {lead.evidence?.length > 0 && (
        <ul className="mt-3 space-y-1">
          {lead.evidence.map((e, i) => (
            <li key={i} className="flex items-start gap-2 text-xs text-gray-600">
              <span className={`shrink-0 border rounded px-1.5 py-px text-[10px] font-semibold ${SOURCE_STYLES[e.kind]?.cls || 'bg-gray-50 text-gray-600 border-gray-200'}`}>
                {SOURCE_STYLES[e.kind]?.label || e.kind}
              </span>
              <span>{e.text}</span>
            </li>
          ))}
        </ul>
      )}

      {!reviewed && (
        <div className="mt-4 flex items-center gap-2 flex-wrap">
          <button onClick={accept} disabled={busy || kept.length === 0}
            className="px-3 py-1.5 rounded-lg bg-green-600 text-white text-sm font-semibold hover:bg-green-700 disabled:opacity-50">
            Add to pipeline{kept.length < lines.length ? ` (${kept.length} of ${lines.length})` : ''}
          </button>
          <button onClick={dismiss} disabled={busy} className="px-3 py-1.5 rounded-lg border border-gray-300 text-sm text-gray-600 hover:bg-gray-50">
            Not now
          </button>
          {error && <span className="text-xs text-red-600">{error}</span>}
        </div>
      )}
    </div>
  );
}

export default function Leads() {
  const { currentUser } = useUser();
  const [params, setParams] = useSearchParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [run, setRun] = useState(null);   // last generate result: notes, warning, generatedBy
  const [error, setError] = useState(null);
  const autoRan = useRef(false);

  const load = useCallback(async () => {
    if (!currentUser || currentUser.role !== 'rep') return;
    try {
      setData(await api.getLeads({ user_id: currentUser.id }));
    } catch (e) { setError(e.message); } finally { setLoading(false); }
  }, [currentUser?.id]);

  const generate = useCallback(async () => {
    if (!currentUser || currentUser.role !== 'rep') return;
    setBusy(true); setError(null);
    try {
      setRun(await api.generateLeads({ user_id: currentUser.id }));
      await load();
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }, [currentUser?.id, load]);

  useEffect(() => { setLoading(true); load(); }, [load]);

  // The dashboard button links here with ?generate=1 so one tap runs it.
  useEffect(() => {
    if (params.get('generate') && currentUser && !autoRan.current) {
      autoRan.current = true;
      setParams({}, { replace: true });
      generate();
    }
  }, [params, currentUser, generate, setParams]);

  if (currentUser && currentUser.role !== 'rep') {
    return (
      <div className="p-6">
        <div className="card p-8 text-center text-sm text-gray-500">Generate Leads is for sales reps. Switch to a sales rep to use it.</div>
      </div>
    );
  }

  const update = (id, patch) => setData(d => ({ ...d, leads: d.leads.map(l => l.id === id ? { ...l, ...patch } : l) }));
  const leads = data?.leads || [];
  const open = leads.filter(l => l.status === 'new');
  const done = leads.filter(l => l.status !== 'new');
  const generatedBy = run?.generatedBy || open[0]?.generated_by;

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-5xl">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-gray-900">Leads</h1>
          <p className="text-sm text-gray-500 max-w-xl">
            Multi-manufacturer opportunities picked from your real sales, operator menus, past visits and unfollowed trade show contacts, aimed at your quarterly gaps. Nothing goes into your pipeline until you add it.
          </p>
        </div>
        <GenerateButton onClick={generate} busy={busy} />
      </div>

      {error && <div className="card p-3 text-sm text-red-600">{error}</div>}

      {loading ? (
        <div className="text-sm text-gray-400 py-8 text-center">Loading…</div>
      ) : data && (
        <>
          <GapStrip gaps={data.gaps} daysLeft={data.days_left} quarter={data.quarter} />

          {generatedBy === 'rules' && (
            <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              {run?.warning || 'Built by simple matching rules, not Claude: add ANTHROPIC_API_KEY to the server environment to have Claude pick and write these leads.'}
            </div>
          )}

          {run?.notes?.length > 0 && (
            <details className="card p-3 text-xs text-gray-600" open={run.count === 0}>
              <summary className="cursor-pointer font-semibold text-gray-700">What the lead finder couldn't see ({run.notes.length})</summary>
              <ul className="mt-2 list-disc pl-5 space-y-1">{run.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>
            </details>
          )}

          {open.length === 0 && !busy && (
            <div className="card p-8 text-center text-sm text-gray-500">
              {run ? 'No new leads this time. Every operator either already buys your gap manufacturers or was reviewed this quarter.' : 'Hit Generate Leads to find multi-manufacturer opportunities for this quarter.'}
            </div>
          )}

          <div className="grid gap-4 lg:grid-cols-2">
            {open.map(l => (
              <LeadCard key={l.id} lead={l}
                onAccepted={(id, r) => update(id, { status: 'accepted', opportunity_id: r.opportunity_id })}
                onDismissed={id => update(id, { status: 'dismissed' })} />
            ))}
          </div>

          {done.length > 0 && (
            <div>
              <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wider mb-2">Reviewed this quarter</h2>
              <div className="grid gap-4 lg:grid-cols-2">
                {done.map(l => <LeadCard key={l.id} lead={l} onAccepted={() => {}} onDismissed={() => {}} />)}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
