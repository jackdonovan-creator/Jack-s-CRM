import { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useUser } from '../context/UserContext';
import Modal from '../components/Modal';
import {
  LOCATIONS, locationLabel, REGISTRY_ROLES, APPROVER_ROLES, stockStatus, Pill, Stat, when, plural,
} from '../components/samples/shared';

const ACTIONS = [
  { key: 'pulled', label: 'Pulled for a call', hint: 'How many did you take out?' },
  { key: 'received', label: 'Received', hint: 'How many arrived?' },
  { key: 'counted', label: 'Counted', hint: 'How many are there now?' },
];
const LOG_LABEL = { added: 'Added', received: 'Received', pulled: 'Pulled', adjusted: 'Adjusted', counted: 'Counted' };

function initials(name) {
  return (name || '?').split(' ').map(p => p[0]).join('').slice(0, 2).toUpperCase();
}

// Monday of this week in the browser's time zone, as YYYY-MM-DD.
function thisMonday() {
  const d = new Date();
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.toLocaleDateString('en-CA');
}

function LogChangeModal({ item, canCount, accounts, onClose, onSaved }) {
  const { currentUser } = useUser();
  const choices = canCount ? ACTIONS : ACTIONS.filter(a => a.key === 'pulled');
  const [action, setAction] = useState(choices[0].key);
  const [qty, setQty] = useState(action === 'counted' ? item.qty_on_hand : 1);
  const [accountId, setAccountId] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const hint = ACTIONS.find(a => a.key === action).hint;

  const save = async (e) => {
    e.preventDefault();
    setSaving(true); setError('');
    try {
      await api.adjustSampleItem(item.id, { user_id: currentUser.id, action, qty: Number(qty), account_id: accountId || null, note });
      onSaved();
    } catch (err) { setError(err.message); setSaving(false); }
  };

  return (
    <Modal title={`Log a change: ${item.name}`} onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        <p className="text-sm text-gray-600">{plural(item.qty_on_hand, item.unit)} in the {locationLabel(item.location).label.toLowerCase()} now{item.par_qty ? `, baseline ${item.par_qty}` : ''}.</p>
        <div className="flex gap-2">
          {choices.map(a => (
            <button type="button" key={a.key} onClick={() => { setAction(a.key); setQty(a.key === 'counted' ? item.qty_on_hand : 1); }}
              className={`btn ${action === a.key ? 'btn-primary' : 'btn-neutral'}`}>{a.label}</button>
          ))}
        </div>
        <div>
          <label className="label">{hint}</label>
          <input type="number" min="0" className="input w-32" value={qty} onChange={e => setQty(e.target.value)} required />
        </div>
        {action === 'pulled' && (
          <div>
            <label className="label">For which operator? (optional)</label>
            <select className="input" value={accountId} onChange={e => setAccountId(e.target.value)}>
              <option value="">—</option>
              {accounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </div>
        )}
        <div>
          <label className="label">Note (optional)</label>
          <input className="input" value={note} onChange={e => setNote(e.target.value)} placeholder="e.g. damaged case thrown out" />
        </div>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
          <button className="btn-primary" disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
        </div>
      </form>
    </Modal>
  );
}

function AddItemModal({ items, onClose, onSaved }) {
  const { currentUser } = useUser();
  const [products, setProducts] = useState([]);
  const [form, setForm] = useState({ product_id: '', location: '', qty_on_hand: 0, par_qty: 2, notes: '' });
  const [error, setError] = useState('');
  useEffect(() => { api.getProducts({ active: 'true' }).then(setProducts); }, []);
  const inRegistry = new Set(items.map(i => i.product_id));
  const byMfr = useMemo(() => {
    const g = {};
    products.filter(p => !inRegistry.has(p.id)).forEach(p => { (g[p.manufacturer_name || 'Other'] ||= []).push(p); });
    return Object.entries(g).sort(([a], [b]) => a.localeCompare(b));
  }, [products, items]);
  const set = k => e => setForm(f => ({ ...f, [k]: e.target.value }));

  const save = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api.createSampleItem({ ...form, user_id: currentUser.id, location: form.location || undefined });
      onSaved();
    } catch (err) { setError(err.message); }
  };

  return (
    <Modal title="Add a sample to the registry" onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        <div>
          <label className="label">Product *</label>
          <select className="input" value={form.product_id} onChange={set('product_id')} required>
            <option value="">Choose from the product catalog…</option>
            {byMfr.map(([mfr, list]) => (
              <optgroup key={mfr} label={mfr}>
                {list.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
              </optgroup>
            ))}
          </select>
        </div>
        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="label">Kept in</label>
            <select className="input" value={form.location} onChange={set('location')}>
              <option value="">Guess from category</option>
              {LOCATIONS.map(l => <option key={l.key} value={l.key}>{l.label}</option>)}
            </select>
          </div>
          <div>
            <label className="label">In house now</label>
            <input type="number" min="0" className="input" value={form.qty_on_hand} onChange={set('qty_on_hand')} />
          </div>
          <div>
            <label className="label">Baseline</label>
            <input type="number" min="0" className="input" value={form.par_qty} onChange={set('par_qty')} />
          </div>
        </div>
        <p className="text-xs text-gray-500">The baseline is how many should always be in house. Use 0 for samples you keep but don't restock.</p>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
          <button className="btn-primary">Add sample</button>
        </div>
      </form>
    </Modal>
  );
}

