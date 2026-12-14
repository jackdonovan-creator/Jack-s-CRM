import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useUser } from '../context/UserContext';
import TeamEmailModal from '../components/TeamEmailModal';
import { DIVISION_DUMMY_DATA } from '../data/divisionDummyData';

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

  // Division view state
  const [viewMode, setViewMode]         = useState('manufacturer'); // 'manufacturer' | 'division'
  const [divisionRows, setDivisionRows] = useState([]);
  const [divLoading, setDivLoading]     = useState(false);
  const [selectedDivision, setSelectedDivision] = useState(null);
  const [divModalData, setDivModalData]         = useState(null);

  useEffect(() => {
    setLoading(true);
    const params = { year };
    if (quarter) params.quarter = quarter;
    api.getClientManagerDashboard(params).then(setData).finally(() => setLoading(false));
  }, [year, quarter]);

  useEffect(() => {
    if (viewMode !== 'division') return;
    setDivLoading(true);
    const params = { year };
    if (quarter) params.quarter = quarter;
    api.getClientManagerDivisions(params)
      .then(d => setDivisionRows(d.divisions || []))
      .finally(() => setDivLoading(false));
  }, [year, quarter, viewMode]);

  const openDivisionModal = useCallback((row) => {
    setSelectedDivision(row);
    const dummy = DIVISION_DUMMY_DATA[row.name] || null;
    setDivModalData(dummy);
  }, []);

  const closeDivisionModal = useCallback(() => {
    setSelectedDivision(null);
    setDivModalData(null);
  }, []);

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
            <h1 className="text-2xl font-semibold tracking-tight text-gray-900">Client Manager Dashboard</h1>
          </div>
          <p className="text-gray-500 text-sm">
            Sarah Mitchell — KH &amp; Tier 1 Accounts · {loading ? '…' : periodLabel}
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center bg-gray-100 rounded-lg p-0.5">
            <button
              onClick={() => setViewMode('manufacturer')}
              className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${viewMode === 'manufacturer' ? 'bg-white shadow-sm text-gray-900' : 'text-gray-500 hover:text-gray-700'}`}
            >
              Manufacturer
            </button>
            <button
              onClick={() => setViewMode('division')}
              className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${viewMode === 'division' ? 'bg-white shadow-sm text-gray-900' : 'text-gray-500 hover:text-gray-700'}`}
            >
              By Division
            </button>
          </div>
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

      {/* ── Division View ─────────────────────────────────────────────── */}
      {viewMode === 'division' && (
        <div className="space-y-4">
          {divLoading && <div className="text-gray-400 text-sm py-8 text-center">Loading division data…</div>}
          {!divLoading && (
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
              <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
                <div>
                  <h2 className="font-semibold text-gray-900">KH &amp; T1 Performance — By Division</h2>
                  <p className="text-xs text-gray-500 mt-0.5">Double-click a row to view the division dashboard · {periodLabel}</p>
                </div>
                <span className="text-xs text-gray-400">{divisionRows.length} divisions</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 border-b border-gray-100">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">Division</th>
                      <th className="px-3 py-3 text-center text-xs font-semibold text-gray-500 uppercase tracking-wide">Reps</th>
                      <th className="px-3 py-3 text-right text-xs font-semibold text-gray-500 uppercase tracking-wide">KH/T1 Calls</th>
                      <th className="px-3 py-3 text-right text-xs font-semibold text-gray-500 uppercase tracking-wide">Goal Calls</th>
                      <th className="px-3 py-3 text-right text-xs font-semibold text-gray-500 uppercase tracking-wide">Annual Cases Won</th>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide w-32">Call Attainment</th>
                    </tr>
                  </thead>
                  <tbody>
                    {divisionRows.map((row, i) => {
                      const dummy = DIVISION_DUMMY_DATA[row.name];
                      const khT1Mfr = dummy
                        ? dummy.manufacturerActivity.filter(m => m.tier === 'KH' || m.tier === '1')
                        : [];
                      const goalCalls = khT1Mfr.reduce((s, m) => s + (m.goal_sales_calls || 0), 0);
                      const casesSold = khT1Mfr.reduce((s, m) => s + (m.cases_sold || 0), 0);
                      const attainPct = goalCalls > 0 ? Math.min(200, Math.round((row.kh_t1_calls / goalCalls) * 100)) : null;
                      const attainColor = attainPct == null ? '' : attainPct >= 100 ? 'text-green-600' : attainPct >= 70 ? 'text-yellow-600' : 'text-red-500';
                      return (
                        <tr
                          key={row.division_id}
                          onDoubleClick={() => openDivisionModal(row)}
                          className={`border-b border-gray-50 hover:bg-indigo-50/40 cursor-pointer transition-colors select-none ${i % 2 === 0 ? '' : 'bg-gray-50/30'}`}
                          title="Double-click to view division dashboard"
                        >
                          <td className="px-4 py-3">
                            <div className="font-medium text-gray-900">{row.name}</div>
                            {row.city && <div className="text-xs text-gray-400">{row.city}</div>}
                          </td>
                          <td className="px-3 py-3 text-center tabular-nums text-gray-600">{row.rep_count}</td>
                          <td className="px-3 py-3 text-right tabular-nums font-semibold text-gray-900">{fmt(row.kh_t1_calls)}</td>
                          <td className="px-3 py-3 text-right tabular-nums text-gray-400">{goalCalls > 0 ? fmt(goalCalls) : '—'}</td>
                          <td className="px-3 py-3 text-right tabular-nums font-semibold text-green-700">{casesSold > 0 ? fmt(casesSold) : '—'}</td>
                          <td className="px-4 py-3">
                            {attainPct != null ? (
                              <div className="flex items-center gap-2">
                                <div className="flex-1 h-2 bg-gray-100 rounded-full overflow-hidden">
                                  <div
                                    className={`h-full rounded-full ${attainPct >= 100 ? 'bg-green-500' : attainPct >= 70 ? 'bg-yellow-400' : 'bg-red-400'}`}
                                    style={{ width: `${Math.min(attainPct, 100)}%` }}
                                  />
                                </div>
                                <span className={`text-xs w-10 text-right font-semibold ${attainColor}`}>{attainPct}%</span>
                              </div>
                            ) : (
                              <span className="text-xs text-gray-300">no target</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                    {divisionRows.length === 0 && (
                      <tr>
                        <td colSpan={6} className="px-4 py-8 text-center text-gray-400">No division data available.</td>
                      </tr>
                    )}
                  </tbody>
                  {divisionRows.length > 0 && (() => {
                    const totalCalls = divisionRows.reduce((s, r) => s + r.kh_t1_calls, 0);
                    const totalGoal = divisionRows.reduce((s, r) => {
                      const d = DIVISION_DUMMY_DATA[r.name];
                      if (!d) return s;
                      return s + d.manufacturerActivity.filter(m => m.tier === 'KH' || m.tier === '1').reduce((ss, m) => ss + (m.goal_sales_calls || 0), 0);
                    }, 0);
                    const totalCases = divisionRows.reduce((s, r) => {
                      const d = DIVISION_DUMMY_DATA[r.name];
                      if (!d) return s;
                      return s + d.manufacturerActivity.filter(m => m.tier === 'KH' || m.tier === '1').reduce((ss, m) => ss + (m.cases_sold || 0), 0);
                    }, 0);
                    return (
                      <tfoot className="bg-gray-50 border-t border-gray-200">
                        <tr>
                          <td className="px-4 py-3 font-semibold text-gray-900">Total</td>
                          <td className="px-3 py-3 text-center tabular-nums font-semibold text-gray-900">{divisionRows.reduce((s, r) => s + r.rep_count, 0)}</td>
                          <td className="px-3 py-3 text-right tabular-nums font-bold text-gray-900">{fmt(totalCalls)}</td>
                          <td className="px-3 py-3 text-right tabular-nums text-gray-500">{totalGoal > 0 ? fmt(totalGoal) : '—'}</td>
                          <td className="px-3 py-3 text-right tabular-nums font-bold text-green-700">{totalCases > 0 ? fmt(totalCases) : '—'}</td>
                          <td className="px-4 py-3" />
                        </tr>
                      </tfoot>
                    );
                  })()}
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── Manufacturer View ─────────────────────────────────────────────── */}
      {viewMode === 'manufacturer' && !loading && data && (() => {
        const s = data.summary;
        return (
          <>
            {/* ── Summary Cards ─────────────────────────────────────────── */}
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
              <SummaryCard label="Annual Cases Won" actual={s.cases_sold}   target={s.target_cases} icon="📦" accent="green"  />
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
                      <th className="px-3 py-3 text-right text-xs font-semibold text-gray-500 uppercase tracking-wide">Annual Cases Won</th>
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
                <h2 className="font-semibold text-gray-900">{year} — Quarterly Revenue (Annual Cases Won)</h2>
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

      {/* ── Division Drill-Down Modal ─────────────────────────────────── */}
      {selectedDivision && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 p-4 pt-6 overflow-y-auto"
          onClick={(e) => { if (e.target === e.currentTarget) closeDivisionModal(); }}
        >
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl mb-8">
            {/* Header */}
            <div className="px-6 py-5 border-b border-gray-100 flex items-start justify-between bg-gray-50 rounded-t-2xl">
              <div>
                <div className="flex items-center gap-2 mb-0.5">
                  <span className="text-xl">🏙️</span>
                  <h2 className="text-xl font-bold text-gray-900">KH &amp; T1 Dashboard — {selectedDivision.name}</h2>
                </div>
                <p className="text-xs text-gray-500">{selectedDivision.rep_count} reps · {selectedDivision.city || 'Division'} · {periodLabel}</p>
              </div>
              <button onClick={closeDivisionModal} className="text-gray-400 hover:text-gray-700 text-2xl leading-none ml-4">×</button>
            </div>

            {!divModalData ? (
              <div className="p-8 text-center text-gray-400 text-sm">No data available for this division.</div>
            ) : (() => {
              const khT1Mfr = divModalData.manufacturerActivity.filter(m => m.tier === 'KH' || m.tier === '1');
              const khEntry = divModalData.manufacturerActivity.find(m => m.tier === 'KH');
              const khT1GoalCalls  = khT1Mfr.reduce((s, m) => s + (m.goal_sales_calls || 0), 0);
              const khT1ActlCalls  = khT1Mfr.reduce((s, m) => s + (m.actual_sales_calls || 0), 0);
              const khT1CasesSold  = khT1Mfr.reduce((s, m) => s + (m.cases_sold || 0), 0);
              return (
                <div className="p-6 space-y-6">
                  {/* KPI strip */}
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    {[
                      { icon: '🎯', label: 'Goal Calls (KH+T1)',  value: fmt(khT1GoalCalls),                          accent: 'blue'   },
                      { icon: '📞', label: 'Actual Calls (KH+T1)', value: fmt(selectedDivision.kh_t1_calls || khT1ActlCalls),
                        sub: khT1GoalCalls ? `${Math.min(200, Math.round(((selectedDivision.kh_t1_calls || khT1ActlCalls) / khT1GoalCalls) * 100))}% of goal` : undefined,
                        accent: 'indigo' },
                      { icon: '📦', label: 'Annual Cases Won (KH+T1)',  value: fmt(khT1CasesSold),                          accent: 'green'  },
                      { icon: '👥', label: 'Reps',                value: selectedDivision.rep_count,                  accent: 'purple' },
                    ].map(({ icon, label, value, sub, accent }) => {
                      const accents = { blue: 'border-l-blue-400 bg-blue-50', indigo: 'border-l-indigo-400 bg-indigo-50', green: 'border-l-green-400 bg-green-50', purple: 'border-l-purple-400 bg-purple-50' };
                      return (
                        <div key={label} className={`rounded-xl border-l-4 p-4 shadow-sm ${accents[accent]}`}>
                          <div className="text-lg mb-1">{icon}</div>
                          <div className="text-2xl font-bold text-gray-900">{value}</div>
                          <div className="text-xs text-gray-600 mt-0.5">{label}</div>
                          {sub && <div className="text-xs text-gray-400 mt-1">{sub}</div>}
                        </div>
                      );
                    })}
                  </div>

                  {/* KH Highlight */}
                  {khEntry && (
                    <div className="bg-amber-50 border border-amber-200 rounded-xl px-5 py-4">
                      <div className="text-xs font-semibold text-amber-700 uppercase tracking-wider mb-2">★ Kraft Heinz — Key Client</div>
                      <div className="grid grid-cols-3 gap-4">
                        <div><div className="text-lg font-bold text-amber-900">{fmt(khEntry.goal_sales_calls)}</div><div className="text-xs text-amber-700">Goal Calls</div></div>
                        <div><div className="text-lg font-bold text-amber-900">{fmt(khEntry.actual_sales_calls)}</div><div className="text-xs text-amber-700">Actual Calls</div></div>
                        <div><div className="text-lg font-bold text-amber-900">{fmt(khEntry.cases_sold)}</div><div className="text-xs text-amber-700">Annual Cases Won</div></div>
                      </div>
                    </div>
                  )}

                  {/* KH & T1 Manufacturer Table */}
                  <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
                    <div className="px-5 py-4 border-b border-gray-100">
                      <h3 className="font-semibold text-gray-900">KH &amp; Tier 1 — Manufacturer Activity</h3>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead className="bg-gray-50 border-b border-gray-100">
                          <tr>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">Manufacturer</th>
                            <th className="px-3 py-3 text-center text-xs font-semibold text-gray-500 uppercase tracking-wide">Tier</th>
                            <th className="px-3 py-3 text-right text-xs font-semibold text-gray-500 uppercase tracking-wide">Goal Calls</th>
                            <th className="px-3 py-3 text-right text-xs font-semibold text-gray-500 uppercase tracking-wide">Actual Calls</th>
                            <th className="px-3 py-3 text-right text-xs font-semibold text-gray-500 uppercase tracking-wide">Annual Cases Won</th>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide w-28">Attainment</th>
                          </tr>
                        </thead>
                        <tbody>
                          {khT1Mfr.map((m, idx) => {
                            const isKH = m.tier === 'KH';
                            const p = m.goal_sales_calls > 0 ? Math.min(200, Math.round((m.actual_sales_calls / m.goal_sales_calls) * 100)) : null;
                            return (
                              <tr key={m.id || idx} className={`border-b border-gray-50 ${isKH ? 'bg-amber-50/40' : idx % 2 === 0 ? '' : 'bg-gray-50/30'}`}>
                                <td className="px-4 py-3 font-medium text-gray-900">
                                  {isKH && <span className="text-amber-500 mr-1">★</span>}{m.name}
                                </td>
                                <td className="px-3 py-3 text-center">
                                  <span className={`text-xs px-2 py-0.5 rounded-full ${isKH ? 'bg-amber-100 text-amber-800 border border-amber-300 font-bold' : 'bg-blue-100 text-blue-700'}`}>
                                    {isKH ? 'KH' : 'T1'}
                                  </span>
                                </td>
                                <td className="px-3 py-3 text-right tabular-nums text-gray-600">{fmt(m.goal_sales_calls)}</td>
                                <td className="px-3 py-3 text-right tabular-nums font-semibold text-gray-900">{fmt(m.actual_sales_calls)}</td>
                                <td className="px-3 py-3 text-right tabular-nums font-semibold text-green-700">{fmt(m.cases_sold)}</td>
                                <td className="px-4 py-3">
                                  {p != null ? (
                                    <div className="flex items-center gap-2">
                                      <div className="flex-1 h-2 bg-gray-100 rounded-full overflow-hidden">
                                        <div className={`h-full rounded-full ${p >= 100 ? 'bg-green-500' : p >= 70 ? 'bg-yellow-400' : 'bg-red-400'}`} style={{ width: `${Math.min(p, 100)}%` }} />
                                      </div>
                                      <span className={`text-xs w-9 text-right font-semibold ${p >= 100 ? 'text-green-600' : p >= 70 ? 'text-yellow-600' : 'text-red-500'}`}>{p}%</span>
                                    </div>
                                  ) : <span className="text-xs text-gray-300">—</span>}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                        <tfoot className="bg-gray-50 border-t border-gray-200">
                          <tr>
                            <td className="px-4 py-3 font-semibold text-gray-900" colSpan={2}>Total</td>
                            <td className="px-3 py-3 text-right tabular-nums text-gray-500">{fmt(khT1GoalCalls)}</td>
                            <td className="px-3 py-3 text-right tabular-nums font-bold text-gray-900">{fmt(khT1ActlCalls)}</td>
                            <td className="px-3 py-3 text-right tabular-nums font-bold text-green-700">{fmt(khT1CasesSold)}</td>
                            <td className="px-4 py-3" />
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  </div>

                  {/* Team Performance */}
                  {divModalData.teamPerformance.length > 0 && (
                    <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
                      <div className="px-5 py-4 border-b border-gray-100">
                        <h3 className="font-semibold text-gray-900">Team Performance</h3>
                        <p className="text-xs text-gray-500 mt-0.5">Goal calls vs. actual calls for reps in this division</p>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                          <thead className="bg-gray-50 border-b border-gray-100">
                            <tr>
                              <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">Rep</th>
                              <th className="px-3 py-3 text-right text-xs font-semibold text-gray-500 uppercase tracking-wide">Goal Calls</th>
                              <th className="px-3 py-3 text-right text-xs font-semibold text-gray-500 uppercase tracking-wide">Actual Calls</th>
                              <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide w-36">Progress</th>
                            </tr>
                          </thead>
                          <tbody>
                            {divModalData.teamPerformance.map((rep, idx) => {
                              const p = rep.goal_calls > 0 ? Math.min(200, Math.round((rep.actual_calls / rep.goal_calls) * 100)) : null;
                              return (
                                <tr key={rep.user_id || idx} className={`border-b border-gray-50 ${idx % 2 === 0 ? '' : 'bg-gray-50/30'}`}>
                                  <td className="px-4 py-3 font-medium text-gray-800">
                                    <span className="mr-2 text-gray-300 font-bold text-base">{idx + 1}</span>{rep.name}
                                  </td>
                                  <td className="px-3 py-3 text-right tabular-nums text-gray-500">{fmt(rep.goal_calls)}</td>
                                  <td className="px-3 py-3 text-right tabular-nums font-semibold text-gray-900">
                                    {fmt(rep.actual_calls)}
                                    {p != null && <div className={`text-xs font-semibold mt-0.5 ${p >= 100 ? 'text-green-600' : p >= 70 ? 'text-yellow-600' : 'text-red-500'}`}>{p}%</div>}
                                  </td>
                                  <td className="px-4 py-3 w-36">
                                    <div className="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
                                      {p != null && <div className={`h-full rounded-full ${p >= 100 ? 'bg-green-500' : p >= 70 ? 'bg-yellow-400' : 'bg-red-400'}`} style={{ width: `${Math.min(p, 100)}%` }} />}
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
        </div>
      )}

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
