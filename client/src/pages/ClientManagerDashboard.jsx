import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useUser } from '../context/UserContext';
import TeamEmailModal from '../components/TeamEmailModal';

const YEARS    = [2025, 2026, 2027];
const QUARTERS = [
  { value: '',  label: 'All Year' },
  { value: '1', label: 'Q1 (Jan–Mar)' },
  { value: '2', label: 'Q2 (Apr–Jun)' },
  { value: '3', label: 'Q3 (Jul–Sep)' },
  { value: '4', label: 'Q4 (Oct–Dec)' },
];

const TIER_COLOR = {
  KH: 'bg-amber-100 text-amber-800 border border-amber-300 font-bold',
  1:  'bg-blue-100 text-blue-700',
};

function fmt(n) { return Number(n || 0).toLocaleString(); }

function pct(actual, goal) {
  if (!goal) return null;
  return Math.min(200, Math.round((actual / goal) * 100));
}

function ProgressBar({ actual, goal, height = 'h-2' }) {
  const p = pct(actual, goal);
  if (p === null) return <div className={`w-full ${height} bg-gray-100 rounded-full`} />;
  const color = p >= 100 ? 'bg-green-500' : p >= 70 ? 'bg-yellow-400' : 'bg-red-400';
  return (
    <div className={`w-full ${height} bg-gray-100 rounded-full overflow-hidden`}>
      <div className={`h-full rounded-full transition-all ${color}`} style={{ width: `${Math.min(p, 100)}%` }} />
    </div>
  );
}

function SummaryCard({ label, actual, target, icon, accent, unit = '' }) {
  const accents = {
    amber:  'border-l-amber-400 bg-amber-50',
    blue:   'border-l-blue-400 bg-blue-50',
    green:  'border-l-green-400 bg-green-50',
    purple: 'border-l-purple-400 bg-purple-50',
    orange: 'border-l-orange-400 bg-orange-50',
    indigo: 'border-l-indigo-400 bg-indigo-50',
  };
  const p = pct(actual, target);
  return (
    <div className={`rounded-xl border-l-4 p-4 shadow-sm ${accents[accent] || accents.blue}`}>
      <div className="flex items-center justify-between mb-1">
        <span className="text-lg">{icon}</span>
        {target > 0 && <span className={`text-xs font-semibold ${p >= 100 ? 'text-green-600' : p >= 70 ? 'text-yellow-600' : 'text-red-500'}`}>{p}%</span>}
      </div>
      <div className="text-2xl font-bold text-gray-900">{fmt(actual)}{unit}</div>
      <div className="text-xs text-gray-600 mt-0.5">{label}</div>
      {target > 0 && (
        <div className="mt-2">
          <ProgressBar actual={actual} goal={target} />
          <div className="text-xs text-gray-400 mt-1">Target: {fmt(target)}{unit}</div>
        </div>
      )}
    </div>
  );
}

