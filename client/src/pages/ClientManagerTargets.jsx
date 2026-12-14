import { useState, useEffect, useCallback } from 'react';
import { api } from '../api';
import { useUser } from '../context/UserContext';

const YEARS    = [2025, 2026, 2027];
const QUARTERS = [1, 2, 3, 4];
const Q_LABELS = { 1: 'Q1 (Jan–Mar)', 2: 'Q2 (Apr–Jun)', 3: 'Q3 (Jul–Sep)', 4: 'Q4 (Oct–Dec)' };

function fmt(n) { return Number(n || 0).toLocaleString(); }

function pct(actual, goal) {
  if (!goal) return null;
  return Math.min(200, Math.round((actual / goal) * 100));
}

function PctPill({ actual, goal }) {
  const p = pct(actual, goal);
  if (p === null) return null;
  const color = p >= 100 ? 'bg-green-100 text-green-700' : p >= 70 ? 'bg-yellow-100 text-yellow-700' : 'bg-red-100 text-red-600';
  return <span className={`text-xs font-semibold px-1.5 py-0.5 rounded-full ${color}`}>{p}%</span>;
}

export default function ClientManagerTargets() {
  const { currentUser } = useUser();

  const curQ = Math.ceil((new Date().getMonth() + 1) / 3);
  const [year,    setYear]    = useState(String(new Date().getFullYear()));
  const [quarter, setQuarter] = useState(String(curQ));
  const [manufacturers, setManufacturers] = useState([]);   // KH + T1 only
  const [divisions,     setDivisions]     = useState([]);
  const [targets,       setTargets]       = useState({});   // key: `${mfr_id}_${div_id}`
  const [actuals,       setActuals]       = useState({});   // key: `${mfr_id}` → {actual_calls, cases_sold}
  const [saving,        setSaving]        = useState({});   // key: `${mfr_id}_${div_id}`
  const [dirty,         setDirty]         = useState({});
  const [loading,       setLoading]       = useState(true);
  const [saveMsg,       setSaveMsg]       = useState(null);

  // Local edits before saving: key → {target_calls, target_cases, notes}
  const [edits, setEdits] = useState({});

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [mfrs, divs, tgts, dash] = await Promise.all([
        api.getManufacturers().then(all => all.filter(m => m.tier === 'KH' || m.tier === '1')),
        api.getDivisions(),
        api.getClientManagerTargets({ year, quarter }),
        api.getClientManagerDashboard({ year, quarter }),
      ]);

      // Sort KH first, then T1 alphabetically
      const sorted = (mfrs || [])
        .filter(m => m.tier === 'KH' || m.tier === '1')
        .sort((a, b) => {
          if (a.tier === 'KH') return -1;
          if (b.tier === 'KH') return 1;
          return a.name.localeCompare(b.name);
        });

      setManufacturers(sorted);
      setDivisions(divs || []);

      // Index targets by `${mfr_id}_${div_id}`
      const tgtMap = {};
      (tgts || []).forEach(t => { tgtMap[`${t.manufacturer_id}_${t.division_id}`] = t; });
      setTargets(tgtMap);

      // Index actuals by mfr_id
      const actMap = {};
      (dash?.manufacturerActivity || []).forEach(m => {
        actMap[m.id] = { actual_calls: m.actual_calls, cases_sold: m.cases_sold };
      });
      setActuals(actMap);

      // Seed edits from existing targets
      const editMap = {};
      (tgts || []).forEach(t => {
        editMap[`${t.manufacturer_id}_${t.division_id}`] = {
          target_calls: String(t.target_calls || ''),
          target_cases: String(t.target_cases || ''),
          notes:        t.notes || '',
        };
      });
      setEdits(editMap);
      setDirty({});
    } finally {
      setLoading(false);
    }
  }, [year, quarter]);

  useEffect(() => { load(); }, [load]);

  function handleEdit(mfrId, divId, field, value) {
    const key = `${mfrId}_${divId}`;
    setEdits(prev => ({ ...prev, [key]: { ...(prev[key] || {}), [field]: value } }));
    setDirty(prev => ({ ...prev, [key]: true }));
  }

  async function handleSave(mfrId, divId) {
    const key = `${mfrId}_${divId}`;
    const edit = edits[key] || {};
    setSaving(prev => ({ ...prev, [key]: true }));
    try {
      await api.upsertClientManagerTarget({
        manager_id:      currentUser?.id,
        manufacturer_id: mfrId,
        division_id:     divId,
        year:            parseInt(year),
        quarter:         parseInt(quarter),
        target_calls:    parseInt(edit.target_calls) || 0,
        target_cases:    parseInt(edit.target_cases) || 0,
        notes:           edit.notes || null,
      });
      setDirty(prev => ({ ...prev, [key]: false }));
      setSaveMsg('Saved!');
      setTimeout(() => setSaveMsg(null), 1800);
      // Refresh targets silently
      const tgts = await api.getClientManagerTargets({ year, quarter });
      const tgtMap = {};
      (tgts || []).forEach(t => { tgtMap[`${t.manufacturer_id}_${t.division_id}`] = t; });
      setTargets(tgtMap);
    } finally {
      setSaving(prev => ({ ...prev, [key]: false }));
    }
  }

  async function handleSaveAll() {
    const dirtyKeys = Object.entries(dirty).filter(([, v]) => v).map(([k]) => k);
    for (const key of dirtyKeys) {
      const [mfrIdStr, divIdStr] = key.split('_');
      await handleSave(parseInt(mfrIdStr), parseInt(divIdStr));
    }
  }

  const hasDirty = Object.values(dirty).some(Boolean);

  return (
    <div className="p-6 space-y-6">

      {/* ── Header ──────────────────────────────────────────────────────── */}
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <div className="flex items-center gap-2 mb-0.5">
            <span className="text-2xl">📐</span>
            <h1 className="text-2xl font-semibold tracking-tight text-gray-900">Call &amp; Case Targets</h1>
          </div>
          <p className="text-gray-500 text-sm">
            Set per-division call counts and case volume targets for KH &amp; Tier 1 accounts.
            These flow down to the division manager to delegate among reps.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {saveMsg && (
            <span className="text-sm text-green-600 font-medium bg-green-50 border border-green-200 px-3 py-1.5 rounded-lg">
              ✓ {saveMsg}
            </span>
          )}
          {hasDirty && (
            <button
              onClick={handleSaveAll}
              className="px-4 py-1.5 bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold rounded-lg transition-colors"
            >
              Save All Changes
            </button>
          )}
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
            {QUARTERS.map(q => <option key={q} value={String(q)}>{Q_LABELS[q]}</option>)}
          </select>
        </div>
      </div>

      {/* ── Context banner ────────────────────────────────────────────────── */}
      <div className="bg-indigo-50 border border-indigo-200 rounded-xl px-5 py-3 text-sm text-indigo-800">
        <strong>How this works:</strong> Enter your target call counts and case volumes per manufacturer per division.
        Bob Henderson (Chicago) will see these targets on his Team Dashboard and distribute them among his reps.
      </div>

      {loading && <div className="text-gray-400 text-sm py-8 text-center">Loading…</div>}

      {!loading && manufacturers.length > 0 && divisions.length > 0 && (
        <div className="space-y-6">
          {manufacturers.map(mfr => {
            const act = actuals[mfr.id] || {};
            return (
              <div key={mfr.id} className={`bg-white rounded-2xl shadow-sm border ${mfr.tier === 'KH' ? 'border-amber-200' : 'border-gray-100'} overflow-hidden`}>

                {/* Manufacturer header */}
                <div className={`px-5 py-4 border-b flex items-center justify-between ${mfr.tier === 'KH' ? 'bg-amber-50 border-amber-200' : 'bg-gray-50 border-gray-100'}`}>
                  <div className="flex items-center gap-3">
                    <span className={`text-xs px-2.5 py-1 rounded-full font-semibold ${mfr.tier === 'KH' ? 'bg-amber-200 text-amber-900' : 'bg-blue-100 text-blue-700'}`}>
                      {mfr.tier === 'KH' ? 'Key Account' : 'Tier 1'}
                    </span>
                    <h3 className="font-semibold text-gray-900">{mfr.name}</h3>
                  </div>
                  <div className="flex items-center gap-4 text-sm">
                    <span className="text-gray-500">Actual calls: <strong className="text-gray-900">{fmt(act.actual_calls)}</strong></span>
                    <span className="text-gray-500">Annual cases won: <strong className="text-green-700">{fmt(act.cases_sold)}</strong></span>
                  </div>
                </div>

                {/* Division rows */}
                <div className="divide-y divide-gray-50">
                  {divisions.map(div => {
                    const key  = `${mfr.id}_${div.id}`;
                    const edit = edits[key] || { target_calls: '', target_cases: '', notes: '' };
                    const saved = targets[key];
                    const isDirty = dirty[key];
                    const isSaving = saving[key];

                    // Accumulated division-level actuals (best we can do without per-div breakdown)
                    const divCallTarget = parseInt(edit.target_calls) || 0;
                    const divCaseTarget = parseInt(edit.target_cases) || 0;
                    const divActCalls   = saved ? act.actual_calls : 0;   // simplified

                    return (
                      <div key={div.id} className="px-5 py-4">
                        <div className="flex items-start gap-4 flex-wrap">
                          <div className="w-40 shrink-0">
                            <div className="text-sm font-medium text-gray-900">{div.name}</div>
                            <div className="text-xs text-gray-500 mt-0.5">Division</div>
                            {saved && !isDirty && (
                              <div className="mt-1 flex items-center gap-1">
                                <PctPill actual={act.actual_calls} goal={saved.target_calls} />
                              </div>
                            )}
                          </div>

                          {/* Calls target */}
                          <div className="flex-1 min-w-36">
                            <label className="block text-xs text-gray-500 mb-1 font-medium">Operator Calls Target</label>
                            <input
                              type="number"
                              min="0"
                              value={edit.target_calls}
                              onChange={e => handleEdit(mfr.id, div.id, 'target_calls', e.target.value)}
                              placeholder="e.g. 120"
                              className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-brand-400 tabular-nums"
                            />
                            {divCallTarget > 0 && act.actual_calls > 0 && (
                              <div className="mt-1 text-xs text-gray-400">
                                Actual {fmt(act.actual_calls)} / Target {fmt(divCallTarget)} —{' '}
                                <span className={`font-semibold ${pct(act.actual_calls, divCallTarget) >= 100 ? 'text-green-600' : 'text-yellow-600'}`}>
                                  {pct(act.actual_calls, divCallTarget)}%
                                </span>
                              </div>
                            )}
                          </div>

                          {/* Cases target */}
                          <div className="flex-1 min-w-36">
                            <label className="block text-xs text-gray-500 mb-1 font-medium">Case Volume Target</label>
                            <input
                              type="number"
                              min="0"
                              value={edit.target_cases}
                              onChange={e => handleEdit(mfr.id, div.id, 'target_cases', e.target.value)}
                              placeholder="e.g. 50000"
                              className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-brand-400 tabular-nums"
                            />
                            {divCaseTarget > 0 && act.cases_sold > 0 && (
                              <div className="mt-1 text-xs text-gray-400">
                                Sold {fmt(act.cases_sold)} / Target {fmt(divCaseTarget)} —{' '}
                                <span className={`font-semibold ${pct(act.cases_sold, divCaseTarget) >= 100 ? 'text-green-600' : 'text-yellow-600'}`}>
                                  {pct(act.cases_sold, divCaseTarget)}%
                                </span>
                              </div>
                            )}
                          </div>

                          {/* Notes */}
                          <div className="flex-1 min-w-48">
                            <label className="block text-xs text-gray-500 mb-1 font-medium">Notes (optional)</label>
                            <input
                              type="text"
                              value={edit.notes}
                              onChange={e => handleEdit(mfr.id, div.id, 'notes', e.target.value)}
                              placeholder="Focus area, context…"
                              className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-brand-400"
                            />
                          </div>

                          {/* Save button */}
                          <div className="flex items-end pb-0.5 shrink-0">
                            <button
                              onClick={() => handleSave(mfr.id, div.id)}
                              disabled={!isDirty || isSaving}
                              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                                isDirty
                                  ? 'bg-brand-600 hover:bg-brand-700 text-white'
                                  : 'bg-gray-100 text-gray-400 cursor-default'
                              }`}
                            >
                              {isSaving ? '…' : isDirty ? 'Save' : saved ? '✓ Saved' : 'Save'}
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {!loading && (manufacturers.length === 0 || divisions.length === 0) && (
        <div className="text-center py-12 text-gray-400 text-sm">
          {manufacturers.length === 0 ? 'No KH or Tier 1 manufacturers found.' : 'No divisions configured.'}
        </div>
      )}
    </div>
  );
}
