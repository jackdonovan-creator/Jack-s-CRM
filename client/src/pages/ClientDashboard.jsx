import { useState, useEffect, useMemo } from 'react';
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

const STATUS_STYLES = {
  customer:  'bg-green-100 text-green-700',
  prospect:  'bg-blue-100 text-blue-700',
  inactive:  'bg-gray-100 text-gray-500',
};

const SORT_FIELDS = [
  { value: 'name',               label: 'Client Name' },
  { value: 'calls_period',       label: 'Calls (Period)' },
  { value: 'last_contact',       label: 'Last Contact' },
  { value: 'open_opps',          label: 'Open Opps' },
  { value: 'pipeline_cases',     label: 'Pipeline Cases' },
  { value: 'won_cases_current',  label: 'Won Cases (Current Yr)' },
  { value: 'revenue_growth_pct', label: 'Revenue Growth %' },
];

function GrowthBadge({ pct, currentCases, priorCases }) {
  // New win with no prior year base
  if (pct === null && currentCases > 0 && priorCases === 0) {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full bg-purple-100 text-purple-700">
        ✦ New
      </span>
    );
  }
  if (pct === null) return <span className="text-gray-300 text-xs">—</span>;
  if (pct > 0) return (
    <span className="inline-flex items-center gap-1 text-xs font-bold px-2 py-0.5 rounded-full bg-green-100 text-green-700">
      ▲ {pct}%
    </span>
  );
  if (pct < 0) return (
    <span className="inline-flex items-center gap-1 text-xs font-bold px-2 py-0.5 rounded-full bg-red-100 text-red-600">
      ▼ {Math.abs(pct)}%
    </span>
  );
  return (
    <span className="inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">
      → 0%
    </span>
  );
}

function DaysSince(dateStr) {
  if (!dateStr) return null;
  const diff = Math.floor((Date.now() - new Date(dateStr).getTime()) / 86400000);
  return diff;
}

function LastContactBadge({ dateStr }) {
  if (!dateStr) return <span className="text-gray-300 text-xs">No contact</span>;
  const days = DaysSince(dateStr);
  const formatted = new Date(dateStr).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  const color = days <= 30 ? 'text-green-600' : days <= 90 ? 'text-yellow-600' : 'text-red-500';
  return (
    <div>
      <div className="text-xs text-gray-700">{formatted}</div>
      <div className={`text-xs ${color}`}>{days}d ago</div>
    </div>
  );
}

