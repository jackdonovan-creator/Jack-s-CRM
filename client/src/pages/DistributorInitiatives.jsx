import { useState, useEffect, useRef } from 'react';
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

const STAGES = [
  { value: 'planning',   label: 'Planning' },
  { value: 'in_process', label: 'In Process' },
  { value: 'won',        label: 'Won' },
  { value: 'lost',       label: 'Lost' },
];
const STAGE_COLORS = {
  planning:   'bg-gray-100 text-gray-600',
  in_process: 'bg-yellow-100 text-yellow-700',
  won:        'bg-green-100 text-green-700',
  lost:       'bg-red-100 text-red-500',
};

// ── Inline text cell ─────────────────────────────────────────────────────────
function InlineText({ value, onSave, placeholder = '', className = '' }) {
  const [local, setLocal] = useState(value ?? '');
  useEffect(() => setLocal(value ?? ''), [value]);

  const handleBlur = async () => {
    const trimmed = local.trim();
    if (trimmed === (value ?? '')) return;
    await onSave(trimmed);
  };

  return (
    <input
      value={local}
      onChange={e => setLocal(e.target.value)}
      onBlur={handleBlur}
      placeholder={placeholder}
      className={`bg-transparent border-0 border-b border-transparent hover:border-gray-200 focus:border-brand-400 focus:outline-none px-1 py-0.5 transition-colors ${className}`}
    />
  );
}

// ── Inline number cell ───────────────────────────────────────────────────────
function InlineNumber({ value, onSave, placeholder = '0', className = '' }) {
  const [local, setLocal] = useState(value != null ? String(value) : '');
  useEffect(() => setLocal(value != null ? String(value) : ''), [value]);

  const handleBlur = async () => {
    const num = parseInt(local, 10);
    const cleaned = isNaN(num) ? null : num;
    if (cleaned === value) return;
    await onSave(cleaned);
  };

  return (
    <input
      type="number"
      min={0}
      value={local}
      onChange={e => setLocal(e.target.value)}
      onBlur={handleBlur}
      placeholder={placeholder}
      className={`bg-transparent border-0 border-b border-transparent hover:border-gray-200 focus:border-brand-400 focus:outline-none px-1 py-0.5 text-right w-full transition-colors ${className}`}
    />
  );
}

