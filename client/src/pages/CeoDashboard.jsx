import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';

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

function KpiCard({ label, value, sub, icon, accent }) {
  const accents = {
    amber:  'border-l-amber-400 bg-amber-50',
    blue:   'border-l-blue-400 bg-blue-50',
    green:  'border-l-green-400 bg-green-50',
    purple: 'border-l-purple-400 bg-purple-50',
    orange: 'border-l-orange-400 bg-orange-50',
    teal:   'border-l-teal-400 bg-teal-50',
  };
  return (
    <div className={`rounded-xl border-l-4 p-4 shadow-sm ${accents[accent] || accents.blue}`}>
      <div className="flex items-center justify-between mb-1">
        <span className="text-lg">{icon}</span>
        {sub && <span className="text-xs text-gray-500">{sub}</span>}
      </div>
      <div className="text-2xl font-bold text-gray-900">{value}</div>
      <div className="text-xs text-gray-600 mt-0.5">{label}</div>
    </div>
  );
}

export default function CeoDashboard() {
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [quarter, setQuarter] = useState('');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const params = { year };
    if (quarter) params.quarter = quarter;
    api.getCeoDashboard(params).then(setData).finally(() => setLoading(false));
  }, [year, quarter]);

  const fmt = (n) => Number(n || 0).toLocaleString();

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
            <h1 className="text-2xl font-bold text-gray-900">Executive Dashboard</h1>
          </div>
          <p className="text-gray-500 text-sm">
            Bill Henry — CEO · All Divisions · {loading ? '…' : periodLabel}
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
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

      {!loading && data && (() => {
        const { enterprise, divisions, pipeline, manufacturerActivity = [] } = data;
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
              <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3">
                <KpiCard icon="🎯" label="Goal Sales Calls"   value={fmt(enterprise.goal_calls)}    accent="blue" />
                <KpiCard icon="🤝" label="Actual Calls"       value={fmt(enterprise.actual_calls)}
                  sub={enterprise.goal_calls ? `${pct(enterprise.actual_calls, enterprise.goal_calls) ?? 0}% of goal` : undefined}
                  accent="green" />
                <KpiCard icon="📦" label="Cases Sold (Won)"   value={fmt(enterprise.cases_sold)}    accent="orange" />
                <KpiCard icon="📈" label="Pipeline Cases"     value={fmt(enterprise.pipeline_cases)}
                  sub={`${fmt(enterprise.pipeline_count)} deals`} accent="teal" />
                <KpiCard icon="📧" label="Campaigns Sent"     value={fmt(enterprise.campaigns)}     accent="purple" />
                <KpiCard icon="🎪" label="Trade Shows"        value={fmt(enterprise.trade_shows)}   accent="amber" />
                <KpiCard icon="🏢" label="Active Divisions"
                  value={divisions.filter(d => d.rep_count > 0).length}
                  sub={`of ${divisions.length} total`} accent="blue" />
              </div>
            </div>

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
                      <th className="text-right px-3 py-3 font-medium text-gray-500 text-xs uppercase tracking-wide">Sales Made</th>
                      <th className="text-center px-3 py-3 font-medium text-gray-500 text-xs uppercase tracking-wide">Attainment</th>
                      <th className="px-4 py-3 font-medium text-gray-500 text-xs uppercase tracking-wide w-40">Progress</th>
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
                        <tr key={div.id} className={`hover:bg-blue-50/40 transition-colors ${rowBg}`}>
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
                            {div.sales_made > 0 ? fmt(div.sales_made) : <span className="text-gray-300">—</span>}
                          </td>
                          <td className="px-3 py-3 text-center">
                            <PctBadge actual={div.actual_calls} goal={div.goal_calls} />
                          </td>
                          <td className="px-4 py-3 w-40">
                            <ProgressBar actual={div.actual_calls} goal={div.goal_calls} />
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
                          {fmt(divisions.reduce((s, d) => s + d.sales_made, 0))}
                        </td>
                        <td className="px-3 py-3 text-center">
                          <PctBadge actual={totalActual} goal={totalGoal} />
                        </td>
                        <td className="px-4 py-3">
                          <ProgressBar actual={totalActual} goal={totalGoal} />
                        </td>
                        <td className="px-3 py-3" />
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </div>

            {/* ── Pipeline Summary + Reports ────────────────────────────────── */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Pipeline by Stage */}
              <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
                <div className="px-5 py-4 border-b border-gray-100">
                  <h2 className="font-semibold text-gray-900">Pipeline Summary</h2>
                  <p className="text-xs text-gray-500 mt-0.5">All opportunities across the enterprise</p>
                </div>
                <div className="p-4 space-y-3">
                  {['planning', 'in_process', 'won', 'lost'].map(stage => {
                    const cfg = STAGE_CONFIG[stage];
                    const row = pipelineMap[stage] || { count: 0, annual_cases: 0 };
                    return (
                      <div key={stage} className={`rounded-lg p-3 ${cfg.color}`}>
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-sm font-semibold">{cfg.label}</span>
                          <span className="text-sm font-bold tabular-nums">{fmt(row.annual_cases)} cases/yr</span>
                        </div>
                        <div className="text-xs opacity-70">{row.count} opportunit{row.count === 1 ? 'y' : 'ies'}</div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Client Reports Panel */}
              <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
                <div className="px-5 py-4 border-b border-gray-100">
                  <h2 className="font-semibold text-gray-900">Client Reports</h2>
                  <p className="text-xs text-gray-500 mt-0.5">Generate and download reports for clients and manufacturers</p>
                </div>
                <div className="p-5 space-y-3">
                  <p className="text-sm text-gray-600">
                    Generate detailed client reports including pipeline activity, product performance,
                    and sales history. Reports can be downloaded as PowerPoint presentations.
                  </p>
                  <div className="space-y-2">
                    <Link
                      to="/reports"
                      className="flex items-center gap-3 p-3 rounded-lg border border-gray-200 hover:border-brand-400 hover:bg-brand-50 transition-colors group"
                    >
                      <span className="text-2xl">📋</span>
                      <div>
                        <div className="text-sm font-semibold text-gray-900 group-hover:text-brand-700">Client / Account Reports</div>
                        <div className="text-xs text-gray-500">Pipeline, contacts, and activity by account</div>
                      </div>
                      <span className="ml-auto text-gray-300 group-hover:text-brand-500">→</span>
                    </Link>
                    <Link
                      to="/reports"
                      className="flex items-center gap-3 p-3 rounded-lg border border-gray-200 hover:border-brand-400 hover:bg-brand-50 transition-colors group"
                    >
                      <span className="text-2xl">🏭</span>
                      <div>
                        <div className="text-sm font-semibold text-gray-900 group-hover:text-brand-700">Manufacturer Reports</div>
                        <div className="text-xs text-gray-500">Sales calls, campaigns, and initiatives by manufacturer</div>
                      </div>
                      <span className="ml-auto text-gray-300 group-hover:text-brand-500">→</span>
                    </Link>
                  </div>
                </div>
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
                          <th className="text-left px-3 py-3 font-medium text-gray-500 text-xs uppercase tracking-wide">Tier</th>
                          <th className="text-right px-3 py-3 font-medium text-gray-500 text-xs uppercase tracking-wide">Goal Calls</th>
                          <th className="text-right px-3 py-3 font-medium text-gray-500 text-xs uppercase tracking-wide">Actual Calls</th>
                          <th className="text-right px-3 py-3 font-medium text-gray-500 text-xs uppercase tracking-wide">Cases Won</th>
                          <th className="text-right px-3 py-3 font-medium text-gray-500 text-xs uppercase tracking-wide">Campaigns</th>
                          <th className="text-right px-4 py-3 font-medium text-gray-500 text-xs uppercase tracking-wide">Trade Shows</th>
                        </tr>
                      </thead>
                      <tbody>
                        {manufacturerActivity.map((m, idx) => {
                          const rowBg = idx % 2 === 0 ? 'border-b border-gray-50' : 'bg-gray-50/30 border-b border-gray-50';
                          const isKH = m.tier === 'KH';
                          return (
                            <tr key={m.id} className={`hover:bg-blue-50/40 transition-colors ${rowBg}${isKH ? ' font-semibold' : ''}`}>
                              <td className="px-4 py-3">
                                <span className={`text-sm ${isKH ? 'text-amber-900' : 'text-gray-800'}`}>{m.name}</span>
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
                              <td className="px-3 py-3 text-right tabular-nums text-gray-700">
                                {m.campaign_count > 0 ? m.campaign_count : <span className="text-gray-300">—</span>}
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
                          <td className="px-4 py-3 text-gray-700" colSpan={2}>Totals ({manufacturerActivity.length} manufacturers)</td>
                          <td className="px-3 py-3 text-right tabular-nums text-gray-700">
                            {fmt(manufacturerActivity.reduce((s, m) => s + m.goal_sales_calls, 0))}
                          </td>
                          <td className="px-3 py-3 text-right tabular-nums text-gray-900">
                            {fmt(manufacturerActivity.reduce((s, m) => s + m.actual_sales_calls, 0))}
                          </td>
                          <td className="px-3 py-3 text-right tabular-nums text-green-700">
                            {fmt(manufacturerActivity.reduce((s, m) => s + m.cases_sold, 0))}
                          </td>
                          <td className="px-3 py-3 text-right tabular-nums text-gray-700">
                            {manufacturerActivity.reduce((s, m) => s + m.campaign_count, 0)}
                          </td>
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
    </div>
  );
}
