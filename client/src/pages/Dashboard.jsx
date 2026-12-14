import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api';
import { useUser } from '../context/UserContext';

const YEARS = [2025, 2026, 2027];
const QUARTERS = [
  { value: '',  label: 'All Year' },
  { value: '1', label: 'Q1 (Jan–Mar)' },
  { value: '2', label: 'Q2 (Apr–Jun)' },
  { value: '3', label: 'Q3 (Jul–Sep)' },
  { value: '4', label: 'Q4 (Oct–Dec)' },
];

const TIER_LABELS = { KH: 'Key Client', '1': 'Tier 1', '2': 'Tier 2', '3': 'Tier 3' };
const TIER_COLORS = {
  KH: 'bg-amber-100 text-amber-800 border border-amber-300 font-bold',
  '1': 'bg-blue-100 text-blue-700',
  '2': 'bg-gray-100 text-gray-600',
  '3': 'bg-gray-50 text-gray-500',
};

function pct(actual, goal) {
  if (!goal) return null;
  return Math.min(100, Math.round((actual / goal) * 100));
}

function PctBadge({ actual, goal }) {
  const p = pct(actual, goal);
  if (p === null) return <span className="text-gray-300 text-xs">—</span>;
  const color = p >= 100 ? 'text-green-600' : p >= 70 ? 'text-yellow-600' : 'text-red-500';
  return <span className={`text-xs font-semibold ${color}`}>{p}%</span>;
}

function MiniBar({ actual, goal }) {
  const p = pct(actual, goal);
  if (p === null) return null;
  const color = p >= 100 ? 'bg-green-500' : p >= 70 ? 'bg-yellow-400' : 'bg-red-400';
  return (
    <div className="w-16 h-1.5 bg-gray-100 rounded-full overflow-hidden inline-block ml-1 align-middle">
      <div className={`h-full rounded-full ${color}`} style={{ width: `${p}%` }} />
    </div>
  );
}

function SummaryCard({ label, value, sub, icon, accent, rank }) {
  const accents = {
    amber: 'bg-amber-50 ring-amber-200/70',
    blue: 'bg-brand-50 ring-brand-200/70',
    green: 'bg-emerald-50 ring-emerald-200/70',
    purple: 'bg-violet-50 ring-violet-200/70',
    orange: 'bg-orange-50 ring-orange-200/70',
  };
  return (
    <div className="rounded-xl bg-white border border-gray-200 p-5 transition-colors hover:border-brand-300">
      <div className="flex items-center justify-between mb-3">
        <span className={`w-9 h-9 rounded-lg ring-1 flex items-center justify-center text-base ${accents[accent] || accents.blue}`}>{icon}</span>
        <div className="flex items-center gap-1.5">
          {rank && (
            <span className="text-xs font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 px-1.5 py-0.5 rounded-full">
              #{rank.position} of {rank.total}
            </span>
          )}
          {sub && <span className="text-xs text-gray-500">{sub}</span>}
        </div>
      </div>
      <div className="font-display text-4xl leading-10 font-semibold tracking-tight text-gray-900 tabular-nums">{value}</div>
      <div className="font-mono text-[11px] uppercase tracking-[0.08em] text-gray-500 mt-1.5">{label}</div>
    </div>
  );
}