export default function ClientDashboard() {
  const [year, setYear]       = useState(String(new Date().getFullYear()));
  const [quarter, setQuarter] = useState('');
  const [search, setSearch]   = useState('');
  const [sortBy, setSortBy]   = useState('name');
  const [sortAsc, setSortAsc] = useState(true);
  const [data, setData]       = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const params = { year };
    if (quarter) params.quarter = quarter;
    api.getClientDashboard(params).then(setData).finally(() => setLoading(false));
  }, [year, quarter]);

  const fmt = (n) => Number(n || 0).toLocaleString();

  const filtered = useMemo(() => {
    if (!data?.clients) return [];
    let rows = data.clients;
    if (search.trim()) {
      const q = search.toLowerCase();
      rows = rows.filter(c =>
        c.name.toLowerCase().includes(q) ||
        (c.city || '').toLowerCase().includes(q) ||
        (c.distributor_name || '').toLowerCase().includes(q)
      );
    }
    rows = [...rows].sort((a, b) => {
      let av = a[sortBy], bv = b[sortBy];
      if (av === null || av === undefined) av = sortAsc ? Infinity : -Infinity;
      if (bv === null || bv === undefined) bv = sortAsc ? Infinity : -Infinity;
      if (typeof av === 'string') return sortAsc ? av.localeCompare(bv) : bv.localeCompare(av);
      return sortAsc ? av - bv : bv - av;
    });
    return rows;
  }, [data, search, sortBy, sortAsc]);

  function toggleSort(field) {
    if (sortBy === field) setSortAsc(a => !a);
    else { setSortBy(field); setSortAsc(field === 'name'); }
  }

  function SortTh({ field, label, align = 'right', className = '' }) {
    const active = sortBy === field;
    return (
      <th
        className={`px-3 py-3 font-medium text-gray-500 text-xs uppercase tracking-wide cursor-pointer select-none hover:text-gray-800 transition-colors ${align === 'right' ? 'text-right' : 'text-left'} ${className}`}
        onClick={() => toggleSort(field)}
      >
        {label}
        {active && <span className="ml-1 opacity-60">{sortAsc ? '▲' : '▼'}</span>}
      </th>
    );
  }

  const periodLabel = quarter
    ? `${year} ${QUARTERS.find(q => q.value === quarter)?.label}`
    : `${year} — Full Year`;

  // Summary stats
  const totals = useMemo(() => {
    if (!filtered.length) return null;
    return {
      clients:       filtered.length,
      calls:         filtered.reduce((s, c) => s + (c.calls_period || 0), 0),
      open_opps:     filtered.reduce((s, c) => s + (c.open_opps || 0), 0),
      pipeline:      filtered.reduce((s, c) => s + (c.pipeline_cases || 0), 0),
      won_current:   filtered.reduce((s, c) => s + (c.won_cases_current || 0), 0),
      won_prior:     filtered.reduce((s, c) => s + (c.won_cases_prior || 0), 0),
      growing:       filtered.filter(c => c.revenue_growth_pct !== null && c.revenue_growth_pct > 0).length,
      declining:     filtered.filter(c => c.revenue_growth_pct !== null && c.revenue_growth_pct < 0).length,
      new_wins:      filtered.filter(c => c.revenue_growth_pct === null && c.won_cases_current > 0 && c.won_cases_prior === 0).length,
    };
  }, [filtered]);

  const overallGrowth = totals && totals.won_prior > 0
    ? Math.round(((totals.won_current - totals.won_prior) / totals.won_prior) * 100)
    : null;

  return (
    <div className="p-6 space-y-5">
      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Client Dashboard</h1>
          <p className="text-gray-500 text-sm">
            {loading ? '…' : `${filtered.length} clients · ${periodLabel}`}
            {data && <span className="ml-1 text-gray-400">vs {data.priorYear}</span>}
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <input
            type="text"
            placeholder="Search clients…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="text-sm border border-gray-300 rounded-lg px-3 py-1.5 bg-white text-gray-700 focus:outline-none focus:ring-2 focus:ring-brand-500 w-48"
          />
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

      {loading && <div className="text-gray-400 text-sm py-10 text-center">Loading client dashboard…</div>}
      {!loading && !data && <div className="p-8 text-red-500">Failed to load client dashboard.</div>}

      {!loading && data && totals && (
        <>
          {/* ── Summary KPI strip ──────────────────────────────────────────── */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
            {[
              { label: 'Clients',         value: fmt(totals.clients),      icon: '🏢', accent: 'border-l-blue-400 bg-blue-50' },
              { label: `Calls (${year})`, value: fmt(totals.calls),        icon: '📞', accent: 'border-l-green-400 bg-green-50' },
              { label: 'Open Opps',       value: fmt(totals.open_opps),    icon: '📈', accent: 'border-l-teal-400 bg-teal-50' },
              { label: 'Pipeline Cases',  value: fmt(totals.pipeline),     icon: '⏳', accent: 'border-l-purple-400 bg-purple-50' },
              { label: `Won ${year}`,     value: fmt(totals.won_current),  icon: '✅', accent: 'border-l-orange-400 bg-orange-50' },
              {
                label: 'Overall Growth',
                value: overallGrowth !== null ? `${overallGrowth > 0 ? '+' : ''}${overallGrowth}%` : '—',
                icon: overallGrowth > 0 ? '▲' : overallGrowth < 0 ? '▼' : '→',
                accent: overallGrowth > 0 ? 'border-l-green-500 bg-green-50' : overallGrowth < 0 ? 'border-l-red-400 bg-red-50' : 'border-l-gray-300 bg-gray-50',
              },
              { label: 'Growing Clients', value: fmt(totals.growing),     icon: '🟢', accent: 'border-l-green-400 bg-green-50' },
              { label: 'Declining',        value: fmt(totals.declining),   icon: '🔴', accent: 'border-l-red-400 bg-red-50' },
            ].map(({ label, value, icon, accent }) => (
              <div key={label} className={`rounded-xl border-l-4 p-3 shadow-sm ${accent}`}>
                <div className="text-sm mb-0.5">{icon}</div>
                <div className="text-xl font-bold text-gray-900">{value}</div>
                <div className="text-xs text-gray-500">{label}</div>
              </div>
            ))}
          </div>

          {/* ── Client Table ───────────────────────────────────────────────── */}
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="px-5 py-3.5 border-b border-gray-100 flex items-center justify-between gap-3">
              <h2 className="font-semibold text-gray-900">
                Client Activity — {periodLabel}
              </h2>
              <div className="flex items-center gap-2">
                <label className="text-xs text-gray-500">Sort by:</label>
                <select
                  value={sortBy}
                  onChange={e => { setSortBy(e.target.value); setSortAsc(e.target.value === 'name'); }}
                  className="text-xs border border-gray-200 rounded px-2 py-1 bg-white text-gray-700 focus:outline-none"
                >
                  {SORT_FIELDS.map(f => <option key={f.value} value={f.value}>{f.label}</option>)}
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-200">
                    <SortTh field="name"               label="Client"          align="left" className="px-4 w-56" />
                    <th className="text-left px-3 py-3 font-medium text-gray-500 text-xs uppercase tracking-wide">Distributor</th>
                    <SortTh field="calls_period"       label={`Calls (${year})`} />
                    <SortTh field="op_calls_period"    label="Op Calls" />
                    <SortTh field="op_sales_period"    label="Sales" />
                    <SortTh field="last_contact"       label="Last Contact"    align="left" className="px-3" />
                    <SortTh field="open_opps"          label="Open Opps" />
                    <SortTh field="pipeline_cases"     label="Pipeline Cases" />
                    <SortTh field="won_cases_current"  label={`Won ${year}`} />
                    <SortTh field="won_cases_prior"    label={`Won ${data.priorYear}`} />
                    <SortTh field="revenue_growth_pct" label="Rev Growth %" />
                    <th className="px-4 py-3 w-12" />
                  </tr>
                </thead>
                <tbody>
                  {filtered.length === 0 && (
                    <tr>
                      <td colSpan={12} className="px-4 py-10 text-center text-gray-400">
                        No clients found{search ? ` matching "${search}"` : ''}.
                      </td>
                    </tr>
                  )}
                  {filtered.map((c, idx) => {
                    const rowBg = idx % 2 === 0 ? 'border-b border-gray-50' : 'bg-gray-50/40 border-b border-gray-50';
                    const statusStyle = STATUS_STYLES[c.status] || STATUS_STYLES.prospect;
                    const hasGrowthData = c.won_cases_current > 0 || c.won_cases_prior > 0;
                    return (
                      <tr key={c.id} className={`hover:bg-blue-50/40 transition-colors ${rowBg}`}>
                        {/* Client */}
                        <td className="px-4 py-3">
                          <Link
                            to={`/accounts/${c.id}`}
                            className="font-semibold text-brand-600 hover:underline block"
                          >
                            {c.name}
                          </Link>
                          <div className="flex items-center gap-1.5 mt-0.5">
                            <span className={`text-xs px-1.5 py-0.5 rounded-full ${statusStyle}`}>
                              {c.status || 'prospect'}
                            </span>
                            {c.city && (
                              <span className="text-xs text-gray-400">{c.city}{c.state ? `, ${c.state}` : ''}</span>
                            )}
                          </div>
                        </td>

                        {/* Distributor */}
                        <td className="px-3 py-3 text-xs text-gray-500">
                          {c.distributor_name || <span className="text-gray-300">—</span>}
                        </td>

                        {/* Calls this period (activities) */}
                        <td className="px-3 py-3 text-right">
                          {c.calls_period > 0
                            ? <span className="font-medium text-gray-900 tabular-nums">{c.calls_period}</span>
                            : <span className="text-gray-300">—</span>}
                        </td>

                        {/* Operator call logs */}
                        <td className="px-3 py-3 text-right">
                          {c.op_calls_period > 0
                            ? <span className="font-medium text-gray-700 tabular-nums">{c.op_calls_period}</span>
                            : <span className="text-gray-300">—</span>}
                        </td>

                        {/* Sales from call logs */}
                        <td className="px-3 py-3 text-right">
                          {c.op_sales_period > 0
                            ? <span className="font-semibold text-green-700 tabular-nums">{c.op_sales_period}</span>
                            : <span className="text-gray-300">—</span>}
                        </td>

                        {/* Last Contact */}
                        <td className="px-3 py-3">
                          <LastContactBadge dateStr={c.last_contact} />
                        </td>

                        {/* Open Opportunities */}
                        <td className="px-3 py-3 text-right">
                          {c.open_opps > 0
                            ? (
                              <Link
                                to={`/accounts/${c.id}`}
                                className="font-medium text-brand-600 hover:underline tabular-nums"
                              >
                                {c.open_opps}
                              </Link>
                            )
                            : <span className="text-gray-300">—</span>}
                        </td>

                        {/* Pipeline Cases */}
                        <td className="px-3 py-3 text-right tabular-nums">
                          {c.pipeline_cases > 0
                            ? <span className="text-gray-700">{fmt(c.pipeline_cases)}</span>
                            : <span className="text-gray-300">—</span>}
                        </td>

                        {/* Won cases current year */}
                        <td className="px-3 py-3 text-right tabular-nums">
                          {c.won_cases_current > 0
                            ? <span className="font-semibold text-green-700">{fmt(c.won_cases_current)}</span>
                            : <span className="text-gray-300">—</span>}
                        </td>

                        {/* Won cases prior year */}
                        <td className="px-3 py-3 text-right tabular-nums text-gray-500">
                          {c.won_cases_prior > 0
                            ? fmt(c.won_cases_prior)
                            : <span className="text-gray-300">—</span>}
                        </td>

                        {/* Revenue Growth % */}
                        <td className="px-3 py-3 text-right">
                          {hasGrowthData
                            ? <GrowthBadge pct={c.revenue_growth_pct} currentCases={c.won_cases_current} priorCases={c.won_cases_prior} />
                            : <span className="text-gray-300 text-xs">—</span>}
                        </td>

                        {/* Link */}
                        <td className="px-4 py-3 text-right">
                          <Link
                            to={`/accounts/${c.id}`}
                            className="text-xs text-gray-400 hover:text-brand-600"
                          >
                            View →
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                {filtered.length > 1 && totals && (
                  <tfoot>
                    <tr className="bg-gray-50 border-t-2 border-gray-200 font-semibold text-sm">
                      <td className="px-4 py-3 text-gray-700" colSpan={2}>
                        Totals ({fmt(totals.clients)} clients)
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums text-gray-800">{fmt(totals.calls)}</td>
                      <td className="px-3 py-3" />
                      <td className="px-3 py-3" />
                      <td className="px-3 py-3" />
                      <td className="px-3 py-3 text-right tabular-nums text-gray-800">{fmt(totals.open_opps)}</td>
                      <td className="px-3 py-3 text-right tabular-nums text-gray-800">{fmt(totals.pipeline)}</td>
                      <td className="px-3 py-3 text-right tabular-nums text-green-700">{fmt(totals.won_current)}</td>
                      <td className="px-3 py-3 text-right tabular-nums text-gray-600">{fmt(totals.won_prior)}</td>
                      <td className="px-3 py-3 text-right">
                        {overallGrowth !== null && (
                          <GrowthBadge pct={overallGrowth} currentCases={totals.won_current} priorCases={totals.won_prior} />
                        )}
                      </td>
                      <td className="px-4 py-3" />
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>

          {/* ── Legend ─────────────────────────────────────────────────────── */}
          <div className="flex flex-wrap gap-4 text-xs text-gray-500">
            <span><strong>Calls (Period):</strong> CRM activity log visits/demos/calls</span>
            <span><strong>Op Calls:</strong> Structured operator call logs</span>
            <span><strong>Sales:</strong> Operator calls with "sale" outcome</span>
            <span><strong>Won Cases:</strong> Annual cases/yr from won opportunities</span>
            <span><strong>Rev Growth:</strong> Won cases {year} vs {data.priorYear} · <span className="text-purple-600 font-medium">✦ New</span> = first win with no prior base</span>
          </div>
        </>
      )}
    </div>
  );
}
