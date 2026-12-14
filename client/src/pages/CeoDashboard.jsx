import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useUser } from '../context/UserContext';
import TeamEmailModal from '../components/TeamEmailModal';
import { DIVISION_DUMMY_DATA } from '../data/divisionDummyData';
import { money, STAGE_STYLE } from './BusinessDevelopment';

const YEARS = [2025, 2026, 2027];
const QUARTERS = [
  { value: '',  label: 'All Year' },
  { value: '1', label: 'Q1 (Jan–Mar)' },
  { value: '2', label: 'Q2 (Apr–Jun)' },
  { value: '3', label: 'Q3 (Jul–Sep)' },
  { value: '4', label: 'Q4 (Oct–Dec)' },
];

const STAGE_CONFIG = {
  planning:   { label: 'Planning',    color: 'bg-gray-100 text-gray-700',   bar: 'bg-gray-400' },
  in_process: { label: 'In Process',  color: 'bg-blue-50 text-blue-700',    bar: 'bg-blue-500' },
  won:        { label: 'Won',         color: 'bg-green-50 text-green-700',  bar: 'bg-green-500' },
  lost:       { label: 'Lost',        color: 'bg-red-50 text-red-600',      bar: 'bg-red-400' },
};

function pct(actual, goal) {
  if (!goal) return null;
  return Math.min(100, Math.round((actual / goal) * 100));
}

function ProgressBar({ actual, goal, height = 'h-2' }) {
  const p = pct(actual, goal);
  if (p === null) return <div className={`w-full ${height} bg-gray-100 rounded-full`} />;
  const color = p >= 100 ? 'bg-green-500' : p >= 70 ? 'bg-yellow-400' : 'bg-red-400';
  return (
    <div className={`w-full ${height} bg-gray-100 rounded-full overflow-hidden`}>
      <div className={`h-full rounded-full transition-all ${color}`} style={{ width: `${p}%` }} />
    </div>
  );
}

function PctBadge({ actual, goal }) {
  const p = pct(actual, goal);
  if (p === null) return <span className="text-gray-300 text-xs">—</span>;
  const color = p >= 100 ? 'text-green-600 bg-green-50' : p >= 70 ? 'text-yellow-700 bg-yellow-50' : 'text-red-600 bg-red-50';
  return (
    <span className={`text-xs font-bold px-1.5 py-0.5 rounded-full ${color}`}>{p}%</span>
  );
}

function StatusBadge({ actual, goal, repCount }) {
  if (repCount === 0) return <span className="text-xs text-gray-400 italic">No reps assigned</span>;
  const p = pct(actual, goal);
  if (p === null) return <span className="text-xs text-gray-400">No targets</span>;
  if (p >= 100) return <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-green-100 text-green-700">On Target</span>;
  if (p >= 70)  return <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-yellow-100 text-yellow-700">Tracking</span>;
  return <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-red-100 text-red-600">Behind</span>;
}

function KpiCard({ label, value, sub, icon, accent, onClick }) {
  const accents = {
    amber:  'border-l-amber-400 bg-amber-50',
    blue:   'border-l-blue-400 bg-blue-50',
    green:  'border-l-green-400 bg-green-50',
    purple: 'border-l-purple-400 bg-purple-50',
    orange: 'border-l-orange-400 bg-orange-50',
    teal:   'border-l-teal-400 bg-teal-50',
  };
  return (
    <div
      onClick={onClick}
      className={`rounded-xl border-l-4 px-3 py-2.5 shadow-sm ${accents[accent] || accents.blue} ${onClick ? 'cursor-pointer hover:brightness-95 hover:shadow-md transition-all' : ''}`}
    >
      <div className="flex items-center justify-between mb-0.5">
        <span className="text-base">{icon}</span>
        <div className="flex items-center gap-1">
          {sub && <span className="text-xs text-gray-500">{sub}</span>}
          {onClick && <span className="text-gray-300 text-xs">↗</span>}
        </div>
      </div>
      <div className="text-xl font-bold text-gray-900">{value}</div>
      <div className="text-xs text-gray-600">{label}</div>
    </div>
  );
}

