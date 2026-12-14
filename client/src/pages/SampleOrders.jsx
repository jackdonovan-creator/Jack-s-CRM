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
        <p className="text-sm text-gray-500">Pick a manufacturer and how many of each product you need. The office manager checks it and emails the manufacturer's rep.</p>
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
        <div className="border rounded" style={{ borderColor: '#DDDBDA' }}>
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
                      <input type="number" min="0" className="w-20 rounded border px-2 py-1 text-right" style={{ borderColor: '#DDDBDA' }}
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

function ReviewModal({ order, onClose, onDone }) {
  const { currentUser } = useUser();
  const [form, setForm] = useState({ to_name: order.to_name || '', to_email: order.to_email || '', subject: order.subject || '', body: order.body || '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = k => e => setForm(f => ({ ...f, [k]: e.target.value }));

  const send = async () => {
    setBusy(true); setError('');
    try {
      await api.updateSampleOrder(order.id, form);
      const sent = await api.sendSampleOrder(order.id, currentUser.id);
      onDone(sent);
    } catch (err) { setError(err.message); setBusy(false); }
  };

  return (
    <Modal title={`Sample order to ${order.manufacturer_name}`} onClose={onClose} size="lg">
      <div className="space-y-3">
        <p className="text-sm text-gray-600">
          Asked by {order.requested_by_name || 'someone'}{order.account_name ? ` for ${order.account_name}` : ''}, {when(order.created_at)}.
          {order.source === 'walkthrough' && ' Drafted from the Monday walkthrough.'}
        </p>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="label">To (rep)</label><input className="input" value={form.to_name} onChange={set('to_name')} /></div>
          <div><label className="label">Email</label><input className="input" value={form.to_email} onChange={set('to_email')} /></div>
        </div>
        <div><label className="label">Subject</label><input className="input" value={form.subject} onChange={set('subject')} /></div>
        <div><label className="label">Message</label><textarea className="input font-mono text-[13px]" rows={12} value={form.body} onChange={set('body')} /></div>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <div className="flex justify-end gap-2">
          <button className="btn-secondary" onClick={onClose}>Not now</button>
          <button className="btn-primary" onClick={send} disabled={busy}>{busy ? 'Sending…' : `Approve & send to ${form.to_name?.split(' ')[0] || 'rep'}`}</button>
        </div>
      </div>
    </Modal>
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
            <input type="number" min="0" className="w-20 rounded border px-2 py-1 text-right" style={{ borderColor: '#DDDBDA' }}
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
          {order.source === 'walkthrough' && <Pill cls="bg-purple-100 text-purple-700">From Monday walkthrough</Pill>}
          {order.send_simulated === 1 && order.status !== 'requested' && <Pill cls="bg-gray-100 text-gray-500" >Email not really sent (no mail server)</Pill>}
        </div>
        <div className="text-sm text-gray-700 mt-1">{order.lines.map(l => `${l.qty} × ${l.name}`).join(', ')}</div>
        <div className="text-xs text-gray-500 mt-0.5">
          {order.requested_by_name ? `Asked by ${order.requested_by_name}` : ''}
          {order.account_name ? ` for ${order.account_name}` : ''}
          {order.needed_by ? ` · needed by ${order.needed_by}` : ''}
          {order.sent_at ? ` · sent to ${order.to_name || order.to_email} ${when(order.sent_at)}${order.approved_by_name ? ` by ${order.approved_by_name}` : ''}` : ` · ${when(order.created_at)}`}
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
  const [reviewing, setReviewing] = useState(null);
  const [receiving, setReceiving] = useState(null);
  const [flash, setFlash] = useState('');
  const canApprove = APPROVER_ROLES.includes(currentUser?.role);
  const canReceive = REGISTRY_ROLES.includes(currentUser?.role);

  const load = () => api.getSampleOrders().then(o => { setOrders(o); setLoading(false); });
  useEffect(() => { load(); }, []);

  const cancel = async (o) => {
    if (!confirm(`Cancel the ${o.manufacturer_name} sample order?`)) return;
    await api.cancelSampleOrder(o.id, currentUser.id);
    load();
  };

  const requested = orders.filter(o => o.status === 'requested');
  const ordered = orders.filter(o => o.status === 'ordered');
  const mine = orders.filter(o => o.requested_by === currentUser?.id);
  const closed = orders.filter(o => ['received', 'cancelled'].includes(o.status)).slice(0, 10);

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
        <h1 className="text-2xl font-bold text-gray-900">Sample orders</h1>
        <p className="text-sm text-gray-500">Account managers request samples here. The office manager approves each one, and it's emailed straight to the manufacturer's rep.</p>
      </div>

      {flash && <div className="card px-4 py-3 text-sm bg-green-50 border-green-200 text-green-800">{flash}</div>}

      {canApprove && section('Waiting for your approval', requested, o => [
        <button key="r" className="btn-primary" onClick={() => setReviewing(o)}>Review & send</button>,
        <button key="c" className="btn-neutral" onClick={() => cancel(o)}>Decline</button>,
      ], 'No requests waiting.')}

      <RequestForm onCreated={(o) => {
        setFlash(o.status === 'ordered'
          ? `Emailed to ${o.to_name || o.to_email} at ${o.manufacturer_name}.`
          : `Request sent. The office manager will review it and email ${o.to_name || o.manufacturer_name}.`);
        load();
      }} />

      {!canApprove && section('My requests', mine.filter(o => ['requested', 'ordered'].includes(o.status)), o => (
        o.status === 'requested' ? [<button key="c" className="btn-neutral" onClick={() => cancel(o)}>Cancel</button>] : []
      ), "You haven't asked for any samples yet.")}

      {section('On order', ordered, o => canReceive ? [
        <button key="r" className="btn-secondary" onClick={() => setReceiving(o)}>Mark received</button>,
      ] : [], 'Nothing on order.')}

      {!loading && closed.length > 0 && section('Recently closed', closed, () => [], '')}

      {reviewing && <ReviewModal order={reviewing} onClose={() => setReviewing(null)}
        onDone={(o) => { setReviewing(null); setFlash(`Sent to ${o.to_name || o.to_email} at ${o.manufacturer_name}.${o.send_simulated ? ' (No mail server is set up yet, so the email was logged, not delivered.)' : ''}`); load(); }} />}
      {receiving && <ReceiveModal order={receiving} onClose={() => setReceiving(null)}
        onDone={() => { setReceiving(null); setFlash('Received and added to the sample room.'); load(); }} />}
    </div>
  );
}
