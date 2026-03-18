import { useState, useEffect, useRef } from 'react';
import { useParams, useSearchParams, Link } from 'react-router-dom';
import { api } from '../api';
import { useUser } from '../context/UserContext';

const YEARS = [2025, 2026, 2027];
const QUARTERS = [
  { value: '1', label: 'Q1 (Jan–Mar)' },
  { value: '2', label: 'Q2 (Apr–Jun)' },
  { value: '3', label: 'Q3 (Jul–Sep)' },
  { value: '4', label: 'Q4 (Oct–Dec)' },
];

const currentQuarterDefault = () => String(Math.ceil((new Date().getMonth() + 1) / 3));

const emptyProduct = () => ({ product_name: '', potential_volume: '' });
const emptyClient = () => ({ client_name: '', products: [emptyProduct()] });
const emptyForm = () => ({
  operator_name: '',
  distributor_name: '',
  due_date: '',
  notes: '',
  clients: [emptyClient(), emptyClient()],
});

// ── Inline initiative form ──────────────────────────────────────────────────
function InitiativeForm({
  form, setForm, formUserId, setFormUserId,
  isManager, reps, accounts, distributors, mfrProducts,
  saving, error, onSave, onCancel, isNew,
}) {
  const inputCls = 'w-full text-sm border border-gray-200 rounded-lg px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-brand-500';

  function setClientField(ci, field, val) {
    setForm(prev => {
      const clients = prev.clients.map((c, i) => i === ci ? { ...c, [field]: val } : c);
      return { ...prev, clients };
    });
  }
  function setProductField(ci, pi, field, val) {
    setForm(prev => {
      const clients = prev.clients.map((c, i) => {
        if (i !== ci) return c;
        const products = c.products.map((p, j) => j === pi ? { ...p, [field]: val } : p);
        return { ...c, products };
      });
      return { ...prev, clients };
    });
  }
  function addProduct(ci) {
    setForm(prev => {
      const clients = prev.clients.map((c, i) =>
        i === ci ? { ...c, products: [...c.products, emptyProduct()] } : c
      );
      return { ...prev, clients };
    });
  }
  function removeProduct(ci, pi) {
    setForm(prev => {
      const clients = prev.clients.map((c, i) =>
        i === ci ? { ...c, products: c.products.filter((_, j) => j !== pi) } : c
      );
      return { ...prev, clients };
    });
  }
  function addClient() {
    setForm(prev => ({ ...prev, clients: [...prev.clients, emptyClient()] }));
  }
  function removeClient(ci) {
    setForm(prev => ({ ...prev, clients: prev.clients.filter((_, i) => i !== ci) }));
  }

  return (
    <form onSubmit={onSave}
      className="bg-white border border-brand-200 rounded-xl shadow-sm overflow-hidden">
      {/* Form header */}
      <div className="px-5 py-3 bg-brand-50 border-b border-brand-100 flex items-center justify-between">
        <span className="text-sm font-semibold text-brand-700">
          {isNew ? '+ New Initiative' : 'Edit Initiative'}
        </span>
        <button type="button" onClick={onCancel}
          className="text-gray-400 hover:text-gray-600 text-lg leading-none">×</button>
      </div>

      <div className="px-5 py-5 space-y-4">
        {/* Rep selector (manager only) */}
        {isManager && (
          <div className="max-w-xs">
            <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">Assign to Rep</label>
            <select value={formUserId} onChange={e => setFormUserId(e.target.value)} className={inputCls}>
              <option value="">— select rep —</option>
              {reps.map(u => <option key={u.id} value={String(u.id)}>{u.name}</option>)}
            </select>
          </div>
        )}

        {/* Row 1: Operator + Distributor + Due Date */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">Operator *</label>
            <input
              type="text" list="operator-list"
              value={form.operator_name}
              onChange={e => setForm(prev => ({ ...prev, operator_name: e.target.value }))}
              placeholder="Type or pick from list…"
              className={inputCls} required
            />
            <datalist id="operator-list">
              {accounts.map(a => (
                <option key={a.id} value={a.name}>{a.city ? `${a.name} — ${a.city}` : a.name}</option>
              ))}
            </datalist>
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">Distributor</label>
            <input
              type="text" list="dist-list"
              value={form.distributor_name}
              onChange={e => setForm(prev => ({ ...prev, distributor_name: e.target.value }))}
              placeholder="Optional…"
              className={inputCls}
            />
            <datalist id="dist-list">
              {distributors.map(d => <option key={d.id} value={d.name} />)}
            </datalist>
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">Due Date</label>
            <input type="date" value={form.due_date}
              onChange={e => setForm(prev => ({ ...prev, due_date: e.target.value }))}
              className={inputCls} />
          </div>
        </div>

        {/* Notes */}
        <div>
          <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">Notes</label>
          <input type="text" value={form.notes}
            onChange={e => setForm(prev => ({ ...prev, notes: e.target.value }))}
            placeholder="Brief description of this initiative…"
            className={inputCls} />
        </div>

        {/* Client / product sections */}
        <div className="space-y-3">
          <div className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Clients & Products</div>
          {form.clients.map((client, ci) => (
            <div key={ci} className="border border-gray-100 rounded-lg p-3 bg-gray-50/50 space-y-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-gray-400 w-14 shrink-0">Client {ci + 1}</span>
                <input
                  type="text"
                  list={ci > 0 ? `client-list-${ci}` : undefined}
                  value={client.client_name}
                  onChange={e => setClientField(ci, 'client_name', e.target.value)}
                  placeholder="Client name…"
                  className="flex-1 text-sm border border-gray-200 rounded-lg px-3 py-1.5 bg-white focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
                {form.clients.length > 1 && (
                  <button type="button" onClick={() => removeClient(ci)}
                    className="text-gray-300 hover:text-red-400 text-lg leading-none shrink-0">×</button>
                )}
                {ci > 0 && (
                  <datalist id={`client-list-${ci}`}>
                    {accounts.map(a => <option key={a.id} value={a.name} />)}
                  </datalist>
                )}
              </div>
              {/* Products */}
              <div className="space-y-1 pl-16">
                <datalist id={`product-list-${ci}`}>
                  {mfrProducts.map(p => <option key={p.id} value={p.name} />)}
                </datalist>
                {client.products.map((prod, pi) => (
                  <div key={pi} className="flex items-center gap-2">
                    <input
                      type="text" list={`product-list-${ci}`}
                      value={prod.product_name}
                      onChange={e => setProductField(ci, pi, 'product_name', e.target.value)}
                      placeholder="Product…"
                      className="flex-1 text-xs border border-gray-200 rounded-lg px-2 py-1.5 bg-white focus:outline-none focus:ring-1 focus:ring-brand-400"
                    />
                    <input
                      type="number" min="0"
                      value={prod.potential_volume}
                      onChange={e => setProductField(ci, pi, 'potential_volume', e.target.value)}
                      placeholder="Cases"
                      className="w-20 text-xs border border-gray-200 rounded-lg px-2 py-1.5 bg-white focus:outline-none focus:ring-1 focus:ring-brand-400"
                    />
                    <button type="button" onClick={() => removeProduct(ci, pi)}
                      disabled={client.products.length === 1}
                      className="text-gray-300 hover:text-red-400 disabled:opacity-20 text-base leading-none">×</button>
                  </div>
                ))}
                <button type="button" onClick={() => addProduct(ci)}
                  className="text-xs text-brand-500 hover:text-brand-700 font-medium">
                  + product
                </button>
              </div>
            </div>
          ))}
          <button type="button" onClick={addClient}
            className="text-xs text-gray-400 hover:text-gray-600 border border-dashed border-gray-200 rounded-lg px-3 py-1.5 w-full hover:border-gray-300 transition-colors">
            + Add client
          </button>
        </div>

        {error && <p className="text-sm text-red-600">{error}</p>}

        <div className="flex items-center gap-3 pt-1 border-t border-gray-100">
          <button type="submit" disabled={saving}
            className="text-sm bg-brand-600 text-white px-5 py-2 rounded-lg hover:bg-brand-700 font-medium disabled:opacity-60">
            {saving ? 'Saving…' : isNew ? 'Add Initiative' : 'Save Changes'}
          </button>
          <button type="button" onClick={onCancel}
            className="text-sm text-gray-500 hover:text-gray-700 px-3 py-2">
            Cancel
          </button>
        </div>
      </div>
    </form>
  );
}

// ── Single initiative card (read + inline edit) ─────────────────────────────
function InitiativeCard({
  target, isEditing, isManager, reps, accounts, distributors, mfrProducts,
  form, setForm, formUserId, setFormUserId,
  saving, error,
  onEdit, onSave, onCancelEdit, onDelete,
}) {
  const inputCls = 'w-full text-sm border border-gray-200 rounded-lg px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-brand-500';

  if (isEditing) {
    return (
      <InitiativeForm
        form={form} setForm={setForm}
        formUserId={formUserId} setFormUserId={setFormUserId}
        isManager={isManager} reps={reps}
        accounts={accounts} distributors={distributors} mfrProducts={mfrProducts}
        saving={saving} error={error}
        onSave={onSave} onCancel={onCancelEdit}
        isNew={false}
      />
    );
  }

  const statusColor = target.targets_resolved === target.clients?.length && target.clients?.length > 0
    ? 'border-l-green-400' : 'border-l-gray-200';

  return (
    <div className={`bg-white border border-gray-200 border-l-4 ${statusColor} rounded-xl shadow-sm hover:shadow-md transition-shadow`}>
      <div className="px-5 py-4">
        {/* Header row */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-bold text-gray-900 text-base">{target.operator_name}</span>
              {target.distributor_name && (
                <span className="text-xs text-gray-500 bg-gray-100 px-2 py-0.5 rounded-full">
                  via {target.distributor_name}
                </span>
              )}
              {isManager && target.rep_name && (
                <span className="text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full font-medium">
                  {target.rep_name}
                </span>
              )}
              {target.due_date && (
                <span className="text-xs text-gray-400">
                  📅 {new Date(target.due_date + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                </span>
              )}
            </div>
            {target.notes && (
              <p className="text-xs text-gray-400 italic mt-0.5">{target.notes}</p>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button onClick={onEdit}
              className="text-xs text-brand-600 hover:text-brand-800 font-medium px-2 py-1 rounded hover:bg-brand-50 transition-colors">
              Edit
            </button>
            <button onClick={onDelete}
              className="text-xs text-red-400 hover:text-red-600 font-medium px-2 py-1 rounded hover:bg-red-50 transition-colors">
              Delete
            </button>
          </div>
        </div>

        {/* Client / product rows */}
        {target.clients.length > 0 && (
          <div className="mt-3 space-y-2 border-t border-gray-50 pt-3">
            {target.clients.map(client => (
              <div key={client.id} className="flex items-start gap-3">
                <span className="text-xs text-gray-400 font-medium w-14 shrink-0 pt-0.5">
                  Client {client.client_order}
                </span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-semibold text-gray-800">{client.client_name}</span>
                    {client.opportunity_id && (
                      <Link to={`/opportunities/${client.opportunity_id}`}
                        className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full hover:bg-green-200 font-medium transition-colors">
                        Pipeline →
                      </Link>
                    )}
                  </div>
                  {client.products.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-1">
                      {client.products.map((p, pi) => (
                        <span key={pi} className="text-xs bg-gray-100 text-gray-500 px-2 py-0.5 rounded-full">
                          {p.product_name}{p.potential_volume ? ` · ${Number(p.potential_volume).toLocaleString()} cs` : ''}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ── Main page ───────────────────────────────────────────────────────────────
export default function OperatorTargets() {
  const { manufacturerId } = useParams();
  const [searchParams] = useSearchParams();
  const { currentUser, users } = useUser();

  const [year, setYear]       = useState(searchParams.get('year')    || String(new Date().getFullYear()));
  const [quarter, setQuarter] = useState(searchParams.get('quarter') || currentQuarterDefault());
  const [selectedUserId, setSelectedUserId] = useState(
    currentUser?.role === 'manager' ? (searchParams.get('user_id') || '') : null
  );

  const [manufacturer, setManufacturer]   = useState(null);
  const [accounts, setAccounts]           = useState([]);
  const [distributors, setDistributors]   = useState([]);
  const [mfrProducts, setMfrProducts]     = useState([]);
  const [targets, setTargets]             = useState([]);
  const [loading, setLoading]             = useState(true);

  // inline edit state: which target id is open, or 'new' for add form
  const [openId, setOpenId]       = useState(null);
  const [form, setForm]           = useState(emptyForm());
  const [formUserId, setFormUserId] = useState('');
  const [saving, setSaving]       = useState(false);
  const [error, setError]         = useState('');

  const isManager = currentUser?.role === 'manager';
  const reps = users.filter(u => u.role === 'rep');

  // Scroll new form into view
  const addFormRef = useRef(null);

  useEffect(() => {
    Promise.all([
      api.getManufacturer(manufacturerId),
      api.getAccounts(),
      api.getDistributors(),
      api.getProducts({ manufacturer_id: manufacturerId }),
    ]).then(([mfr, accts, dists, prods]) => {
      setManufacturer(mfr);
      setAccounts(accts);
      setDistributors(dists);
      setMfrProducts(prods);
    });
  }, [manufacturerId]);

  function loadTargets() {
    if (!currentUser) return;
    setLoading(true);
    const params = { manufacturer_id: manufacturerId, year, quarter };
    if (!isManager) params.user_id = currentUser.id;
    else if (selectedUserId) params.user_id = selectedUserId;
    api.getOperatorTargets(params).then(setTargets).finally(() => setLoading(false));
  }

  useEffect(loadTargets, [manufacturerId, year, quarter, selectedUserId, currentUser]);

  useEffect(() => {
    if (!currentUser) return;
    if (!isManager) setFormUserId(String(currentUser.id));
    else if (reps.length > 0 && !formUserId) setFormUserId(String(reps[0].id));
  }, [currentUser, reps]);

  function openNew() {
    const f = emptyForm();
    if (manufacturer) f.clients[0].client_name = manufacturer.name;
    setForm(f);
    setOpenId('new');
    setError('');
    setTimeout(() => addFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 50);
  }

  function openEdit(target) {
    setForm({
      operator_name:    target.operator_name || '',
      distributor_name: target.distributor_name || '',
      due_date:         target.due_date || '',
      notes:            target.notes || '',
      clients: target.clients.length > 0
        ? target.clients.map(c => ({
            client_name: c.client_name || '',
            products: c.products.length > 0
              ? c.products.map(p => ({ product_name: p.product_name, potential_volume: String(p.potential_volume || '') }))
              : [emptyProduct()],
          }))
        : [emptyClient(), emptyClient()],
    });
    setFormUserId(String(target.user_id));
    setOpenId(target.id);
    setError('');
  }

  function closeForm() {
    setOpenId(null);
    setError('');
  }

  async function handleSave(e) {
    e.preventDefault();
    if (!form.operator_name.trim()) { setError('Operator name is required.'); return; }
    if (!formUserId) { setError('Please select a rep.'); return; }

    const validClients = form.clients
      .filter(c => c.client_name?.trim())
      .map(c => ({
        client_name: c.client_name.trim(),
        products: c.products
          .filter(p => p.product_name.trim())
          .map(p => ({ product_name: p.product_name.trim(), potential_volume: parseInt(p.potential_volume) || null })),
      }));

    const payload = {
      user_id:          parseInt(formUserId),
      manufacturer_id:  parseInt(manufacturerId),
      year:             parseInt(year),
      quarter:          parseInt(quarter),
      operator_name:    form.operator_name.trim(),
      distributor_name: form.distributor_name.trim() || null,
      due_date:         form.due_date || null,
      notes:            form.notes || null,
      created_by:       currentUser.id,
      clients:          validClients,
    };

    setSaving(true);
    setError('');
    try {
      if (openId !== 'new') {
        await api.updateOperatorTarget(openId, payload);
      } else {
        await api.createOperatorTarget(payload);
      }
      closeForm();
      loadTargets();
    } catch (err) {
      setError(err.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id) {
    if (!confirm('Delete this initiative? Any linked planning-stage pipeline opportunities will also be removed.')) return;
    await api.deleteOperatorTarget(id);
    setTargets(prev => prev.filter(t => t.id !== id));
  }

  const periodLabel = `${year} ${QUARTERS.find(q => q.value === quarter)?.label || ''}`;

  return (
    <div className="p-6 space-y-5 max-w-4xl mx-auto">

      {/* ── Header ─────────────────────────────────────────────────────── */}
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <Link to={isManager ? '/manager-dashboard' : '/'} className="text-sm text-brand-600 hover:underline">
            ← Dashboard
          </Link>
          <h1 className="text-2xl font-bold text-gray-900 mt-1">
            {manufacturer ? manufacturer.name : '…'} — Initiatives
          </h1>
          <p className="text-gray-500 text-sm">Operator call assignments · {periodLabel}</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <select value={year} onChange={e => setYear(e.target.value)}
            className="text-sm border border-gray-300 rounded-lg px-3 py-1.5 bg-white text-gray-700 focus:outline-none focus:ring-2 focus:ring-brand-500">
            {YEARS.map(y => <option key={y} value={String(y)}>{y}</option>)}
          </select>
          <select value={quarter} onChange={e => setQuarter(e.target.value)}
            className="text-sm border border-gray-300 rounded-lg px-3 py-1.5 bg-white text-gray-700 focus:outline-none focus:ring-2 focus:ring-brand-500">
            {QUARTERS.map(q => <option key={q.value} value={q.value}>{q.label}</option>)}
          </select>
          {isManager && (
            <select value={selectedUserId} onChange={e => setSelectedUserId(e.target.value)}
              className="text-sm border border-gray-300 rounded-lg px-3 py-1.5 bg-white text-gray-700 focus:outline-none focus:ring-2 focus:ring-brand-500">
              <option value="">All Reps</option>
              {reps.map(u => <option key={u.id} value={String(u.id)}>{u.name}</option>)}
            </select>
          )}
          <button
            onClick={openNew}
            disabled={openId === 'new'}
            className="text-sm bg-brand-600 text-white px-4 py-1.5 rounded-lg hover:bg-brand-700 font-medium disabled:opacity-50 transition-colors">
            + Add Initiative
          </button>
        </div>
      </div>

      {/* ── Initiative list ─────────────────────────────────────────────── */}
      {loading ? (
        <div className="text-center text-gray-400 text-sm py-12">Loading…</div>
      ) : (
        <div className="space-y-3">
          {/* Existing initiatives */}
          {targets.map(target => (
            <div key={target.id}>
              <InitiativeCard
                target={target}
                isEditing={openId === target.id}
                isManager={isManager}
                reps={reps}
                accounts={accounts}
                distributors={distributors}
                mfrProducts={mfrProducts}
                form={form} setForm={setForm}
                formUserId={formUserId} setFormUserId={setFormUserId}
                saving={saving} error={error}
                onEdit={() => { closeForm(); openEdit(target); }}
                onSave={handleSave}
                onCancelEdit={closeForm}
                onDelete={() => handleDelete(target.id)}
              />
            </div>
          ))}

          {/* Empty state */}
          {targets.length === 0 && openId !== 'new' && (
            <div className="text-center py-12 text-gray-400 border-2 border-dashed border-gray-100 rounded-xl">
              <p className="font-medium text-gray-500">No initiatives for this period</p>
              <p className="text-sm mt-1">Click "Add Initiative" above to create the first one.</p>
            </div>
          )}

          {/* New initiative inline form */}
          {openId === 'new' && (
            <div ref={addFormRef}>
              <InitiativeForm
                form={form} setForm={setForm}
                formUserId={formUserId} setFormUserId={setFormUserId}
                isManager={isManager} reps={reps}
                accounts={accounts} distributors={distributors} mfrProducts={mfrProducts}
                saving={saving} error={error}
                onSave={handleSave} onCancel={closeForm}
                isNew
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
