import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api';
import { useUser } from '../context/UserContext';
import TeamEmailModal from '../components/TeamEmailModal';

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

function ProgressBar({ actual, goal }) {
  const p = pct(actual, goal);
  if (p === null) return <div className="w-full h-2 bg-gray-100 rounded-full" />;
  const color = p >= 100 ? 'bg-green-500' : p >= 70 ? 'bg-yellow-400' : 'bg-red-400';
  return (
    <div className="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
      <div className={`h-full rounded-full transition-all ${color}`} style={{ width: `${p}%` }} />
    </div>
  );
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

function SummaryCard({ label, value, sub, icon, accent }) {
  const accents = {
    amber: 'border-l-amber-400 bg-amber-50',
    blue: 'border-l-blue-400 bg-blue-50',
    green: 'border-l-green-400 bg-green-50',
    purple: 'border-l-purple-400 bg-purple-50',
    orange: 'border-l-orange-400 bg-orange-50',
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

export default function ManagerDashboard() {
  const { currentUser } = useUser();
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [quarter, setQuarter] = useState('');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showTeamEmail, setShowTeamEmail] = useState(false);
  const [cmTargets, setCmTargets] = useState([]);
  const [assignments, setAssignments] = useState({}); // key: `${userId}-${mfrId}` -> sales_calls
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState('');

  useEffect(() => {
    setLoading(true);
    const params = { year };
    if (quarter) params.quarter = quarter;
    api.getManagerDashboard(params).then(setData).finally(() => setLoading(false));
  }, [year, quarter]);

  useEffect(() => {
    const params = { year };
    if (quarter) params.quarter = quarter;
    api.getClientManagerTargets(params).then(setCmTargets).catch(() => setCmTargets([]));
  }, [year, quarter]);

  useEffect(() => {
    if (!quarter) { setAssignments({}); return; }
    api.getAllSalesTargets({ year, quarter }).then(rows => {
      const map = {};
      rows.forEach(r => { map[`${r.user_id}-${r.manufacturer_id}`] = r.sales_calls; });
      setAssignments(map);
    }).catch(() => setAssignments({}));
  }, [year, quarter]);

  async function saveAssignments() {
    if (!quarter || !data) return;
    setSaving(true);
    setSaveMsg('');
    try {
      const reps = data.teamPerformance;
      await Promise.all(
        cmTargets.flatMap(t =>
          reps.map(rep => api.upsertSalesTarget({
            user_id: rep.user_id,
            manufacturer_id: t.manufacturer_id,
            year: parseInt(year),
            quarter: parseInt(quarter),
            sales_calls: assignments[`${rep.user_id}-${t.manufacturer_id}`] || 0,
            campaigns: 0,
          }))
        )
      );
      setSaveMsg('Saved!');
      // Refresh dashboard totals
      const params = { year, quarter };
      api.getManagerDashboard(params).then(setData);
      setTimeout(() => setSaveMsg(''), 3000);
    } catch {
      setSaveMsg('Error saving');
    } finally {
      setSaving(false);
    }
  }

  const fmt = (n) => Number(n || 0).toLocaleString();

  const periodLabel = quarter
    ? `${year} ${QUARTERS.find(q => q.value === quarter)?.label}`
    : `${year} — Full Year`;

  return (
    <div className="p-6 space-y-6">
      {/* ── Header ──────────────────────────────────────────────────────────── */}
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-gray-900">Team Dashboard</h1>
          <p className="text-gray-500 text-sm">
            All reps combined — {loading ? '…' : periodLabel}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowTeamEmail(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium transition-colors shadow-sm"
          >
            ✉️ Team Email
          </button>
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
        const { summary, khStats, manufacturerActivity, teamPerformance } = data;
        return (
          <>
            {/* ── Overall KPIs ─────────────────────────────────────────────── */}
            <div>
              <h2 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3">Team Totals — All Manufacturers</h2>
              <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                <SummaryCard icon="🎯" label="Goal Sales Calls" value={fmt(summary.goal_calls)} accent="blue" />
                <SummaryCard icon="🤝" label="Actual Sales Calls" value={fmt(summary.actual_calls)}
                  sub={summary.goal_calls ? `${pct(summary.actual_calls, summary.goal_calls)}% of goal` : undefined} accent="green" />
                <SummaryCard icon="📦" label="Annual Cases Won" value={fmt(summary.cases_sold)} accent="orange" />
                <SummaryCard icon="📧" label="Marketing Campaigns" value={fmt(summary.campaigns)} accent="purple" />
                <SummaryCard icon="🎪" label="Trade Shows" value={fmt(summary.trade_shows)} accent="amber" />
              </div>
            </div>

            {/* ── Kraft Heinz KPIs ─────────────────────────────────────────── */}
            <div>
              <h2 className="text-xs font-semibold text-amber-600 uppercase tracking-wider mb-3">★ Kraft Heinz — Key Client</h2>
              <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                <SummaryCard icon="🎯" label="Goal Sales Calls" value={fmt(khStats.goal_calls)} sub="Kraft Heinz" accent="amber" />
                <SummaryCard icon="🤝" label="Actual Sales Calls" value={fmt(khStats.actual_calls)}
                  sub={khStats.goal_calls ? `${pct(khStats.actual_calls, khStats.goal_calls)}% of goal` : 'Kraft Heinz'} accent="amber" />
                <SummaryCard icon="📦" label="Annual Cases Won" value={fmt(khStats.cases_sold)} sub="Kraft Heinz" accent="amber" />
                <SummaryCard icon="📧" label="Campaigns" value={fmt(khStats.campaigns)} sub="Kraft Heinz" accent="amber" />
                <SummaryCard icon="🎪" label="Trade Shows" value={fmt(khStats.trade_shows)} sub="Kraft Heinz" accent="amber" />
              </div>
            </div>

            {/* ── Manufacturer Activity Table ───────────────────────────────── */}
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
              <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
                <h2 className="font-semibold text-gray-900">Manufacturer Activity — {periodLabel}</h2>
                <Link to="/reports" className="text-sm text-brand-600 hover:text-brand-700 font-medium">Client Reports →</Link>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-gray-50 border-b border-gray-200">
                      <th className="text-left px-4 py-3 font-medium text-gray-500 text-xs uppercase tracking-wide w-56">Manufacturer</th>
                      <th className="text-center px-3 py-3 font-medium text-gray-500 text-xs uppercase tracking-wide">Initiative</th>
                      <th className="text-center px-3 py-3 font-medium text-gray-500 text-xs uppercase tracking-wide">Tier</th>
                      <th className="text-right px-3 py-3 font-medium text-gray-500 text-xs uppercase tracking-wide">Goal Calls</th>
                      <th className="text-right px-3 py-3 font-medium text-gray-500 text-xs uppercase tracking-wide">Actual Calls</th>
                      <th className="text-right px-3 py-3 font-medium text-gray-500 text-xs uppercase tracking-wide">Annual Cases Won</th>
                      <th className="text-right px-3 py-3 font-medium text-gray-500 text-xs uppercase tracking-wide">Campaigns</th>
                      <th className="text-right px-4 py-3 font-medium text-gray-500 text-xs uppercase tracking-wide">Trade Shows</th>
                    </tr>
                  </thead>
                  <tbody>
                    {manufacturerActivity.map((m, idx) => {
                      const isKH = m.tier === 'KH';
                      const rowBg = isKH ? 'bg-amber-50 border-b border-amber-100' : idx % 2 === 0 ? 'border-b border-gray-50' : 'bg-gray-50/30 border-b border-gray-50';
                      const targetParams = new URLSearchParams({ year });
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
                              const targetParams2 = new URLSearchParams({ year });
                              if (quarter) targetParams2.set('quarter', quarter);
                              if (m.has_targets > 0) {
                                const all = m.targets_resolved === m.has_targets;
                                const some = m.targets_resolved > 0;
                                const color = all  ? 'bg-green-100 text-green-700 ring-1 ring-green-300 hover:bg-green-200'
                                            : some ? 'bg-yellow-100 text-yellow-700 ring-1 ring-yellow-300 hover:bg-yellow-200'
                                                   : 'bg-red-100 text-red-600 ring-1 ring-red-300 hover:bg-red-200';
                                const tip = `${m.has_targets} initiative${m.has_targets !== 1 ? 's' : ''} this quarter · ${m.targets_resolved} resolved (won/lost)`;
                                return (
                                  <Link
                                    to={`/operator-targets/${m.id}?${targetParams2}`}
                                    title={tip}
                                    className={`text-xs px-1.5 py-0.5 rounded-full font-medium transition-colors ${color}`}
                                  >
                                    🎯 {m.has_targets}
                                  </Link>
                                );
                              }
                              return (
                                <Link
                                  to={`/operator-targets/${m.id}?${targetParams2}`}
                                  title="No initiatives yet — click to add"
                                  className="text-xs px-1.5 py-0.5 rounded-full text-gray-300 ring-1 ring-dashed ring-gray-200 hover:ring-indigo-300 hover:text-indigo-400 transition-colors"
                                >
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
                          <td className="px-3 py-3 text-right text-gray-600 tabular-nums">{m.campaign_count}</td>
                          <td className="px-4 py-3 text-right text-gray-600 tabular-nums">{m.trade_show_count}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* ── Client Manager Targets — Assign to Reps ──────────────────── */}
            {cmTargets.length > 0 && (
              <div className="bg-white rounded-2xl shadow-sm border border-indigo-100 overflow-hidden">
                <div className="px-5 py-4 border-b border-indigo-100 bg-indigo-50 flex items-center justify-between flex-wrap gap-3">
                  <div>
                    <h2 className="font-semibold text-gray-900">⭐ Client Manager Targets — Assign to Reps</h2>
                    <p className="text-xs text-gray-500 mt-0.5">
                      {quarter
                        ? `Enter each rep's call allocation below, then click Save — totals will update Goal Calls.`
                        : 'Select a quarter above to assign targets to individual reps.'}
                    </p>
                  </div>
                  {quarter && (
                    <div className="flex items-center gap-3">
                      {saveMsg && (
                        <span className={`text-xs font-semibold ${saveMsg === 'Saved!' ? 'text-green-600' : 'text-red-500'}`}>
                          {saveMsg}
                        </span>
                      )}
                      <button
                        onClick={saveAssignments}
                        disabled={saving}
                        className="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium rounded-lg transition-colors disabled:opacity-50 shadow-sm"
                      >
                        {saving ? 'Saving…' : 'Save Assignments'}
                      </button>
                    </div>
                  )}
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50 border-b border-gray-200">
                      <tr>
                        <th className="px-4 py-2.5 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">Manufacturer</th>
                        <th className="px-3 py-2.5 text-center text-xs font-semibold text-gray-500 uppercase tracking-wide">Tier</th>
                        <th className="px-3 py-2.5 text-right text-xs font-semibold text-indigo-600 uppercase tracking-wide">CM Target</th>
                        {quarter
                          ? teamPerformance.map(rep => (
                              <th key={rep.user_id} className="px-2 py-2.5 text-center text-xs font-semibold text-gray-500 uppercase tracking-wide whitespace-nowrap">
                                {rep.name.split(' ')[0]}
                              </th>
                            ))
                          : <>
                              <th className="px-3 py-2.5 text-right text-xs font-semibold text-gray-500 uppercase tracking-wide">Case Target</th>
                              <th className="px-4 py-2.5 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">Notes</th>
                            </>
                        }
                        {quarter && <th className="px-3 py-2.5 text-right text-xs font-semibold text-gray-500 uppercase tracking-wide">Assigned</th>}
                        {quarter && <th className="px-4 py-2.5 text-right text-xs font-semibold text-gray-500 uppercase tracking-wide">Left</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {cmTargets.map(t => {
                        if (!quarter) {
                          return (
                            <tr key={t.id} className="border-b border-gray-50 hover:bg-gray-50">
                              <td className="px-4 py-2.5 font-medium text-gray-900">{t.manufacturer_name}</td>
                              <td className="px-3 py-2.5 text-center">
                                <span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${t.manufacturer_tier === 'KH' ? 'bg-amber-100 text-amber-800 border border-amber-300' : 'bg-blue-100 text-blue-700'}`}>
                                  {t.manufacturer_tier === 'KH' ? 'KH' : 'T1'}
                                </span>
                              </td>
                              <td className="px-3 py-2.5 text-right tabular-nums font-semibold text-indigo-700">{fmt(t.target_calls)}</td>
                              <td className="px-3 py-2.5 text-right tabular-nums text-green-700">{t.target_cases > 0 ? fmt(t.target_cases) : '—'}</td>
                              <td className="px-4 py-2.5 text-gray-500 text-xs">{t.notes || '—'}</td>
                            </tr>
                          );
                        }

                        const totalAssigned = teamPerformance.reduce((sum, rep) =>
                          sum + (assignments[`${rep.user_id}-${t.manufacturer_id}`] || 0), 0);
                        const remaining = t.target_calls - totalAssigned;
                        return (
                          <tr key={t.id} className="border-b border-gray-100 hover:bg-indigo-50/20">
                            <td className="px-4 py-2.5">
                              <div className="font-medium text-gray-900">{t.manufacturer_name}</div>
                              {t.notes && <div className="text-xs text-gray-400 mt-0.5">{t.notes}</div>}
                            </td>
                            <td className="px-3 py-2.5 text-center">
                              <span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${t.manufacturer_tier === 'KH' ? 'bg-amber-100 text-amber-800 border border-amber-300' : 'bg-blue-100 text-blue-700'}`}>
                                {t.manufacturer_tier === 'KH' ? 'KH' : 'T1'}
                              </span>
                            </td>
                            <td className="px-3 py-2.5 text-right font-bold text-indigo-700 tabular-nums">{fmt(t.target_calls)}</td>
                            {teamPerformance.map(rep => (
                              <td key={rep.user_id} className="px-2 py-2">
                                <input
                                  type="number"
                                  min="0"
                                  value={assignments[`${rep.user_id}-${t.manufacturer_id}`] ?? ''}
                                  placeholder="0"
                                  onChange={e => {
                                    const val = e.target.value === '' ? 0 : parseInt(e.target.value) || 0;
                                    setAssignments(prev => ({ ...prev, [`${rep.user_id}-${t.manufacturer_id}`]: val }));
                                  }}
                                  className="w-14 text-center text-sm border border-gray-200 rounded px-1 py-1 focus:outline-none focus:ring-2 focus:ring-indigo-300 focus:border-indigo-400 tabular-nums"
                                />
                              </td>
                            ))}
                            <td className={`px-3 py-2.5 text-right font-semibold tabular-nums ${totalAssigned === t.target_calls ? 'text-green-600' : totalAssigned > t.target_calls ? 'text-red-500' : 'text-gray-700'}`}>
                              {fmt(totalAssigned)}
                            </td>
                            <td className={`px-4 py-2.5 text-right font-medium tabular-nums text-sm ${remaining < 0 ? 'text-red-500' : remaining === 0 ? 'text-green-600' : 'text-amber-600'}`}>
                              {remaining === 0 ? '✓ Done' : remaining > 0 ? `${fmt(remaining)} left` : `${fmt(Math.abs(remaining))} over`}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                {!quarter && (
                  <div className="px-5 py-3 bg-amber-50 border-t border-amber-100 text-xs text-amber-700 font-medium">
                    ↑ Select a quarter in the filter above to distribute these targets to your reps.
                  </div>
                )}
              </div>
            )}

            {/* ── Team Performance Table ────────────────────────────────────── */}
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
              <div className="px-5 py-4 border-b border-gray-100">
                <h2 className="font-semibold text-gray-900">Rep Performance — {periodLabel}</h2>
                <p className="text-xs text-gray-500 mt-0.5">Goal calls from sales targets · Actual calls from team activities</p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-gray-50 border-b border-gray-200">
                      <th className="text-left px-4 py-3 font-medium text-gray-500 text-xs uppercase tracking-wide">Rep</th>
                      <th className="text-right px-3 py-3 font-medium text-gray-500 text-xs uppercase tracking-wide">Goal Calls</th>
                      <th className="text-right px-3 py-3 font-medium text-gray-500 text-xs uppercase tracking-wide">Actual Calls</th>
                      <th className="text-right px-3 py-3 font-medium text-gray-500 text-xs uppercase tracking-wide">Initiatives</th>
                      <th className="text-right px-3 py-3 font-medium text-gray-500 text-xs uppercase tracking-wide">Trade Shows</th>
                      <th className="px-4 py-3 font-medium text-gray-500 text-xs uppercase tracking-wide w-48">Progress</th>
                    </tr>
                  </thead>
                  <tbody>
                    {teamPerformance.map((rep, idx) => {
                      const p = pct(rep.actual_calls, rep.goal_calls);
                      const rowBg = idx % 2 === 0 ? 'border-b border-gray-50' : 'bg-gray-50/30 border-b border-gray-50';
                      return (
                        <tr key={rep.user_id} className={`hover:bg-blue-50/40 transition-colors ${rowBg}`}>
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
                              <div className={`text-xs font-semibold mt-0.5 ${p >= 100 ? 'text-green-600' : p >= 70 ? 'text-yellow-600' : 'text-red-500'}`}>
                                {p}%
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-3 text-center tabular-nums">
                            {rep.initiatives > 0 ? (() => {
                              const all = rep.initiatives_resolved === rep.initiatives;
                              const some = rep.initiatives_resolved > 0;
                              const color = all  ? 'bg-green-100 text-green-700 ring-1 ring-green-300'
                                          : some ? 'bg-yellow-100 text-yellow-700 ring-1 ring-yellow-300'
                                                 : 'bg-red-100 text-red-600 ring-1 ring-red-300';
                              const tip = `${rep.initiatives} initiatives · ${rep.initiatives_resolved} resolved`;
                              return (
                                <Link
                                  to={`/initiatives?user_id=${rep.user_id}&year=${year}${quarter ? `&quarter=${quarter}` : ''}`}
                                  title={tip}
                                  className={`text-xs px-2 py-0.5 rounded-full font-medium transition-colors hover:opacity-80 ${color}`}
                                >
                                  🎯 {rep.initiatives}
                                </Link>
                              );
                            })() : (
                              <span className="text-gray-300">—</span>
                            )}
                          </td>
                          <td className="px-3 py-3 text-right text-gray-600 tabular-nums">{fmt(rep.trade_shows)}</td>
                          <td className="px-4 py-3 w-48">
                            <ProgressBar actual={rep.actual_calls} goal={rep.goal_calls} />
                          </td>
                        </tr>
                      );
                    })}
                    {teamPerformance.length === 0 && (
                      <tr>
                        <td colSpan={6} className="px-4 py-8 text-center text-gray-400">No rep data available</td>
                      </tr>
                    )}
                  </tbody>
                  {teamPerformance.length > 1 && (() => {
                    const totalGoal = teamPerformance.reduce((s, r) => s + r.goal_calls, 0);
                    const totalInitiatives = teamPerformance.reduce((s, r) => s + (r.initiatives || 0), 0);
                    // actual_calls is a shared team total (not per-rep), take from first row
                    const teamActual = teamPerformance[0]?.actual_calls ?? 0;
                    const teamTS = teamPerformance[0]?.trade_shows ?? 0;
                    return (
                      <tfoot>
                        <tr className="bg-gray-50 border-t-2 border-gray-200 font-semibold">
                          <td className="px-4 py-3 text-gray-700">Team Total</td>
                          <td className="px-3 py-3 text-right text-gray-700 tabular-nums">{fmt(totalGoal)}</td>
                          <td className="px-3 py-3 text-right tabular-nums">
                            <div className="text-gray-900">{fmt(teamActual)}</div>
                            {totalGoal > 0 && (
                              <div className={`text-xs font-semibold mt-0.5 ${pct(teamActual, totalGoal) >= 100 ? 'text-green-600' : pct(teamActual, totalGoal) >= 70 ? 'text-yellow-600' : 'text-red-500'}`}>
                                {pct(teamActual, totalGoal)}%
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-3 text-right text-indigo-700 tabular-nums font-semibold">{totalInitiatives > 0 ? `🎯 ${totalInitiatives}` : '—'}</td>
                          <td className="px-3 py-3 text-right text-gray-700 tabular-nums">{fmt(teamTS)}</td>
                          <td className="px-4 py-3">
                            <ProgressBar actual={teamActual} goal={totalGoal} />
                          </td>
                        </tr>
                      </tfoot>
                    );
                  })()}
                </table>
              </div>
            </div>
          </>
        );
      })()}

      {/* ── Team Email Modal ─────────────────────────────────────────────── */}
      {showTeamEmail && (
        <TeamEmailModal
          authorId={currentUser?.id}
          divisionId={currentUser?.division_id}
          onClose={() => setShowTeamEmail(false)}
        />
      )}
    </div>
  );
}