export default function Dashboard() {
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [quarter, setQuarter] = useState(String(Math.ceil((new Date().getMonth() + 1) / 3)));
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const { currentUser } = useUser();
  const navigate = useNavigate();

  useEffect(() => {
    if (!currentUser) return;
    setLoading(true);
    const params = { year, user_id: currentUser.id };
    if (quarter) params.quarter = quarter;
    api.getDashboard(params).then(setData).finally(() => setLoading(false));
  }, [year, quarter, currentUser]);

  const fmt = (n) => Number(n || 0).toLocaleString();

  const periodLabel = quarter
    ? `${year} ${QUARTERS.find(q => q.value === quarter)?.label}`
    : `${year} — Full Year`;

  return (
    <div className="p-6 space-y-6">
      {/* ── Header + Period Selector ─────────────────────────────────────── */}
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-gray-900">Dashboard</h1>
          <p className="text-gray-500 text-sm">{periodLabel}</p>
        </div>
        <div className="flex items-center gap-2">
          {currentUser?.role === 'rep' && <Link
            to="/leads?generate=1"
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 text-white text-sm font-semibold px-3 py-1.5 shadow-sm hover:bg-brand-700"
          >
            ✦ Generate Leads
          </Link>}
          <select
            value={year}
            onChange={e => setYear(e.target.value)}
            className="text-sm border border-gray-300 rounded-lg px-3 py-1.5 bg-white text-gray-700 focus:outline-none focus:ring-2 focus:ring-brand-500"
          >
            {YEARS.map(y => (
              <option key={y} value={String(y)}>{y}</option>
            ))}
          </select>
          <select
            value={quarter}
            onChange={e => setQuarter(e.target.value)}
            className="text-sm border border-gray-300 rounded-lg px-3 py-1.5 bg-white text-gray-700 focus:outline-none focus:ring-2 focus:ring-brand-500"
          >
            {QUARTERS.map(q => (
              <option key={q.value} value={q.value}>{q.label}</option>
            ))}
          </select>
        </div>
      </div>

      {loading && <div className="text-gray-400 text-sm py-8 text-center">Loading dashboard…</div>}
      {!loading && !data && <div className="p-8 text-red-500">Failed to load dashboard.</div>}

      {!loading && data && (() => {
        const { summary, khStats, manufacturerActivity, ranking, khRanking } = data;
        const callRank    = ranking?.actual_calls   ? { position: ranking.actual_calls,   total: ranking.total_reps }   : null;
        const caseRank    = ranking?.cases_sold     ? { position: ranking.cases_sold,     total: ranking.total_reps }   : null;
        const khCallRank  = khRanking?.actual_calls ? { position: khRanking.actual_calls, total: khRanking.total_reps } : null;
        const khCaseRank  = khRanking?.cases_sold   ? { position: khRanking.cases_sold,   total: khRanking.total_reps } : null;
        return (
          <>
            {/* ── Row 1: Overall KPIs ──────────────────────────────────────── */}
            <div>
              <h2 className="text-sm font-bold text-gray-700 uppercase tracking-wider mb-3">Overall — All Manufacturers</h2>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <SummaryCard icon="🎯" label="Goal Sales Calls" value={fmt(summary.goal_calls)} accent="blue" />
                <SummaryCard icon="🤝" label="Actual Sales Calls" value={fmt(summary.actual_calls)}
                  rank={callRank} accent="green" />
                <SummaryCard icon="📦" label="Annual Cases Won" value={fmt(summary.cases_sold)}
                  rank={caseRank} accent="orange" />
                <SummaryCard icon="🎪" label="Trade Shows" value={fmt(summary.trade_shows)} accent="amber" />
              </div>
              <p className="text-xs text-gray-500 mt-2">
                Annual Cases Won is the yearly case volume committed on deals marked Won with a close date in {periodLabel}.
                It matches the Won card on the Pipeline page for the same period. It is not shipped cases.
              </p>
            </div>

            {/* ── Row 2: Kraft Heinz KPIs ──────────────────────────────────── */}
            <div>
              <h2 className="text-xs font-semibold text-amber-600 uppercase tracking-wider mb-3">★ Kraft Heinz — Key Client</h2>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <SummaryCard icon="🎯" label="Goal Sales Calls" value={fmt(khStats.goal_calls)} accent="amber" />
                <SummaryCard icon="🤝" label="Actual Sales Calls" value={fmt(khStats.actual_calls)} rank={khCallRank} accent="amber" />
                <SummaryCard icon="📦" label="Annual Cases Won" value={fmt(khStats.cases_sold)} rank={khCaseRank} accent="amber" />
                <SummaryCard icon="🎪" label="Trade Shows" value={fmt(khStats.trade_shows)} accent="amber" />
              </div>
            </div>

            {/* ── Manufacturer Activity Table ──────────────────────────────── */}
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
              <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
                <h2 className="font-semibold text-gray-900">Manufacturer Activity — {periodLabel}</h2>
                <Link to="/reports" className="text-sm text-brand-600 hover:text-brand-700 font-medium">Client Reports →</Link>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-gray-50 border-b border-gray-200">
                      <th className="text-left px-4 py-3 font-medium text-gray-500 text-xs uppercase tracking-wide">Manufacturer</th>
                      <th className="text-center px-3 py-3 font-medium text-gray-500 text-xs uppercase tracking-wide">Initiative</th>
                      <th className="text-center px-3 py-3 font-medium text-gray-500 text-xs uppercase tracking-wide">Tier</th>
                      <th className="text-right px-3 py-3 font-medium text-gray-500 text-xs uppercase tracking-wide">Goal Calls</th>
                      <th className="text-right px-3 py-3 font-medium text-gray-500 text-xs uppercase tracking-wide">Actual Calls</th>
                      <th className="text-right px-3 py-3 font-medium text-gray-500 text-xs uppercase tracking-wide">Annual Cases Won</th>
                      <th className="text-right px-3 py-3 font-medium text-gray-500 text-xs uppercase tracking-wide">Trade Shows</th>
                      <th className="text-right px-4 py-3 font-medium text-gray-500 text-xs uppercase tracking-wide">Report</th>
                    </tr>
                  </thead>
                  <tbody>
                    {manufacturerActivity.map((m, idx) => {
                      const isKH = m.tier === 'KH';
                      const rowBg = isKH ? 'bg-amber-50 border-b border-amber-100' : idx % 2 === 0 ? 'border-b border-gray-50' : 'bg-gray-50/30 border-b border-gray-50';
                      const targetParams = new URLSearchParams({ year, user_id: currentUser.id });
                      if (quarter) targetParams.set('quarter', quarter);
                      return (
                        <tr key={m.id} className={`hover:bg-blue-50/40 transition-colors ${rowBg}`}>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-1.5">
                              {isKH && <span className="text-amber-500">★</span>}
                              <Link
                                to={`/operator-targets/${m.id}?${targetParams}`}
                                className={`font-bold hover:underline ${isKH ? 'text-amber-900 hover:text-amber-700' : 'text-gray-900 hover:text-brand-600'}`}
                              >
                                {m.name}
                              </Link>
                            </div>
                          </td>
                          <td className="px-3 py-3 text-center">
                            {(() => {
                              if (m.has_targets > 0) {
                                const all = m.targets_resolved === m.has_targets;
                                const some = m.targets_resolved > 0;
                                const color = all  ? 'bg-green-100 text-green-700 ring-1 ring-green-300 hover:bg-green-200'
                                            : some ? 'bg-yellow-100 text-yellow-700 ring-1 ring-yellow-300 hover:bg-yellow-200'
                                                   : 'bg-red-100 text-red-600 ring-1 ring-red-300 hover:bg-red-200';
                                const tip = `${m.has_targets} initiative${m.has_targets !== 1 ? 's' : ''} this quarter · ${m.targets_resolved} resolved (won/lost)`;
                                return (
                                  <Link to={`/operator-targets/${m.id}?${targetParams}`} title={tip}
                                    className={`text-xs px-1.5 py-0.5 rounded-full font-medium transition-colors ${color}`}>
                                    🎯 {m.has_targets}
                                  </Link>
                                );
                              }
                              return (
                                <Link to={`/operator-targets/${m.id}?${targetParams}`} title="No initiatives yet — click to add"
                                  className="text-xs px-1.5 py-0.5 rounded-full text-gray-300 ring-1 ring-dashed ring-gray-200 hover:ring-indigo-300 hover:text-indigo-400 transition-colors">
                                  + Add
                                </Link>
                              );
                            })()}
                          </td>
                          <td className="px-3 py-3 text-center">
                            <span className={`text-xs px-2 py-0.5 rounded-full ${TIER_COLORS[m.tier] || 'bg-gray-100 text-gray-500'}`}>
                              {TIER_LABELS[m.tier] || m.tier}
                            </span>
                          </td>
                          <td className="px-3 py-3 text-right text-gray-700 font-medium tabular-nums">{fmt(m.goal_sales_calls)}</td>
                          <td className="px-3 py-3 text-right tabular-nums">
                            <div className="font-medium text-gray-900">{fmt(m.actual_sales_calls)}</div>
                            <div className="flex items-center justify-end gap-1 mt-0.5">
                              <PctBadge actual={m.actual_sales_calls} goal={m.goal_sales_calls} />
                              <MiniBar actual={m.actual_sales_calls} goal={m.goal_sales_calls} />
                            </div>
                          </td>
                          <td className="px-3 py-3 text-right font-medium text-gray-900 tabular-nums">{fmt(m.cases_sold)}</td>
                          <td className="px-3 py-3 text-right text-gray-600 tabular-nums">{m.trade_show_count}</td>
                          <td className="px-4 py-3 text-right">
                            <Link
                              to="/reports"
                              state={{ manufacturer_id: m.id }}
                              className="text-xs text-brand-600 hover:text-brand-700 font-medium hover:underline"
                            >
                              View →
                            </Link>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        );
      })()}
    </div>
  );
}