// ── Stage select ─────────────────────────────────────────────────────────────
function StageSelect({ value, onSave }) {
  const [local, setLocal] = useState(value || 'planning');
  useEffect(() => setLocal(value || 'planning'), [value]);

  const handleChange = async (e) => {
    const next = e.target.value;
    setLocal(next);
    await onSave(next);
  };

  return (
    <select
      value={local}
      onChange={handleChange}
      className={`text-xs font-medium px-2 py-0.5 rounded-full border-0 focus:outline-none focus:ring-2 focus:ring-brand-400 cursor-pointer ${STAGE_COLORS[local] || STAGE_COLORS.planning}`}
    >
      {STAGES.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
    </select>
  );
}

// ── Draft email modal (AI) ───────────────────────────────────────────────────
function DraftEmailModal({ initiative, onClose }) {
  const [loading, setLoading] = useState(true);
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [error, setError] = useState(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    api.draftDistributorEmail({
      rep_name: initiative.rep_name,
      distributor_name: initiative.distributor_name,
      contact_name: initiative.contact_name || null,
      contact_title: initiative.contact_title || null,
      manufacturer_name: initiative.manufacturer_name,
      products: initiative.products || [],
    }).then(result => {
      setSubject(result.subject || '');
      setBody(result.body || '');
    }).catch(err => {
      setError(err.message);
    }).finally(() => setLoading(false));
  }, []);

  const handleCopy = () => {
    navigator.clipboard.writeText(`Subject: ${subject}\n\n${body}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const contactEmail = null; // distributor contact email not stored separately

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl flex flex-col gap-4 p-6 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">Draft Email</h2>
            <p className="text-sm text-gray-500 mt-0.5">Line review request — {initiative.manufacturer_name} at {initiative.distributor_name}</p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-2xl leading-none">×</button>
        </div>
        <div className="space-y-1">
          <div className="flex gap-2 text-sm">
            <span className="font-medium text-gray-500 w-16 shrink-0">To:</span>
            <span className="text-gray-800">
              {initiative.contact_name
                ? `${initiative.contact_name}${initiative.contact_title ? ` (${initiative.contact_title})` : ''}`
                : 'No contact on file'}
            </span>
          </div>
          <div className="flex gap-2 text-sm items-center">
            <span className="font-medium text-gray-500 w-16 shrink-0">Subject:</span>
            {loading ? (
              <span className="text-gray-400 italic text-sm">Generating…</span>
            ) : (
              <input
                type="text"
                value={subject}
                onChange={e => setSubject(e.target.value)}
                className="flex-1 border border-gray-200 rounded-lg px-2 py-1 text-sm text-gray-800 bg-gray-50 focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            )}
          </div>
        </div>
        {loading ? (
          <div className="flex flex-col items-center justify-center py-12 gap-3 text-gray-400">
            <svg className="animate-spin h-8 w-8 text-brand-500" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
            </svg>
            <span className="text-sm">Claude is drafting your email…</span>
          </div>
        ) : error ? (
          <div className="text-sm text-red-500 bg-red-50 rounded-xl px-4 py-3">{error}</div>
        ) : (
          <textarea
            className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm text-gray-700 bg-gray-50 resize-none focus:outline-none focus:ring-2 focus:ring-brand-500"
            rows={14}
            value={body}
            onChange={e => setBody(e.target.value)}
          />
        )}
        <div className="flex gap-3 pt-2 border-t border-gray-100">
          {!loading && !error && (
            <button onClick={handleCopy}
              className="flex-1 py-2.5 rounded-xl border border-gray-300 text-gray-600 font-medium text-sm hover:bg-gray-50 transition-colors">
              {copied ? '✓ Copied!' : 'Copy to Clipboard'}
            </button>
          )}
          <button onClick={onClose}
            className="px-5 py-2.5 rounded-xl border border-gray-200 text-gray-500 text-sm hover:bg-gray-50 transition-colors">
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

// ── New initiative form (modal) ──────────────────────────────────────────────
function NewInitiativeForm({ manufacturers, distributors, reps, isManager, currentUserId, year, quarter, onCreated, onClose }) {
  const [form, setForm] = useState({
    user_id: String(currentUserId),
    manufacturer_id: '',
    distributor_name: '',
    distributor_id: '',
    contact_name: '',
    contact_title: '',
    due_date: '',
    notes: '',
    products: [],
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const addProduct = () => setForm(f => ({ ...f, products: [...f.products, { product_name: '', target_volume: '', stage: 'planning' }] }));
  const removeProduct = (i) => setForm(f => ({ ...f, products: f.products.filter((_, idx) => idx !== i) }));
  const setProduct = (i, k, v) => setForm(f => ({
    ...f,
    products: f.products.map((p, idx) => idx === i ? { ...p, [k]: v } : p),
  }));

  const handleDistributorChange = (name) => {
    set('distributor_name', name);
    const match = distributors.find(d => d.name === name);
    set('distributor_id', match ? String(match.id) : '');
    if (match && match.contact_name && !form.contact_name) {
      set('contact_name', match.contact_name);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.manufacturer_id || !form.distributor_name) {
      setError('Manufacturer and distributor are required.');
      return;
    }
    setSaving(true);
    try {
      const result = await api.createDistributorInitiative({
        user_id: parseInt(form.user_id),
        manufacturer_id: parseInt(form.manufacturer_id),
        distributor_id: form.distributor_id ? parseInt(form.distributor_id) : null,
        distributor_name: form.distributor_name,
        contact_name: form.contact_name || null,
        contact_title: form.contact_title || null,
        year, quarter: parseInt(quarter),
        due_date: form.due_date || null,
        notes: form.notes || null,
        created_by: currentUserId,
        products: form.products.filter(p => p.product_name.trim()),
      });
      onCreated(result);
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const distListId = useRef(`dist-list-${Math.random().toString(36).slice(2)}`);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg flex flex-col gap-5 p-6 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-gray-900">New Distributor Initiative</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-2xl leading-none">×</button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          {isManager && (
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">Rep</label>
              <select value={form.user_id} onChange={e => set('user_id', e.target.value)}
                className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-400">
                {reps.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Manufacturer *</label>
            <select value={form.manufacturer_id} onChange={e => set('manufacturer_id', e.target.value)}
              required className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-400">
              <option value="">Select manufacturer…</option>
              {manufacturers.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Distributor *</label>
            <datalist id={distListId.current}>
              {distributors.map(d => <option key={d.id} value={d.name} />)}
            </datalist>
            <input
              list={distListId.current}
              value={form.distributor_name}
              onChange={e => handleDistributorChange(e.target.value)}
              placeholder="e.g. Sysco, US Foods…"
              required
              className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-400"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">Contact Name</label>
              <input value={form.contact_name} onChange={e => set('contact_name', e.target.value)}
                placeholder="e.g. John Smith"
                className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-400" />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">Title</label>
              <input value={form.contact_title} onChange={e => set('contact_title', e.target.value)}
                placeholder="e.g. Category Manager"
                className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-400" />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Due Date</label>
            <input type="date" value={form.due_date} onChange={e => set('due_date', e.target.value)}
              className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-400" />
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Notes</label>
            <textarea value={form.notes} onChange={e => set('notes', e.target.value)} rows={2}
              className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-400 resize-none" />
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-medium text-gray-500">Products to Present</label>
              <button type="button" onClick={addProduct}
                className="text-xs text-brand-600 hover:text-brand-700 font-medium">+ Add Product</button>
            </div>
            {form.products.length === 0 && (
              <p className="text-xs text-gray-400 italic">No products added yet.</p>
            )}
            {form.products.map((p, i) => (
              <div key={i} className="flex gap-2 mb-2 items-start">
                <input
                  value={p.product_name}
                  onChange={e => setProduct(i, 'product_name', e.target.value)}
                  placeholder="Product name"
                  className="flex-1 border border-gray-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-400"
                />
                <input
                  type="number" min={0}
                  value={p.target_volume}
                  onChange={e => setProduct(i, 'target_volume', e.target.value)}
                  placeholder="Vol."
                  className="w-20 border border-gray-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-400"
                />
                <button type="button" onClick={() => removeProduct(i)}
                  className="text-gray-300 hover:text-red-400 text-xl leading-none mt-0.5">×</button>
              </div>
            ))}
          </div>

          {error && <p className="text-sm text-red-500">{error}</p>}

          <div className="flex gap-3 pt-2 border-t border-gray-100">
            <button type="submit" disabled={saving}
              className="flex-1 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white font-semibold text-sm transition-colors">
              {saving ? 'Creating…' : 'Create Initiative'}
            </button>
            <button type="button" onClick={onClose}
              className="px-5 py-2.5 rounded-xl border border-gray-200 text-gray-500 text-sm hover:bg-gray-50 transition-colors">
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ── Initiative card ──────────────────────────────────────────────────────────
function InitiativeCard({ initiative, allProducts, onRefresh, onDelete }) {
  const [addingProduct, setAddingProduct] = useState(false);
  const [newProductName, setNewProductName] = useState('');
  const [showDraftEmail, setShowDraftEmail] = useState(false);

  const handlePatchField = async (field, value) => {
    await api.patchDistributorInitiative(initiative.id, { [field]: value });
    onRefresh();
  };

  const handleProductUpdate = async (productId, field, value) => {
    await api.patchDistributorInitiativeProduct(productId, { [field]: value });
    onRefresh();
  };

  const handleDeleteProduct = async (productId) => {
    await api.deleteDistributorInitiativeProduct(productId);
    onRefresh();
  };

  const handleAddProduct = async () => {
    const name = newProductName.trim();
    if (!name) return;
    await api.addDistributorInitiativeProduct(initiative.id, { product_name: name });
    setNewProductName('');
    setAddingProduct(false);
    onRefresh();
  };

  const products = initiative.products || [];

  return (
    <>
      {showDraftEmail && (
        <DraftEmailModal initiative={initiative} onClose={() => setShowDraftEmail(false)} />
      )}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 flex flex-col gap-4">
        {/* Card header */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-semibold text-gray-900">{initiative.manufacturer_name}</span>
              {initiative.due_date && (
                <span className="text-xs text-gray-400">Due {new Date(initiative.due_date + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span>
              )}
            </div>
            {initiative.rep_name && (
              <p className="text-xs text-gray-400 mt-0.5">{initiative.rep_name}</p>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setShowDraftEmail(true)}
              className="text-xs px-3 py-1.5 rounded-lg bg-brand-50 text-brand-700 hover:bg-brand-100 font-medium transition-colors">
              ✉ Draft Email
            </button>
            <button
              onClick={() => onDelete(initiative.id)}
              className="text-gray-300 hover:text-red-400 text-xl leading-none">×</button>
          </div>
        </div>

        {/* Contact info (inline editable) */}
        <div className="flex gap-4 text-xs text-gray-500">
          <span className="font-medium shrink-0">Contact:</span>
          <InlineText
            value={initiative.contact_name}
            onSave={v => handlePatchField('contact_name', v)}
            placeholder="Name…"
            className="text-xs text-gray-700 min-w-0"
          />
          <InlineText
            value={initiative.contact_title}
            onSave={v => handlePatchField('contact_title', v)}
            placeholder="Title…"
            className="text-xs text-gray-500 min-w-0"
          />
        </div>

        {/* Notes (inline editable) */}
        <InlineText
          value={initiative.notes}
          onSave={v => handlePatchField('notes', v)}
          placeholder="Add notes…"
          className="text-xs text-gray-500 w-full"
        />

        {/* Products table */}
        {products.length > 0 && (
          <div className="border border-gray-100 rounded-xl overflow-hidden">
            <div className="grid grid-cols-[1fr_80px_120px_28px] text-xs font-medium text-gray-400 bg-gray-50 px-3 py-2 gap-2">
              <span>Product</span>
              <span className="text-right">Target Vol.</span>
              <span className="text-center">Stage</span>
              <span />
            </div>
            {products.map(p => (
              <div key={p.id} className="grid grid-cols-[1fr_80px_120px_28px] items-center px-3 py-1.5 gap-2 border-t border-gray-50 hover:bg-gray-50/50 group">
                <InlineText
                  value={p.product_name}
                  onSave={v => handleProductUpdate(p.id, 'product_name', v)}
                  placeholder="Product name…"
                  className="text-xs text-gray-700"
                />
                <InlineNumber
                  value={p.target_volume}
                  onSave={v => handleProductUpdate(p.id, 'target_volume', v)}
                  placeholder="—"
                  className="text-xs"
                />
                <div className="flex justify-center">
                  <StageSelect
                    value={p.stage}
                    onSave={v => handleProductUpdate(p.id, 'stage', v)}
                  />
                </div>
                <button
                  onClick={() => handleDeleteProduct(p.id)}
                  className="text-gray-200 hover:text-red-400 text-base leading-none opacity-0 group-hover:opacity-100 transition-opacity">×</button>
              </div>
            ))}
          </div>
        )}

        {/* Add product row */}
        {addingProduct ? (
          <div className="flex gap-2 items-center">
            <input
              autoFocus
              value={newProductName}
              onChange={e => setNewProductName(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') handleAddProduct(); if (e.key === 'Escape') { setAddingProduct(false); setNewProductName(''); } }}
              placeholder="Product name…"
              className="flex-1 border border-gray-200 rounded-lg px-2 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-brand-400"
            />
            {allProducts.length > 0 && (
              <datalist id={`prod-list-${initiative.id}`}>
                {allProducts.map(p => <option key={p.id} value={p.name} />)}
              </datalist>
            )}
            <button onClick={handleAddProduct}
              className="text-xs px-3 py-1.5 rounded-lg bg-brand-600 text-white hover:bg-brand-700">Add</button>
            <button onClick={() => { setAddingProduct(false); setNewProductName(''); }}
              className="text-xs text-gray-400 hover:text-gray-600">Cancel</button>
          </div>
        ) : (
          <button
            onClick={() => setAddingProduct(true)}
            className="text-xs text-brand-600 hover:text-brand-700 font-medium self-start">
            + Add product
          </button>
        )}
      </div>
    </>
  );
}

// ── Distributor group header ─────────────────────────────────────────────────
function DistributorGroup({ distributorName, initiatives, allProducts, onRefresh, onDelete }) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <h2 className="text-base font-bold text-gray-900">{distributorName}</h2>
        <span className="text-xs text-gray-400 bg-gray-100 rounded-full px-2 py-0.5">
          {initiatives.length} {initiatives.length === 1 ? 'initiative' : 'initiatives'}
        </span>
      </div>
      {initiatives.map(i => (
        <InitiativeCard
          key={i.id}
          initiative={i}
          allProducts={allProducts}
          onRefresh={onRefresh}
          onDelete={onDelete}
        />
      ))}
    </div>
  );
}

// ── Main page ────────────────────────────────────────────────────────────────
export default function DistributorInitiatives() {
  const { user, isManager } = useUser();
  const [year, setYear] = useState(new Date().getFullYear());
  const [quarter, setQuarter] = useState(currentQuarterDefault());
  const [repFilter, setRepFilter] = useState('');
  const [initiatives, setInitiatives] = useState([]);
  const [manufacturers, setManufacturers] = useState([]);
  const [distributors, setDistributors] = useState([]);
  const [allProducts, setAllProducts] = useState([]);
  const [reps, setReps] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showNew, setShowNew] = useState(false);

  const effectiveUserId = isManager && repFilter ? repFilter : (user?.id || '');

  const load = async () => {
    setLoading(true);
    try {
      const params = { year, quarter };
      if (effectiveUserId) params.user_id = effectiveUserId;
      const data = await api.getDistributorInitiatives(params);
      setInitiatives(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    Promise.all([
      api.getManufacturers(),
      api.getDistributors(),
      api.getProducts(),
    ]).then(([mfrs, dists, prods]) => {
      setManufacturers(mfrs);
      setDistributors(dists);
      setAllProducts(prods);
    });
    if (isManager) api.getUsers().then(setReps);
  }, [isManager]);

  useEffect(() => { load(); }, [year, quarter, effectiveUserId]);

  const handleDelete = async (id) => {
    if (!confirm('Delete this initiative?')) return;
    await api.deleteDistributorInitiative(id);
    await load();
  };

  // Group by distributor name
  const groups = [];
  const seen = {};
  initiatives.forEach(i => {
    if (!seen[i.distributor_name]) {
      seen[i.distributor_name] = [];
      groups.push({ distributorName: i.distributor_name, items: seen[i.distributor_name] });
    }
    seen[i.distributor_name].push(i);
  });

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 flex flex-col gap-8">
      {/* Header */}
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-gray-900">Distributor Initiatives</h1>
          <p className="text-sm text-gray-500 mt-1">Line reviews &amp; product presentations to distributors</p>
        </div>
        <button
          onClick={() => setShowNew(true)}
          className="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-semibold text-sm transition-colors">
          + New Initiative
        </button>
      </div>

      {/* Filters */}
      <div className="flex gap-3 flex-wrap items-center">
        <select value={year} onChange={e => setYear(parseInt(e.target.value))}
          className="border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-400 bg-white">
          {YEARS.map(y => <option key={y} value={y}>{y}</option>)}
        </select>
        <select value={quarter} onChange={e => setQuarter(e.target.value)}
          className="border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-400 bg-white">
          {QUARTERS.map(q => <option key={q.value} value={q.value}>{q.label}</option>)}
        </select>
        {isManager && reps.length > 0 && (
          <select value={repFilter} onChange={e => setRepFilter(e.target.value)}
            className="border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-400 bg-white">
            <option value="">All reps</option>
            {reps.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        )}
      </div>

      {/* Content */}
      {loading ? (
        <div className="flex justify-center py-20 text-gray-400">Loading…</div>
      ) : groups.length === 0 ? (
        <div className="text-center py-20 text-gray-400">
          <p className="text-lg font-medium">No distributor initiatives yet</p>
          <p className="text-sm mt-1">Click "+ New Initiative" to add one.</p>
        </div>
      ) : (
        <div className="flex flex-col gap-8">
          {groups.map(g => (
            <DistributorGroup
              key={g.distributorName}
              distributorName={g.distributorName}
              initiatives={g.items}
              allProducts={allProducts}
              onRefresh={load}
              onDelete={handleDelete}
            />
          ))}
        </div>
      )}

      {showNew && (
        <NewInitiativeForm
          manufacturers={manufacturers}
          distributors={distributors}
          allProducts={allProducts}
          reps={reps}
          isManager={isManager}
          currentUserId={user?.id}
          year={year}
          quarter={quarter}
          onCreated={() => load()}
          onClose={() => setShowNew(false)}
        />
      )}
    </div>
  );
}
