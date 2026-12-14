import { useState, useEffect, useMemo } from 'react';
import { api } from '../api';
import { useUser } from '../context/UserContext';
import Modal from '../components/Modal';
import { REGISTRY_ROLES, APPROVER_ROLES, ORDER_STATUS, Pill, when, plural, locationLabel } from '../components/samples/shared';

function RequestForm({ onCreated }) {
  const { currentUser } = useUser();
  const [manufacturers, setManufacturers] = useState([]);
  const [products, setProducts] = useState([]);
  const [items, setItems] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [mfrId, setMfrId] = useState('');
  const [qty, setQty] = useState({});
  const [accountId, setAccountId] = useState('');
  const [neededBy, setNeededBy] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.getManufacturers().then(m => setManufacturers(m.filter(x => x.active !== 0)));
    api.getSampleItems().then(setItems);
    api.getAccounts().then(setAccounts).catch(() => {});
  }, []);
  useEffect(() => {
    setQty({});
    if (mfrId) api.getProducts({ active: 'true', manufacturer_id: mfrId }).then(setProducts); else setProducts([]);
  }, [mfrId]);

  const inRoom = useMemo(() => Object.fromEntries(items.map(i => [i.product_id, i])), [items]);
  const mfr = manufacturers.find(m => String(m.id) === String(mfrId));
  const lines = Object.entries(qty).filter(([, q]) => Number(q) > 0).map(([pid, q]) => ({ product_id: Number(pid), qty: Number(q) }));

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true); setError('');
    try {
      const order = await api.createSampleOrder({ user_id: currentUser.id, manufacturer_id: mfrId, account_id: accountId || null, needed_by: neededBy, note, lines });
      setMfrId(''); setQty({}); setAccountId(''); setNeededBy(''); setNote('');
      onCreated(order);
    } catch (err) { setError(err.message); }
    setSaving(false);
  };

  return (
    <form onSubmit={submit} className="card p-5 space-y-4">
      <div>
        <h2 className="text-lg font-bold text-gray-900">Request samples</h2>
        <p className="text-sm text-gray-500">Pick a manufacturer and how many of each product you need. The office manager adds it to the next order to that manufacturer's rep.</p>
      </div>
      <div className="grid md:grid-cols-3 gap-3">
        <div>
          <label className="label">Manufacturer *</label>
          <select className="input" value={mfrId} onChange={e => setMfrId(e.target.value)} required>
            <option value="">Choose…</option>
            {manufacturers.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
          {mfr && <p className="text-xs text-gray-500 mt-1">Goes to {mfr.contact_name || 'their rep'}{mfr.contact_email ? ` (${mfr.contact_email})` : ', no email on file yet'}</p>}
        </div>
        <div>
          <label className="label">For which operator?</label>
          <select className="input" value={accountId} onChange={e => setAccountId(e.target.value)}>
            <option value="">General stock</option>
            {accounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </div>
        <div>
          <label className="label">Needed by</label>
          <input type="date" className="input" value={neededBy} onChange={e => setNeededBy(e.target.value)} />
        </div>
      </div>

      {mfrId && (
        <div className="border rounded" style={{ borderColor: '#E8E6E3' }}>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-xs text-gray-500 border-b border-gray-100">
                <th className="text-left px-3 py-2 font-medium">Product</th>
                <th className="text-left px-3 py-2 font-medium">In our sample room</th>
                <th className="text-right px-3 py-2 font-medium w-28">Quantity</th>
              </tr>
            </thead>
            <tbody>
              {products.map(p => {
                const it = inRoom[p.id];
                return (
                  <tr key={p.id} className="border-b border-gray-50 last:border-0">
                    <td className="px-3 py-1.5">
                      <div className="text-gray-900">{p.name}</div>
                      <div className="text-xs text-gray-400">{p.sku}</div>
                    </td>
                    <td className="px-3 py-1.5 text-gray-600 text-xs">
                      {it ? `${plural(it.qty_on_hand, it.unit)} in the ${locationLabel(it.location).label.toLowerCase()}${it.on_order ? `, ${it.on_order} coming` : ''}` : 'Not kept'}
                    </td>
                    <td className="px-3 py-1.5 text-right">
                      <input type="number" min="0" className="w-20 rounded border px-2 py-1 text-right" style={{ borderColor: '#E8E6E3' }}
                        aria-label={`Quantity of ${p.name}`}
                        value={qty[p.id] || ''} onChange={e => setQty(q => ({ ...q, [p.id]: e.target.value }))} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <div>
        <label className="label">Note for the rep (optional)</label>
        <input className="input" value={note} onChange={e => setNote(e.target.value)} placeholder="e.g. Chef wants to try it on the new brunch menu" />
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="flex justify-end">
        <button className="btn-primary" disabled={saving || !lines.length}>
          {saving ? 'Sending…' : `Send request${lines.length ? ` (${lines.reduce((s, l) => s + l.qty, 0)} units)` : ''}`}
        </button>
      </div>
    </form>
  );
}

// Office manager: one combined order per manufacturer, covering every rep's
// request plus the standing order that brings the baseline back up.
function ConsolidatedCard({ order: initial, onSent }) {
  const { currentUser } = useUser();
  const [order, setOrder] = useState(initial);
  const [standing, setStanding] = useState(Object.fromEntries(initial.lines.map(l => [l.key, l.standing_qty])));
  const [emailOpen, setEmailOpen] = useState(false);
  const [form, setForm] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { setOrder(initial); setStanding(Object.fromEntries(initial.lines.map(l => [l.key, l.standing_qty]))); }, [initial]);

  const totals = order.lines.map(l => (Number(standing[l.key]) || 0) + l.requested_qty);
  const units = totals.reduce((s, n) => s + n, 0);
  const reps = [...new Set(order.lines.flatMap(l => l.requests.map(r => r.requested_by_name)).filter(Boolean))];

  const openEmail = async () => {
    setError('');
    try {
      const fresh = await api.previewConsolidatedOrder(order.manufacturer_id, standing);
      setForm({ to_name: fresh.to_name || '', to_email: fresh.to_email || '', subject: fresh.subject, body: fresh.body });
      setEmailOpen(true);
    } catch (err) { setError(err.message); }
  };
  const send = async () => {
    setBusy(true); setError('');
    try {
      const sent = await api.sendConsolidatedOrder(order.manufacturer_id, { approver_id: currentUser.id, standing, ...form });
      setEmailOpen(false);
      onSent(sent, order.request_ids.length);
    } catch (err) { setError(err.message); setBusy(false); }
  };
  const set = k => e => setForm(f => ({ ...f, [k]: e.target.value }));

  return (
    <div className="card">
      <div className="px-4 py-3 border-b border-gray-100 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="font-semibold text-gray-900">{order.manufacturer_name}</div>
          <div className="text-xs text-gray-500">
            To {order.to_name || 'their rep'}{order.to_email ? ` (${order.to_email})` : ', no email on file'}
            {reps.length ? ` · requests from ${reps.join(', ')}` : ' · standing order only'}
            {order.needed_by ? ` · earliest needed ${order.needed_by}` : ''}
          </div>
        </div>
        <button className="btn-primary" disabled={!units} onClick={openEmail}>Review & send {units} unit{units === 1 ? '' : 's'}</button>
      </div>
      <table className="w-full text-sm">
        <thead>
          <tr className="text-xs text-gray-500 border-b border-gray-100">
            <th className="text-left px-4 py-2 font-medium">Product</th>
            <th className="text-right px-4 py-2 font-medium w-32">Standing order</th>
            <th className="text-left px-4 py-2 font-medium">Rep requests</th>
            <th className="text-right px-4 py-2 font-medium w-20">Total</th>
          </tr>
        </thead>
        <tbody>
          {order.lines.map((l, i) => (
            <tr key={l.key} className="border-b border-gray-50 last:border-0 align-top">
              <td className="px-4 py-2">
                <div className="text-gray-900">{l.name}</div>
                {l.sku && <div className="text-xs text-gray-400">{l.sku}</div>}
              </td>
              <td className="px-4 py-2 text-right">
                <input type="number" min="0" aria-label={`Standing order for ${l.name}`}
                  className="w-16 rounded border px-2 py-1 text-right" style={{ borderColor: '#E8E6E3' }}
                  value={standing[l.key]} onChange={e => setStanding(s => ({ ...s, [l.key]: e.target.value }))} />
              </td>
              <td className="px-4 py-2 text-xs text-gray-600">
                {l.requests.length ? l.requests.map((r, j) => (
                  <div key={j}><span className="font-semibold text-gray-800">{r.qty}</span> · {r.requested_by_name}{r.account_name ? ` for ${r.account_name}` : ''}{r.needed_by ? ` (by ${r.needed_by})` : ''}</div>
                )) : <span className="text-gray-400">—</span>}
              </td>
              <td className="px-4 py-2 text-right font-semibold text-gray-900">{totals[i]}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {error && !emailOpen && <p className="px-4 pb-3 text-sm text-red-600">{error}</p>}
      {emailOpen && form && (
        <Modal title={`Sample order to ${order.manufacturer_name}`} onClose={() => setEmailOpen(false)} size="lg">
          <div className="space-y-3">
            <p className="text-sm text-gray-600">
              One email covering {order.request_ids.length ? `${order.request_ids.length} rep request${order.request_ids.length === 1 ? '' : 's'} and ` : ''}the standing order.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="label">To (rep)</label><input className="input" value={form.to_name} onChange={set('to_name')} /></div>
              <div><label className="label">Email</label><input className="input" value={form.to_email} onChange={set('to_email')} /></div>
            </div>
            <div><label className="label">Subject</label><input className="input" value={form.subject} onChange={set('subject')} /></div>
            <div><label className="label">Message</label><textarea className="input font-mono text-[13px]" rows={14} value={form.body} onChange={set('body')} /></div>
            {error && <p className="text-sm text-red-600">{error}</p>}
            <div className="flex justify-end gap-2">
              <button className="btn-secondary" onClick={() => setEmailOpen(false)}>Not now</button>
              <button className="btn-primary" onClick={send} disabled={busy}>{busy ? 'Sending…' : `Send to ${form.to_name?.split(' ')[0] || 'rep'}`}</button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

function ReceiveModal({ order, onClose, onDone }) {
  const { currentUser } = useUser();
  const [got, setGot] = useState(Object.fromEntries(order.lines.map(l => [l.id, l.qty])));
  const [error, setError] = useState('');
  const save = async () => {
    try {
      onDone(await api.receiveSampleOrder(order.id, { user_id: currentUser.id, lines: order.lines.map(l => ({ line_id: l.id, received_qty: Number(got[l.id]) || 0 })) }));
    } catch (err) { setError(err.message); }
  };
  return (
    <Modal title={`Receive: ${order.manufacturer_name}`} onClose={onClose}>
      <div className="space-y-3">
        <p className="text-sm text-gray-600">How many of each arrived? They'll be added to the sample room and logged.</p>
        {order.lines.map(l => (
          <div key={l.id} className="flex items-center justify-between gap-3">
            <span className="text-sm text-gray-900">{l.name} <span className="text-gray-400">(ordered {l.qty})</span></span>
            <input type="number" min="0" className="w-20 rounded border px-2 py-1 text-right" style={{ borderColor: '#E8E6E3' }}
              value={got[l.id]} onChange={e => setGot(g => ({ ...g, [l.id]: e.target.value }))} />
          </div>
        ))}
        {error && <p className="text-sm text-red-600">{error}</p>}
        <div className="flex justify-end gap-2">
          <button className="btn-secondary" onClick={onClose}>Cancel</button>
          <button className="btn-primary" onClick={save}>Mark received</button>
        </div>
      </div>
    </Modal>
  );
}

function OrderRow({ order, actions }) {
  const st = ORDER_STATUS[order.status];
  return (
    <div className="px-4 py-3 border-b border-gray-100 last:border-0 flex flex-wrap items-start gap-3">
      <div className="flex-1 min-w-[260px]">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-semibold text-gray-900">{order.manufacturer_name}</span>
          <Pill cls={st.cls}>{st.label}</Pill>
          {order.source === 'consolidated' && <Pill cls="bg-gray-100 text-gray-600">Combined order</Pill>}
          {order.source === 'walkthrough' && <Pill cls="bg-purple-100 text-purple-700">From Monday walkthrough</Pill>}
          {order.send_simulated === 1 && order.status !== 'requested' && <Pill cls="bg-gray-100 text-gray-500" >Email not really sent (no mail server)</Pill>}
        </div>
        <div className="text-sm text-gray-700 mt-1">{order.lines.map(l => `${l.qty} × ${l.name}`).join(', ')}</div>
        <div className="text-xs text-gray-500 mt-0.5">
          {order.requested_by_name ? `Asked by ${order.requested_by_name}` : ''}
          {order.account_name ? ` for ${order.account_name}` : ''}
          {order.needed_by ? ` · needed by ${order.needed_by}` : ''}
          {order.status === 'merged' && order.parent_sent_at ? ` · sent to ${order.parent_to_name || 'the rep'} ${when(order.parent_sent_at)}` : ''}
          {order.sent_at ? ` · sent to ${order.to_name || order.to_email} ${when(order.sent_at)}${order.approved_by_name ? ` by ${order.approved_by_name}` : ''}` : order.status === 'merged' ? '' : ` · ${when(order.created_at)}`}
        </div>
      </div>
      <div className="flex gap-2">{actions}</div>
    </div>
  );
}

export default function SampleOrders() {
  const { currentUser } = useUser();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [consolidated, setConsolidated] = useState([]);
  const [receiving, setReceiving] = useState(null);
  const [flash, setFlash] = useState('');
  const canApprove = APPROVER_ROLES.includes(currentUser?.role);
  const canReceive = REGISTRY_ROLES.includes(currentUser?.role);

  const load = () => {
    if (APPROVER_ROLES.includes(currentUser?.role)) api.getConsolidatedOrders().then(setConsolidated);
    return api.getSampleOrders().then(o => { setOrders(o); setLoading(false); });
  };
  useEffect(() => { load(); }, [currentUser?.id]);

  const cancel = async (o) => {
    if (!confirm(`Cancel the ${o.manufacturer_name} sample order?`)) return;
    await api.cancelSampleOrder(o.id, currentUser.id);
    load();
  };

  const requested = orders.filter(o => o.status === 'requested');
  const ordered = orders.filter(o => o.status === 'ordered');
  const mine = orders.filter(o => o.requested_by === currentUser?.id);
  const closed = orders.filter(o => ['received', 'cancelled'].includes(o.status) && !o.consolidated_into).slice(0, 10);

  const section = (title, list, actionsFor, empty) => (
    <div className="card">
      <div className="px-4 py-2.5 border-b border-gray-100 bg-gray-50 flex items-center justify-between">
        <h3 className="font-semibold text-gray-800 text-sm">{title}</h3>
        <span className="text-xs text-gray-500">{list.length}</span>
      </div>
      {list.length ? list.map(o => <OrderRow key={o.id} order={o} actions={actionsFor(o)} />)
        : <div className="px-4 py-6 text-sm text-gray-500 text-center">{empty}</div>}
    </div>
  );

  return (
    <div className="p-6 space-y-5 max-w-5xl">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-gray-900">Sample orders</h1>
        <p className="text-sm text-gray-500">Account managers request samples here. The office manager combines every request with the standing order and sends one order to each manufacturer's rep.</p>
      </div>

      {flash && <div className="card px-4 py-3 text-sm bg-green-50 border-green-200 text-green-800">{flash}</div>}

      {canApprove && (
        <div className="space-y-3">
          <div>
            <h2 className="text-lg font-bold text-gray-900">Next orders to send</h2>
            <p className="text-sm text-gray-500">Each card is one email: the standing order (what gets the baseline back up, less what's already coming) plus every rep request for that manufacturer. Adjust the standing quantities if you need to.</p>
          </div>
          {consolidated.map(c => (
            <ConsolidatedCard key={c.manufacturer_id} order={c} onSent={(o, n) => {
              setFlash(`Sent one order to ${o.to_name || o.to_email} at ${o.manufacturer_name}${n ? `, covering ${n} rep request${n === 1 ? '' : 's'}` : ''}.${o.send_simulated ? ' (No mail server is set up yet, so the email was logged, not delivered.)' : ''}`);
              load();
            }} />
          ))}
          {!consolidated.length && <div className="card px-4 py-6 text-sm text-gray-500 text-center">Nothing to order: no rep requests, and everything is at baseline.</div>}
        </div>
      )}

      {canApprove && requested.length > 0 && section('Rep requests in these orders', requested, o => [
        <button key="c" className="btn-neutral" onClick={() => cancel(o)}>Decline</button>,
      ], '')}

      <RequestForm onCreated={(o) => {
        setFlash(`Request sent. The office manager will add it to the next order to ${o.manufacturer_name}.`);
        load();
      }} />

      {!canApprove && section('My requests', mine.filter(o => ['requested', 'ordered'].includes(o.status) || (o.status === 'merged' && o.parent_status === 'ordered')), o => (
        o.status === 'requested' ? [<button key="c" className="btn-neutral" onClick={() => cancel(o)}>Cancel</button>] : []
      ), "You haven't asked for any samples yet.")}

      {section('On order', ordered, o => canReceive ? [
        <button key="r" className="btn-secondary" onClick={() => setReceiving(o)}>Mark received</button>,
      ] : [], 'Nothing on order.')}

      {!loading && closed.length > 0 && section('Recently closed', closed, () => [], '')}

      {receiving && <ReceiveModal order={receiving} onClose={() => setReceiving(null)}
        onDone={() => { setReceiving(null); setFlash('Received and added to the sample room.'); load(); }} />}
    </div>
  );
}
