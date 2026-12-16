import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';

const STATUS = [
  { value: 'open', label: 'Open' },
  { value: 'won', label: 'Won' },
  { value: 'not_fit', label: 'Not a fit' },
];
const STATUS_STYLE = { open: 'bg-white text-gray-700 border-gray-200', won: 'bg-green-50 text-green-800 border-green-200', not_fit: 'bg-gray-100 text-gray-500 border-gray-200' };
const fmtDate = d => (d ? new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : null);

function SegmentCard({ ini, onChanged, showRep }) {
  const [open, setOpen] = useState(true);
  const accounts = ini.accounts || [];
  const called = accounts.filter(a => a.last_call).length;
  const byClient = ini.clients.map(c => ({ ...c, products: ini.products.filter(p => p.manufacturer_id === c.id) }));

  async function setStatus(id, status) {
    await api.patchInitiativeAccount(id, { status });
    onChanged();
  }

  return (
    <div className="card overflow-hidden">
      <div className="px-4 py-2.5 bg-brand-50 border-b border-brand-100 flex items-center gap-3 flex-wrap">
        <button onClick={() => setOpen(o => !o)} className="text-gray-400 hover:text-gray-700 w-4">{open ? '▾' : '▸'}</button>
        <span className="font-display font-semibold text-gray-900">{ini.name}</span>
        <span className="text-xs bg-white border border-brand-200 text-brand-800 px-2 py-0.5 rounded-full">{ini.segment_label} initiative</span>
        <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-gray-500 ml-auto">
          {accounts.length} accounts · {called} called · {ini.won} won · ~{Number(ini.est_cases || 0).toLocaleString()} cs/yr
        </span>
      </div>
      {open && (
        <>
          <div className="px-4 py-2.5 border-b border-gray-100 grid sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-1.5">
            {byClient.map(c => (
              <div key={c.id} className="text-sm">
                <span className="font-medium text-gray-900">{c.name}</span>
                <span className="text-xs text-gray-500"> · {c.products.map(p => p.name).join(' · ') || 'any products'}</span>
              </div>
            ))}
            {ini.notes && <div className="text-xs text-gray-600 italic sm:col-span-2 lg:col-span-3">{ini.notes}</div>}
          </div>
          {accounts.length === 0 ? (
            <div className="px-4 py-4 text-sm text-gray-500">No accounts assigned yet. The division manager splits them on the Targets page.</div>
          ) : (
            <div className="max-h-[480px] overflow-y-auto">
              <table className="w-full text-sm">
                <thead className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-gray-400 sticky top-0 bg-white">
                  <tr>
                    <th className="text-left px-4 py-2 font-medium">Operator</th>
                    <th className="text-left font-medium">City</th>
                    {showRep && <th className="text-left font-medium">Rep</th>}
                    <th className="text-left font-medium">Why it fits</th>
                    <th className="text-right font-medium pr-4">Cases/yr</th>
                    <th className="text-left font-medium">Last call</th>
                    <th className="text-left font-medium pr-4">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {accounts.map(a => (
                    <tr key={a.id} className={`border-t border-gray-100 ${a.status === 'not_fit' ? 'opacity-50' : ''}`}>
                      <td className="px-4 py-1.5 font-medium"><Link to={`/accounts/${a.account_id}`} className="text-gray-900 hover:text-brand-700">{a.name}</Link></td>
                      <td className="py-1.5 text-gray-600">{a.city}</td>
                      {showRep && <td className="py-1.5 text-gray-600">{a.rep_name || '—'}</td>}
                      <td className="py-1.5 text-xs text-gray-500 max-w-md">{a.reason}</td>
                      <td className="py-1.5 text-right tabular-nums pr-4">{(a.est_cases || 0).toLocaleString()}</td>
                      <td className="py-1.5 text-xs text-gray-500">{fmtDate(a.last_call) || <span className="text-amber-700">Not yet</span>}</td>
                      <td className="py-1.5 pr-4">
                        <select value={a.status} onChange={e => setStatus(a.id, e.target.value)}
                          className={`text-xs border rounded-md px-1.5 py-0.5 ${STATUS_STYLE[a.status]}`}>
                          {STATUS.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}

/** Segment initiatives on the Initiatives page: a rep sees their own accounts; managers see the team's. */
export default function SegmentInitiatives({ year, quarter, userId, divisionId, showRep, onLoaded }) {
  const [list, setList] = useState([]);
  const load = useCallback(() => {
    const params = { year, quarter, with_accounts: 1 };
    if (userId) params.user_id = userId;
    if (divisionId) params.division_id = divisionId;
    api.getInitiatives(params).then(l => { setList(l); onLoaded?.(l.length); }).catch(() => { setList([]); onLoaded?.(0); });
  }, [year, quarter, userId, divisionId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [load]);
  if (!list.length) return null;
  return (
    <div className="space-y-3">
      {list.map(ini => <SegmentCard key={ini.id} ini={ini} onChanged={load} showRep={showRep} />)}
    </div>
  );
}
