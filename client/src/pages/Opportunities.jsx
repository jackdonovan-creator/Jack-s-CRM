import { useState, useEffect, useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api';
import { StageBadge } from '../components/StatusBadge';
import Modal from '../components/Modal';
import EmptyState from '../components/EmptyState';

const STAGES = ['planning', 'in_process', 'won', 'lost'];
const STAGE_LABELS = {
  planning: 'Planning', in_process: 'In Process', won: 'Won', lost: 'Lost',
};
const LOSS_REASONS = ['price', 'quality', 'distribution'];
const LOSS_REASON_LABELS = { price: 'Price', quality: 'Quality', distribution: 'Distribution' };
const STAGE_COLORS = {
  planning:   'border-l-blue-400 bg-blue-50',
  in_process: 'border-l-yellow-400 bg-yellow-50',
  won:        'border-l-green-400 bg-green-50',
  lost:       'border-l-red-400 bg-red-50',
};

const YEARS = ['2024', '2025', '2026', '2027'];
const QUARTERS = [
  { value: '',  label: 'All Year' },
  { value: '1', label: 'Q1 (Jan–Mar)' },
  { value: '2', label: 'Q2 (Apr–Jun)' },
  { value: '3', label: 'Q3 (Jul–Sep)' },
  { value: '4', label: 'Q4 (Oct–Dec)' },
];

const SORT_FIELDS = ['created_at', 'title', 'account_name', 'stage', 'annual_cases'];

function OppForm({ initial = {}, accounts = [], contacts = [], onSubmit, onCancel }) {
  const [form, setForm] = useState({
    title: '', account_id: '', contact_id: '', stage: 'planning',
    annual_cases: '', expected_close_date: '', notes: '',
    ...initial,
  });
  const set = k => e => setForm(f => ({ ...f, [k]: e.target.value }));
  const accountContacts = contacts.filter(c => String(c.account_id) === String(form.account_id));

  return (
    <form onSubmit={e => {
      e.preventDefault();
      onSubmit({
        ...form,
        account_id: form.account_id || null,
        contact_id: form.contact_id || null,
        annual_cases: form.annual_cases ? parseFloat(form.annual_cases) : null,
      });
    }} className="space-y-4">
      <div className="grid grid-cols-2 gap-4">
        <div className="col-span-2">
          <label className="label">Title / Deal Name *</label>
          <input className="input" value={form.title} onChange={set('title')} required />
        </div>
        <div>
          <label className="label">Account *</label>
          <select className="input" value={form.account_id || ''} onChange={set('account_id')} required>
            <option value="">— Select Account —</option>
            {accounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </div>
        <div>
          <label className="label">Contact</label>
          <select className="input" value={form.contact_id || ''} onChange={set('contact_id')}>
            <option value="">— None —</option>
            {accountContacts.map(c => <option key={c.id} value={c.id}>{c.first_name} {c.last_name}</option>)}
          </select>
        </div>
        <div>
          <label className="label">Stage</label>
          <select className="input" value={form.stage} onChange={set('stage')}>
            {STAGES.map(s => <option key={s} value={s}>{STAGE_LABELS[s]}</option>)}
          </select>
        </div>
        <div>
          <label className="label">Annual Cases</label>
          <input className="input" type="number" min="0" step="1" placeholder="0" value={form.annual_cases || ''} onChange={set('annual_cases')} />
        </div>
        <div>
          <label className="label">Expected Close Date</label>
          <input className="input" type="date" value={form.expected_close_date || ''} onChange={set('expected_close_date')} />
        </div>
        <div className="col-span-2">
          <label className="label">Notes</label>
          <textarea className="input" rows={3} value={form.notes || ''} onChange={set('notes')} />
        </div>
      </div>
      <div className="flex justify-end gap-3">
        <button type="button" className="btn-secondary" onClick={onCancel}>Cancel</button>
        <button type="submit" className="btn-primary">Save Opportunity</button>
      </div>
    </form>
  );
}

// ── Per-SKU stage + quantity + loss reason row ──────────────────────────────
function ProductStageRow({ oppId, product, onUpdated }) {
  const [stage, setStage] = useState(product.stage || 'planning');
  const [lossReason, setLossReason] = useState(product.loss_reason || '');
  const [qty, setQty] = useState(String(product.quantity || 0));
  const [editingQty, setEditingQty] = useState(false);
  const [saving, setSaving] = useState(false);

  async function saveStage(newStage, newReason) {
    setSaving(true);
    try {
      await api.updateOpportunityProduct(oppId, product.id, { stage: newStage, loss_reason: newReason || null });
      onUpdated();
    } finally { setSaving(false); }
  }

  async function saveQty() {
    const parsed = parseInt(qty, 10);
    if (isNaN(parsed) || parsed < 0) { setQty(String(product.quantity || 0)); setEditingQty(false); return; }
    setSaving(true);
    try {
      await api.updateOpportunityProduct(oppId, product.id, { quantity: parsed });
      onUpdated();
    } finally { setSaving(false); setEditingQty(false); }
  }

  function handleStageChange(e) {
    const s = e.target.value;
    setStage(s);
    if (s !== 'lost') { setLossReason(''); saveStage(s, null); }
  }

  function handleLossReasonChange(e) {
    const r = e.target.value;
    setLossReason(r);
    saveStage('lost', r);
  }

  const rowColor = stage === 'won' ? 'border-green-200 bg-green-50'
                 : stage === 'lost' ? 'border-red-200 bg-red-50'
                 : 'border-gray-200 bg-gray-50';

  return (
    <div className={`rounded-lg border px-3 py-2 ${saving ? 'opacity-60' : ''} ${rowColor}`}>
      <div className="flex items-center justify-between gap-2 flex-wrap">
        {/* Product name + manufacturer */}
        <div className="flex-1 min-w-0">
          <div className="text-sm font-medium text-gray-800 truncate">{product.product_name}</div>
          <div className="text-xs text-gray-400 mt-0.5">
            {product.manufacturer_name && <span>{product.manufacturer_name}</span>}
            {product.pack_size && <span> · {product.pack_size}</span>}
          </div>
        </div>

        {/* Inline quantity edit */}
        <div className="flex items-center gap-1 flex-shrink-0">
          {editingQty ? (
            <input
              type="number"
              min="0"
              step="1"
              value={qty}
              autoFocus
              className="w-20 text-right text-xs border border-brand-400 rounded px-2 py-1 focus:outline-none focus:ring-1 focus:ring-brand-400"
              onChange={e => setQty(e.target.value)}
              onBlur={saveQty}
              onKeyDown={e => { if (e.key === 'Enter') saveQty(); if (e.key === 'Escape') { setQty(String(product.quantity || 0)); setEditingQty(false); } }}
            />
          ) : (
            <button
              type="button"
              className="text-xs tabular-nums text-gray-700 font-medium bg-white border border-gray-200 rounded px-2 py-1 hover:border-brand-400 hover:text-brand-700 transition-colors min-w-[4rem] text-right"
              onClick={() => setEditingQty(true)}
              title="Click to edit cases"
            >
              {Number(qty).toLocaleString()} cs
            </button>
          )}
        </div>

        {/* Stage select */}
        <div className="flex items-center gap-2 flex-shrink-0">
          <select
            className="text-xs border border-gray-300 rounded px-2 py-1 bg-white focus:outline-none focus:ring-1 focus:ring-brand-400"
            value={stage}
            onChange={handleStageChange}
            disabled={saving}
          >
            {STAGES.map(s => <option key={s} value={s}>{STAGE_LABELS[s]}</option>)}
          </select>
          {stage === 'lost' && (
            <select
              className="text-xs border border-red-300 rounded px-2 py-1 bg-white focus:outline-none focus:ring-1 focus:ring-red-400"
              value={lossReason}
              onChange={handleLossReasonChange}
              disabled={saving}
            >
              <option value="">— Reason —</option>
              {LOSS_REASONS.map(r => <option key={r} value={r}>{LOSS_REASON_LABELS[r]}</option>)}
            </select>
          )}
        </div>
      </div>
      {stage === 'lost' && lossReason && (
        <div className="mt-1 text-xs text-red-600 font-medium">Lost: {LOSS_REASON_LABELS[lossReason]}</div>
      )}
    </div>
  );
}

// ── Rich edit modal: fields on the left, products-by-client on the right ───────
function OppEditModal({ opp, full, accounts, contacts, onSubmit, onCancel, onProductUpdated }) {
  const [form, setForm] = useState({
    title:        opp.title        || '',
    account_id:   opp.account_id   || '',
    contact_id:   opp.contact_id   || '',
    stage:        opp.stage        || 'planning',
    annual_cases: opp.annual_cases != null ? String(opp.annual_cases) : '',
    notes:        opp.notes        || '',
  });
  const set = k => e => setForm(f => ({ ...f, [k]: e.target.value }));
  const accountContacts = contacts.filter(c => String(c.account_id) === String(form.account_id));

  // Product picker state
  const [allProducts, setAllProducts] = useState([]);
  const [allMfrs, setAllMfrs] = useState([]);
  const [pickMfr, setPickMfr] = useState('');
  const [pickProduct, setPickProduct] = useState('');
  const [pickQty, setPickQty] = useState('');
  const [addingProduct, setAddingProduct] = useState(false);

  // Client management state
  const [clients, setClients] = useState(full?.opportunity_clients || []);
  const [newClient, setNewClient] = useState('');
  const [addingClient, setAddingClient] = useState(false);

  // Sync clients when full loads
  useEffect(() => {
    if (full?.opportunity_clients) setClients(full.opportunity_clients);
  }, [full]);

  useEffect(() => {
    api.getManufacturers().then(setAllMfrs);
    api.getProducts({ active: 'true' }).then(setAllProducts);
  }, []);

  const products = full?.products || [];
  const totalCases = products.reduce((s, p) => s + (Number(p.quantity) || 0), 0);

  // Keep annual_cases in sync with SKU total whenever products change
  useEffect(() => {
    if (totalCases > 0 && String(totalCases) !== form.annual_cases) {
      setForm(f => ({ ...f, annual_cases: String(totalCases) }));
    }
  }, [totalCases]);

  const filteredProducts = pickMfr
    ? allProducts.filter(p => String(p.manufacturer_id) === pickMfr)
    : allProducts;

  // Already-added product IDs
  const addedIds = new Set(products.map(p => String(p.product_id)));
  const availableProducts = filteredProducts.filter(p => !addedIds.has(String(p.id)));

  async function handleAddProduct() {
    if (!pickProduct) return;
    setAddingProduct(true);
    try {
      await api.addOpportunityProduct(opp.id, {
        product_id: parseInt(pickProduct),
        quantity: pickQty ? parseInt(pickQty) : 0,
      });
      setPickProduct('');
      setPickQty('');
      onProductUpdated();
    } finally { setAddingProduct(false); }
  }

  async function handleDeleteProduct(productRowId) {
    await api.deleteOpportunityProduct(opp.id, productRowId);
    onProductUpdated();
  }

  async function handleAddClient() {
    if (!newClient.trim()) return;
    setAddingClient(true);
    try {
      const added = await api.addOpportunityClient(opp.id, { client_name: newClient.trim() });
      setClients(cs => [...cs, added]);
      setNewClient('');
    } finally { setAddingClient(false); }
  }

  async function handleDeleteClient(clientId) {
    await api.deleteOpportunityClient(opp.id, clientId);
    setClients(cs => cs.filter(c => c.id !== clientId));
  }

  return (
    <form onSubmit={e => {
      e.preventDefault();
      onSubmit({
        ...form,
        account_id:   form.account_id   || null,
        contact_id:   form.contact_id   || null,
        annual_cases: form.annual_cases ? parseFloat(form.annual_cases) : null,
      });
    }} className="space-y-5">

      <div className="grid grid-cols-2 gap-6">

        {/* ── Left: editable fields ─────────────────────────────────────── */}
        <div className="space-y-4">
          <div>
            <label className="label">Title / Deal Name *</label>
            <input className="input" value={form.title} onChange={set('title')} required />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Account *</label>
              <select className="input" value={form.account_id} onChange={set('account_id')} required>
                <option value="">— Select —</option>
                {accounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </div>
            <div>
              <label className="label">Contact</label>
              <select className="input" value={form.contact_id} onChange={set('contact_id')}>
                <option value="">— None —</option>
                {accountContacts.map(c => <option key={c.id} value={c.id}>{c.first_name} {c.last_name}</option>)}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Stage</label>
              <select className="input" value={form.stage} onChange={set('stage')}>
                {STAGES.map(s => <option key={s} value={s}>{STAGE_LABELS[s]}</option>)}
              </select>
            </div>
            <div>
              <label className="label">Annual Cases (total)</label>
              <input className="input" type="number" min="0" step="1" placeholder="0"
                value={form.annual_cases} onChange={set('annual_cases')} />
            </div>
          </div>
          <div>
            <label className="label">Notes</label>
            <textarea className="input" rows={4} value={form.notes} onChange={set('notes')} />
          </div>

          {/* ── Clients panel (left, below notes) ── */}
          <div>
            <div className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Clients / Operators</div>
            <div className="space-y-1 mb-2">
              {clients.length === 0 && (
                <div className="text-xs text-gray-400 italic">No clients added yet.</div>
              )}
              {clients.map(c => (
                <div key={c.id} className="flex items-center justify-between bg-gray-50 border border-gray-200 rounded px-2 py-1">
                  <span className="text-sm text-gray-700">{c.client_name}</span>
                  <button
                    type="button"
                    className="text-gray-300 hover:text-red-500 text-xs ml-2 leading-none"
                    onClick={() => handleDeleteClient(c.id)}
                    title="Remove client"
                  >✕</button>
                </div>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                className="input flex-1 text-sm py-1"
                placeholder="Client / operator name…"
                value={newClient}
                onChange={e => setNewClient(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); handleAddClient(); } }}
              />
              <button
                type="button"
                className="btn-secondary text-xs px-3 py-1 whitespace-nowrap"
                onClick={handleAddClient}
                disabled={addingClient || !newClient.trim()}
              >+ Add</button>
            </div>
          </div>
        </div>

        {/* ── Right: SKU win/loss panel ──────────────────────────────────── */}
        <div className="flex flex-col gap-4">
          <div>
            <div className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">SKU Results</div>
            {!full ? (
              <div className="text-sm text-gray-400 py-4 text-center">Loading…</div>
            ) : (
              <div className="space-y-2">
                {products.length === 0 && (
                  <div className="text-sm text-gray-400 py-2 text-center">No SKUs added yet.</div>
                )}
                {products.map(p => (
                  <div key={p.id} className="relative group">
                    <ProductStageRow
                      oppId={opp.id}
                      product={p}
                      onUpdated={onProductUpdated}
                    />
                    <button
                      type="button"
                      className="absolute top-1 right-1 opacity-0 group-hover:opacity-100 text-gray-300 hover:text-red-500 text-xs leading-none transition-opacity"
                      onClick={() => handleDeleteProduct(p.id)}
                      title="Remove SKU"
                    >✕</button>
                  </div>
                ))}
                {totalCases > 0 && (
                  <div className="rounded-lg bg-brand-50 border border-brand-200 px-3 py-2 flex justify-between items-center mt-1">
                    <span className="text-xs font-semibold text-brand-700 uppercase tracking-wide">Total Cases</span>
                    <span className="text-sm font-bold text-brand-900">{Number(totalCases).toLocaleString()}</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* ── Add SKU section ── */}
          <div className="border border-dashed border-gray-300 rounded-lg p-3 bg-gray-50/50">
            <div className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">+ Add SKU</div>
            <div className="space-y-2">
              <select
                className="input text-sm py-1.5 w-full"
                value={pickMfr}
                onChange={e => { setPickMfr(e.target.value); setPickProduct(''); }}
              >
                <option value="">All Manufacturers</option>
                {allMfrs.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
              <select
                className="input text-sm py-1.5 w-full"
                value={pickProduct}
                onChange={e => setPickProduct(e.target.value)}
              >
                <option value="">— Select Product —</option>
                {availableProducts.map(p => (
                  <option key={p.id} value={p.id}>
                    {p.name}{p.pack_size ? ` (${p.pack_size})` : ''}
                  </option>
                ))}
              </select>
              <div className="flex gap-2">
                <input
                  className="input text-sm py-1.5 w-24"
                  type="number"
                  min="0"
                  step="1"
                  placeholder="Cases"
                  value={pickQty}
                  onChange={e => setPickQty(e.target.value)}
                />
                <button
                  type="button"
                  className="btn-primary text-xs px-3 flex-1"
                  onClick={handleAddProduct}
                  disabled={addingProduct || !pickProduct}
                >
                  {addingProduct ? 'Adding…' : 'Add SKU'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="flex justify-end gap-3 pt-2 border-t border-gray-100">
        <button type="button" className="btn-secondary" onClick={onCancel}>Cancel</button>
        <button type="submit" className="btn-primary">Save Changes</button>
      </div>
    </form>
  );
}

function SortIcon({ field, sortField, sortDir }) {
  if (sortField !== field) return <span className="ml-1 text-gray-300 text-xs">↕</span>;
  return <span className="ml-1 text-brand-600 text-xs">{sortDir === 'asc' ? '↑' : '↓'}</span>;
}

export default function Opportunities() {
  const [searchParams] = useSearchParams();
  const [opps, setOpps]       = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [pipeline, setPipeline] = useState(null);
  const [loading, setLoading]  = useState(true);

  // Filters
  const [year, setYear]           = useState(String(new Date().getFullYear()));
  const [quarter, setQuarter]     = useState('');
  const [filterStage, setFilterStage] = useState('');
  const [filterClient, setFilterClient] = useState('');

  // Sort
  const [sortField, setSortField] = useState('created_at');
  const [sortDir, setSortDir]     = useState('asc');

  // Inline editing
  const [editingId, setEditingId]   = useState(null);
  const [editField, setEditField]   = useState(null);
  const [editValue, setEditValue]   = useState('');

  // Modal
  const [showForm, setShowForm] = useState(searchParams.get('account_id') ? true : false);
  const [editing, setEditing]     = useState(null);  // basic row data (opens modal immediately)
  const [editingFull, setEditingFull] = useState(null); // full detail (loaded async)

  const defaultNew = searchParams.get('account_id') ? { account_id: searchParams.get('account_id') } : {};

  const load = useCallback(async () => {
    setLoading(true);
    const params = { year };
    if (quarter)      params.quarter = quarter;
    if (filterStage)  params.stage   = filterStage;
    const [o, a, c, p] = await Promise.all([
      api.getOpportunities(params),
      api.getAccounts(),
      api.getContacts(),
      api.getPipeline(params),
    ]);
    setOpps(o);
    setAccounts(a);
    setContacts(c);
    setPipeline(p);
    setLoading(false);
  }, [year, quarter, filterStage]);

  useEffect(() => { load(); }, [load]);

  const handleCreate = async (data) => {
    await api.createOpportunity(data);
    setShowForm(false);
    load();
  };

  const openEdit = async (opp) => {
    setEditing(opp);
    setEditingFull(null);
    const full = await api.getOpportunity(opp.id);
    setEditingFull(full);
  };

  const closeEdit = () => { setEditing(null); setEditingFull(null); };

  const handleUpdate = async (data) => {
    await api.updateOpportunity(editing.id, data);
    closeEdit();
    load();
  };

  const handleDelete = async (id) => {
    if (!confirm('Delete this opportunity?')) return;
    await api.deleteOpportunity(id);
    load();
  };

  const startEdit = (opp, field) => {
    setEditingId(opp.id);
    setEditField(field);
    setEditValue(opp[field] ?? '');
  };

  const commitEdit = async (oppId) => {
    if (editField === 'annual_cases') {
      await api.updateOpportunity(oppId, { annual_cases: editValue ? parseFloat(editValue) : null });
    } else if (editField === 'stage') {
      await api.updateOpportunity(oppId, { stage: editValue });
    }
    setEditingId(null);
    setEditField(null);
    load();
  };

  const cancelEdit = () => { setEditingId(null); setEditField(null); };

  const handleSort = (field) => {
    if (sortField === field) {
      setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDir('asc');
    }
  };

  // Unique client names across all loaded opps (for the filter dropdown)
  const clientOptions = [...new Set(
    opps.flatMap(o => o.client_names ? o.client_names.split('||') : [])
  )].sort();

  const filtered = filterClient
    ? opps.filter(o => o.client_names && o.client_names.split('||').includes(filterClient))
    : opps;

  const sorted = [...filtered].sort((a, b) => {
    let av = a[sortField], bv = b[sortField];
    if (av == null) av = '';
    if (bv == null) bv = '';
    if (sortField === 'annual_cases') { av = Number(av) || 0; bv = Number(bv) || 0; }
    if (sortField === 'stage') { av = STAGES.indexOf(av); bv = STAGES.indexOf(bv); }
    const cmp = av < bv ? -1 : av > bv ? 1 : 0;
    return sortDir === 'asc' ? cmp : -cmp;
  });

  const fmt = (n) => n != null ? Number(n).toLocaleString() : '—';
  const periodLabel = quarter
    ? `${year} ${QUARTERS.find(q => q.value === quarter)?.label}`
    : `${year} — Full Year`;

  const Th = ({ field, label, align = 'left' }) => (
    <th
      className={`px-4 py-3 font-medium text-gray-500 text-xs uppercase tracking-wide cursor-pointer select-none hover:text-gray-800 text-${align}`}
      onClick={() => handleSort(field)}
    >
      {label}<SortIcon field={field} sortField={sortField} sortDir={sortDir} />
    </th>
  );

  return (
    <div className="p-6 space-y-5">
      {/* ── Header ───────────────────────────────────────────────────────── */}
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Pipeline</h1>
          <p className="text-gray-500 text-sm">{sorted.length}{filterClient ? ` of ${opps.length}` : ''} opportunities — {loading ? '…' : periodLabel}</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {/* Time frame */}
          <select value={year} onChange={e => setYear(e.target.value)}
            className="text-sm border border-gray-300 rounded-lg px-3 py-1.5 bg-white text-gray-700 focus:outline-none focus:ring-2 focus:ring-brand-500">
            {YEARS.map(y => <option key={y} value={y}>{y}</option>)}
          </select>
          <select value={quarter} onChange={e => setQuarter(e.target.value)}
            className="text-sm border border-gray-300 rounded-lg px-3 py-1.5 bg-white text-gray-700 focus:outline-none focus:ring-2 focus:ring-brand-500">
            {QUARTERS.map(q => <option key={q.value} value={q.value}>{q.label}</option>)}
          </select>
          {/* Stage filter */}
          <select value={filterStage} onChange={e => setFilterStage(e.target.value)}
            className="text-sm border border-gray-300 rounded-lg px-3 py-1.5 bg-white text-gray-700 focus:outline-none focus:ring-2 focus:ring-brand-500">
            <option value="">All Stages</option>
            {STAGES.map(s => <option key={s} value={s}>{STAGE_LABELS[s]}</option>)}
          </select>
          {/* Client filter */}
          <select value={filterClient} onChange={e => setFilterClient(e.target.value)}
            className="text-sm border border-gray-300 rounded-lg px-3 py-1.5 bg-white text-gray-700 focus:outline-none focus:ring-2 focus:ring-brand-500">
            <option value="">All Clients</option>
            {clientOptions.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
      </div>

      {/* ── Stage summary cards ───────────────────────────────────────────── */}
      {pipeline && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {STAGES.map(stage => {
            const s = pipeline.stages.find(x => x.stage === stage) || { count: 0, total_annual_cases: 0 };
            return (
              <div key={stage} className={`rounded-xl border-l-4 p-4 shadow-sm ${STAGE_COLORS[stage]}`}>
                <div className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">{STAGE_LABELS[stage]}</div>
                <div className="text-2xl font-bold text-gray-900">{s.count}</div>
                <div className="text-xs text-gray-600 mt-0.5">{fmt(s.total_annual_cases)} cases / yr</div>
              </div>
            );
          })}
        </div>
      )}

      {/* ── Table ────────────────────────────────────────────────────────── */}
      {loading ? (
        <div className="p-8 text-center text-gray-500">Loading…</div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
          {sorted.length === 0 ? (
            <EmptyState icon="📈" title="No opportunities found" />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-200">
                    <Th field="created_at"   label="Date Created" />
                    <Th field="title"        label="Opportunity" />
                    <Th field="account_name" label="Account" />
                    <th className="px-4 py-3 font-medium text-gray-500 text-xs uppercase tracking-wide text-left">Distributor</th>
                    <Th field="stage"        label="Stage" />
                    <Th field="annual_cases" label="Annual Cases" align="right" />
                    <th className="px-4 py-3 font-medium text-gray-500 text-xs uppercase tracking-wide">Clients</th>
                    <th className="px-4 py-3 w-16" />
                  </tr>
                </thead>
                <tbody>
                  {sorted.map((o, idx) => {
                    const rowBg = idx % 2 === 0 ? 'border-b border-gray-50' : 'bg-gray-50/40 border-b border-gray-50';
                    const clients = o.client_names ? o.client_names.split('||').slice(0, 3) : [];
                    const createdDate = o.created_at ? new Date(o.created_at).toLocaleDateString('en-US', { month: 'numeric', day: 'numeric', year: 'numeric' }) : '—';
                    return (
                      <tr key={o.id} className={`hover:bg-blue-50/40 transition-colors ${rowBg}`}>
                        {/* Date Created */}
                        <td className="px-4 py-3 text-gray-500 text-sm whitespace-nowrap">{createdDate}</td>

                        {/* Title */}
                        <td className="px-4 py-3">
                          <Link to={`/opportunities/${o.id}`} className="font-medium text-brand-600 hover:underline">{o.title}</Link>
                          {o.contact_name && <div className="text-xs text-gray-400">{o.contact_name}</div>}
                        </td>

                        {/* Account */}
                        <td className="px-4 py-3">
                          <Link to={`/accounts/${o.account_id}`} className="text-gray-700 hover:text-brand-600">{o.account_name}</Link>
                        </td>

                        {/* Distributor */}
                        <td className="px-4 py-3 text-gray-500 text-sm">
                          {o.distributor_name || <span className="text-gray-300">—</span>}
                        </td>

                        {/* Stage — inline editable */}
                        <td className="px-4 py-3">
                          {editingId === o.id && editField === 'stage' ? (
                            <select
                              value={editValue}
                              autoFocus
                              onChange={e => setEditValue(e.target.value)}
                              onBlur={() => commitEdit(o.id)}
                              onKeyDown={e => { if (e.key === 'Escape') cancelEdit(); }}
                              className="text-sm border border-brand-400 rounded-lg px-2 py-1 focus:outline-none focus:ring-2 focus:ring-brand-400"
                            >
                              {STAGES.map(s => <option key={s} value={s}>{STAGE_LABELS[s]}</option>)}
                            </select>
                          ) : (
                            <div
                              className="flex items-center gap-1 cursor-pointer group w-fit"
                              onClick={() => startEdit(o, 'stage')}
                              title="Click to edit stage"
                            >
                              <StageBadge stage={o.stage} />
                              <span className="opacity-0 group-hover:opacity-60 text-gray-400 text-xs">✎</span>
                            </div>
                          )}
                        </td>

                        {/* Annual Cases — inline editable */}
                        <td className="px-4 py-3 text-right">
                          {editingId === o.id && editField === 'annual_cases' ? (
                            <input
                              type="number"
                              min="0"
                              step="1"
                              value={editValue}
                              autoFocus
                              onChange={e => setEditValue(e.target.value)}
                              onBlur={() => commitEdit(o.id)}
                              onKeyDown={e => {
                                if (e.key === 'Enter') commitEdit(o.id);
                                if (e.key === 'Escape') cancelEdit();
                              }}
                              className="w-28 text-right text-sm border border-brand-400 rounded-lg px-2 py-1 focus:outline-none focus:ring-2 focus:ring-brand-400"
                            />
                          ) : (
                            <div
                              className="flex items-center justify-end gap-1 cursor-pointer group"
                              onClick={() => startEdit(o, 'annual_cases')}
                              title="Click to edit annual cases"
                            >
                              <span className="font-medium text-gray-900">{fmt(o.annual_cases)}</span>
                              <span className="opacity-0 group-hover:opacity-60 text-gray-400 text-xs">✎</span>
                            </div>
                          )}
                        </td>

                        {/* Clients */}
                        <td className="px-4 py-3">
                          {clients.length > 0 ? (
                            <div className="flex flex-col gap-0.5">
                              {clients.map((name, i) => (
                                <span key={i} className="text-xs text-gray-600 leading-tight">{name}</span>
                              ))}
                            </div>
                          ) : (
                            <span className="text-gray-300">—</span>
                          )}
                        </td>

                        {/* Actions */}
                        <td className="px-4 py-3">
                          <div className="flex gap-2 justify-end">
                            <button className="text-gray-400 hover:text-brand-600 text-xs" onClick={() => openEdit(o)}>Edit</button>
                            <button className="text-gray-400 hover:text-red-600 text-xs" onClick={() => handleDelete(o.id)}>Del</button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ── Modals ───────────────────────────────────────────────────────── */}
      {showForm && (
        <Modal title="New Opportunity" onClose={() => setShowForm(false)} size="lg">
          <OppForm initial={defaultNew} accounts={accounts} contacts={contacts} onSubmit={handleCreate} onCancel={() => setShowForm(false)} />
        </Modal>
      )}
      {editing && (
        <Modal title="Edit Opportunity" onClose={closeEdit} size="xl">
          <OppEditModal
            opp={editing}
            full={editingFull}
            accounts={accounts}
            contacts={contacts}
            onSubmit={handleUpdate}
            onCancel={closeEdit}
            onProductUpdated={async () => {
              const full = await api.getOpportunity(editing.id);
              setEditingFull(full);
              load();
            }}
          />
        </Modal>
      )}
    </div>
  );
}
