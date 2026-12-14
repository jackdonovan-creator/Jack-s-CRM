import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';

const YEARS    = [2025, 2026, 2027];
const QUARTERS = [
  { value: '',  label: 'All Year' },
  { value: '1', label: 'Q1' },
  { value: '2', label: 'Q2' },
  { value: '3', label: 'Q3' },
  { value: '4', label: 'Q4' },
];
const Q_FULL = { 1: 'Q1 (Jan–Mar)', 2: 'Q2 (Apr–Jun)', 3: 'Q3 (Jul–Sep)', 4: 'Q4 (Oct–Dec)' };

function fmt(n) { return Number(n || 0).toLocaleString(); }
function fmtPct(n) { return n == null ? '—' : `${n}%`; }

function pct(actual, goal) {
  if (!goal) return null;
  return Math.min(200, Math.round((actual / goal) * 100));
}

function Bar({ value, max, color = 'bg-brand-500' }) {
  const p = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div className="w-full h-2.5 bg-gray-100 rounded-full overflow-hidden">
      <div className={`h-full rounded-full ${color}`} style={{ width: `${p}%` }} />
    </div>
  );
}

export default function ClientManagerReports() {
  const [year,    setYear]    = useState(String(new Date().getFullYear()));
  const [quarter, setQuarter] = useState('');
  const [data,    setData]    = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const params = { year };
    if (quarter) params.quarter = quarter;
    api.getClientManagerDashboard(params).then(setData).finally(() => setLoading(false));
  }, [year, quarter]);

  const periodLabel = quarter
    ? `${year} ${Q_FULL[quarter]}`
    : `${year} — Full Year`;

  const mfrs  = data?.manufacturerActivity || [];
  const team  = data?.teamPerformance       || [];
  const qRevs = data?.quarterlyRevenue      || [];

  const maxCases = Math.max(...mfrs.map(m => m.cases_sold), 1);
  const maxCalls = Math.max(...mfrs.map(m => m.actual_calls), 1);
  const maxPipe  = Math.max(...mfrs.map(m => m.pipeline_cases), 1);

  const totalCases    = mfrs.reduce((s, m) => s + m.cases_sold,     0);
  const totalPipeline = mfrs.reduce((s, m) => s + m.pipeline_cases, 0);
  const totalCalls    = mfrs.reduce((s, m) => s + m.actual_calls,   0);
  const totalTarget   = mfrs.reduce((s, m) => s + m.target_calls,   0);

  return (
    <div className="p-6 space-y-6">

      {/* ── Header ────────────────────────────────────────────────────────── */}
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <div className="flex items-center gap-2 mb-0.5">
            <span className="text-2xl">📊</span>
            <h1 className="text-2xl font-semibold tracking-tight text-gray-900">KH &amp; Tier 1 Revenue Reports</h1>
          </div>
          <p className="text-gray-500 text-sm">
            {loading ? '…' : periodLabel} · Annual cases won, pipeline, and call activity
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            to="/client-manager-dashboard"
            className="text-sm text-brand-600 hover:text-brand-700 font-medium"
          >
            ← Dashboard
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

      {loading && <div className="text-gray-400 text-sm py-8 text-center">Loading reports…</div>}

      {!loading && data && (
        <>
          {/* ── KPI Bar ──────────────────────────────────────────────────── */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              { label: 'Annual Cases Won',   value: fmt(totalCases),    sub: 'Won opportunities',     color: 'text-green-700', bg: 'bg-green-50 border-l-green-400' },
              { label: 'Pipeline Cases',     value: fmt(totalPipeline), sub: 'In-process + planning', color: 'text-blue-700',  bg: 'bg-blue-50 border-l-blue-400' },
              { label: 'Operator Calls',     value: fmt(totalCalls),    sub: `Target: ${fmt(totalTarget)}`, color: 'text-indigo-700', bg: 'bg-indigo-50 border-l-indigo-400' },
              { label: 'Call Achievement',   value: fmtPct(pct(totalCalls, totalTarget)), sub: 'vs targets set', color: totalTarget === 0 ? 'text-gray-400' : pct(totalCalls, totalTarget) >= 100 ? 'text-green-700' : 'text-yellow-700', bg: 'bg-gray-50 border-l-gray-300' },
            ].map(card => (
              <div key={card.label} className={`rounded-xl border-l-4 p-4 shadow-sm ${card.bg}`}>
                <div className={`text-2xl font-bold ${card.color}`}>{card.value}</div>
                <div className="text-sm font-medium text-gray-800 mt-0.5">{card.label}</div>
                <div className="text-xs text-gray-500">{card.sub}</div>
              </div>
            ))}
          </div>

          {/* ── Revenue by Manufacturer ───────────────────────────────────── */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-100">
              <h2 className="font-semibold text-gray-900">Revenue by Manufacturer — Annual Cases Won</h2>
              <p className="text-xs text-gray-500 mt-0.5">Won opportunity product quantities · {periodLabel}</p>
            </div>
            <div className="divide-y divide-gray-50">
              {mfrs.length === 0 && (
                <div className="px-5 py-8 text-sm text-gray-400 text-center">No manufacturer data.</div>
              )}
              {mfrs.map(m => (
                <div key={m.id} className={`px-5 py-4 ${m.tier === 'KH' ? 'bg-amber-50/30' : ''}`}>
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${m.tier === 'KH' ? 'bg-amber-200 text-amber-900' : 'bg-blue-100 text-blue-700'}`}>
                        {m.tier === 'KH' ? 'KH' : 'T1'}
                      </span>
                      <span className="font-medium text-gray-900">{m.name}</span>
                    </div>
                    <div className="flex items-center gap-6 text-sm">
                      <div className="text-right">
                        <div className="font-bold text-green-700 tabular-nums">{fmt(m.cases_sold)}</div>
                        <div className="text-xs text-gray-400">sold</div>
                      </div>
                      <div className="text-right">
                        <div className="font-semibold text-blue-600 tabular-nums">{fmt(m.pipeline_cases)}</div>
                        <div className="text-xs text-gray-400">pipeline</div>
                      </div>
                      <div className="text-right">
                        <div className="font-medium text-gray-700 tabular-nums">{fmt(m.actual_calls)}</div>
                        <div className="text-xs text-gray-400">calls</div>
                      </div>
                      {m.target_calls > 0 && (
                        <div className="text-right">
                          <div className={`font-semibold tabular-nums text-sm ${pct(m.actual_calls, m.target_calls) >= 100 ? 'text-green-600' : pct(m.actual_calls, m.target_calls) >= 70 ? 'text-yellow-600' : 'text-red-500'}`}>
                            {pct(m.actual_calls, m.target_calls)}%
                          </div>
                          <div className="text-xs text-gray-400">of target</div>
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <div className="text-xs text-gray-400 mb-1">Annual Cases Won</div>
                      <Bar value={m.cases_sold} max={maxCases} color="bg-green-500" />
                    </div>
                    <div>
                      <div className="text-xs text-gray-400 mb-1">Pipeline</div>
                      <Bar value={m.pipeline_cases} max={maxPipe} color="bg-blue-400" />
                    </div>
                    <div>
                      <div className="text-xs text-gray-400 mb-1">Calls</div>
                      <Bar value={m.actual_calls} max={maxCalls} color="bg-indigo-400" />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Totals footer */}
            <div className="px-5 py-4 bg-gray-50 border-t border-gray-200 flex items-center justify-between text-sm">
              <span className="font-semibold text-gray-700">Totals ({mfrs.length} manufacturers)</span>
              <div className="flex items-center gap-6">
                <span><strong className="text-green-700">{fmt(totalCases)}</strong> <span className="text-gray-400">sold</span></span>
                <span><strong className="text-blue-600">{fmt(totalPipeline)}</strong> <span className="text-gray-400">pipeline</span></span>
                <span><strong className="text-gray-700">{fmt(totalCalls)}</strong> <span className="text-gray-400">calls</span></span>
              </div>
            </div>
          </div>

          {/* ── Quarterly Revenue Breakdown ───────────────────────────────── */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-100">
              <h2 className="font-semibold text-gray-900">{year} — Quarterly Revenue Breakdown</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 border-b border-gray-100">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">Manufacturer</th>
                    {qRevs.map(q => (
                      <th key={q.quarter} className="px-3 py-3 text-right text-xs font-semibold text-gray-500 uppercase tracking-wide">
                        Q{q.quarter}
                      </th>
                    ))}
                    <th className="px-4 py-3 text-right text-xs font-semibold text-gray-500 uppercase tracking-wide">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {mfrs.map(m => {
                    const byQ = {};
                    qRevs.forEach(q => {
                      const row = q.manufacturers.find(r => r.id === m.id);
                      byQ[q.quarter] = row ? row.cases : 0;
                    });
                    const total = Object.values(byQ).reduce((s, v) => s + v, 0);
                    return (
                      <tr key={m.id} className={`border-b border-gray-50 hover:bg-gray-50 ${m.tier === 'KH' ? 'bg-amber-50/20' : ''}`}>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <span className={`text-xs px-1.5 py-0.5 rounded font-semibold ${m.tier === 'KH' ? 'bg-amber-200 text-amber-900' : 'bg-blue-100 text-blue-700'}`}>
                              {m.tier === 'KH' ? 'KH' : 'T1'}
                            </span>
                            <span className="font-medium text-gray-900">{m.name}</span>
                          </div>
                        </td>
                        {qRevs.map(q => (
                          <td key={q.quarter} className={`px-3 py-3 text-right tabular-nums ${byQ[q.quarter] > 0 ? 'font-semibold text-green-700' : 'text-gray-300'}`}>
                            {byQ[q.quarter] > 0 ? fmt(byQ[q.quarter]) : '—'}
                          </td>
                        ))}
                        <td className="px-4 py-3 text-right tabular-nums font-bold text-gray-900">
                          {total > 0 ? fmt(total) : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot className="bg-gray-50 border-t border-gray-200">
                  <tr>
                    <td className="px-4 py-3 font-semibold text-gray-700">Quarterly Total</td>
                    {qRevs.map(q => (
                      <td key={q.quarter} className="px-3 py-3 text-right tabular-nums font-bold text-gray-900">
                        {q.total > 0 ? fmt(q.total) : '—'}
                      </td>
                    ))}
                    <td className="px-4 py-3 text-right tabular-nums font-bold text-green-700">
                      {fmt(qRevs.reduce((s, q) => s + q.total, 0))}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          {/* ── Team Performance ────────────────────────────────────────── */}
          {team.length > 0 && (
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
              <div className="px-5 py-4 border-b border-gray-100">
                <h2 className="font-semibold text-gray-900">Rep Activity — KH &amp; T1 Call Activity</h2>
              </div>
              <table className="w-full text-sm">
                <thead className="bg-gray-50 border-b border-gray-100">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">Rep</th>
                    <th className="px-3 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">Division</th>
                    <th className="px-3 py-3 text-right text-xs font-semibold text-gray-500 uppercase tracking-wide">KH + T1 Calls</th>
                    <th className="px-4 py-3 text-right text-xs font-semibold text-gray-500 uppercase tracking-wide">All Calls</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide w-40">Activity</th>
                  </tr>
                </thead>
                <tbody>
                  {team.map((rep, i) => {
                    const maxKh = Math.max(...team.map(r => r.kh_t1_calls), 1);
                    return (
                      <tr key={rep.user_id} className="border-b border-gray-50 hover:bg-gray-50">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <span className="text-base text-gray-300 font-bold w-5">{i + 1}</span>
                            <span className="font-medium text-gray-900">{rep.name}</span>
                          </div>
                        </td>
                        <td className="px-3 py-3 text-gray-500">{rep.division_name || '—'}</td>
                        <td className="px-3 py-3 text-right tabular-nums font-semibold text-indigo-700">{fmt(rep.kh_t1_calls)}</td>
                        <td className="px-4 py-3 text-right tabular-nums text-gray-500">{fmt(rep.total_calls)}</td>
                        <td className="px-4 py-3">
                          <Bar value={rep.kh_t1_calls} max={maxKh} color="bg-indigo-500" />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