export default function ClientManagerDashboard() {
  const { currentUser } = useUser();
  const [year, setYear]       = useState(String(new Date().getFullYear()));
  const [quarter, setQuarter] = useState('');
  const [data, setData]       = useState(null);
  const [loading, setLoading] = useState(true);
  const [showTeamEmail, setShowTeamEmail] = useState(false);

  useEffect(() => {
    setLoading(true);
    const params = { year };
    if (quarter) params.quarter = quarter;
    api.getClientManagerDashboard(params).then(setData).finally(() => setLoading(false));
  }, [year, quarter]);

  const periodLabel = quarter
    ? `${year} ${QUARTERS.find(q => q.value === quarter)?.label}`
    : `${year} — Full Year`;

  return (
    <div className="p-6 space-y-6">

      {/* ── Header ────────────────────────────────────────────────────────── */}
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <div className="flex items-center gap-2 mb-0.5">
            <span className="text-2xl">⭐</span>
            <h1 className="text-2xl font-bold text-gray-900">Client Manager Dashboard</h1>
          </div>
          <p className="text-gray-500 text-sm">
            Sarah Mitchell — KH &amp; Tier 1 Accounts · {loading ? '…' : periodLabel}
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
            to="/client-manager-targets"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-sm font-medium transition-colors shadow-sm"
          >
            📐 Set Targets
          </Link>
          <Link
            to="/client-manager-reports"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-300 hover:border-brand-400 text-gray-700 hover:text-brand-700 text-sm font-medium transition-colors"
          >
            📊 Revenue Reports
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

      {loading && <div className="text-gray-400 text-sm py-8 text-center">Loading dashboard…</div>}
      {!loading && !data && <div className="p-8 text-red-500">Failed to load dashboard.</div>}

      {!loading && data && (() => {
        const s = data.summary;
        return (
          <>
            {/* ── Summary Cards ─────────────────────────────────────────── */}
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
              <SummaryCard label="Cases Sold"      actual={s.cases_sold}   target={s.target_cases} icon="📦" accent="green"  />
              <SummaryCard label="Pipeline Cases"  actual={s.pipeline_cases} target={0}             icon="📈" accent="blue"   />
              <SummaryCard label="Operator Calls"  actual={s.actual_calls} target={s.target_calls}  icon="📞" accent="indigo" />
              <SummaryCard label="Campaigns Sent"  actual={s.campaigns}    target={0}               icon="📧" accent="purple" />
              <SummaryCard label="Trade Shows"     actual={s.trade_shows}  target={0}               icon="🎪" accent="amber"  />
            </div>

            {/* ── Manufacturer Performance ───────────────────────────────── */}
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
              <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
                <h2 className="font-semibold text-gray-900">KH &amp; Tier 1 — Performance</h2>
                <span className="text-xs text-gray-400">{data.manufacturerActivity.length} manufacturers</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 border-b border-gray-100">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">Manufacturer</th>
                      <th className="px-3 py-3 text-center text-xs font-semibold text-gray-500 uppercase tracking-wide">Tier</th>
                      <th className="px-3 py-3 text-right text-xs font-semibold text-gray-500 uppercase tracking-wide">Calls</th>
                      <th className="px-3 py-3 text-right text-xs font-semibold text-gray-500 uppercase tracking-wide">Target</th>
                      <th className="px-3 py-3 text-right text-xs font-semibold text-gray-500 uppercase tracking-wide">Cases Sold</th>
                      <th className="px-3 py-3 text-right text-xs font-semibold text-gray-500 uppercase tracking-wide">Pipeline</th>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide w-32">Call %</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.manufacturerActivity.map((m, i) => {
                      const callPct = pct(m.actual_calls, m.target_calls);
                      return (
                        <tr key={m.id} className={`border-b border-gray-50 hover:bg-gray-50 ${i === 0 && m.tier === 'KH' ? 'bg-amber-50/40' : ''}`}>
                          <td className="px-4 py-3 font-medium text-gray-900">{m.name}</td>
                          <td className="px-3 py-3 text-center">
                            <span className={`text-xs px-2 py-0.5 rounded-full ${TIER_COLOR[m.tier] || 'bg-gray-100 text-gray-600'}`}>
                              {m.tier === 'KH' ? 'KH' : `T${m.tier}`}
                            </span>
                          </td>
                          <td className="px-3 py-3 text-right tabular-nums text-gray-700">{fmt(m.actual_calls)}</td>
                          <td className="px-3 py-3 text-right tabular-nums text-gray-400">{m.target_calls > 0 ? fmt(m.target_calls) : '—'}</td>
                          <td className="px-3 py-3 text-right tabular-nums font-semibold text-green-700">{fmt(m.cases_sold)}</td>
                          <td className="px-3 py-3 text-right tabular-nums text-blue-600">{fmt(m.pipeline_cases)}</td>
                          <td className="px-4 py-3">
                            {m.target_calls > 0 ? (
                              <div className="flex items-center gap-2">
                                <ProgressBar actual={m.actual_calls} goal={m.target_calls} />
                                <span className={`text-xs w-10 text-right font-semibold ${callPct >= 100 ? 'text-green-600' : callPct >= 70 ? 'text-yellow-600' : 'text-red-500'}`}>
                                  {callPct}%
                                </span>
                              </div>
                            ) : (
                              <span className="text-xs text-gray-300">no target</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot className="bg-gray-50 border-t border-gray-200">
                    <tr>
                      <td className="px-4 py-3 font-semibold text-gray-900" colSpan={2}>Total</td>
                      <td className="px-3 py-3 text-right tabular-nums font-semibold text-gray-900">{fmt(s.actual_calls)}</td>
                      <td className="px-3 py-3 text-right tabular-nums text-gray-500">{s.target_calls > 0 ? fmt(s.target_calls) : '—'}</td>
                      <td className="px-3 py-3 text-right tabular-nums font-bold text-green-700">{fmt(s.cases_sold)}</td>
                      <td className="px-3 py-3 text-right tabular-nums font-semibold text-blue-600">{fmt(s.pipeline_cases)}</td>
                      <td className="px-4 py-3" />
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>

            {/* ── Team Performance ──────────────────────────────────────── */}
            {data.teamPerformance.length > 0 && (
              <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
                <div className="px-5 py-4 border-b border-gray-100">
                  <h2 className="font-semibold text-gray-900">Team Performance — KH &amp; T1 Calls</h2>
                  <p className="text-xs text-gray-500 mt-0.5">Sales reps ranked by KH + Tier 1 operator calls this period</p>
                </div>
                <div className="divide-y divide-gray-50">
                  {data.teamPerformance.map((rep, i) => {
                    const maxCalls = Math.max(...data.teamPerformance.map(r => r.kh_t1_calls), 1);
                    const barPct   = Math.round((rep.kh_t1_calls / maxCalls) * 100);
                    return (
                      <div key={rep.user_id} className="px-5 py-3 flex items-center gap-4">
                        <span className="text-lg font-bold text-gray-300 w-6 text-right shrink-0">{i + 1}</span>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between mb-1">
                            <span className="text-sm font-medium text-gray-900">{rep.name}</span>
                            <span className="text-xs text-gray-500">{rep.division_name || '—'}</span>
                          </div>
                          <div className="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
                            <div className="h-full bg-indigo-500 rounded-full" style={{ width: `${barPct}%` }} />
                          </div>
                        </div>
                        <div className="text-right shrink-0 w-16">
                          <div className="text-sm font-bold tabular-nums text-gray-900">{fmt(rep.kh_t1_calls)}</div>
                          <div className="text-xs text-gray-400">{fmt(rep.total_calls)} total</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* ── Quarterly Revenue Snapshot ────────────────────────────── */}
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
              <div className="px-5 py-4 border-b border-gray-100">
                <h2 className="font-semibold text-gray-900">{year} — Quarterly Revenue (Cases Sold)</h2>
              </div>
              <div className="grid grid-cols-4 divide-x divide-gray-100">
                {data.quarterlyRevenue.map(q => (
                  <div key={q.quarter} className={`p-4 ${q.quarter === parseInt(quarter) ? 'bg-indigo-50' : ''}`}>
                    <div className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">{q.label}</div>
                    {q.manufacturers.filter(m => m.cases > 0).length === 0 ? (
                      <div className="text-xs text-gray-300">No sales</div>
                    ) : (
                      <div className="space-y-1.5">
                        {q.manufacturers.filter(m => m.cases > 0).map(m => (
                          <div key={m.id} className="flex items-center justify-between gap-2">
                            <span className="text-xs text-gray-600 truncate">{m.name}</span>
                            <span className="text-xs font-semibold tabular-nums text-green-700">{fmt(m.cases)}</span>
                          </div>
                        ))}
                        <div className="border-t border-gray-100 pt-1.5 flex items-center justify-between">
                          <span className="text-xs font-semibold text-gray-700">Total</span>
                          <span className="text-xs font-bold tabular-nums text-gray-900">{fmt(q.total)}</span>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </>
        );
      })()}

      {/* ── Team Email Modal ────────────────────────────────────────────── */}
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
