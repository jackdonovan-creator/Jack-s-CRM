import { useState, useEffect } from 'react';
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
  const [manufacturers, setManufacturers] = useState([]);
  const [accounts, setAccounts]           = useState([]);
  const [distributors, setDistributors]   = useState([]);
  const [mfrProducts, setMfrProducts]     = useState([]);
  const [targets, setTargets]             = useState([]);
  const [loading, setLoading]           = useState(true);

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm]           = useState(emptyForm());
  const [formUserId, setFormUserId] = useState('');
  const [saving, setSaving]   = useState(false);
  const [error, setError]     = useState('');

  const isManager = currentUser?.role === 'manager';
  const reps = users.filter(u => u.role === 'rep');

  useEffect(() => {
    Promise.all([
      api.getManufacturer(manufacturerId),
      api.getManufacturers(),
      api.getAccounts(),
      api.getDistributors(),
      api.getProducts({ manufacturer_id: manufacturerId }),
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

  // ── form helpers ──────────────────────────────────────────────────────────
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

  function resetForm() {
    setForm(emptyForm());
    setEditingId(null);
    setShowForm(false);
    setError('');
  }

  function startEdit(target) {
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
    setEditingId(target.id);
    setShowForm(true);
    setError('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!form.operator_name.trim()) { setError('Operator name is required.'); return; }
    if (!formUserId) { setError('Please select a rep.'); return; }

    const validClients = form.clients
      .filter(c => c.client_name?.trim())
      .map((c, idx) => ({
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
      if (editingId) {
        await api.updateOperatorTarget(editingId, payload);
      } else {
        await api.createOperatorTarget(payload);
      }
      resetForm();
      loadTargets();
    } catch (err) {
      setError(err.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id) {
    if (!confirm('Delete this target? Any linked planning-stage pipeline opportunities will also be removed.')) return;
    await api.deleteOperatorTarget(id);
    setTargets(prev => prev.filter(t => t.id !== id));
  }

  const periodLabel = `${year} ${QUARTERS.find(q => q.value === quarter)?.label || ''}`;
  const inputCls = 'w-full text-sm border border-gray-300 rounded-lg px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-brand-500';

  return (
    <div className="p-6 space-y-6 max-w-5xl mx-auto">

      {/* ── Header ───────────────────────────────────────────────────────── */}
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <Link to={isManager ? '/manager-dashboard' : '/'} className="text-sm text-brand-600 hover:underline">
            ← Dashboard
          </Link>
          <h1 className="text-2xl font-bold text-gray-900 mt-1">
            {manufacturer ? manufacturer.name : '…'} — Operator Targets
          </h1>
          <p className="text-gray-500 text-sm">Specific operator call assignments · {periodLabel}</p>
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
        </div>
      </div>

      {/* ── Add / Edit form ───────────────────────────────────────────────── */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
          <h2 className="font-semibold text-gray-900">
            {showForm ? (editingId ? 'Edit Target' : 'New Operator Target') : 'Assigned Targets'}
            {!showForm && targets.length > 0 && (
              <span className="ml-2 text-sm font-normal text-gray-400">({targets.length})</span>
            )}
          </h2>
          {!showForm && (
            <button onClick={() => {
              const f = emptyForm();
              if (manufacturer) f.clients[0].client_name = manufacturer.name;
              setEditingId(null); setForm(f); setShowForm(true); setError('');
            }}
              className="text-sm bg-brand-600 text-white px-3 py-1.5 rounded-lg hover:bg-brand-700 font-medium">
              + Add Target
            </button>
          )}
        </div>

        {showForm && (
          <form onSubmit={handleSubmit} className="px-5 py-5 space-y-5">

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
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">Operator *</label>
                <input
                  type="text"
                  list="operator-list"
                  value={form.operator_name}
                  onChange={e => setForm(prev => ({ ...prev, operator_name: e.target.value }))}
                  placeholder="Type or pick from list…"
                  className={inputCls}
                  required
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
                  type="text"
                  list="dist-list"
                  value={form.distributor_name}
                  onChange={e => setForm(prev => ({ ...prev, distributor_name: e.target.value }))}
                  placeholder="Type or pick from list…"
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

            {/* Client sections */}
            {form.clients.map((client, ci) => (
              <div key={ci} className="border border-gray-200 rounded-xl p-4 bg-gray-50/50 space-y-3">
                {/* Client header row: label + text input + remove button */}
                {ci > 0 && (
                  <datalist id={`client-list-${ci}`}>
                    {manufacturers.map(m => <option key={m.id} value={m.name} />)}
                  </datalist>
                )}
                <div className="flex items-center gap-3">
                  <span className="text-sm font-semibold text-gray-700 shrink-0">Client {ci + 1}</span>
                  <input
                    type="text"
                    list={ci > 0 ? `client-list-${ci}` : undefined}
                    value={client.client_name}
                    onChange={e => setClientField(ci, 'client_name', e.target.value)}
                    placeholder="Client name…"
                    className="flex-1 text-sm border border-gray-300 rounded-lg px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-brand-500"
                  />
                  {form.clients.length > 1 && (
                    <button type="button" onClick={() => removeClient(ci)}
                      className="text-xs text-red-400 hover:text-red-600 font-medium shrink-0">
                      Remove
                    </button>
                  )}
                </div>

                {/* Product rows */}
                <div className="space-y-2">
                  <div className="grid grid-cols-12 gap-2 text-xs font-medium text-gray-400 uppercase tracking-wide px-1">
                    <span className="col-span-7">Product</span>
                    <span className="col-span-3">Volume (cases)</span>
                    <span className="col-span-2"></span>
                  </div>
                  <datalist id={`product-list-${ci}`}>
                    {mfrProducts.map(p => <option key={p.id} value={p.name} />)}
                  </datalist>
                  {client.products.map((prod, pi) => (
                    <div key={pi} className="grid grid-cols-12 gap-2 items-center">
                      <input
                        type="text"
                        list={`product-list-${ci}`}
                        value={prod.product_name}
                        onChange={e => setProductField(ci, pi, 'product_name', e.target.value)}
                        placeholder="Product name"
                        className={`col-span-7 ${inputCls}`}
                      />
                      <input
                        type="number"
                        min="0"
                        value={prod.potential_volume}
                        onChange={e => setProductField(ci, pi, 'potential_volume', e.target.value)}
                        placeholder="0"
                        className={`col-span-3 ${inputCls}`}
                      />
                      <button type="button" onClick={() => removeProduct(ci, pi)}
                        disabled={client.products.length === 1}
                        className="col-span-2 text-gray-300 hover:text-red-400 disabled:opacity-30 text-lg leading-none text-center">
                        ×
                      </button>
                    </div>
                  ))}
                  <button type="button" onClick={() => addProduct(ci)}
                    className="text-xs text-brand-600 hover:text-brand-800 font-medium mt-1">
                    + Add product
                  </button>
                </div>
              </div>
            ))}

            <button type="button" onClick={addClient}
              className="text-sm text-gray-500 hover:text-gray-700 border border-dashed border-gray-300 rounded-lg px-4 py-2 w-full hover:border-gray-400 transition-colors">
              + Add another client
            </button>

            {error && <p className="text-sm text-red-600">{error}</p>}

            <div className="flex items-center gap-3 pt-1">
              <button type="submit" disabled={saving}
                className="text-sm bg-brand-600 text-white px-5 py-2 rounded-lg hover:bg-brand-700 font-medium disabled:opacity-60">
                {saving ? 'Saving…' : editingId ? 'Save Changes' : 'Create Target'}
              </button>
              <button type="button" onClick={resetForm}
                className="text-sm text-gray-600 hover:text-gray-800 px-3 py-2">
                Cancel
              </button>
            </div>
          </form>
        )}

        {/* ── Target list ────────────────────────────────────────────────── */}
        {!showForm && (
          loading ? (
            <div className="px-5 py-8 text-center text-gray-400 text-sm">Loading…</div>
          ) : targets.length === 0 ? (
            <div className="px-5 py-10 text-center text-gray-400">
              <p className="font-medium">No operator targets assigned for this period</p>
              <p className="text-sm mt-1">Click "Add Target" to assign an operator call.</p>
            </div>
          ) : (
            <div className="divide-y divide-gray-100">
              {targets.map(target => (
                <div key={target.id} className="px-5 py-4 hover:bg-gray-50/50">
                  {/* Target header */}
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-gray-900">{target.operator_name}</span>
                        {target.distributor_name && (
                          <span className="text-xs text-gray-500 bg-gray-100 px-2 py-0.5 rounded-full">
                            via {target.distributor_name}
                          </span>
                        )}
                        {isManager && target.rep_name && (
                          <span className="text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full">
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
                    <div className="flex items-center gap-3 shrink-0">
                      <button onClick={() => startEdit(target)}
                        className="text-xs text-brand-600 hover:text-brand-800 font-medium">Edit</button>
                      <button onClick={() => handleDelete(target.id)}
                        className="text-xs text-red-400 hover:text-red-600 font-medium">Delete</button>
                    </div>
                  </div>

                  {/* Clients */}
                  {target.clients.length > 0 && (
                    <div className="mt-3 space-y-2 pl-3 border-l-2 border-gray-100">
                      {target.clients.map(client => (
                        <div key={client.id}>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
                              Client {client.client_order}
                            </span>
                            <span className="text-sm font-medium text-gray-800">{client.client_name}</span>
                            {client.opportunity_id && (
                              <Link to={`/opportunities/${client.opportunity_id}`}
                                className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full hover:bg-green-200">
                                Pipeline →
                              </Link>
                            )}
                          </div>
                          {client.products.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 mt-1">
                              {client.products.map((p, pi) => (
                                <span key={pi} className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full">
                                  {p.product_name}{p.potential_volume ? ` · ${Number(p.potential_volume).toLocaleString()} cs` : ''}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )
        )}
      </div>
    </div>
  );
}
