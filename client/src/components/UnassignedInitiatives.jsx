import { useState, useEffect, useCallback } from 'react';
import { api } from '../api';

/**
 * Initiatives the client manager planned for the quarter that have no rep yet.
 * The division manager gives each one a rep here; it then shows on that rep's
 * Initiatives page and My Week.
 */
export default function UnassignedInitiatives({ reps, onAssigned }) {
  const [rows, setRows] = useState([]);
  const [busy, setBusy] = useState(null);

  const load = useCallback(() => {
    api.getOperatorTargets({ unassigned: 1 }).then(setRows).catch(() => setRows([]));
  }, []);
  useEffect(() => { load(); }, [load]);

  async function assign(id, userId) {
    if (!userId) return;
    setBusy(id);
    try {
      await api.patchOperatorTarget(id, { user_id: userId });
      load();
      onAssigned?.();
    } finally { setBusy(null); }
  }

  if (!rows.length) return null;

  return (
    <section className="card overflow-hidden mb-6 border-amber-200">
      <div className="px-5 py-3 bg-amber-50 border-b border-amber-200 flex items-center justify-between gap-3">
        <div>
          <div className="font-display font-semibold text-gray-900">Initiatives to assign</div>
          <div className="text-xs text-gray-600">Planned by the client manager. Pick a rep and it goes to their Initiatives page and My Week.</div>
        </div>
        <span className="text-xs bg-amber-200 text-amber-900 font-semibold px-2 py-0.5 rounded-full">{rows.length} unassigned</span>
      </div>
      <table className="w-full text-sm">
        <thead className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-gray-400">
          <tr>
            <th className="text-left px-5 py-2 font-medium">Operator</th>
            <th className="text-left font-medium">Clients</th>
            <th className="text-left font-medium">Quarter</th>
            <th className="text-left font-medium">Due</th>
            <th className="text-right font-medium">Cases</th>
            <th className="text-left px-5 font-medium">Rep</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(t => {
            const cases = t.clients.reduce((n, c) => n + c.opp_products.reduce((m, p) => m + (p.quantity || 0), 0), 0);
            const area = reps.filter(r => !t.division_id || !r.division_id || r.division_id === t.division_id);
            return (
              <tr key={t.id} className="border-t border-gray-100">
                <td className="px-5 py-2 font-medium text-gray-900">{t.operator_name}</td>
                <td className="py-2 text-gray-700">{t.clients.map(c => c.client_name).join(', ')}</td>
                <td className="py-2 text-gray-500">Q{t.quarter} {t.year}</td>
                <td className="py-2 text-gray-500">{t.due_date || '—'}</td>
                <td className="py-2 text-right tabular-nums">{cases.toLocaleString()}</td>
                <td className="px-5 py-2">
                  <select defaultValue="" disabled={busy === t.id} onChange={e => assign(t.id, e.target.value)}
                    className="border border-gray-200 rounded-lg px-2 py-1 bg-white text-sm">
                    <option value="" disabled>Choose a rep…</option>
                    {area.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
                  </select>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
