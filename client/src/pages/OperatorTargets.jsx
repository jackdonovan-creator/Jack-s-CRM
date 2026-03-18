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
const emptyClient  = () => ({ client_name: '', products: [emptyProduct()] });
const emptyForm    = () => ({
  operator_name:    '',
  distributor_name: '',
  due_date:         '',
  notes:            '',
  clients:          [emptyClient(), emptyClient()],
});

// Group targets by operator_name, preserving order of first appearance
function groupByOperator(targets) {
  const map = new Map();
  targets.forEach(t => {
    const key = t.operator_name;
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(t);
  });
  return Array.from(map.entries()); // [[operatorName, [targets]], ...]
}

// ── Shared form helpers (extracted so InitiativeForm can use them) ──────────
function useFormHelpers(form, setForm) {
  return {
    setClientField(ci, field, val) {
      setForm(prev => ({
        ...prev,
        clients: prev.clients.map((c, i) => i === ci ? { ...c, [field]: val } : c),
      }));
    },
    setProductField(ci, pi, field, val) {
      setForm(prev => ({
        ...prev,
        clients: prev.clients.map((c, i) => {
          if (i !== ci) return c;
          return { ...c, products: c.products.map((p, j) => j === pi ? { ...p, [field]: val } : p) };
        }),
      }));
    },
    addProduct(ci) {
      setForm(prev => ({
        ...prev,
        clients: prev.clients.map((c, i) =>
          i === ci ? { ...c, products: [...c.products, emptyProduct()] } : c
        ),
      }));
    },
    removeProduct(ci, pi) {
      setForm(prev => ({
        ...prev,
        clients: prev.clients.map((c, i) =>
          i === ci ? { ...c, products: c.products.filter((_, j) => j !== pi) } : c
        ),
      }));
    },
    addClient() {
      setForm(prev => ({ ...prev, clients: [...prev.clients, emptyClient()] }));
    },
    removeClient(ci) {
      setForm(prev => ({ ...prev, clients: prev.clients.filter((_, i) => i !== ci) }));
    },
  };
}

