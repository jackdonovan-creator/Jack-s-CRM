import { useState, useEffect, useCallback } from 'react';
import { api } from '../api';
import { useUser } from '../context/UserContext';

const qIndex = (y, q) => y * 4 + q;

/** One initiative's accounts in the manager's division, with a rep picker on each. */
function InitiativeSplit({ ini, divisionId, reps, onChanged }) {
  const [open, setOpen] = useState(false);
  const [accounts, setAccounts] = useState(null);
  const [busy, setBusy] = useState(false);
  const div = ini.by_division.find(d => !divisionId || d.division_id === divisionId) || { accounts: 0, unassigned: 0 };

  const loadAccounts = useCallback(() => {
    api.getInitiative(ini.id, divisionId ? { division_id: divisionId } : {}).then(r => setAccounts(r.accounts));
  }, [ini.id, divisionId]);
  useEffect(() => { if (open) loadAccounts(); }, [open, loadAccounts]);

  async function split() {
    setBusy(true);
    try {
      const divs = divisionId ? [divisionId] : ini.by_division.map(d => d.division_id).filter(Boolean);
      for (const d of divs) await api.splitInitiative(ini.id, d);
      onChanged();
      if (open) loadAccounts();
    } finally { setBusy(false); }
  }
  async function assign(id, userId) {
    await api.patchInitiativeAccount(id, { user_id: userId || null });
    loadAccounts(); onChanged();
  }

  const perRep = {};
  (accounts || []).forEach(a => { if (a.rep_name) perRep[a.rep_name] = (perRep[a.rep_name] || 0) + 1; });

  return (
    <div className="border-t border-gray-100 first:border-t-0">
      <div className="px-5 py-3 flex items-center gap-3 flex-wrap">
        <button onClick={() => setOpen(o => !o)} className="text-gray-400 hover:text-gray-700 w-4">{open ? '▾' : '▸'}</button>
        <span className="font-display font-semibold text-gray-900">{ini.name}</span>
        <span className="text-xs text-gray-500">Q{ini.quarter} {ini.year} · {ini.clients.map(c => c.name).join(', ')}</span>
        <span className="text-xs text-gray-600 ml-auto">{div.accounts} accounts</span>
        {div.unassigned > 0
          ? <span className="text-xs bg-amber-100 text-amber-800 font-semibold px-2 py-0.5 rounded-full">{div.unassigned} without a rep</span>
          : div.accounts > 0 && <span className="text-xs bg-brand-50 text-brand-800 px-2 py-0.5 rounded-full">All assigned</span>}
        {div.unassigned > 0 && (
          <button onClick={split} disabled={busy} className="btn-primary py-1">Split evenly among {reps.length} reps</button>
        )}
      </div>
      {open && accounts && (
        <div className="px-5 pb-4">
          {Object.keys(perRep).length > 0 && (
            <div className="text-xs text-gray-500 mb-2">{Object.entries(perRep).map(([n, c]) => `${n.split(' ')[0]} ${c}`).join(' · ')}</div>
          )}
          <div className="max-h-96 overflow-y-auto border border-gray-100 rounded-lg">
            <table className="w-full text-sm">
              <thead className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-gray-400 sticky top-0 bg-white">
                <tr><th className="text-left px-3 py-2 font-medium">Operator</th><th className="text-left font-medium">City</th><th className="text-right font-medium pr-4">Est. cases</th><th className="text-left font-medium">Rep</th></tr>
              </thead>
              <tbody>
                {accounts.map(a => (
                  <tr key={a.id} className="border-t border-gray-100">
                    <td className="px-3 py-1.5 font-medium text-gray-900">{a.name}</td>
                    <td className="py-1.5 text-gray-600">{a.city}</td>
                    <td className="py-1.5 text-right tabular-nums pr-4">{(a.est_cases || 0).toLocaleString()}</td>
                    <td className="py-1.5 pr-3">
                      <select value={a.user_id || ''} onChange={e => assign(a.id, e.target.value)}
                        className={`border rounded-lg px-2 py-0.5 text-sm bg-white ${a.user_id ? 'border-gray-200' : 'border-amber-300'}`}>
                        <option value="">No rep</option>
                        {reps.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Segment initiatives the client manager planned, for the division manager to split among
 * reps. Shows the current quarter and anything later.
 */
export default function InitiativeAccountSplit({ reps, onAssigned }) {
  const { currentUser } = useUser();
  const [list, setList] = useState([]);
  const divisionId = currentUser?.division_id || null;
  const myReps = reps.filter(r => !divisionId || !r.division_id || r.division_id === divisionId);

  const load = useCallback(() => {
    const now = new Date();
    const cur = qIndex(now.getFullYear(), Math.ceil((now.getMonth() + 1) / 3));
    api.getInitiatives(divisionId ? { division_id: divisionId } : {})
      .then(all => setList(all.filter(i => qIndex(i.year, i.quarter) >= cur && i.accounts > 0)
        .sort((a, b) => qIndex(b.year, b.quarter) - qIndex(a.year, a.quarter))))
      .catch(() => setList([]));
  }, [divisionId]);
  useEffect(() => { load(); }, [load]);

  if (!list.length) return null;
  const unassigned = list.reduce((s, i) => s + i.unassigned, 0);

  return (
    <section className={`card overflow-hidden mb-6 ${unassigned ? 'border-amber-200' : ''}`}>
      <div className={`px-5 py-3 border-b flex items-center justify-between gap-3 ${unassigned ? 'bg-amber-50 border-amber-200' : 'bg-gray-50 border-gray-100'}`}>
        <div>
          <div className="font-display font-semibold text-gray-900">Initiative accounts</div>
          <div className="text-xs text-gray-600">Planned by the client manager. Give each account a rep; it then shows on that rep's Initiatives page and My Week.</div>
        </div>
        {unassigned > 0 && <span className="text-xs bg-amber-200 text-amber-900 font-semibold px-2 py-0.5 rounded-full">{unassigned} accounts without a rep</span>}
      </div>
      {list.map(ini => (
        <InitiativeSplit key={ini.id} ini={ini} divisionId={divisionId} reps={myReps} onChanged={() => { load(); onAssigned?.(); }} />
      ))}
    </section>
  );
}