function ParInput({ item, onSave }) {
  const [v, setV] = useState(item.par_qty);
  useEffect(() => setV(item.par_qty), [item.par_qty]);
  return (
    <input type="number" min="0" value={v} aria-label={`Baseline for ${item.name}`}
      className="w-16 rounded border px-2 py-1 text-sm text-right" style={{ borderColor: '#E6E8E6' }}
      onChange={e => setV(e.target.value)}
      onBlur={() => { if (Number(v) !== item.par_qty) onSave(Number(v)); }}
      onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
  );
}

export default function SampleRoom() {
  const { currentUser, users } = useUser();
  const [items, setItems] = useState([]);
  const [log, setLog] = useState([]);
  const [summary, setSummary] = useState(null);
  const [walks, setWalks] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('registry');
  const [location, setLocation] = useState('');
  const [baselineOnly, setBaselineOnly] = useState(false);
  const [search, setSearch] = useState('');
  const [changing, setChanging] = useState(null);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState('');

  const canEdit = REGISTRY_ROLES.includes(currentUser?.role);
  const canApprove = APPROVER_ROLES.includes(currentUser?.role);
  const officeManager = currentUser?.role === 'office_manager' ? currentUser : users.find(u => u.role === 'office_manager');

  const load = async () => {
    const [i, l, s, w] = await Promise.all([api.getSampleItems(), api.getSampleLog({ limit: 100 }), api.getSampleSummary(), api.getWalkthroughs()]);
    setItems(i); setLog(l); setSummary(s); setWalks(w); setLoading(false);
  };
  useEffect(() => { load(); api.getAccounts().then(setAccounts).catch(() => {}); }, []);

  const savePar = async (item, par) => {
    setError('');
    try { await api.updateSampleItem(item.id, { user_id: currentUser.id, par_qty: par }); load(); }
    catch (err) { setError(err.message); }
  };

  const shown = items.filter(i =>
    (!location || i.location === location) && (!baselineOnly || i.par_qty > 0) &&
    (!search || `${i.name} ${i.manufacturer_name} ${i.sku}`.toLowerCase().includes(search.toLowerCase())));

  const monday = thisMonday();
  const walkedThisWeek = walks.some(w => w.status !== 'failed' && new Date(w.created_at.replace(' ', 'T') + 'Z').toLocaleDateString('en-CA') >= monday);
  const t = summary?.totals;

  return (
    <div className="p-6 space-y-5">
      {/* Office manager profile */}
      <div className="card p-5 flex flex-wrap items-start gap-5">
        <div className="w-14 h-14 rounded-full flex items-center justify-center text-lg font-bold text-white flex-shrink-0" style={{ background: '#7C3AED' }}>
          {initials(officeManager?.name)}
        </div>
        <div className="flex-1 min-w-[240px]">
          <div className="text-xs font-semibold uppercase tracking-wide text-gray-500">Sample room</div>
          <h1 className="text-2xl font-semibold tracking-tight text-gray-900">{officeManager?.name || 'Office Manager'}</h1>
          <div className="text-sm text-gray-600">{officeManager?.title || 'Office Manager'}{officeManager?.email ? ` · ${officeManager.email}` : ''}</div>
          <p className="text-sm text-gray-600 mt-2 max-w-2xl">
            Keeps the freezer, fridge and warehouse stocked to baseline, logs every sample in and out, and sends sample orders to client reps.
          </p>
        </div>
        <div className="flex flex-col gap-2 items-stretch">
          {canApprove && t?.requested_orders > 0 && (
            <Link to="/samples/orders" className="btn-primary justify-center">Review {t.requested_orders} sample request{t.requested_orders === 1 ? '' : 's'}</Link>
          )}
          {currentUser?.role !== 'rep' && <Link to="/samples/walkthrough" className={`btn justify-center ${walkedThisWeek ? 'btn-neutral' : 'bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100'}`}>
            {walkedThisWeek ? '✓ Monday walkthrough done' : '🎥 Monday walkthrough due'}
          </Link>}
          {!canApprove && <Link to="/samples/orders" className="btn-secondary justify-center">Order samples</Link>}
        </div>
      </div>

      {t && (
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          <Stat label="Baseline stocked" value={`${t.baseline_ok} of ${t.baseline_items}`} tone={t.below_baseline ? 'amber' : 'green'} />
          <Stat label="Below baseline" value={t.below_baseline} sub={`${t.out_of_stock} out completely`} tone={t.below_baseline ? 'red' : 'green'} />
          <Stat label="Requests waiting" value={t.requested_orders} sub={`${t.requested_units} unit${t.requested_units === 1 ? '' : 's'}`} tone={t.requested_orders ? 'amber' : undefined} />
          <Stat label="On order" value={t.on_order_orders} sub={`${t.on_order_units} unit${t.on_order_units === 1 ? '' : 's'} coming`} tone="blue" />
          <Stat label="In house" value={t.units_in_house} sub={`${t.items} products`} />
        </div>
      )}

      <div className="flex items-center gap-1 border-b" style={{ borderColor: '#E6E8E6' }}>
        {[['registry', 'Registry & baseline'], ['log', 'Log']].map(([k, label]) => (
          <button key={k} onClick={() => setTab(k)}
            className={`px-4 py-2 text-sm font-semibold -mb-px border-b-2 ${tab === k ? 'border-[#3B8060] text-[#3B8060]' : 'border-transparent text-gray-500 hover:text-gray-800'}`}>
            {label}
          </button>
        ))}
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      {loading ? <div className="p-8 text-center text-gray-500">Loading…</div> : tab === 'registry' ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            {[{ key: '', label: 'All', icon: '' }, ...LOCATIONS].map(l => (
              <button key={l.key} onClick={() => setLocation(l.key)}
                className={`px-3 py-1.5 rounded-full text-sm border ${location === l.key ? 'bg-[#161918] text-white border-[#161918]' : 'bg-white text-gray-700 border-[#E6E8E6] hover:bg-gray-50'}`}>
                {l.icon} {l.label} <span className="opacity-60">{items.filter(i => !l.key || i.location === l.key).length}</span>
              </button>
            ))}
            <label className="flex items-center gap-1.5 text-sm text-gray-700 ml-2">
              <input type="checkbox" checked={baselineOnly} onChange={e => setBaselineOnly(e.target.checked)} /> Baseline only
            </label>
            <input className="input max-w-xs ml-auto" placeholder="Search samples…" value={search} onChange={e => setSearch(e.target.value)} />
            {canEdit && <button className="btn-primary" onClick={() => setAdding(true)}>+ Add sample</button>}
          </div>

          <div className="card overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100 text-xs text-gray-500">
                  <th className="text-left px-4 py-2.5 font-medium">Sample</th>
                  <th className="text-left px-4 py-2.5 font-medium">Kept in</th>
                  <th className="text-right px-4 py-2.5 font-medium">In house</th>
                  <th className="text-right px-4 py-2.5 font-medium">Baseline</th>
                  <th className="text-right px-4 py-2.5 font-medium">Requested / on order</th>
                  <th className="text-left px-4 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5"></th>
                </tr>
              </thead>
              <tbody>
                {shown.map(i => {
                  const st = stockStatus(i);
                  return (
                    <tr key={i.id} className="border-b border-gray-50 last:border-0 hover:bg-blue-50/30">
                      <td className="px-4 py-2.5">
                        <div className="font-medium text-gray-900">{i.name}</div>
                        <div className="text-xs text-gray-500">{i.manufacturer_name}{i.sku ? ` · ${i.sku}` : ''}</div>
                      </td>
                      <td className="px-4 py-2.5 text-gray-600">{locationLabel(i.location).icon} {locationLabel(i.location).label}</td>
                      <td className="px-4 py-2.5 text-right font-semibold text-gray-900">{i.qty_on_hand}</td>
                      <td className="px-4 py-2.5 text-right">{canEdit ? <ParInput item={i} onSave={p => savePar(i, p)} /> : i.par_qty || '—'}</td>
                      <td className="px-4 py-2.5 text-right text-gray-600">{i.on_order || '—'}</td>
                      <td className="px-4 py-2.5"><Pill cls={st.cls}>{st.label}</Pill></td>
                      <td className="px-4 py-2.5 text-right">
                        <button className="text-xs font-semibold text-[#3B8060] hover:underline" onClick={() => setChanging(i)}>
                          {canEdit ? 'Log change' : 'Pull sample'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {!shown.length && <tr><td colSpan={7} className="px-4 py-8 text-center text-gray-500">No samples match.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-100 text-xs text-gray-500">
                <th className="text-left px-4 py-2.5 font-medium">When</th>
                <th className="text-left px-4 py-2.5 font-medium">Sample</th>
                <th className="text-left px-4 py-2.5 font-medium">What happened</th>
                <th className="text-right px-4 py-2.5 font-medium">Change</th>
                <th className="text-right px-4 py-2.5 font-medium">Left</th>
                <th className="text-left px-4 py-2.5 font-medium">Who</th>
                <th className="text-left px-4 py-2.5 font-medium">For / note</th>
              </tr>
            </thead>
            <tbody>
              {log.map(l => (
                <tr key={l.id} className="border-b border-gray-50 last:border-0">
                  <td className="px-4 py-2 text-gray-500 whitespace-nowrap">{when(l.created_at)}</td>
                  <td className="px-4 py-2 text-gray-900">{l.item_name}</td>
                  <td className="px-4 py-2">{LOG_LABEL[l.action]}</td>
                  <td className={`px-4 py-2 text-right font-semibold ${l.change > 0 ? 'text-green-700' : l.change < 0 ? 'text-red-700' : 'text-gray-400'}`}>
                    {l.change > 0 ? `+${l.change}` : l.change || '0'}
                  </td>
                  <td className="px-4 py-2 text-right">{l.qty_after}</td>
                  <td className="px-4 py-2 text-gray-600">{l.user_name || '—'}</td>
                  <td className="px-4 py-2 text-gray-600">{[l.account_name, l.note].filter(Boolean).join(' · ') || '—'}</td>
                </tr>
              ))}
              {!log.length && <tr><td colSpan={7} className="px-4 py-8 text-center text-gray-500">Nothing logged yet.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {changing && (
        <LogChangeModal item={changing} canCount={canEdit} accounts={accounts}
          onClose={() => setChanging(null)} onSaved={() => { setChanging(null); load(); }} />
      )}
      {adding && <AddItemModal items={items} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); load(); }} />}
    </div>
  );
}
