import { useState, useEffect, useCallback, useMemo } from 'react';
import { api } from '../api';
import { useUser } from '../context/UserContext';

const YEARS    = [2025, 2026, 2027];
const Q_LABELS = { 1: 'Q1 (Jan–Mar)', 2: 'Q2 (Apr–Jun)', 3: 'Q3 (Jul–Sep)', 4: 'Q4 (Oct–Dec)' };
const fmt = n => Number(n || 0).toLocaleString();

/** The quarter being planned: the next one, since planning happens before it starts. */
function nextQuarter() {
  const d = new Date();
  const q = Math.ceil((d.getMonth() + 1) / 3);
  return q === 4 ? { year: d.getFullYear() + 1, quarter: 1 } : { year: d.getFullYear(), quarter: q + 1 };
}

function TierPill({ tier }) {
  return tier === 'KH'
    ? <span className="text-[10px] px-1.5 py-0.5 rounded-full font-semibold bg-amber-200 text-amber-900">KEY</span>
    : <span className="text-[10px] px-1.5 py-0.5 rounded-full font-semibold bg-blue-100 text-blue-700">T1</span>;
}

/** Pick the clients and their products for an initiative. Used to create and to edit. */
function ClientsAndProducts({ segment, topClients, products, mids, setMids, pids, setPids }) {
  const toggleClient = async (id) => {
    const next = mids.includes(id) ? mids.filter(m => m !== id) : [...mids, id];
    setMids(next);
    if (!mids.includes(id) && segment) {
      // Pre-tick this client's products that fit the segment.
      const { product_ids } = await api.suggestInitiativeProducts({ segment, manufacturer_ids: String(id) });
      setPids(prev => [...new Set([...prev, ...product_ids])]);
    } else {
      setPids(prev => prev.filter(p => products.find(x => x.id === p)?.manufacturer_id !== id));
    }
  };
  const togglePid = id => setPids(prev => (prev.includes(id) ? prev.filter(p => p !== id) : [...prev, id]));

  return (
    <div className="space-y-3">
      <div>
        <div className="label">Clients</div>
        <div className="flex flex-wrap gap-1.5">
          {topClients.map(c => (
            <button key={c.id} type="button" onClick={() => toggleClient(c.id)}
              className={`text-sm px-2.5 py-1 rounded-lg border flex items-center gap-1.5 ${mids.includes(c.id) ? 'bg-brand-600 border-brand-600 text-white' : 'bg-white border-gray-200 text-gray-700 hover:border-brand-300'}`}>
              {c.tier === 'KH' ? '★ ' : ''}{c.name}
            </button>
          ))}
        </div>
      </div>
      {mids.length > 0 && (
        <div>
          <div className="label">Products to push</div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {mids.map(mid => {
              const client = topClients.find(c => c.id === mid);
              const list = products.filter(p => p.manufacturer_id === mid);
              return (
                <div key={mid} className="border border-gray-200 rounded-lg p-2.5">
                  <div className="text-xs font-semibold text-gray-800 mb-1.5">{client?.name}</div>
                  <div className="max-h-40 overflow-y-auto space-y-0.5">
                    {list.map(p => (
                      <label key={p.id} className="flex items-center gap-2 text-xs text-gray-700 cursor-pointer">
                        <input type="checkbox" checked={pids.includes(p.id)} onChange={() => togglePid(p.id)} className="accent-brand-600" />
                        {p.name}
                      </label>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function NewInitiative({ year, quarter, segments, topClients, products, onCreated, onCancel, createdBy }) {
  const [segment, setSegment] = useState('');
  const [name, setName] = useState('');
  const [notes, setNotes] = useState('');
  const [perDivision, setPerDivision] = useState(50);
  const [mids, setMids] = useState([]);
  const [pids, setPids] = useState([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const seg = segments.find(s => s.key === segment);

  async function pickSegment(key) {
    setSegment(key);
    const s = segments.find(x => x.key === key);
    if (s && (!name || /^Q\d /.test(name))) setName(`Q${quarter} ${s.label}`);
    if (key && mids.length) {
      const { product_ids } = await api.suggestInitiativeProducts({ segment: key, manufacturer_ids: mids.join(',') });
      setPids(product_ids);
    }
  }

  async function save() {
    setBusy(true); setErr(null);
    try {
      const ini = await api.createInitiative({ year, quarter, segment, name, notes, per_division: perDivision,
        manufacturer_ids: mids, product_ids: pids, created_by: createdBy });
      onCreated(ini);
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  }

  return (
    <div className="card p-5 space-y-4 border-brand-200">
      <div className="flex items-center justify-between">
        <div className="font-display font-semibold text-gray-900">New initiative · Q{quarter} {year}</div>
        <button onClick={onCancel} className="text-sm text-gray-500 hover:text-gray-800">Cancel</button>
      </div>
      <div className="grid sm:grid-cols-12 gap-3">
        <div className="sm:col-span-4">
          <label className="label">Segment</label>
          <select value={segment} onChange={e => pickSegment(e.target.value)} className="input">
            <option value="">Choose a segment…</option>
            {segments.map(s => <option key={s.key} value={s.key}>{s.label} · {s.operators} operators</option>)}
          </select>
        </div>
        <div className="sm:col-span-5">
          <label className="label">Name</label>
          <input value={name} onChange={e => setName(e.target.value)} className="input" placeholder="Q1 Pizza" />
        </div>
        <div className="sm:col-span-3">
          <label className="label">Accounts per division</label>
          <input type="number" min={1} value={perDivision} onChange={e => setPerDivision(e.target.value)} className="input" />
        </div>
      </div>
      <ClientsAndProducts segment={segment} topClients={topClients} products={products} mids={mids} setMids={setMids} pids={pids} setPids={setPids} />
      <div>
        <label className="label">Strategy note for reps</label>
        <input value={notes} onChange={e => setNotes(e.target.value)} className="input" placeholder="e.g. Ranch and parmesan on every table; mozzarella conversion" />
      </div>
      {err && <div className="text-sm text-red-600">{err}</div>}
      <div className="flex items-center gap-3">
        <button onClick={save} disabled={busy || !seg || !mids.length} className="btn-primary">Create initiative</button>
        {seg && seg.operators < perDivision && (
          <span className="text-xs text-amber-700">Only {seg.operators} operators fit {seg.label} in the CRM so far.</span>
        )}
      </div>
    </div>
  );
}

/** The agent's picks for an initiative, to review before saving. */
function OperatorPicker({ ini, onSaved, onClose }) {
  const [rows, setRows] = useState(null);
  const [picked, setPicked] = useState(new Set());
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);

  useEffect(() => {
    api.findInitiativeOperators(ini.id).then(r => {
      setRows(r.operators);
      setPicked(new Set(r.operators.map(o => o.account_id)));
    }).catch(e => setErr(e.message));
  }, [ini.id]);

  const chosen = (rows || []).filter(r => picked.has(r.account_id));
  const toggle = id => setPicked(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n; });

  async function save() {
    setBusy(true);
    try { await api.saveInitiativeAccounts(ini.id, chosen); onSaved(); } finally { setBusy(false); }
  }

  return (
    <div className="border-t border-gray-100">
      <div className="px-5 py-3 bg-gray-50 flex items-center gap-3 flex-wrap">
        <div className="text-sm text-gray-700">
          {rows === null && !err ? 'Finding operators…' : err ? <span className="text-red-600">{err}</span> :
            <>Found <b>{rows.length}</b> operators that fit {ini.segment_label} and the products. <b>{chosen.length}</b> selected · ~{fmt(chosen.reduce((s, r) => s + r.est_cases, 0))} cases/yr</>}
        </div>
        <div className="ml-auto flex items-center gap-2">
          <button onClick={onClose} className="btn-neutral py-1.5">Cancel</button>
          <button onClick={save} disabled={busy || !chosen.length} className="btn-primary py-1.5">Save {chosen.length} accounts</button>
        </div>
      </div>
      {rows && rows.length > 0 && (
        <div className="max-h-[420px] overflow-y-auto">
          <table className="w-full text-sm">
            <thead className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-gray-400 sticky top-0 bg-white">
              <tr><th className="w-8"></th><th className="text-left py-2 font-medium">Operator</th><th className="text-left font-medium">City</th><th className="text-left font-medium">Area</th><th className="text-left font-medium">Why</th><th className="text-right px-5 font-medium">Est. cases</th></tr>
            </thead>
            <tbody>
              {rows.map(r => (
                <tr key={r.account_id} className={`border-t border-gray-100 ${picked.has(r.account_id) ? '' : 'opacity-40'}`}>
                  <td className="pl-5 py-1.5"><input type="checkbox" checked={picked.has(r.account_id)} onChange={() => toggle(r.account_id)} className="accent-brand-600" /></td>
                  <td className="py-1.5 font-medium text-gray-900">{r.name}</td>
                  <td className="py-1.5 text-gray-600">{r.city}</td>
                  <td className="py-1.5 text-gray-500 text-xs">{r.division_name}</td>
                  <td className="py-1.5 text-xs text-gray-500">{r.reason}</td>
                  <td className="px-5 py-1.5 text-right tabular-nums">{fmt(r.est_cases)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function InitiativeCard({ ini, topClients, products, onChanged }) {
  const [finding, setFinding] = useState(false);
  const [editing, setEditing] = useState(false);
  const [mids, setMids] = useState(ini.clients.map(c => c.id));
  const [pids, setPids] = useState(ini.products.map(p => p.id));
  const byClient = ini.clients.map(c => ({ ...c, products: ini.products.filter(p => p.manufacturer_id === c.id) }));

  async function saveEdit() {
    await api.updateInitiative(ini.id, { manufacturer_ids: mids, product_ids: pids });
    setEditing(false); onChanged();
  }
  async function remove() {
    if (!confirm(`Delete ${ini.name} and its ${ini.accounts} accounts?`)) return;
    await api.deleteInitiative(ini.id); onChanged();
  }

  return (
    <div className="card overflow-hidden">
      <div className="px-5 py-3 bg-brand-50 border-b border-brand-100 flex items-center gap-3 flex-wrap">
        <span className="font-display font-semibold text-gray-900 text-base">{ini.name}</span>
        <span className="text-xs bg-white border border-brand-200 text-brand-800 px-2 py-0.5 rounded-full">{ini.segment_label}</span>
        <span className="text-xs text-gray-500">
          {ini.by_division.length
            ? ini.by_division.map(d => `${d.accounts} accounts in ${d.division_name || 'no area'}${d.unassigned ? ` (${d.unassigned} without a rep)` : ''}`).join(' · ')
            : `No accounts yet · target ${ini.per_division} per division`}
        </span>
        <div className="ml-auto flex items-center gap-2">
          <button onClick={() => setEditing(e => !e)} className="text-sm text-gray-500 hover:text-gray-800">{editing ? 'Close' : 'Edit'}</button>
          <button onClick={remove} className="text-sm text-red-500 hover:text-red-700">Delete</button>
          <button onClick={() => setFinding(true)} disabled={finding} className="btn-primary py-1.5">
            {ini.accounts ? 'Find more operators' : `Find ${ini.per_division} operators per division`}
          </button>
        </div>
      </div>
      {editing ? (
        <div className="p-5 space-y-3">
          <ClientsAndProducts segment={ini.segment} topClients={topClients} products={products} mids={mids} setMids={setMids} pids={pids} setPids={setPids} />
          <button onClick={saveEdit} className="btn-primary py-1.5">Save clients and products</button>
        </div>
      ) : (
        <div className="px-5 py-3 grid sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-2">
          {byClient.map(c => (
            <div key={c.id} className="text-sm">
              <div className="flex items-center gap-1.5 font-medium text-gray-900"><TierPill tier={c.tier} />{c.name}</div>
              <div className="text-xs text-gray-500 mt-0.5">{c.products.length ? c.products.map(p => p.name).join(' · ') : 'No products picked'}</div>
            </div>
          ))}
          {ini.notes && <div className="text-xs text-gray-600 italic sm:col-span-2 lg:col-span-3">{ini.notes}</div>}
        </div>
      )}
      {finding && <OperatorPicker ini={ini} onClose={() => setFinding(false)} onSaved={() => { setFinding(false); onChanged(); }} />}
    </div>
  );
}

/** Step 2 of quarter planning: segment initiatives for top clients, each with ~50 target operators per division. */
export default function InitiativePlanning() {
  const { currentUser } = useUser();
  const start = nextQuarter();
  const [year, setYear] = useState(String(start.year));
  const [quarter, setQuarter] = useState(String(start.quarter));
  const [list, setList] = useState(null);
  const [segments, setSegments] = useState([]);
  const [manufacturers, setManufacturers] = useState([]);
  const [products, setProducts] = useState([]);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    Promise.all([api.getSegments(), api.getManufacturers(), api.getProducts()]).then(([s, m, p]) => {
      setSegments(s); setManufacturers(m); setProducts(p);
    });
  }, []);
  const topClients = useMemo(() => manufacturers.filter(m => m.tier === 'KH' || m.tier === '1')
    .sort((a, b) => (a.tier === 'KH' ? -1 : b.tier === 'KH' ? 1 : a.name.localeCompare(b.name))), [manufacturers]);

  const load = useCallback(() => {
    api.getInitiatives({ year, quarter }).then(setList);
  }, [year, quarter]);
  useEffect(() => { setList(null); load(); }, [load]);

  const totalAccounts = (list || []).reduce((s, i) => s + i.accounts, 0);

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h2 className="text-lg font-semibold text-gray-900 mb-0.5">Initiatives</h2>
          <p className="text-gray-500 text-sm max-w-3xl">
            Each initiative is a quarter-long push on one segment (pizza, Mexican, coffee shops…) with the top clients and products that fit it.
            The CRM then finds the operators that match, about 50 per division, and the division manager splits them among reps on the Rep targets tab.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select value={year} onChange={e => setYear(e.target.value)} className="text-sm border border-gray-300 rounded-lg px-3 py-1.5 bg-white text-gray-700">
            {YEARS.map(y => <option key={y} value={String(y)}>{y}</option>)}
          </select>
          <select value={quarter} onChange={e => setQuarter(e.target.value)} className="text-sm border border-gray-300 rounded-lg px-3 py-1.5 bg-white text-gray-700">
            {[1, 2, 3, 4].map(q => <option key={q} value={String(q)}>{Q_LABELS[q]}</option>)}
          </select>
          {!adding && <button onClick={() => setAdding(true)} className="btn-primary py-1.5">+ New initiative</button>}
        </div>
      </div>

      {adding && (
        <NewInitiative year={parseInt(year, 10)} quarter={parseInt(quarter, 10)} segments={segments} topClients={topClients} products={products}
          createdBy={currentUser?.id} onCancel={() => setAdding(false)} onCreated={() => { setAdding(false); load(); }} />
      )}

      {list === null ? (
        <div className="text-gray-400 text-sm py-8 text-center">Loading…</div>
      ) : list.length === 0 && !adding ? (
        <div className="card p-8 text-center text-sm text-gray-500">
          No initiatives for Q{quarter} {year} yet. Click <b>New initiative</b> to pick a segment, its clients and products.
        </div>
      ) : (
        <>
          {list.length > 0 && <div className="font-mono text-[11px] uppercase tracking-[0.08em] text-gray-500">{list.length} initiative{list.length === 1 ? '' : 's'} · {fmt(totalAccounts)} target accounts</div>}
          {list.map(ini => <InitiativeCard key={ini.id} ini={ini} topClients={topClients} products={products} onChanged={load} />)}
        </>
      )}
    </div>
  );
}
