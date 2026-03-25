import { useState, useEffect, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';

const QUARTERS = [1, 2, 3, 4];

const TIER_LABEL = { KH: 'Key Acct', '1': 'Tier 1', '2': 'Tier 2', '3': 'Tier 3' };
const TIER_ROW_CLS = {
  KH: 'bg-amber-50 border-l-4 border-amber-400',
  '1': 'bg-green-50 border-l-4 border-green-300',
  '2': 'bg-blue-50 border-l-4 border-blue-200',
  '3': '',
};
const TIER_BADGE = {
  KH: 'bg-amber-100 text-amber-800 font-bold',
  '1': 'bg-green-100 text-green-800',
  '2': 'bg-blue-100 text-blue-800',
  '3': 'bg-gray-100 text-gray-600',
};

// Build a lookup: { [mfr_id]: { q1: {sales_calls, campaigns}, ... } }
function buildGrid(rows) {
  const grid = {};
  for (const r of rows) {
    if (!grid[r.manufacturer_id]) {
      grid[r.manufacturer_id] = { name: r.manufacturer_name, tier: r.tier };
    }
    grid[r.manufacturer_id][`q${r.quarter}`] = {
      sales_calls: r.sales_calls,
      campaigns: r.campaigns,
    };
  }
  return grid;
}

// Build CM targets lookup: { [mfr_id]: { name, tier, q1: N, q2: N, q3: N, q4: N } }
function buildCmGrid(rows) {
  const map = {};
  for (const r of rows) {
    if (!map[r.manufacturer_id]) {
      map[r.manufacturer_id] = { name: r.manufacturer_name, tier: r.manufacturer_tier };
    }
    map[r.manufacturer_id][`q${r.quarter}`] = r.target_calls || 0;
  }
  return map;
}

// Sorted list of mfr ids from a grid (KH first, then tier asc, then alpha)
function sortedMfrs(grid) {
  const tierOrder = { KH: 0, '1': 1, '2': 2, '3': 3 };
  return Object.entries(grid)
    .sort(([, a], [, b]) => {
      const td = tierOrder[a.tier] - tierOrder[b.tier];
      return td !== 0 ? td : a.name.localeCompare(b.name);
    })
    .map(([id]) => Number(id));
}

// Single editable cell — auto-saves on blur
function Cell({ value, userId, mfrId, year, quarter, field, onSaved }) {
  const [local, setLocal] = useState(String(value ?? 0));
  const prevRef = useRef(String(value ?? 0));

  // sync if parent pushes new value
  useEffect(() => {
    setLocal(String(value ?? 0));
    prevRef.current = String(value ?? 0);
  }, [value]);

  const handleBlur = async () => {
    const num = Math.max(0, parseInt(local, 10) || 0);
    setLocal(String(num));
    if (String(num) === prevRef.current) return;
    prevRef.current = String(num);
    onSaved(mfrId, quarter, field, num);
  };

  return (
    <input
      type="number"
      min={0}
      value={local}
      onChange={e => setLocal(e.target.value)}
      onBlur={handleBlur}
      className="w-14 text-center text-sm border border-gray-200 rounded px-1 py-0.5 focus:outline-none focus:ring-2 focus:ring-brand-400 focus:border-transparent bg-white"
    />
  );
}

const TOTALS_TAB = '__totals__';

export default function ManagerGoals() {
  const [reps, setReps] = useState([]);
  const [selectedRepId, setSelectedRepId] = useState(null);
  const [year, setYear] = useState(2026);
  const [grid, setGrid] = useState({});
  const [mfrOrder, setMfrOrder] = useState([]);
  const [saving, setSaving] = useState(false);
  const [savedFlash, setSavedFlash] = useState(false);
  // initiative counts: { [mfr_id]: count }
  const [initiativeCounts, setInitiativeCounts] = useState({});
  // CM targets: { [mfr_id]: { name, tier, q1: N, q2: N, q3: N, q4: N } }
  const [cmGrid, setCmGrid] = useState({});

  const isTeamView = selectedRepId === TOTALS_TAB;

  // Load reps list
  useEffect(() => {
    api.getUsers().then(users => {
      const repList = users.filter(u => u.role === 'rep');
      setReps(repList);
      if (repList.length > 0) setSelectedRepId(repList[0].id);
    });
  }, []);

  // Load CM targets whenever year changes
  useEffect(() => {
    api.getClientManagerTargets({ year }).then(rows => {
      setCmGrid(buildCmGrid(rows));
    }).catch(() => setCmGrid({}));
  }, [year]);

  // Load targets + initiative counts when rep or year changes
  useEffect(() => {
    if (!selectedRepId) return;
    const params = isTeamView ? { year } : { user_id: selectedRepId, year };
    api.getSalesTargets(params).then(rows => {
      const g = buildGrid(rows);
      setGrid(g);
      setMfrOrder(sortedMfrs(g));
    });

    // Load initiative counts per manufacturer
    const octParams = isTeamView ? { year } : { user_id: selectedRepId, year };
    api.getOperatorTargets(octParams).then(targets => {
      const counts = {};
      targets.forEach(t => {
        counts[t.manufacturer_id] = (counts[t.manufacturer_id] || 0) + 1;
      });
      setInitiativeCounts(counts);
    });
  }, [selectedRepId, year]);

  const handleCellSaved = useCallback(async (mfrId, quarter, field, value) => {
    // Optimistic update
    setGrid(prev => ({
      ...prev,
      [mfrId]: {
        ...prev[mfrId],
        [`q${quarter}`]: {
          ...(prev[mfrId]?.[`q${quarter}`] || {}),
          [field]: value,
        },
      },
    }));

    // Persist
    setSaving(true);
    const current = grid[mfrId] || {};
    const qKey = `q${quarter}`;
    const qData = current[qKey] || { sales_calls: 0, campaigns: 0 };
    const payload = {
      user_id: selectedRepId,
      manufacturer_id: mfrId,
      year,
      quarter,
      sales_calls: field === 'sales_calls' ? value : (qData.sales_calls ?? 0),
      campaigns:   field === 'campaigns'   ? value : (qData.campaigns ?? 0),
    };
    await api.upsertSalesTarget(payload);
    setSaving(false);
    setSavedFlash(true);
    setTimeout(() => setSavedFlash(false), 1500);
  }, [selectedRepId, year, grid]);

  // Annual totals for a manufacturer
  const annualCalls = (mfrId) =>
    QUARTERS.reduce((sum, q) => sum + (grid[mfrId]?.[`q${q}`]?.sales_calls ?? 0), 0);
  const annualCampaigns = (mfrId) =>
    QUARTERS.reduce((sum, q) => sum + (grid[mfrId]?.[`q${q}`]?.campaigns ?? 0), 0);

  // Column total across all manufacturers
  const colTotal = (quarter, field) =>
    mfrOrder.reduce((sum, id) => sum + (grid[id]?.[`q${quarter}`]?.[field] ?? 0), 0);
  const annualTotal = (field) =>
    QUARTERS.reduce((sum, q) => sum + colTotal(q, field), 0);

  // CM target helpers
  const cmAnnual = (mfrId) =>
    QUARTERS.reduce((sum, q) => sum + (cmGrid[mfrId]?.[`q${q}`] ?? 0), 0);
  const cmTotalForQ = (q) =>
    Object.keys(cmGrid).reduce((sum, id) => sum + (cmGrid[id]?.[`q${q}`] ?? 0), 0);
  const cmGrandTotal = () =>
    QUARTERS.reduce((sum, q) => sum + cmTotalForQ(q), 0);

  const cmMfrIds = Object.keys(cmGrid).map(Number).filter(id => cmGrid[id]);

  const selectedRep = reps.find(r => r.id === selectedRepId);

  return (
    <div className="p-6 min-h-screen bg-gray-50">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Manager Goals Assignment</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            Set quarterly sales call and campaign targets per rep per manufacturer
          </p>
        </div>
        <div className="flex items-center gap-3">
          {savedFlash && (
            <span className="text-sm text-green-600 font-medium animate-pulse">✓ Saved</span>
          )}
          {saving && (
            <span className="text-sm text-gray-400">Saving…</span>
          )}
          {/* Year selector */}
          <select
            value={year}
            onChange={e => setYear(Number(e.target.value))}
            className="border border-gray-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-400 bg-white"
          >
            {[2025, 2026, 2027].map(y => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
        </div>
      </div>

      {/* ── Client Manager Goals Reference ────────────────────────────── */}
      {cmMfrIds.length > 0 && (
        <div className="mb-5 bg-indigo-50 border border-indigo-200 rounded-xl overflow-hidden shadow-sm">
          <div className="px-4 py-3 border-b border-indigo-200 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-indigo-900">📌 Client Manager Goals — {year}</h2>
              <p className="text-xs text-indigo-600 mt-0.5">
                These targets flow down from the Client Manager. Distribute each quarterly goal across your reps below.
              </p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-auto text-sm border-collapse">
              <thead>
                <tr className="bg-indigo-100 border-b border-indigo-200">
                  <th className="text-left px-4 py-2 text-xs font-semibold text-indigo-700 w-44">Manufacturer</th>
                  <th className="px-3 py-2 text-xs font-semibold text-indigo-600 w-16 text-center">Tier</th>
                  {QUARTERS.map(q => (
                    <th key={q} className="px-4 py-2 text-center text-xs font-semibold text-indigo-700 border-l border-indigo-200">
                      Q{q} Goal
                    </th>
                  ))}
                  <th className="px-4 py-2 text-center text-xs font-semibold text-indigo-800 border-l border-indigo-300">
                    Annual Goal
                  </th>
                </tr>
              </thead>
              <tbody>
                {cmMfrIds
                  .sort((a, b) => {
                    const to = { KH: 0, '1': 1, '2': 2, '3': 3 };
                    return (to[cmGrid[a]?.tier] ?? 9) - (to[cmGrid[b]?.tier] ?? 9);
                  })
                  .map(id => {
                    const cm = cmGrid[id];
                    const annual = cmAnnual(id);
                    const assigned = annualCalls(id);
                    const pct = annual > 0 ? Math.round((assigned / annual) * 100) : null;
                    return (
                      <tr key={id} className="border-b border-indigo-100 hover:bg-indigo-100/40">
                        <td className="px-4 py-2 font-medium text-gray-900">
                          {cm.tier === 'KH' && <span className="text-amber-500 mr-1">★</span>}
                          {cm.name}
                        </td>
                        <td className="px-3 py-2 text-center">
                          <span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${cm.tier === 'KH' ? 'bg-amber-100 text-amber-800 border border-amber-300' : 'bg-green-100 text-green-800'}`}>
                            {TIER_LABEL[cm.tier] || cm.tier}
                          </span>
                        </td>
                        {QUARTERS.map(q => (
                          <td key={q} className="px-4 py-2 text-center font-semibold text-indigo-700 tabular-nums border-l border-indigo-100">
                            {cm[`q${q}`] > 0 ? cm[`q${q}`] : <span className="text-gray-300">—</span>}
                          </td>
                        ))}
                        <td className="px-4 py-2 text-center border-l border-indigo-200">
                          <div className="font-bold text-indigo-800 tabular-nums">{annual > 0 ? annual : '—'}</div>
                          {annual > 0 && pct !== null && (
                            <div className={`text-xs font-medium mt-0.5 ${pct >= 100 ? 'text-green-600' : pct >= 70 ? 'text-amber-600' : 'text-red-500'}`}>
                              {pct}% assigned
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
              <tfoot>
                <tr className="bg-indigo-100 border-t-2 border-indigo-300 font-semibold">
                  <td className="px-4 py-2 text-indigo-800 text-xs uppercase tracking-wide">Total</td>
                  <td></td>
                  {QUARTERS.map(q => (
                    <td key={q} className="px-4 py-2 text-center text-indigo-800 tabular-nums border-l border-indigo-200">
                      {cmTotalForQ(q) > 0 ? cmTotalForQ(q) : '—'}
                    </td>
                  ))}
                  <td className="px-4 py-2 text-center text-indigo-900 font-bold tabular-nums border-l border-indigo-300">
                    {cmGrandTotal() > 0 ? cmGrandTotal() : '—'}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {/* Rep Tabs */}
      <div className="flex items-center gap-1 mb-4 flex-wrap">
        <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide mr-2">Rep:</span>
        {reps.map(rep => (
          <button
            key={rep.id}
            onClick={() => setSelectedRepId(rep.id)}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
              rep.id === selectedRepId
                ? 'bg-brand-600 text-white shadow-sm'
                : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'
            }`}
          >
            {rep.name.split(' ')[0]}
          </button>
        ))}
        {/* Divider + Team Totals tab */}
        <span className="text-gray-300 mx-1">|</span>
        <button
          onClick={() => setSelectedRepId(TOTALS_TAB)}
          className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
            isTeamView
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'bg-white text-indigo-600 border border-indigo-200 hover:bg-indigo-50'
          }`}
        >
          📊 Team Total
        </button>
      </div>

      {/* Spreadsheet */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="px-4 py-2 bg-gray-50 border-b border-gray-200 flex items-center gap-2">
          {isTeamView ? (
            <>
              <span className="text-sm font-semibold text-indigo-700">📊 Team Total — All Reps Combined</span>
              <span className="text-xs text-gray-400">— {year} · Sum across all {reps.length} reps · Read-only</span>
            </>
          ) : selectedRep ? (
            <>
              <span className="text-sm font-semibold text-gray-700">{selectedRep.name}</span>
              <span className="text-xs text-gray-400">— {year} Quarterly Targets</span>
            </>
          ) : null}
        </div>
        <div className="overflow-x-auto">
          <table className="w-auto text-sm border-collapse">
            <thead>
              {/* Quarter group headers */}
              <tr className="bg-gray-100 border-b border-gray-200">
                <th className="text-left px-4 py-2 font-semibold text-gray-600 sticky left-0 bg-gray-100 w-44">Manufacturer</th>
                <th className="px-3 py-2 font-semibold text-gray-500 text-xs w-24 text-center">Initiative</th>
                <th className="px-3 py-2 font-semibold text-gray-500 text-xs w-16">Tier</th>
                {QUARTERS.map(q => (
                  <th key={q} colSpan={1} className={`px-2 py-2 text-center font-semibold text-gray-700 border-l border-gray-200 ${
                    q % 2 === 0 ? 'bg-gray-50' : 'bg-gray-100'
                  }`}>
                    Q{q}
                  </th>
                ))}
                <th colSpan={1} className="px-2 py-2 text-center font-semibold text-gray-500 border-l border-gray-300 bg-gray-200 text-xs">
                  Annual Total
                </th>
              </tr>
              {/* Sub-headers: Calls */}
              <tr className="bg-gray-50 border-b-2 border-gray-300">
                <th className="sticky left-0 bg-gray-50"></th>
                <th></th>
                <th></th>
                {QUARTERS.map(q => (
                  <th key={`${q}-calls`} className="px-1 py-1.5 text-center text-xs font-medium text-gray-500 border-l border-gray-200 w-16">
                    📞 Calls
                  </th>
                ))}
                <th className="px-1 py-1.5 text-center text-xs font-medium text-gray-400 border-l border-gray-300 w-16">Calls</th>
              </tr>
            </thead>
            <tbody>
              {mfrOrder.map((mfrId, idx) => {
                const mfr = grid[mfrId];
                if (!mfr) return null;
                const rowCls = TIER_ROW_CLS[mfr.tier] || '';
                return (
                  <tr
                    key={mfrId}
                    className={`border-b border-gray-100 hover:bg-opacity-80 transition-colors ${rowCls} ${idx % 2 === 1 && !rowCls ? 'bg-gray-50' : ''}`}
                  >
                    <td className={`px-4 py-2 font-bold sticky left-0 ${TIER_ROW_CLS[mfr.tier] || 'bg-white'} ${mfr.tier === 'KH' ? 'text-amber-900' : 'text-gray-900'}`}>
                      {mfr.tier === 'KH' && <span className="mr-1 text-amber-500">★</span>}
                      <Link
                        to={`/operator-targets/${mfrId}?year=${year}`}
                        className="hover:underline hover:text-brand-600"
                      >
                        {mfr.name}
                      </Link>
                    </td>
                    {/* Initiative column — clickable badge linking to operator targets */}
                    <td className="px-2 py-2 text-center">
                      {initiativeCounts[mfrId] > 0 ? (
                        <Link
                          to={`/operator-targets/${mfrId}?year=${year}${!isTeamView ? `&user_id=${selectedRepId}` : ''}`}
                          title={`${initiativeCounts[mfrId]} initiative${initiativeCounts[mfrId] !== 1 ? 's' : ''} — click to view`}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-indigo-100 text-indigo-700 ring-1 ring-indigo-300 hover:bg-indigo-200 hover:text-indigo-900 transition-colors cursor-pointer"
                        >
                          🎯 {initiativeCounts[mfrId]}
                        </Link>
                      ) : (
                        <Link
                          to={`/operator-targets/${mfrId}?year=${year}${!isTeamView ? `&user_id=${selectedRepId}` : ''}`}
                          title="No initiatives yet — click to add"
                          className="inline-flex items-center px-2 py-0.5 rounded-full text-xs text-gray-300 ring-1 ring-dashed ring-gray-200 hover:ring-indigo-300 hover:text-indigo-400 transition-colors cursor-pointer"
                        >
                          + Add
                        </Link>
                      )}
                    </td>
                    <td className="px-2 py-2 text-center">
                      <span className={`inline-block px-2 py-0.5 rounded text-xs font-medium ${TIER_BADGE[mfr.tier]}`}>
                        {TIER_LABEL[mfr.tier]}
                      </span>
                    </td>
                    {QUARTERS.map(q => (
                      <td key={`${mfrId}-q${q}-calls`} className="px-1 py-1.5 text-center border-l border-gray-100">
                        {isTeamView ? (
                          <span className="block w-14 mx-auto text-center text-sm font-semibold text-indigo-700">
                            {mfr[`q${q}`]?.sales_calls ?? 0}
                          </span>
                        ) : (
                          <Cell
                            value={mfr[`q${q}`]?.sales_calls ?? 0}
                            userId={selectedRepId}
                            mfrId={mfrId}
                            year={year}
                            quarter={q}
                            field="sales_calls"
                            onSaved={handleCellSaved}
                          />
                        )}
                      </td>
                    ))}
                    {/* Annual totals (read-only) */}
                    <td className="px-3 py-2 text-center border-l border-gray-200">
                      <div className={`font-semibold tabular-nums ${
                        cmGrid[mfrId] && cmAnnual(mfrId) > 0
                          ? annualCalls(mfrId) >= cmAnnual(mfrId) ? 'text-green-700' : 'text-gray-700'
                          : 'text-gray-700'
                      }`}>
                        {annualCalls(mfrId)}
                      </div>
                      {cmGrid[mfrId] && cmAnnual(mfrId) > 0 && (
                        <div className="text-xs text-indigo-500 mt-0.5 tabular-nums">
                          / {cmAnnual(mfrId)} goal
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            {/* Footer totals */}
            <tfoot>
              <tr className={`border-t-2 border-gray-300 font-semibold ${isTeamView ? 'bg-indigo-50 text-indigo-800' : 'bg-gray-100 text-gray-700'}`}>
                <td className={`px-4 py-2 sticky left-0 ${isTeamView ? 'bg-indigo-50' : 'bg-gray-100'}`}>
                  {isTeamView ? 'All Manufacturers — Team Total' : 'All Manufacturers'}
                </td>
                <td></td>
                <td></td>
                {QUARTERS.map(q => (
                  <td key={`tot-q${q}-calls`} className={`px-3 py-2 text-center border-l border-gray-200 ${isTeamView ? 'text-indigo-700' : 'text-brand-700'}`}>
                    {colTotal(q, 'sales_calls')}
                  </td>
                ))}
                <td className={`px-3 py-2 text-center border-l border-gray-300 ${isTeamView ? 'text-indigo-900 font-bold' : 'text-brand-800'}`}>
                  <div>{annualTotal('sales_calls')}</div>
                  {cmGrandTotal() > 0 && (
                    <div className={`text-xs font-medium mt-0.5 ${
                      annualTotal('sales_calls') >= cmGrandTotal() ? 'text-green-600' : 'text-indigo-500'
                    }`}>
                      / {cmGrandTotal()} goal
                    </div>
                  )}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* Legend */}
      <div className="flex items-center gap-4 mt-3 text-xs text-gray-500">
        <span className="font-semibold">Legend:</span>
        <span className="flex items-center gap-1">
          <span className="inline-block w-3 h-3 rounded-sm bg-amber-200 border border-amber-400"></span> Key Client (KH)
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block w-3 h-3 rounded-sm bg-green-100 border border-green-300"></span> Tier 1
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block w-3 h-3 rounded-sm bg-blue-100 border border-blue-200"></span> Tier 2
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block w-3 h-3 rounded-sm bg-gray-100 border border-gray-200"></span> Tier 3
        </span>
        {isTeamView
          ? <span className="ml-2 text-indigo-400 italic">Team Total is read-only — switch to a rep tab to edit</span>
          : <span className="ml-2 text-gray-400 italic">Click any cell and tab/click away to auto-save</span>
        }
      </div>
    </div>
  );
}