// Business development's pipeline of manufacturers to sign. Open prospects are
// today's snapshot; signed and lost follow the dashboard's year/quarter.
function NewClientPipelineCard({ s, periodLabel }) {
  const fmt = (n) => Number(n || 0).toLocaleString();
  const o = s.open;
  const total = s.by_stage.reduce((t, b) => t + b.annual_revenue, 0) || 1;
  return (
    <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
      <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h2 className="font-semibold text-gray-900">New Client Pipeline — Business Development</h2>
          <p className="text-xs text-gray-500 mt-0.5">Manufacturers we're working to sign · open pipeline as of today · signed and lost for {periodLabel}</p>
        </div>
        <Link to="/business-development" className="text-sm font-semibold text-brand-700 hover:underline">Open pipeline →</Link>
      </div>
      <div className="p-5 space-y-4">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <KpiCard icon="🧭" label="Open prospects" value={fmt(o.count)} accent="blue"
            sub={o.overdue_next_steps ? `${o.overdue_next_steps} overdue` : undefined} />
          <KpiCard icon="🏭" label="Pipeline annual revenue" value={money(o.annual_revenue)} accent="teal" />
          <KpiCard icon="💵" label="Weighted commission / yr" value={money(o.weighted_commission)} accent="green"
            sub={`${money(o.est_commission)} if all sign`} />
          <KpiCard icon="✍️" label="New clients signed" value={fmt(s.signed.count)} accent="orange"
            sub={`${money(s.signed.annual_revenue)} revenue${s.win_rate != null ? ` · ${s.win_rate}% win` : ''}`} />
        </div>
        <div>
          <div className="flex h-3 rounded-full overflow-hidden bg-gray-100">
            {s.by_stage.filter(b => b.annual_revenue).map(b => (
              <div key={b.stage} title={`${b.label}: ${money(b.annual_revenue)}`} style={{ width: `${100 * b.annual_revenue / total}%`, background: STAGE_STYLE[b.stage]?.bar }} />
            ))}
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 mt-2 text-xs text-gray-600">
            {s.by_stage.map(b => (
              <span key={b.stage} className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full" style={{ background: STAGE_STYLE[b.stage]?.bar }} />
                {b.label} <span className="text-gray-400">{b.count} · {money(b.annual_revenue)}</span>
              </span>
            ))}
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-xs text-gray-500 border-b border-gray-100">
                <th className="text-left py-2 font-medium">Largest open prospects</th>
                <th className="text-left py-2 font-medium">Stage</th>
                <th className="text-right py-2 font-medium">Annual revenue</th>
                <th className="text-right py-2 font-medium">Commission / yr</th>
                <th className="text-left py-2 pl-4 font-medium hidden md:table-cell">Next step</th>
              </tr>
            </thead>
            <tbody>
              {s.top_open.map(p => (
                <tr key={p.id} className="border-b border-gray-50">
                  <td className="py-2"><div className="font-medium text-gray-900">{p.company}</div><div className="text-xs text-gray-500">{p.category}</div></td>
                  <td className="py-2"><span className={`badge ${STAGE_STYLE[p.stage]?.cls || ''}`}>{s.by_stage.find(b => b.stage === p.stage)?.label}</span> <span className="text-xs text-gray-400">{p.probability}%</span></td>
                  <td className="py-2 text-right font-semibold">{money(p.annual_revenue)}</td>
                  <td className="py-2 text-right text-gray-700">{money(p.est_commission)}</td>
                  <td className={`py-2 pl-4 text-xs hidden md:table-cell ${p.next_step_overdue ? 'text-red-700 font-semibold' : 'text-gray-600'}`}>
                    {p.next_step_date ? `${p.next_step_overdue ? 'Overdue · ' : ''}${new Date(p.next_step_date + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} · ` : ''}{p.next_step}
                  </td>
                </tr>
              ))}
              {!s.top_open.length && <tr><td colSpan={5} className="py-4 text-center text-gray-400">No open prospects.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export default function CeoDashboard() {
  const { currentUser } = useUser();
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [quarter, setQuarter] = useState('');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [bizDev, setBizDev] = useState(null);   // new client pipeline summary

  // Team email modal
  const [showTeamEmail, setShowTeamEmail] = useState(false);

  // Division drill-down modal
  const [selectedDiv, setSelectedDiv]       = useState(null);
  const [divDashData, setDivDashData]       = useState(null);
  const [divDashLoading, setDivDashLoading] = useState(false);

  // KPI card detail modal
  const [drillCard, setDrillCard]     = useState(null);   // { type, label }
  const [drillData, setDrillData]     = useState(null);
  const [drillLoading, setDrillLoading] = useState(false);

  // Manufacturer detail modal
  const [selectedMfr, setSelectedMfr] = useState(null);   // row from manufacturerActivity
  const [mfrDetail, setMfrDetail] = useState(null);
  const [mfrDetailLoading, setMfrDetailLoading] = useState(false);

  useEffect(() => {
    setLoading(true);
    const params = { year };
    if (quarter) params.quarter = quarter;
    api.getCeoDashboard(params).then(setData).finally(() => setLoading(false));
    api.getProspectSummary(params).then(setBizDev).catch(() => setBizDev(null));
  }, [year, quarter]);

  const openMfr = useCallback((m) => {
    setSelectedMfr(m);
    setMfrDetail(null);
    setMfrDetailLoading(true);
    api.getManufacturerReport(m.id, { period: year })
      .then(setMfrDetail)
      .finally(() => setMfrDetailLoading(false));
  }, [year]);

  const closeMfr = useCallback(() => {
    setSelectedMfr(null);
    setMfrDetail(null);
  }, []);

  const openDiv = useCallback((div) => {
    setSelectedDiv(div);
    setDivDashData(null);
    if (div.rep_count > 0) {
      // Active division — fetch real manager dashboard data
      setDivDashLoading(true);
      const params = { year };
      if (quarter) params.quarter = quarter;
      api.getManagerDashboard(params).then(setDivDashData).finally(() => setDivDashLoading(false));
    } else {
      // Inactive division — use static dummy data
      const dummy = DIVISION_DUMMY_DATA[div.name];
      setDivDashData(dummy || null);
    }
  }, [year, quarter]);

  const closeDiv = useCallback(() => {
    setSelectedDiv(null);
    setDivDashData(null);
  }, []);

  const openDrill = useCallback((type, label) => {
    setDrillCard({ type, label });
    setDrillData(null);
    setDrillLoading(true);
    const params = { type, year };
    if (quarter) params.quarter = quarter;
    api.getCeoDashboardDetail(params).then(setDrillData).finally(() => setDrillLoading(false));
  }, [year, quarter]);

  const closeDrill = useCallback(() => {
    setDrillCard(null);
    setDrillData(null);
  }, []);

  const fmt    = (n) => Number(n || 0).toLocaleString();
  const fmtCur = (n) => {
    const v = Number(n || 0);
    if (v >= 1_000_000) return `$${(v / 1_000_000).toFixed(1)}M`;
    if (v >= 1_000)     return `$${(v / 1_000).toFixed(0)}K`;
    return `$${v.toLocaleString()}`;
  };

  const periodLabel = quarter
    ? `${year} ${QUARTERS.find(q => q.value === quarter)?.label}`
    : `${year} — Full Year`;

  return (
    <div className="p-6 space-y-6">
      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <div className="flex items-center gap-2 mb-0.5">
            <span className="text-2xl">🏢</span>
            <h1 className="text-2xl font-semibold tracking-tight text-gray-900">Executive Dashboard</h1>
          </div>
          <p className="text-gray-500 text-sm">
            Bill Henry — CEO · All Divisions · {loading ? '…' : periodLabel}
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => setShowTeamEmail(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium transition-colors shadow-sm"
          >
            ✉️ Team Email
          </button>
          <Link
            to="/reports"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-sm font-medium transition-colors shadow-sm"
          >
            📋 Client Reports
          </Link>
          <select
            value={year}
            onChange={e => setYear(e.target.value)}
            className="text-sm border border-gray-300 rounded-lg px-3 py-1.5 bg-white text-gray-700 focus:outline-none focus:ring-2 focus:ring-brand-500"
          >
            {YEARS.map(y => <option key={y} value={String(y)}>{y}</option>)}
          </select>
          <select
            value={quarter}
            onChange={e => setQuarter(e.target.value)}
            className="text-sm border border-gray-300 rounded-lg px-3 py-1.5 bg-white text-gray-700 focus:outline-none focus:ring-2 focus:ring-brand-500"
          >
            {QUARTERS.map(q => <option key={q.value} value={q.value}>{q.label}</option>)}
          </select>
        </div>
      </div>

      {loading && <div className="text-gray-400 text-sm py-8 text-center">Loading executive dashboard…</div>}
      {!loading && !data && <div className="p-8 text-red-500">Failed to load dashboard.</div>}

      {/* ── KPI Card Detail Modal ────────────────────────────────────────────── */}
      {drillCard && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 p-4 pt-8 overflow-y-auto"
          onClick={(e) => { if (e.target === e.currentTarget) closeDrill(); }}
        >
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl mb-8">
            {/* Header */}
            <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between bg-gray-50 rounded-t-2xl">
              <div>
                <h2 className="text-lg font-bold text-gray-900">{drillCard.label} — Detail</h2>
                <p className="text-xs text-gray-500 mt-0.5">{periodLabel}</p>
              </div>
              <button onClick={closeDrill} className="text-gray-400 hover:text-gray-700 text-2xl leading-none ml-4">×</button>
            </div>

            {drillLoading && (
              <div className="p-10 text-center text-gray-400 text-sm">Loading records…</div>
            )}

            {!drillLoading && drillData && (() => {
              const { type, rows } = drillData;

              // ── Actual Calls ──────────────────────────────────────────────
              if (type === 'actual_calls') return (
                <div className="overflow-x-auto">
                  <div className="px-4 py-2 text-xs text-gray-500 bg-gray-50 border-b">{rows.length} calls / visits / demos</div>
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-gray-50 border-b border-gray-200 text-xs uppercase tracking-wide text-gray-500">
                        <th className="text-left px-4 py-2.5">Date</th>
                        <th className="text-left px-3 py-2.5">Type</th>
                        <th className="text-left px-3 py-2.5">Account</th>
                        <th className="text-left px-3 py-2.5">Contact</th>
                        <th className="text-left px-3 py-2.5">Rep</th>
                        <th className="text-left px-4 py-2.5">Manufacturers</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((r, i) => (
                        <tr key={r.id} className={`border-b border-gray-50 ${i % 2 === 0 ? '' : 'bg-gray-50/40'}`}>
                          <td className="px-4 py-2 text-gray-500 whitespace-nowrap tabular-nums">
                            {new Date(r.activity_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                          </td>
                          <td className="px-3 py-2 capitalize">
                            <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${r.type === 'visit' ? 'bg-blue-50 text-blue-700' : r.type === 'demo' ? 'bg-purple-50 text-purple-700' : 'bg-green-50 text-green-700'}`}>
                              {r.type}
                            </span>
                          </td>
                          <td className="px-3 py-2 font-medium text-gray-800">{r.account_name || '—'}</td>
                          <td className="px-3 py-2 text-gray-600">{r.contact_name || '—'}</td>
                          <td className="px-3 py-2 text-gray-600">{r.rep_name || '—'}</td>
                          <td className="px-4 py-2 text-gray-500 text-xs">{r.manufacturers || '—'}</td>
                        </tr>
                      ))}
                      {rows.length === 0 && (
                        <tr><td colSpan={6} className="px-4 py-8 text-center text-gray-400">No activity records for this period.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              );

              // ── Cases Sold / Revenue ──────────────────────────────────────
              if (type === 'cases_sold') return (
                <div className="overflow-x-auto">
                  <div className="px-4 py-2 text-xs text-gray-500 bg-gray-50 border-b">{rows.length} SKU lines · {fmt(rows.reduce((s, r) => s + (r.annual_volume || 0), 0))} total cases</div>
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-gray-50 border-b border-gray-200 text-xs uppercase tracking-wide text-gray-500">
                        <th className="text-left px-4 py-2.5">Date</th>
                        <th className="text-left px-3 py-2.5">Account</th>
                        <th className="text-left px-3 py-2.5">Sales Rep</th>
                        <th className="text-left px-3 py-2.5">Client</th>
                        <th className="text-left px-3 py-2.5">SKU</th>
                        <th className="text-right px-4 py-2.5">Annual Volume</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((r, i) => (
                        <tr key={r.id} className={`border-b border-gray-50 ${i % 2 === 0 ? '' : 'bg-gray-50/40'}`}>
                          <td className="px-4 py-2 text-gray-500 whitespace-nowrap tabular-nums">
                            {r.expected_close_date ? new Date(r.expected_close_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '—'}
                          </td>
                          <td className="px-3 py-2 font-medium text-gray-800">{r.account_name || '—'}</td>
                          <td className="px-3 py-2 text-gray-600">{r.rep_name || '—'}</td>
                          <td className="px-3 py-2 text-gray-700">{r.client_name || '—'}</td>
                          <td className="px-3 py-2 text-gray-600 text-xs">{r.sku || '—'}</td>
                          <td className="px-4 py-2 text-right font-semibold text-green-700 tabular-nums">{fmt(r.annual_volume)}</td>
                        </tr>
                      ))}
                      {rows.length === 0 && (
                        <tr><td colSpan={6} className="px-4 py-8 text-center text-gray-400">No won SKUs for this period.</td></tr>
                      )}
                    </tbody>
                    {rows.length > 0 && (
                      <tfoot>
                        <tr className="bg-gray-50 border-t-2 border-gray-200 font-semibold">
                          <td colSpan={5} className="px-4 py-2.5 text-gray-700">Total</td>
                          <td className="px-4 py-2.5 text-right text-green-700 tabular-nums">{fmt(rows.reduce((s, r) => s + (r.annual_volume || 0), 0))}</td>
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>
              );

              // ── Pipeline ──────────────────────────────────────────────────
              if (type === 'pipeline') return (
                <div className="overflow-x-auto">
                  <div className="px-4 py-2 text-xs text-gray-500 bg-gray-50 border-b">{rows.length} active deals · {fmt(rows.reduce((s, r) => s + (r.annual_cases || 0), 0))} total pipeline cases</div>
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-gray-50 border-b border-gray-200 text-xs uppercase tracking-wide text-gray-500">
                        <th className="text-left px-4 py-2.5">Stage</th>
                        <th className="text-left px-3 py-2.5">Account</th>
                        <th className="text-left px-3 py-2.5">Contact</th>
                        <th className="text-right px-3 py-2.5">Cases</th>
                        <th className="text-left px-3 py-2.5">Close Date</th>
                        <th className="text-left px-4 py-2.5">Products</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((r, i) => (
                        <tr key={r.id} className={`border-b border-gray-50 ${i % 2 === 0 ? '' : 'bg-gray-50/40'}`}>
                          <td className="px-4 py-2">
                            <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${r.stage === 'in_process' ? 'bg-blue-50 text-blue-700' : 'bg-gray-100 text-gray-600'}`}>
                              {r.stage === 'in_process' ? 'In Process' : 'Planning'}
                            </span>
                          </td>
                          <td className="px-3 py-2 font-medium text-gray-800">{r.account_name || '—'}</td>
                          <td className="px-3 py-2 text-gray-600">{r.contact_name || '—'}</td>
                          <td className="px-3 py-2 text-right font-semibold text-teal-700 tabular-nums">{fmt(r.annual_cases)}</td>
                          <td className="px-3 py-2 text-gray-500 tabular-nums whitespace-nowrap">
                            {r.expected_close_date ? new Date(r.expected_close_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '—'}
                          </td>
                          <td className="px-4 py-2 text-xs text-gray-500">{r.products || '—'}</td>
                        </tr>
                      ))}
                      {rows.length === 0 && (
                        <tr><td colSpan={6} className="px-4 py-8 text-center text-gray-400">No pipeline deals for this period.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              );

              // ── Trade Shows ───────────────────────────────────────────────
              if (type === 'trade_shows') return (
                <div className="overflow-x-auto">
                  <div className="px-4 py-2 text-xs text-gray-500 bg-gray-50 border-b">{rows.length} trade shows</div>
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-gray-50 border-b border-gray-200 text-xs uppercase tracking-wide text-gray-500">
                        <th className="text-left px-4 py-2.5">Date</th>
                        <th className="text-left px-3 py-2.5">Show Name</th>
                        <th className="text-left px-3 py-2.5">Location</th>
                        <th className="text-center px-3 py-2.5">Attendees</th>
                        <th className="text-left px-4 py-2.5">Manufacturers</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((r, i) => (
                        <tr key={r.id} className={`border-b border-gray-50 ${i % 2 === 0 ? '' : 'bg-gray-50/40'}`}>
                          <td className="px-4 py-2 text-gray-500 whitespace-nowrap tabular-nums">
                            {r.show_date ? new Date(r.show_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '—'}
                          </td>
                          <td className="px-3 py-2 font-medium text-gray-800">{r.name}</td>
                          <td className="px-3 py-2 text-gray-600">{r.location || '—'}</td>
                          <td className="px-3 py-2 text-center text-gray-700 font-medium">{r.attendee_count || 0}</td>
                          <td className="px-4 py-2 text-xs text-gray-500">{r.manufacturers || '—'}</td>
                        </tr>
                      ))}
                      {rows.length === 0 && (
                        <tr><td colSpan={5} className="px-4 py-8 text-center text-gray-400">No trade shows for this period.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              );

              // ── Goal Calls ────────────────────────────────────────────────
              if (type === 'goal_calls') return (
                <div className="overflow-x-auto">
                  <div className="px-4 py-2 text-xs text-gray-500 bg-gray-50 border-b">{rows.length} target entries · {fmt(rows.reduce((s, r) => s + (r.sales_calls || 0), 0))} total goal calls</div>
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-gray-50 border-b border-gray-200 text-xs uppercase tracking-wide text-gray-500">
                        <th className="text-left px-4 py-2.5">Rep</th>
                        <th className="text-left px-3 py-2.5">Manufacturer</th>
                        <th className="text-right px-4 py-2.5">Goal Calls</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((r, i) => (
                        <tr key={`${r.user_id}-${r.manufacturer_id}`} className={`border-b border-gray-50 ${i % 2 === 0 ? '' : 'bg-gray-50/40'}`}>
                          <td className="px-4 py-2 font-medium text-gray-800">{r.rep_name || '—'}</td>
                          <td className="px-3 py-2 text-gray-600">{r.manufacturer_name || '—'}</td>
                          <td className="px-4 py-2 text-right font-semibold text-blue-700 tabular-nums">{fmt(r.sales_calls)}</td>
                        </tr>
                      ))}
                      {rows.length === 0 && (
                        <tr><td colSpan={3} className="px-4 py-8 text-center text-gray-400">No sales targets set for this period.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              );

              return <div className="p-8 text-center text-gray-400">No data available.</div>;
            })()}
          </div>
        </div>
      )}

      {/* ── Division Drill-Down Modal ─────────────────────────────────────── */}
      {selectedDiv && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 p-4 pt-6 overflow-y-auto"
          onClick={(e) => { if (e.target === e.currentTarget) closeDiv(); }}
        >
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl mb-8">
            {/* Modal header */}
            <div className="px-6 py-5 border-b border-gray-100 flex items-start justify-between bg-gray-50 rounded-t-2xl">
              <div>
                <div className="flex items-center gap-2 mb-0.5">
                  <span className="text-xl">🏙️</span>
                  <h2 className="text-xl font-bold text-gray-900">Team Dashboard — {selectedDiv.name}</h2>
                </div>
                <p className="text-xs text-gray-500">{selectedDiv.manager_name} · {selectedDiv.city} · {periodLabel}</p>
              </div>
              <button onClick={closeDiv} className="text-gray-400 hover:text-gray-700 text-2xl leading-none ml-4">×</button>
            </div>

            {divDashLoading && (
              <div className="p-8 text-center text-gray-400 text-sm">Loading dashboard…</div>
            )}

            {!divDashLoading && !divDashData && (
              <div className="p-8 text-center text-gray-400 text-sm">No data available for this division.</div>
            )}

            {!divDashLoading && divDashData && (() => {
              const { summary, khStats, manufacturerActivity: mfrAct = [], teamPerformance = [] } = divDashData;
              const TIER_LABELS_D = { KH: 'Key Client', '1': 'Tier 1', '2': 'Tier 2', '3': 'Tier 3' };
              const TIER_COLORS_D = {
                KH:  'bg-amber-100 text-amber-800 border border-amber-300 font-bold',
                '1': 'bg-blue-100 text-blue-700',
                '2': 'bg-gray-100 text-gray-600',
                '3': 'bg-gray-50 text-gray-500',
              };
              return (
                <div className="p-6 space-y-6">
                  {/* Team Totals KPIs */}
                  <div>
                    <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3">Team Totals — All Manufacturers</h3>
                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
                      <KpiCard icon="🎯" label="Goal Sales Calls"    value={fmt(summary.goal_calls)}   accent="blue" />
                      <KpiCard icon="🤝" label="Actual Sales Calls"  value={fmt(summary.actual_calls)}
                        sub={summary.goal_calls ? `${pct(summary.actual_calls, summary.goal_calls) ?? 0}% of goal` : undefined} accent="green" />
                      <KpiCard icon="📦" label="Annual Cases Won"    value={fmt(summary.cases_sold)}   accent="orange" />
                      <KpiCard icon="📧" label="Marketing Campaigns" value={fmt(summary.campaigns)}    accent="purple" />
                      <KpiCard icon="🎪" label="Trade Shows"         value={fmt(summary.trade_shows)}  accent="amber" />
                      <KpiCard icon="📊" label="EBITDA"
                        value={selectedDiv?.ebitda > 0 ? fmtCur(selectedDiv.ebitda) : '—'}
                        sub={selectedDiv?.ebitda_growth_pct != null ? `${selectedDiv.ebitda_growth_pct >= 0 ? '+' : ''}${selectedDiv.ebitda_growth_pct}% vs prior yr` : undefined}
                        accent="teal" />
                    </div>
                  </div>

                  {/* KH KPIs */}
                  <div>
                    <h3 className="text-xs font-semibold text-amber-600 uppercase tracking-wider mb-3">★ Kraft Heinz — Key Client</h3>
                    <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                      <KpiCard icon="🎯" label="Goal Sales Calls"   value={fmt(khStats.goal_calls)}   sub="Kraft Heinz" accent="amber" />
                      <KpiCard icon="🤝" label="Actual Sales Calls" value={fmt(khStats.actual_calls)}
                        sub={khStats.goal_calls ? `${pct(khStats.actual_calls, khStats.goal_calls) ?? 0}% of goal` : 'Kraft Heinz'} accent="amber" />
                      <KpiCard icon="📦" label="Annual Cases Won"   value={fmt(khStats.cases_sold)}   sub="Kraft Heinz" accent="amber" />
                      <KpiCard icon="📧" label="Campaigns"          value={fmt(khStats.campaigns)}    sub="Kraft Heinz" accent="amber" />
                      <KpiCard icon="🎪" label="Trade Shows"        value={fmt(khStats.trade_shows)}  sub="Kraft Heinz" accent="amber" />
                    </div>
                  </div>

                  {/* Manufacturer Activity Table */}
                  <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
                    <div className="px-5 py-4 border-b border-gray-100">
                      <h3 className="font-semibold text-gray-900">Manufacturer Activity — {periodLabel}</h3>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="bg-gray-50 border-b border-gray-200">
                            <th className="text-left px-4 py-3 font-medium text-gray-500 text-xs uppercase tracking-wide w-56">Manufacturer</th>
                            <th className="text-center px-3 py-3 font-medium text-gray-500 text-xs uppercase tracking-wide">Tier</th>
                            <th className="text-right px-3 py-3 font-medium text-gray-500 text-xs uppercase tracking-wide">Goal Calls</th>
                            <th className="text-right px-3 py-3 font-medium text-gray-500 text-xs uppercase tracking-wide">Actual Calls</th>
                            <th className="text-right px-3 py-3 font-medium text-gray-500 text-xs uppercase tracking-wide">Annual Cases Won</th>
                            <th className="text-right px-3 py-3 font-medium text-gray-500 text-xs uppercase tracking-wide">Campaigns</th>
                            <th className="text-right px-4 py-3 font-medium text-gray-500 text-xs uppercase tracking-wide">Trade Shows</th>
                          </tr>
                        </thead>
                        <tbody>
                          {mfrAct.map((m, idx) => {
                            const isKH = m.tier === 'KH';
                            const rowBg = isKH ? 'bg-amber-50 border-b border-amber-100' : idx % 2 === 0 ? 'border-b border-gray-50' : 'bg-gray-50/30 border-b border-gray-50';
                            return (
                              <tr key={m.id || idx} className={`${rowBg}`}>
                                <td className="px-4 py-3">
                                  <div className="flex items-center gap-1.5">
                                    {isKH && <span className="text-amber-500">★</span>}
                                    <span className={`font-medium ${isKH ? 'text-amber-900' : 'text-gray-900'}`}>{m.name}</span>
                                  </div>
                                </td>
                                <td className="px-3 py-3 text-center">
                                  <span className={`text-xs px-2 py-0.5 rounded-full ${TIER_COLORS_D[m.tier] || 'bg-gray-100 text-gray-500'}`}>
                                    {TIER_LABELS_D[m.tier] || m.tier}
                                  </span>
                                </td>
                                <td className="px-3 py-3 text-right text-gray-700 font-medium tabular-nums">{fmt(m.goal_sales_calls)}</td>
                                <td className="px-3 py-3 text-right tabular-nums">
                                  <div className="font-medium text-gray-900">{fmt(m.actual_sales_calls)}</div>
                                  <div className="flex items-center justify-end gap-1 mt-0.5">
                                    <PctBadge actual={m.actual_sales_calls} goal={m.goal_sales_calls} />
                                  </div>
                                </td>
                                <td className="px-3 py-3 text-right font-medium text-gray-900 tabular-nums">{fmt(m.cases_sold)}</td>
                                <td className="px-3 py-3 text-right text-gray-600 tabular-nums">{m.campaign_count ?? 0}</td>
                                <td className="px-4 py-3 text-right text-gray-600 tabular-nums">{m.trade_show_count ?? 0}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Rep Performance Table */}
                  <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
                    <div className="px-5 py-4 border-b border-gray-100">
                      <h3 className="font-semibold text-gray-900">Rep Performance — {periodLabel}</h3>
                      <p className="text-xs text-gray-500 mt-0.5">Goal calls from sales targets · Actual calls from team activities</p>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="bg-gray-50 border-b border-gray-200">
                            <th className="text-left px-4 py-3 font-medium text-gray-500 text-xs uppercase tracking-wide">Rep</th>
                            <th className="text-right px-3 py-3 font-medium text-gray-500 text-xs uppercase tracking-wide">Goal Calls</th>
                            <th className="text-right px-3 py-3 font-medium text-gray-500 text-xs uppercase tracking-wide">Actual Calls</th>
                            <th className="text-right px-3 py-3 font-medium text-gray-500 text-xs uppercase tracking-wide">Trade Shows</th>
                            <th className="px-4 py-3 font-medium text-gray-500 text-xs uppercase tracking-wide w-40">Progress</th>
                          </tr>
                        </thead>
                        <tbody>
                          {teamPerformance.map((rep, idx) => {
                            const p = pct(rep.actual_calls, rep.goal_calls);
                            const rowBg = idx % 2 === 0 ? 'border-b border-gray-50' : 'bg-gray-50/30 border-b border-gray-50';
                            return (
                              <tr key={rep.user_id || idx} className={`${rowBg}`}>
                                <td className="px-4 py-3">
                                  <div className="flex items-center gap-2">
                                    <span className="text-base">👤</span>
                                    <span className="font-medium text-gray-800">{rep.name}</span>
                                  </div>
                                </td>
                                <td className="px-3 py-3 text-right text-gray-700 font-medium tabular-nums">{fmt(rep.goal_calls)}</td>
                                <td className="px-3 py-3 text-right tabular-nums">
                                  <div className="font-medium text-gray-900">{fmt(rep.actual_calls)}</div>
                                  {p !== null && (
                                    <div className={`text-xs font-semibold mt-0.5 ${p >= 100 ? 'text-green-600' : p >= 70 ? 'text-yellow-600' : 'text-red-500'}`}>{p}%</div>
                                  )}
                                </td>
                                <td className="px-3 py-3 text-right text-gray-600 tabular-nums">{fmt(rep.trade_shows)}</td>
                                <td className="px-4 py-3 w-40">
                                  <ProgressBar actual={rep.actual_calls} goal={rep.goal_calls} />
                                </td>
                              </tr>
                            );
                          })}
                          {teamPerformance.length === 0 && (
                            <tr>
                              <td colSpan={5} className="px-4 py-8 text-center text-gray-400">No rep data available</td>
                            </tr>
                          )}
                        </tbody>
                        {teamPerformance.length > 1 && (() => {
                          const totalGoal   = teamPerformance.reduce((s, r) => s + (r.goal_calls || 0), 0);
                          const totalActual = teamPerformance.reduce((s, r) => s + (r.actual_calls || 0), 0);
                          const totalTS     = teamPerformance.reduce((s, r) => s + (r.trade_shows || 0), 0);
                          return (
                            <tfoot>
                              <tr className="bg-gray-50 border-t-2 border-gray-200 font-semibold">
                                <td className="px-4 py-3 text-gray-700">Team Total</td>
                                <td className="px-3 py-3 text-right text-gray-700 tabular-nums">{fmt(totalGoal)}</td>
                                <td className="px-3 py-3 text-right tabular-nums">
                                  <div className="text-gray-900">{fmt(totalActual)}</div>
                                  {totalGoal > 0 && (
                                    <div className={`text-xs font-semibold mt-0.5 ${pct(totalActual, totalGoal) >= 100 ? 'text-green-600' : pct(totalActual, totalGoal) >= 70 ? 'text-yellow-600' : 'text-red-500'}`}>
                                      {pct(totalActual, totalGoal)}%
                                    </div>
                                  )}
                                </td>
                                <td className="px-3 py-3 text-right text-gray-700 tabular-nums">{fmt(totalTS)}</td>
                                <td className="px-4 py-3">
                                  <ProgressBar actual={totalActual} goal={totalGoal} />
                                </td>
                              </tr>
                            </tfoot>
                          );
                        })()}
                      </table>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* ── Manufacturer Detail Modal ─────────────────────────────────────── */}
      {selectedMfr && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 p-4 pt-16 overflow-y-auto"
          onClick={(e) => { if (e.target === e.currentTarget) closeMfr(); }}
        >
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl mb-8">
            {/* Modal header */}
            <div className={`px-6 py-5 border-b border-gray-100 flex items-start justify-between ${selectedMfr.tier === 'KH' ? 'bg-amber-50' : 'bg-gray-50'} rounded-t-2xl`}>
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-xl">🏭</span>
                  <h2 className="text-xl font-bold text-gray-900">{selectedMfr.name}</h2>
                  {(() => {
                    const TIER_LABEL = { KH: 'Kraft Heinz', '1': 'Tier 1', '2': 'Tier 2', '3': 'Tier 3' };
                    const TIER_STYLE = { KH: 'bg-amber-100 text-amber-800 border border-amber-300', '1': 'bg-blue-50 text-blue-700 border border-blue-200', '2': 'bg-gray-100 text-gray-600 border border-gray-200', '3': 'bg-gray-50 text-gray-500 border border-gray-100' };
                    return <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${TIER_STYLE[selectedMfr.tier] || TIER_STYLE['3']}`}>{TIER_LABEL[selectedMfr.tier] || `Tier ${selectedMfr.tier}`}</span>;
                  })()}
                </div>
                {mfrDetail && <p className="text-xs text-gray-500">{mfrDetail.contact_name} · {mfrDetail.contact_email} · {mfrDetail.contact_phone}</p>}
              </div>
              <button onClick={closeMfr} className="text-gray-400 hover:text-gray-700 text-2xl leading-none ml-4">×</button>
            </div>

            {/* KPI strip */}
            <div className="grid grid-cols-6 divide-x divide-gray-100 border-b border-gray-100">
              {[
                { label: 'Goal Calls',    value: fmt(selectedMfr.goal_sales_calls),   color: 'text-gray-700' },
                { label: 'Actual Calls',  value: fmt(selectedMfr.actual_sales_calls),  color: 'text-gray-900 font-semibold' },
                { label: 'Annual Cases Won',     value: fmt(selectedMfr.cases_sold),           color: 'text-green-700 font-semibold' },
                { label: 'Revenue',       value: fmtCur(selectedMfr.revenue),           color: 'text-gray-800 font-semibold' },
                { label: 'Rev Growth',    value: selectedMfr.revenue_growth_pct != null
                    ? `${selectedMfr.revenue_growth_pct >= 0 ? '+' : ''}${selectedMfr.revenue_growth_pct}%`
                    : '—',
                  color: selectedMfr.revenue_growth_pct > 0 ? 'text-green-600 font-semibold'
                       : selectedMfr.revenue_growth_pct < 0 ? 'text-red-500 font-semibold'
                       : 'text-gray-400' },
                { label: 'Trade Shows',   value: fmt(selectedMfr.trade_show_count),    color: 'text-amber-700' },
              ].map(({ label, value, color }) => (
                <div key={label} className="px-4 py-3 text-center">
                  <div className={`text-xl tabular-nums ${color}`}>{value || '—'}</div>
                  <div className="text-xs text-gray-500 mt-0.5">{label}</div>
                </div>
              ))}
            </div>

            {mfrDetailLoading && <div className="p-8 text-center text-gray-400 text-sm">Loading details…</div>}

            {mfrDetail && (
              <div className="p-5 space-y-5">

                {/* Manufacturer notes */}
                {mfrDetail.notes && (
                  <p className="text-sm text-gray-600 bg-gray-50 rounded-lg px-4 py-3 leading-relaxed">{mfrDetail.notes}</p>
                )}

                {/* Products */}
                {mfrDetail.products?.length > 0 && (
                  <div>
                    <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">Products ({mfrDetail.products.length})</h3>
                    <div className="flex flex-wrap gap-1.5">
                      {mfrDetail.products.map(p => (
                        <span key={p.id} className="text-xs bg-gray-100 text-gray-700 px-2.5 py-1 rounded-full border border-gray-200">{p.name}</span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Recent Activities */}
                {mfrDetail.activities?.length > 0 && (
                  <div>
                    <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">
                      Recent Activity ({mfrDetail.activities.length} visits/demos/calls in {year})
                    </h3>
                    <div className="border border-gray-100 rounded-xl overflow-hidden">
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="bg-gray-50 border-b border-gray-100">
                            <th className="text-left px-3 py-2 font-medium text-gray-500">Date</th>
                            <th className="text-left px-3 py-2 font-medium text-gray-500">Account</th>
                            <th className="text-left px-3 py-2 font-medium text-gray-500">Type</th>
                            <th className="text-left px-3 py-2 font-medium text-gray-500">Products</th>
                          </tr>
                        </thead>
                        <tbody>
                          {mfrDetail.activities.slice(0, 8).map((a, i) => (
                            <tr key={a.id} className={i % 2 === 0 ? 'border-b border-gray-50' : 'bg-gray-50/40 border-b border-gray-50'}>
                              <td className="px-3 py-2 text-gray-500 whitespace-nowrap">
                                {new Date(a.activity_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                              </td>
                              <td className="px-3 py-2 font-medium text-gray-800">{a.account_name || '—'}</td>
                              <td className="px-3 py-2 text-gray-600 capitalize">{a.type}</td>
                              <td className="px-3 py-2 text-gray-500 truncate max-w-[180px]">{a.products_shown || '—'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      {mfrDetail.activities.length > 8 && (
                        <div className="px-3 py-2 text-xs text-gray-400 bg-gray-50 border-t border-gray-100">
                          + {mfrDetail.activities.length - 8} more activities
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Campaigns */}
                {mfrDetail.campaigns?.length > 0 && (
                  <div>
                    <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">Campaigns ({mfrDetail.campaigns.length})</h3>
                    <div className="space-y-1.5">
                      {mfrDetail.campaigns.slice(0, 5).map(c => (
                        <div key={c.id} className="flex items-center justify-between px-3 py-2 rounded-lg bg-gray-50 border border-gray-100 text-xs">
                          <span className="font-medium text-gray-800">{c.name}</span>
                          <span className={`px-2 py-0.5 rounded-full font-medium ${c.status === 'sent' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>{c.status}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex justify-end pt-1">
                  <Link
                    to="/reports"
                    onClick={closeMfr}
                    className="text-xs text-brand-600 hover:text-brand-800 font-medium"
                  >
                    Open Full Manufacturer Report →
                  </Link>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {!loading && data && (() => {
        const { enterprise, divisions: rawDivisions, pipeline, manufacturerActivity = [] } = data;
        // Quarterly waterfall: annual EBITDA × fraction of year elapsed
        // For "All Year" on the current year, cap at the current quarter (YTD)
        const _now = new Date();
        const _currentYear = _now.getFullYear();
        const _currentQtr = Math.ceil((_now.getMonth() + 1) / 3);
        const _ytdMultiplier = _currentQtr === 1 ? 0.25 : _currentQtr === 2 ? 0.50 : _currentQtr === 3 ? 0.75 : 1.0;
        const qMultiplier = quarter === '1' ? 0.25 : quarter === '2' ? 0.50 : quarter === '3' ? 0.75
          : parseInt(year) === _currentYear ? _ytdMultiplier : 1.0;

        // Merge dummy data into divisions; always use dummy EBITDA (real DB won-opp data is sparse)
        const divisions = rawDivisions.map(div => {
          const dummy = DIVISION_DUMMY_DATA[div.name];
          if (div.rep_count > 0) {
            // Active division: keep real call/sales data but apply dummy EBITDA so numbers are consistent
            return dummy
              ? { ...div, ebitda: Math.round(dummy.ebitda * qMultiplier), ebitda_growth_pct: dummy.ebitda_growth_pct }
              : div;
          }
          if (!dummy) return div;
          return {
            ...div,
            rep_count:        dummy.teamPerformance.length,
            goal_calls:       dummy.summary.goal_calls,
            actual_calls:     dummy.summary.actual_calls,
            sales_made:       dummy.summary.cases_sold,
            cases_sold:       dummy.summary.cases_sold,
            ebitda:           Math.round(dummy.ebitda * qMultiplier),
            ebitda_growth_pct: dummy.ebitda_growth_pct,
          };
        });
        const totalGoal   = divisions.reduce((s, d) => s + d.goal_calls,   0);
        const totalActual = divisions.reduce((s, d) => s + d.actual_calls, 0);
        const pipelineMap = Object.fromEntries(pipeline.map(p => [p.stage, p]));

        return (
          <>
            {/* ── Enterprise KPIs ──────────────────────────────────────────── */}
            <div>
              <h2 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3">
                Enterprise Totals — All Divisions
              </h2>
              {/* Top row: Sales activity */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-3">
                <KpiCard icon="🎯" label="Goal Sales Calls"   value={fmt(enterprise.goal_calls)}    accent="blue"
                  onClick={() => openDrill('goal_calls', 'Goal Sales Calls')} />
                <KpiCard icon="🤝" label="Actual Sales Calls" value={fmt(enterprise.actual_calls)}
                  sub={enterprise.goal_calls ? `${pct(enterprise.actual_calls, enterprise.goal_calls) ?? 0}% of goal` : undefined}
                  accent="green" onClick={() => openDrill('actual_calls', 'Actual Sales Calls')} />
                <KpiCard icon="📈" label="Pipeline Cases"     value={fmt(enterprise.pipeline_cases)}
                  sub={`${fmt(enterprise.pipeline_count)} deals`} accent="teal"
                  onClick={() => openDrill('pipeline', 'Pipeline Cases')} />
                <KpiCard icon="📦" label="Annual Cases Won"   value={fmt(enterprise.cases_sold)}    accent="orange"
                  onClick={() => openDrill('cases_sold', 'Annual Cases Won')} />
              </div>
              {/* Bottom row: Financial */}
              {(() => {
                const totalEbitda = divisions.reduce((s, d) => s + (d.ebitda || 0), 0);
                const totalRevenue = totalEbitda / 0.30;
                return (
              <div className="grid grid-cols-3 gap-3">
                <KpiCard icon="💰" label="Revenue" value={fmtCur(totalRevenue)} accent="green" />
                <KpiCard icon="📊" label="EBITDA"  value={fmtCur(totalEbitda)} accent="teal" />
                <KpiCard icon={enterprise.ebitda_growth_pct >= 0 ? '📈' : '📉'} label="EBITDA Growth"
                  value={enterprise.ebitda_growth_pct != null
                    ? `${enterprise.ebitda_growth_pct >= 0 ? '+' : ''}${enterprise.ebitda_growth_pct}%`
                    : '—'}
                  sub="vs prior year" accent={enterprise.ebitda_growth_pct >= 0 ? 'green' : 'red'} />
              </div>
                );
              })()}
            </div>

            {/* ── New Client Pipeline (business development) ───────────────── */}
            {bizDev && <NewClientPipelineCard s={bizDev} periodLabel={periodLabel} />}

            {/* ── Division Performance Table ────────────────────────────────── */}
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
              <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
                <div>
                  <h2 className="font-semibold text-gray-900">Division Performance — {periodLabel}</h2>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Goal calls from sales targets · Actual calls from operator call logs
                  </p>
                </div>
                <div className="text-sm text-gray-500">
                  <span className="font-semibold text-gray-800">{fmt(totalActual)}</span> /{' '}
                  <span>{fmt(totalGoal)}</span> calls total
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-gray-50 border-b border-gray-200">
                      <th className="text-left px-4 py-3 font-medium text-gray-500 text-xs uppercase tracking-wide">Division</th>
                      <th className="text-left px-3 py-3 font-medium text-gray-500 text-xs uppercase tracking-wide">Manager</th>
                      <th className="text-center px-3 py-3 font-medium text-gray-500 text-xs uppercase tracking-wide">Reps</th>
                      <th className="text-right px-3 py-3 font-medium text-gray-500 text-xs uppercase tracking-wide">Goal Calls</th>
                      <th className="text-right px-3 py-3 font-medium text-gray-500 text-xs uppercase tracking-wide">Actual Calls</th>
                      <th className="text-right px-3 py-3 font-medium text-gray-500 text-xs uppercase tracking-wide">Annual Cases</th>
                      <th className="text-center px-3 py-3 font-medium text-gray-500 text-xs uppercase tracking-wide">Attainment</th>
                      <th className="px-4 py-3 font-medium text-gray-500 text-xs uppercase tracking-wide w-40">Progress</th>
                      <th className="text-right px-3 py-3 font-medium text-gray-500 text-xs uppercase tracking-wide">EBITDA</th>
                      <th className="text-right px-3 py-3 font-medium text-gray-500 text-xs uppercase tracking-wide">EBITDA Growth</th>
                      <th className="text-center px-3 py-3 font-medium text-gray-500 text-xs uppercase tracking-wide">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {divisions.map((div, idx) => {
                      const isActive = div.rep_count > 0;
                      const rowBg = idx % 2 === 0
                        ? 'border-b border-gray-50'
                        : 'bg-gray-50/30 border-b border-gray-50';
                      return (
                        <tr key={div.id} onClick={() => openDiv(div)} className={`cursor-pointer hover:bg-blue-50/60 transition-colors ${rowBg}`}>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2">
                              <span className="text-base">{isActive ? '🏙️' : '🔲'}</span>
                              <div>
                                <div className={`font-semibold ${isActive ? 'text-gray-900' : 'text-gray-400'}`}>
                                  {div.name}
                                </div>
                                <div className="text-xs text-gray-400">{div.city}</div>
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-3">
                            <span className={`text-sm ${isActive ? 'text-gray-700' : 'text-gray-400'}`}>
                              {div.manager_name}
                            </span>
                          </td>
                          <td className="px-3 py-3 text-center">
                            <span className={`text-sm font-medium ${isActive ? 'text-gray-900' : 'text-gray-400'}`}>
                              {div.rep_count || '—'}
                            </span>
                          </td>
                          <td className="px-3 py-3 text-right text-gray-700 font-medium tabular-nums">
                            {div.goal_calls > 0 ? fmt(div.goal_calls) : <span className="text-gray-300">—</span>}
                          </td>
                          <td className="px-3 py-3 text-right font-medium tabular-nums">
                            {div.actual_calls > 0
                              ? <span className="text-gray-900">{fmt(div.actual_calls)}</span>
                              : <span className="text-gray-300">—</span>}
                          </td>
                          <td className="px-3 py-3 text-right font-medium tabular-nums text-green-700">
                            {div.cases_sold > 0 ? fmt(div.cases_sold) : <span className="text-gray-300">—</span>}
                          </td>
                          <td className="px-3 py-3 text-center">
                            <PctBadge actual={div.actual_calls} goal={div.goal_calls} />
                          </td>
                          <td className="px-4 py-3 w-40">
                            <ProgressBar actual={div.actual_calls} goal={div.goal_calls} />
                          </td>
                          <td className="px-3 py-3 text-right tabular-nums">
                            {div.ebitda > 0
                              ? <span className="font-medium text-gray-800">{fmtCur(div.ebitda)}</span>
                              : <span className="text-gray-300">—</span>}
                          </td>
                          <td className="px-3 py-3 text-right tabular-nums">
                            {div.ebitda_growth_pct != null
                              ? <span className={`text-xs font-semibold ${div.ebitda_growth_pct >= 0 ? 'text-green-600' : 'text-red-500'}`}>
                                  {div.ebitda_growth_pct >= 0 ? '+' : ''}{div.ebitda_growth_pct}%
                                </span>
                              : <span className="text-gray-300">—</span>}
                          </td>
                          <td className="px-3 py-3 text-center">
                            <StatusBadge actual={div.actual_calls} goal={div.goal_calls} repCount={div.rep_count} />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  {divisions.some(d => d.rep_count > 0) && (
                    <tfoot>
                      <tr className="bg-gray-50 border-t-2 border-gray-200 font-semibold">
                        <td className="px-4 py-3 text-gray-700" colSpan={3}>All Divisions Total</td>
                        <td className="px-3 py-3 text-right text-gray-700 tabular-nums">{fmt(totalGoal)}</td>
                        <td className="px-3 py-3 text-right tabular-nums">
                          <div className="text-gray-900">{fmt(totalActual)}</div>
                          {totalGoal > 0 && (
                            <div className={`text-xs font-semibold mt-0.5 ${pct(totalActual, totalGoal) >= 100 ? 'text-green-600' : pct(totalActual, totalGoal) >= 70 ? 'text-yellow-600' : 'text-red-500'}`}>
                              {pct(totalActual, totalGoal)}%
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-3 text-right text-green-700 tabular-nums">
                          {fmt(divisions.reduce((s, d) => s + (d.cases_sold || 0), 0))}
                        </td>
                        <td className="px-3 py-3 text-center">
                          <PctBadge actual={totalActual} goal={totalGoal} />
                        </td>
                        <td className="px-4 py-3">
                          <ProgressBar actual={totalActual} goal={totalGoal} />
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums font-semibold text-gray-800">
                          {fmtCur(divisions.reduce((s, d) => s + (d.ebitda || 0), 0))}
                        </td>
                        <td className="px-3 py-3" />
                        <td className="px-3 py-3" />
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </div>

            {/* ── Manufacturer Activity Table ───────────────────────────────── */}
            {manufacturerActivity.length > 0 && (() => {
              const TIER_LABEL = { KH: 'Kraft Heinz', '1': 'Tier 1', '2': 'Tier 2', '3': 'Tier 3' };
              const TIER_STYLE = {
                KH:  'bg-amber-100 text-amber-800 border border-amber-300',
                '1': 'bg-blue-50 text-blue-700 border border-blue-200',
                '2': 'bg-gray-100 text-gray-600 border border-gray-200',
                '3': 'bg-gray-50 text-gray-500 border border-gray-100',
              };
              return (
                <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
                  <div className="px-5 py-4 border-b border-gray-100">
                    <h2 className="font-semibold text-gray-900">Manufacturer Activity — {periodLabel}</h2>
                    <p className="text-xs text-gray-500 mt-0.5">
                      Sales calls, cases won, campaigns, and trade shows per manufacturer
                    </p>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="bg-gray-50 border-b border-gray-200">
                          <th className="text-left px-4 py-3 font-medium text-gray-500 text-xs uppercase tracking-wide">Manufacturer</th>
                          <th className="text-center px-2 py-3 font-medium text-gray-500 text-xs uppercase tracking-wide">Initiatives</th>
                          <th className="text-left px-3 py-3 font-medium text-gray-500 text-xs uppercase tracking-wide">Tier</th>
                          <th className="text-right px-3 py-3 font-medium text-gray-500 text-xs uppercase tracking-wide">Goal Calls</th>
                          <th className="text-right px-3 py-3 font-medium text-gray-500 text-xs uppercase tracking-wide">Actual Calls</th>
                          <th className="text-right px-3 py-3 font-medium text-gray-500 text-xs uppercase tracking-wide">Cases Won</th>
                          <th className="text-right px-3 py-3 font-medium text-gray-500 text-xs uppercase tracking-wide">Revenue</th>
                          <th className="text-right px-3 py-3 font-medium text-gray-500 text-xs uppercase tracking-wide">Rev Growth</th>
                          <th className="text-right px-4 py-3 font-medium text-gray-500 text-xs uppercase tracking-wide">Trade Shows</th>
                        </tr>
                      </thead>
                      <tbody>
                        {manufacturerActivity.map((m, idx) => {
                          const rowBg = idx % 2 === 0 ? 'border-b border-gray-50' : 'bg-gray-50/30 border-b border-gray-50';
                          const isKH = m.tier === 'KH';
                          return (
                            <tr
                              key={m.id}
                              onClick={() => openMfr(m)}
                              className={`cursor-pointer hover:bg-brand-50/60 transition-colors ${rowBg}${isKH ? ' font-semibold' : ''}`}
                            >
                              <td className="px-4 py-3">
                                <span className={`text-sm underline decoration-dotted underline-offset-2 ${isKH ? 'text-amber-800 hover:text-amber-900' : 'text-brand-600 hover:text-brand-800'}`}>{m.name}</span>
                              </td>
                              <td className="px-2 py-3 text-center" onClick={e => e.stopPropagation()}>
                                {m.has_targets > 0 ? (
                                  <Link
                                    to={`/operator-targets/${m.id}?year=${year}${quarter ? `&quarter=${quarter}` : ''}`}
                                    title={`${m.has_targets} initiative${m.has_targets !== 1 ? 's' : ''} — click to view all divisions`}
                                    className="inline-flex items-center gap-1 text-xs px-1.5 py-0.5 rounded-full font-medium bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200 hover:bg-indigo-100 transition-colors"
                                  >
                                    🎯 {m.has_targets}
                                  </Link>
                                ) : (
                                  <Link
                                    to={`/operator-targets/${m.id}?year=${year}${quarter ? `&quarter=${quarter}` : ''}`}
                                    title="No initiatives yet — click to add"
                                    className="text-xs px-1.5 py-0.5 rounded-full text-gray-300 ring-1 ring-dashed ring-gray-200 hover:ring-indigo-300 hover:text-indigo-400 transition-colors"
                                  >
                                    + Add
                                  </Link>
                                )}
                              </td>
                              <td className="px-3 py-3">
                                <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${TIER_STYLE[m.tier] || TIER_STYLE['3']}`}>
                                  {TIER_LABEL[m.tier] || `Tier ${m.tier}`}
                                </span>
                              </td>
                              <td className="px-3 py-3 text-right tabular-nums text-gray-600">
                                {m.goal_sales_calls > 0 ? fmt(m.goal_sales_calls) : <span className="text-gray-300">—</span>}
                              </td>
                              <td className="px-3 py-3 text-right tabular-nums">
                                {m.actual_sales_calls > 0
                                  ? <span className="font-medium text-gray-900">{fmt(m.actual_sales_calls)}</span>
                                  : <span className="text-gray-300">—</span>}
                              </td>
                              <td className="px-3 py-3 text-right tabular-nums">
                                {m.cases_sold > 0
                                  ? <span className="font-semibold text-green-700">{fmt(m.cases_sold)}</span>
                                  : <span className="text-gray-300">—</span>}
                              </td>
                              <td className="px-3 py-3 text-right tabular-nums">
                                {m.revenue > 0
                                  ? <span className="font-medium text-gray-800">{fmtCur(m.revenue)}</span>
                                  : <span className="text-gray-300">—</span>}
                              </td>
                              <td className="px-3 py-3 text-right tabular-nums">
                                {m.revenue_growth_pct != null
                                  ? <span className={`text-xs font-semibold ${m.revenue_growth_pct >= 0 ? 'text-green-600' : 'text-red-500'}`}>
                                      {m.revenue_growth_pct >= 0 ? '+' : ''}{m.revenue_growth_pct}%
                                    </span>
                                  : <span className="text-gray-300">—</span>}
                              </td>
                              <td className="px-4 py-3 text-right tabular-nums text-gray-700">
                                {m.trade_show_count > 0 ? m.trade_show_count : <span className="text-gray-300">—</span>}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                      <tfoot>
                        <tr className="bg-gray-50 border-t-2 border-gray-200 font-semibold text-sm">
                          <td className="px-4 py-3 text-gray-700" colSpan={3}>Totals ({manufacturerActivity.length} manufacturers)</td>
                          <td className="px-3 py-3 text-right tabular-nums text-gray-700">
                            {fmt(manufacturerActivity.reduce((s, m) => s + m.goal_sales_calls, 0))}
                          </td>
                          <td className="px-3 py-3 text-right tabular-nums text-gray-900">
                            {fmt(manufacturerActivity.reduce((s, m) => s + m.actual_sales_calls, 0))}
                          </td>
                          <td className="px-3 py-3 text-right tabular-nums text-green-700">
                            {fmt(manufacturerActivity.reduce((s, m) => s + m.cases_sold, 0))}
                          </td>
                          <td className="px-3 py-3 text-right tabular-nums text-gray-800">
                            {fmtCur(manufacturerActivity.reduce((s, m) => s + (m.revenue || 0), 0))}
                          </td>
                          <td className="px-3 py-3" />
                          <td className="px-4 py-3 text-right tabular-nums text-gray-700">
                            {manufacturerActivity.reduce((s, m) => s + m.trade_show_count, 0)}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>
              );
            })()}
          </>
        );
      })()}

      {/* ── Team Email Modal ─────────────────────────────────────────────── */}
      {showTeamEmail && (
        <TeamEmailModal
          authorId={currentUser?.id}
          divisionId={null}
          onClose={() => setShowTeamEmail(false)}
        />
      )}
    </div>
  );
}