// ── Inline initiative form ──────────────────────────────────────────────────
function InitiativeForm({
  form, setForm, formUserId, setFormUserId, formMfrId, setFormMfrId,
  isManager, reps, manufacturers, accounts, distributors, mfrProducts,
  saving, error, onSave, onCancel, isNew, lockOperator,
}) {
  const inputCls = 'w-full text-sm border border-gray-200 rounded-lg px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-brand-500';
  const { setClientField, setProductField, addProduct, removeProduct, addClient, removeClient } =
    useFormHelpers(form, setForm);

  return (
    <form onSubmit={onSave}
      className="bg-white border border-brand-200 rounded-xl shadow-sm overflow-hidden">
      <div className="px-5 py-3 bg-brand-50 border-b border-brand-100 flex items-center justify-between">
        <span className="text-sm font-semibold text-brand-700">
          {isNew ? '+ New Initiative' : 'Edit Initiative'}
        </span>
        <button type="button" onClick={onCancel}
          className="text-gray-400 hover:text-gray-600 text-xl leading-none">×</button>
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

        {/* Manufacturer selector */}
        <div className="max-w-xs">
          <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">Manufacturer *</label>
          <select value={formMfrId} onChange={e => setFormMfrId(e.target.value)} className={inputCls} required>
            <option value="">— select manufacturer —</option>
            {manufacturers.map(m => <option key={m.id} value={String(m.id)}>{m.name}</option>)}
          </select>
        </div>

        {/* Row: Operator + Distributor + Due Date */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">Operator *</label>
            {lockOperator ? (
              <div className={`${inputCls} bg-gray-50 text-gray-600`}>{form.operator_name}</div>
            ) : (
              <>
                <input type="text" list="operator-list"
                  value={form.operator_name}
                  onChange={e => setForm(prev => ({ ...prev, operator_name: e.target.value }))}
                  placeholder="Type or pick…"
                  className={inputCls} required />
                <datalist id="operator-list">
                  {accounts.map(a => (
                    <option key={a.id} value={a.name}>{a.city ? `${a.name} — ${a.city}` : a.name}</option>
                  ))}
                </datalist>
              </>
            )}
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">Distributor</label>
            <input type="text" list="dist-list"
              value={form.distributor_name}
              onChange={e => setForm(prev => ({ ...prev, distributor_name: e.target.value }))}
              placeholder="Optional…"
              className={inputCls} />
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
            placeholder="Brief description…"
            className={inputCls} />
        </div>

        {/* Clients & Products */}
        <div className="space-y-2">
          <div className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Clients & Products</div>
          {form.clients.map((client, ci) => (
            <div key={ci} className="border border-gray-100 rounded-lg p-3 bg-gray-50/50 space-y-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-gray-400 w-14 shrink-0">Client {ci + 1}</span>
                <input type="text"
                  list={`client-list-${ci}`}
                  value={client.client_name}
                  onChange={e => setClientField(ci, 'client_name', e.target.value)}
                  placeholder="Client name…"
                  className="flex-1 text-sm border border-gray-200 rounded-lg px-3 py-1.5 bg-white focus:outline-none focus:ring-2 focus:ring-brand-500" />
                {form.clients.length > 1 && (
                  <button type="button" onClick={() => removeClient(ci)}
                    className="text-gray-300 hover:text-red-400 text-xl leading-none shrink-0">×</button>
                )}
                <datalist id={`client-list-${ci}`}>
                  {accounts.map(a => <option key={a.id} value={a.name} />)}
                </datalist>
              </div>
              <div className="space-y-1 pl-16">
                <datalist id={`product-list-${ci}`}>
                  {mfrProducts.map(p => <option key={p.id} value={p.name} />)}
                </datalist>
                {client.products.map((prod, pi) => (
                  <div key={pi} className="flex items-center gap-2">
                    <input type="text" list={`product-list-${ci}`}
                      value={prod.product_name}
                      onChange={e => setProductField(ci, pi, 'product_name', e.target.value)}
                      placeholder="Product…"
                      className="flex-1 text-xs border border-gray-200 rounded-lg px-2 py-1.5 bg-white focus:outline-none focus:ring-1 focus:ring-brand-400" />
                    <input type="number" min="0"
                      value={prod.potential_volume}
                      onChange={e => setProductField(ci, pi, 'potential_volume', e.target.value)}
                      placeholder="Cases"
                      className="w-20 text-xs border border-gray-200 rounded-lg px-2 py-1.5 bg-white focus:outline-none focus:ring-1 focus:ring-brand-400" />
                    <button type="button" onClick={() => removeProduct(ci, pi)}
                      disabled={client.products.length === 1}
                      className="text-gray-300 hover:text-red-400 disabled:opacity-20 text-base leading-none">×</button>
                  </div>
                ))}
                <button type="button" onClick={() => addProduct(ci)}
                  className="text-xs text-brand-500 hover:text-brand-700 font-medium">+ product</button>
              </div>
            </div>
          ))}
          <button type="button" onClick={addClient}
            className="text-xs text-gray-400 hover:text-gray-600 border border-dashed border-gray-200 rounded-lg px-3 py-1.5 w-full hover:border-gray-300 transition-colors">
            + Add client
          </button>
        </div>

        {error && <p className="text-sm text-red-600">{error}</p>}

        <div className="flex items-center gap-3 pt-2 border-t border-gray-100">
          <button type="submit" disabled={saving}
            className="text-sm bg-brand-600 text-white px-5 py-2 rounded-lg hover:bg-brand-700 font-medium disabled:opacity-60">
            {saving ? 'Saving…' : isNew ? 'Add Initiative' : 'Save Changes'}
          </button>
          <button type="button" onClick={onCancel}
            className="text-sm text-gray-500 hover:text-gray-700 px-3 py-2">Cancel</button>
        </div>
      </div>
    </form>
  );
}

// ── Single initiative card ──────────────────────────────────────────────────
function InitiativeCard({
  target, isEditing,
  isManager, reps, manufacturers, accounts, distributors, mfrProducts,
  form, setForm, formUserId, setFormUserId, formMfrId, setFormMfrId,
  saving, error, onEdit, onSave, onCancelEdit, onDelete,
}) {
  if (isEditing) {
    return (
      <InitiativeForm
        form={form} setForm={setForm}
        formUserId={formUserId} setFormUserId={setFormUserId}
        formMfrId={formMfrId} setFormMfrId={setFormMfrId}
        isManager={isManager} reps={reps} manufacturers={manufacturers}
        accounts={accounts} distributors={distributors} mfrProducts={mfrProducts}
        saving={saving} error={error}
        onSave={onSave} onCancel={onCancelEdit}
        isNew={false} lockOperator
      />
    );
  }

  return (
    <div className="bg-gray-50 border border-gray-100 rounded-lg px-4 py-3 hover:bg-white hover:border-gray-200 transition-all">
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0 space-y-0.5">
          <div className="flex items-center gap-2 flex-wrap">
            {/* Manufacturer badge */}
            <span className="text-xs font-semibold bg-indigo-100 text-indigo-700 px-2 py-0.5 rounded-full">
              {target.manufacturer_name}
            </span>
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
            <p className="text-xs text-gray-400 italic">{target.notes}</p>
          )}
          {/* Clients */}
          {target.clients.length > 0 && (
            <div className="mt-2 space-y-1.5">
              {target.clients.map(client => (
                <div key={client.id} className="flex items-start gap-2">
                  <span className="text-xs text-gray-400 font-medium w-14 shrink-0 pt-0.5">Client {client.client_order}</span>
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
                      <div className="flex flex-wrap gap-1 mt-1">
                        {client.products.map((p, pi) => (
                          <span key={pi} className="text-xs bg-white border border-gray-200 text-gray-500 px-2 py-0.5 rounded-full">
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
        <div className="flex items-center gap-1 shrink-0">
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
    </div>
  );
}

// ── Operator group (all initiatives for one operator) ───────────────────────
function OperatorGroup({
  operatorName, targets, openId, highlightMfrId,
  isManager, reps, manufacturers, accounts, distributors, mfrProducts,
  form, setForm, formUserId, setFormUserId, formMfrId, setFormMfrId,
  saving, error,
  onEdit, onSave, onCancelEdit, onDelete, onAddForOperator,
}) {
  const groupRef = useRef(null);

  // Scroll into view if any target in this group matches highlightMfrId
  const hasHighlight = targets.some(t => String(t.manufacturer_id) === String(highlightMfrId));

  return (
    <div ref={groupRef}
      className={`bg-white rounded-xl border shadow-sm overflow-hidden transition-all ${
        hasHighlight ? 'border-brand-200 shadow-brand-100' : 'border-gray-200'
      }`}
    >
      {/* Operator header */}
      <div className={`px-5 py-3 border-b flex items-center justify-between ${
        hasHighlight ? 'bg-brand-50 border-brand-100' : 'bg-gray-50 border-gray-100'
      }`}>
        <div className="flex items-center gap-2">
          <span className="font-bold text-gray-900">{operatorName}</span>
          <span className="text-xs text-gray-400 bg-white border border-gray-200 px-2 py-0.5 rounded-full">
            {targets.length} initiative{targets.length !== 1 ? 's' : ''}
          </span>
        </div>
        <button
          onClick={() => onAddForOperator(operatorName)}
          disabled={openId === `new-${operatorName}`}
          className="text-xs text-brand-600 hover:text-brand-800 font-medium px-2 py-1 rounded hover:bg-white transition-colors disabled:opacity-40">
          + Add
        </button>
      </div>

      <div className="px-4 py-3 space-y-2">
        {/* Existing initiatives */}
        {targets.map(target => (
          <InitiativeCard
            key={target.id}
            target={target}
            isEditing={openId === target.id}
            isManager={isManager} reps={reps} manufacturers={manufacturers}
            accounts={accounts} distributors={distributors} mfrProducts={mfrProducts}
            form={form} setForm={setForm}
            formUserId={formUserId} setFormUserId={setFormUserId}
            formMfrId={formMfrId} setFormMfrId={setFormMfrId}
            saving={saving} error={error}
            onEdit={() => onEdit(target)}
            onSave={onSave}
            onCancelEdit={onCancelEdit}
            onDelete={() => onDelete(target.id)}
          />
        ))}

        {/* Inline add form for this operator */}
        {openId === `new-${operatorName}` && (
          <InitiativeForm
            form={form} setForm={setForm}
            formUserId={formUserId} setFormUserId={setFormUserId}
            formMfrId={formMfrId} setFormMfrId={setFormMfrId}
            isManager={isManager} reps={reps} manufacturers={manufacturers}
            accounts={accounts} distributors={distributors} mfrProducts={mfrProducts}
            saving={saving} error={error}
            onSave={onSave} onCancel={onCancelEdit}
            isNew lockOperator
          />
        )}
      </div>
    </div>
  );
}

// ── Main page ───────────────────────────────────────────────────────────────
export default function OperatorTargets() {
  const { manufacturerId } = useParams(); // used as "came from" context + add default
  const [searchParams] = useSearchParams();
  const { currentUser, users } = useUser();

  const [year, setYear]       = useState(searchParams.get('year')    || String(new Date().getFullYear()));
  const [quarter, setQuarter] = useState(searchParams.get('quarter') || currentQuarterDefault());
  const [selectedUserId, setSelectedUserId] = useState(
    currentUser?.role === 'manager' ? (searchParams.get('user_id') || '') : null
  );

  const [manufacturer, setManufacturer]   = useState(null); // the "came from" manufacturer
  const [manufacturers, setManufacturers] = useState([]);
  const [accounts, setAccounts]           = useState([]);
  const [distributors, setDistributors]   = useState([]);
  const [mfrProducts, setMfrProducts]     = useState([]); // products for the "came from" mfr
  const [targets, setTargets]             = useState([]);
  const [loading, setLoading]             = useState(true);

  // openId: target.id (editing existing) | `new` (brand new operator) | `new-${operatorName}` (add to existing operator)
  const [openId, setOpenId]           = useState(null);
  const [form, setForm]               = useState(emptyForm());
  const [formUserId, setFormUserId]   = useState('');
  const [formMfrId, setFormMfrId]     = useState(manufacturerId || '');
  const [saving, setSaving]           = useState(false);
  const [error, setError]             = useState('');

  const addFormRef = useRef(null);

  const isManager = currentUser?.role === 'manager';
  const reps = users.filter(u => u.role === 'rep');

  useEffect(() => {
    Promise.all([
      manufacturerId ? api.getManufacturer(manufacturerId) : Promise.resolve(null),
      api.getManufacturers(),
      api.getAccounts(),
      api.getDistributors(),
      manufacturerId ? api.getProducts({ manufacturer_id: manufacturerId }) : Promise.resolve([]),
    ]).then(([mfr, mfrs, accts, dists, prods]) => {
      setManufacturer(mfr);
      setManufacturers(mfrs);
      setAccounts(accts);
      setDistributors(dists);
      setMfrProducts(prods);
    });
  }, [manufacturerId]);

  function loadTargets() {
    if (!currentUser) return;
    setLoading(true);
    // Fetch ALL initiatives for this rep/year/quarter — no manufacturer filter
    const params = { year, quarter };
    if (!isManager) params.user_id = currentUser.id;
    else if (selectedUserId) params.user_id = selectedUserId;
    api.getOperatorTargets(params).then(setTargets).finally(() => setLoading(false));
  }

  useEffect(loadTargets, [year, quarter, selectedUserId, currentUser]);

  useEffect(() => {
    if (!currentUser) return;
    if (!isManager) setFormUserId(String(currentUser.id));
    else if (reps.length > 0 && !formUserId) setFormUserId(String(reps[0].id));
  }, [currentUser, reps]);

  function openNew() {
    const f = emptyForm();
    setForm(f);
    setFormMfrId(manufacturerId || '');
    setOpenId('new');
    setError('');
    setTimeout(() => addFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 50);
  }

  function openAddForOperator(operatorName) {
    const f = emptyForm();
    f.operator_name = operatorName;
    setForm(f);
    setFormMfrId(manufacturerId || '');
    setOpenId(`new-${operatorName}`);
    setError('');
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
            products: c.clients?.length > 0
              ? c.products.map(p => ({ product_name: p.product_name, potential_volume: String(p.potential_volume || '') }))
              : c.products.length > 0
                ? c.products.map(p => ({ product_name: p.product_name, potential_volume: String(p.potential_volume || '') }))
                : [emptyProduct()],
          }))
        : [emptyClient(), emptyClient()],
    });
    setFormUserId(String(target.user_id));
    setFormMfrId(String(target.manufacturer_id));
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
    if (!formUserId)  { setError('Please select a rep.'); return; }
    if (!formMfrId)   { setError('Please select a manufacturer.'); return; }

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
      manufacturer_id:  parseInt(formMfrId),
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
      const isExistingEdit = openId !== 'new' && !String(openId).startsWith('new-');
      if (isExistingEdit) {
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
  const groups = groupByOperator(targets);

  return (
    <div className="p-6 space-y-5 max-w-4xl mx-auto">

      {/* ── Header ─────────────────────────────────────────────────────── */}
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <Link to={isManager ? '/manager-dashboard' : '/'} className="text-sm text-brand-600 hover:underline">
            ← Dashboard
          </Link>
          <h1 className="text-2xl font-bold text-gray-900 mt-1">
            {manufacturer ? `${manufacturer.name} — Initiatives` : 'Initiatives'}
          </h1>
          <p className="text-gray-500 text-sm">
            All operators · {periodLabel}
            {manufacturer && (
              <span className="ml-1 text-gray-400">(highlighting {manufacturer.name})</span>
            )}
          </p>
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
          <button onClick={openNew} disabled={openId === 'new'}
            className="text-sm bg-brand-600 text-white px-4 py-1.5 rounded-lg hover:bg-brand-700 font-medium disabled:opacity-50 transition-colors">
            + Add Initiative
          </button>
        </div>
      </div>

      {/* ── Content ────────────────────────────────────────────────────── */}
      {loading ? (
        <div className="text-center text-gray-400 text-sm py-12">Loading…</div>
      ) : (
        <div className="space-y-4">
          {/* Operator groups */}
          {groups.map(([operatorName, opTargets]) => (
            <OperatorGroup
              key={operatorName}
              operatorName={operatorName}
              targets={opTargets}
              openId={openId}
              highlightMfrId={manufacturerId}
              isManager={isManager} reps={reps} manufacturers={manufacturers}
              accounts={accounts} distributors={distributors} mfrProducts={mfrProducts}
              form={form} setForm={setForm}
              formUserId={formUserId} setFormUserId={setFormUserId}
              formMfrId={formMfrId} setFormMfrId={setFormMfrId}
              saving={saving} error={error}
              onEdit={openEdit}
              onSave={handleSave}
              onCancelEdit={closeForm}
              onDelete={handleDelete}
              onAddForOperator={openAddForOperator}
            />
          ))}

          {/* Empty state */}
          {groups.length === 0 && openId !== 'new' && (
            <div className="text-center py-12 text-gray-400 border-2 border-dashed border-gray-100 rounded-xl">
              <p className="font-medium text-gray-500">No initiatives for this period</p>
              <p className="text-sm mt-1">Click "Add Initiative" above to create the first one.</p>
            </div>
          )}

          {/* Global new initiative form (new operator) */}
          {openId === 'new' && (
            <div ref={addFormRef}>
              <InitiativeForm
                form={form} setForm={setForm}
                formUserId={formUserId} setFormUserId={setFormUserId}
                formMfrId={formMfrId} setFormMfrId={setFormMfrId}
                isManager={isManager} reps={reps} manufacturers={manufacturers}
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
