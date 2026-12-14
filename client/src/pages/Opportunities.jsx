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
const LOSS_REASONS = ['price', 'quality', 'distribution', 'no_activity'];
const LOSS_REASON_LABELS = { price: 'Price', quality: 'Quality', distribution: 'Distribution', no_activity: 'No Activity' };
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
    account_id: '', contact_id: '', stage: 'planning',
    deal_tag: '', expected_close_date: '', notes: '',
    ...initial,
  });
  const set = k => e => setForm(f => ({ ...f, [k]: e.target.value }));
  const accountContacts = contacts.filter(c => String(c.account_id) === String(form.account_id));

  const handleSubmit = (e) => {
    e.preventDefault();
    const acct = accounts.find(a => String(a.id) === String(form.account_id));
    const title = acct
      ? (form.deal_tag.trim() ? `${acct.name} — ${form.deal_tag.trim()}` : acct.name)
      : (form.deal_tag.trim() || 'New Opportunity');
    onSubmit({
      ...form,
      title,
      account_id:   form.account_id || null,
      contact_id:   form.contact_id || null,
      annual_cases: null,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2">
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
          <label className="label">Deal Tag <span className="text-gray-400 font-normal">(optional)</span></label>
          <input className="input" value={form.deal_tag} onChange={set('deal_tag')}
            placeholder="e.g. Annual renewal, Q1 target…" />
        </div>
        <div>
          <label className="label">Expected Close Date</label>
          <input className="input" type="date" value={form.expected_close_date || ''} onChange={set('expected_close_date')} />
        </div>
        <div className="col-span-2">
          <label className="label">Notes</label>
          <textarea className="input" rows={2} value={form.notes || ''} onChange={set('notes')} />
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

// ── Manufacturer client group inside the edit modal ─────────────────────────
function MfrClientGroup({ mfrName, products, oppId, onProductUpdated, onDeleteProduct, defaultOpen = true }) {
  const [open, setOpen] = useState(defaultOpen);
  const subtotal = products.reduce((s, p) => s + (Number(p.quantity) || 0), 0);

  return (
    <div className="border border-gray-200 rounded-xl overflow-hidden">
      {/* Group header */}
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center justify-between px-4 py-2.5 bg-gray-50 hover:bg-gray-100 transition-colors text-left"
      >
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-gray-500 transition-transform duration-150"
            style={{ display: 'inline-block', transform: open ? 'rotate(90deg)' : 'rotate(0deg)' }}>▶</span>
          <span className="text-sm font-semibold text-gray-800">{mfrName}</span>
          <span className="text-xs text-gray-400 bg-white border border-gray-200 px-1.5 py-0.5 rounded-full">
            {products.length} SKU{products.length !== 1 ? 's' : ''}
          </span>
        </div>
        <span className="text-sm font-semibold text-gray-600 tabular-nums">
          {subtotal.toLocaleString()} cs
        </span>
      </button>
      {/* Product rows */}
      {open && (
        <div className="divide-y divide-gray-100">
          {products.map(p => (
            <div key={p.id} className="relative group px-3 py-1.5">
              <ProductStageRow oppId={oppId} product={p} onUpdated={onProductUpdated} />
              <button
                type="button"
                className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 w-5 h-5 flex items-center justify-center text-gray-300 hover:text-red-500 text-sm transition-opacity rounded hover:bg-red-50"
                onClick={() => onDeleteProduct(p.id)}
                title="Remove SKU"
              >×</button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── AI email modal for opportunities ─────────────────────────────────────────
function OppEmailModal({ opp, full, contact, onClose }) {
  const [loading, setLoading] = useState(true);
  const [subject, setSubject] = useState('');
  const [body, setBody]       = useState('');
  const [error, setError]     = useState(null);
  const [copied, setCopied]   = useState(false);

  const { useUser: _useUser } = (() => { try { return require('../context/UserContext'); } catch { return {}; } })();

  useEffect(() => {
    const products = full?.products || [];
    api.draftOpportunityEmail({
      rep_name:      null, // filled server-side from session if needed
      account_name:  opp.account_name,
      contact_name:  contact ? `${contact.first_name} ${contact.last_name}` : null,
      contact_email: contact?.email || null,
      products: products.map(p => ({
        product_name:      p.product_name,
        manufacturer_name: p.manufacturer_name,
        quantity:          p.quantity,
        stage:             p.stage,
      })),
    }).then(r => { setSubject(r.subject || ''); setBody(r.body || ''); })
      .catch(e => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  const handleCopy = () => {
    navigator.clipboard.writeText(`Subject: ${subject}\n\n${body}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const mailtoHref = contact?.email && !loading && !error
    ? `mailto:${contact.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
    : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl flex flex-col gap-4 p-6 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">Draft Follow-up Email</h2>
            <p className="text-sm text-gray-500 mt-0.5">{opp.account_name}</p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-2xl leading-none">×</button>
        </div>
        <div className="space-y-1">
          <div className="flex gap-2 text-sm">
            <span className="font-medium text-gray-500 w-16 shrink-0">To:</span>
            <span className="text-gray-800">
              {contact
                ? `${contact.first_name} ${contact.last_name}${contact.email ? ` <${contact.email}>` : ''}`
                : 'No contact selected'}
            </span>
          </div>
          <div className="flex gap-2 text-sm items-center">
            <span className="font-medium text-gray-500 w-16 shrink-0">Subject:</span>
            {loading ? (
              <span className="text-gray-400 italic text-sm">Generating…</span>
            ) : (
              <input type="text" value={subject} onChange={e => setSubject(e.target.value)}
                className="flex-1 border border-gray-200 rounded-lg px-2 py-1 text-sm text-gray-800 bg-gray-50 focus:outline-none focus:ring-2 focus:ring-brand-500" />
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
          <textarea className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm text-gray-700 bg-gray-50 resize-none focus:outline-none focus:ring-2 focus:ring-brand-500"
            rows={14} value={body} onChange={e => setBody(e.target.value)} />
        )}
        <div className="flex gap-3 pt-2 border-t border-gray-100">
          {mailtoHref && (
            <a href={mailtoHref} onClick={onClose}
              className="flex-1 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-semibold text-sm transition-colors text-center">
              Open in Mail App
            </a>
          )}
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

// ── Rich edit modal: compact header + SKUs grouped by manufacturer ───────────
function OppEditModal({ opp, full, accounts, contacts, onSubmit, onCancel, onProductUpdated }) {
  const [form, setForm] = useState({
    account_id:          opp.account_id           || '',
    contact_id:          opp.contact_id           || '',
    notes:               opp.notes                || '',
    expected_close_date: opp.expected_close_date  || '',
    initiative_id:       opp.initiative_id        || '',
  });
  const set = k => e => setForm(f => ({ ...f, [k]: e.target.value }));
  const accountContacts = contacts.filter(c => String(c.account_id) === String(form.account_id));
  const selectedContact = accountContacts.find(c => String(c.id) === String(form.contact_id)) || null;
  const [showEmailModal, setShowEmailModal] = useState(false);

  // Product picker state
  const [allProducts, setAllProducts] = useState([]);
  const [allMfrs, setAllMfrs] = useState([]);
  const [pickMfr, setPickMfr] = useState('');
  const [pickProduct, setPickProduct] = useState('');
  const [pickQty, setPickQty] = useState('');
  const [showAddSku, setShowAddSku] = useState(false);
  const [addingProduct, setAddingProduct] = useState(false);
  const [allInitiatives, setAllInitiatives] = useState([]);

  useEffect(() => {
    api.getManufacturers().then(setAllMfrs);
    api.getProducts({ active: 'true' }).then(setAllProducts);
    api.getDistributorInitiatives().then(setAllInitiatives).catch(() => {});
  }, []);

  const products = full?.products || [];
  const totalCases = products.reduce((s, p) => s + (Number(p.quantity) || 0), 0);

  // Group products by manufacturer
  const productsByMfr = (() => {
    const map = new Map();
    products.forEach(p => {
      const key = p.manufacturer_name || 'Other';
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(p);
    });
    return Array.from(map.entries());
  })();

  const filteredProducts = pickMfr
    ? allProducts.filter(p => String(p.manufacturer_id) === pickMfr)
    : allProducts;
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
      setShowAddSku(false);
      onProductUpdated();
    } finally { setAddingProduct(false); }
  }

  async function handleDeleteProduct(productRowId) {
    await api.deleteOpportunityProduct(opp.id, productRowId);
    onProductUpdated();
  }

  const handleSubmit = (e) => {
    e.preventDefault();
    const acct = accounts.find(a => String(a.id) === String(form.account_id));
    const title = acct ? acct.name : opp.title || 'Opportunity';
    onSubmit({
      ...form,
      title,
      account_id:   form.account_id || null,
      contact_id:   form.contact_id || null,
      annual_cases: totalCases || null,
      initiative_id: form.initiative_id || null,
    });
  };

  return (
    <>
    {showEmailModal && (
      <OppEmailModal
        opp={opp}
        full={full}
        contact={selectedContact}
        onClose={() => setShowEmailModal(false)}
      />
    )}
    <form onSubmit={handleSubmit} className="flex flex-col gap-0 -mx-6 -my-4">

      {/* ── Top: deal fields ─────────────────────────────────────────────── */}
      <div className="px-6 py-4 border-b border-gray-100 space-y-3">
        {/* Row 1: Account + Contact — with auto stage badge */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label">Account *</label>
            <select className="input" value={form.account_id} onChange={set('account_id')} required>
              <option value="">— Select —</option>
              {accounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </div>
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="label mb-0">Contact</label>
              {/* Auto-derived stage badge */}
              {(full?.stage || opp.stage) && (
                <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
                  (full?.stage || opp.stage) === 'won'        ? 'bg-green-100 text-green-700' :
                  (full?.stage || opp.stage) === 'in_process' ? 'bg-yellow-100 text-yellow-700' :
                  (full?.stage || opp.stage) === 'lost'       ? 'bg-red-100 text-red-500' :
                  'bg-gray-100 text-gray-600'
                }`}>
                  {STAGE_LABELS[full?.stage || opp.stage]} · auto
                </span>
              )}
            </div>
            <select className="input" value={form.contact_id} onChange={set('contact_id')}>
              <option value="">— None —</option>
              {accountContacts.map(c => (
                <option key={c.id} value={c.id}>{c.first_name} {c.last_name}</option>
              ))}
            </select>
            {/* Contact info strip */}
            {selectedContact && (
              <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-gray-500">
                {selectedContact.title && (
                  <span className="font-medium text-gray-600">{selectedContact.title}</span>
                )}
                {selectedContact.email && (
                  <a href={`mailto:${selectedContact.email}`}
                    className="text-brand-600 hover:underline" onClick={e => e.stopPropagation()}>
                    {selectedContact.email}
                  </a>
                )}
                {(selectedContact.mobile || selectedContact.phone) && (
                  <a href={`tel:${selectedContact.mobile || selectedContact.phone}`}
                    className="hover:text-gray-700">
                    {selectedContact.mobile || selectedContact.phone}
                  </a>
                )}
              </div>
            )}
          </div>
        </div>
        {/* Row 2: Close date + Notes */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label">Close Date</label>
            <input className="input" type="date" value={form.expected_close_date} onChange={set('expected_close_date')} />
          </div>
          <div>
            <label className="label">Notes</label>
            <input className="input" value={form.notes} onChange={set('notes')}
              placeholder="Brief note…" />
          </div>
        </div>
        {/* Row 3: Initiative link */}
        <div>
          <label className="label">Linked Initiative</label>
          <select className="input" value={form.initiative_id} onChange={set('initiative_id')}>
            <option value="">— None —</option>
            {allInitiatives.map(i => (
              <option key={i.id} value={i.id}>
                {i.distributor_name} · {i.manufacturer_name} · Q{i.quarter} {i.year}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* ── Bottom: SKUs grouped by manufacturer client ───────────────────── */}
      <div className="px-6 py-4 flex flex-col gap-3 min-h-0">
        {/* Section header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
              SKUs by Client
            </span>
            {totalCases > 0 && (
              <span className="text-xs bg-brand-50 text-brand-700 border border-brand-200 px-2 py-0.5 rounded-full font-semibold">
                {totalCases.toLocaleString()} cs total
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => setShowAddSku(s => !s)}
            className="text-xs bg-gray-800 text-white px-3 py-1.5 rounded-lg hover:bg-gray-700 font-medium transition-colors"
          >
            {showAddSku ? '✕ Cancel' : '+ Add SKU'}
          </button>
        </div>

        {/* Add SKU panel */}
        {showAddSku && (
          <div className="border border-dashed border-brand-300 rounded-xl p-3 bg-brand-50/40 flex items-end gap-2 flex-wrap">
            <div className="flex-1 min-w-36">
              <label className="label">Manufacturer</label>
              <select className="input text-sm py-1.5"
                value={pickMfr} onChange={e => { setPickMfr(e.target.value); setPickProduct(''); }}>
                <option value="">All Manufacturers</option>
                {allMfrs.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </div>
            <div className="flex-[2] min-w-48">
              <label className="label">Product / SKU</label>
              <select className="input text-sm py-1.5"
                value={pickProduct} onChange={e => setPickProduct(e.target.value)}>
                <option value="">— Select Product —</option>
                {availableProducts.map(p => (
                  <option key={p.id} value={p.id}>
                    {p.sku ? `${p.sku} · ` : ''}{p.name}{p.pack_size ? ` (${p.pack_size})` : ''}
                  </option>
                ))}
              </select>
            </div>
            <div className="w-24">
              <label className="label">Cases</label>
              <input className="input text-sm py-1.5" type="number" min="0" step="1"
                placeholder="0" value={pickQty} onChange={e => setPickQty(e.target.value)} />
            </div>
            <button type="button" className="btn-primary text-sm px-4 py-1.5 mb-0.5"
              onClick={handleAddProduct} disabled={addingProduct || !pickProduct}>
              {addingProduct ? 'Adding…' : 'Add'}
            </button>
          </div>
        )}

        {/* Manufacturer groups */}
        {!full ? (
          <div className="text-sm text-gray-400 py-6 text-center">Loading SKUs…</div>
        ) : productsByMfr.length === 0 ? (
          <div className="text-sm text-gray-400 py-6 text-center border-2 border-dashed border-gray-100 rounded-xl">
            No SKUs yet — click "+ Add SKU" above to attach products.
          </div>
        ) : (
          <div className="space-y-2 overflow-y-auto" style={{ maxHeight: '340px' }}>
            {productsByMfr.map(([mfrName, prods]) => (
              <MfrClientGroup
                key={mfrName}
                mfrName={mfrName}
                products={prods}
                oppId={opp.id}
                onProductUpdated={onProductUpdated}
                onDeleteProduct={handleDeleteProduct}
              />
            ))}
          </div>
        )}
      </div>

      {/* ── Footer ───────────────────────────────────────────────────────── */}
      <div className="px-6 py-3 border-t border-gray-100 flex items-center justify-between bg-gray-50/60">
        <button
          type="button"
          onClick={() => setShowEmailModal(true)}
          className="text-xs text-brand-600 hover:text-brand-800 border border-brand-200 hover:bg-brand-50 px-3 py-1.5 rounded-lg font-medium transition-colors flex items-center gap-1.5"
        >
          ✉ Draft Follow-up Email
        </button>
        <div className="flex gap-3">
          <button type="button" className="btn-secondary" onClick={onCancel}>Cancel</button>
          <button type="submit" className="btn-primary">Save Changes</button>
        </div>
      </div>
    </form>
    </>
  );
}

function SortIcon({ field, sortField, sortDir }) {
  if (sortField !== field) return <span className="ml-1 text-gray-300 text-xs">↕</span>;
  return <span className="ml-1 text-brand-600 text-xs">{sortDir === 'asc' ? '↑' : '↓'}</span>;
}

function deriveInitiativeStage(products) {
  if (!products || products.length === 0) return 'planning';
  if (products.some(p => p.stage === 'won')) return 'won';
  if (products.some(p => p.stage === 'in_process')) return 'in_process';
  if (products.every(p => p.stage === 'lost')) return 'lost';
  return 'planning';
}

export default function Opportunities() {
  const [searchParams] = useSearchParams();
  const [opps, setOpps]       = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [pipeline, setPipeline] = useState(null);
  const [loading, setLoading]  = useState(true);
  const [initiatives, setInitiatives] = useState([]);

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
    const iniParams = { year };
    if (quarter) iniParams.quarter = quarter;
    const [o, a, c, p, ini] = await Promise.all([
      api.getOpportunities(params),
      api.getAccounts(),
      api.getContacts(),
      api.getPipeline(params),
      api.getDistributorInitiatives(iniParams),
    ]);
    setOpps(o);
    setAccounts(a);
    setContacts(c);
    setPipeline(p);
    setInitiatives(ini);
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

  // Normalize initiatives into pipeline-compatible shape
  const normalizedInitiatives = initiatives.map(ini => ({
    _type: 'initiative',
    id: `ini_${ini.id}`,
    _raw: ini,
    account_id: null,
    account_name: ini.distributor_name,
    contact_name: ini.contact_name || null,
    distributor_name: ini.distributor_name,
    stage: deriveInitiativeStage(ini.products),
    annual_cases: (ini.products || []).reduce((s, p) => s + (Number(p.target_volume) || 0), 0) || null,
    initiative_id: ini.id,
    created_at: ini.created_at,
    client_names: (ini.products || []).slice(0, 3).map(p => p.product_name).join('||'),
  }));

  // Unique client names across all opps and initiative products (for filter dropdown)
  const clientOptions = [...new Set([
    ...opps.flatMap(o => o.client_names ? o.client_names.split('||') : []),
    ...initiatives.flatMap(i => (i.products || []).map(p => p.product_name)),
  ])].sort();

  const filteredInitiatives = filterStage
    ? normalizedInitiatives.filter(i => i.stage === filterStage)
    : normalizedInitiatives;

  const filtered = (() => {
    const items = [...opps, ...filteredInitiatives];
    return filterClient
      ? items.filter(o => o.client_names && o.client_names.split('||').includes(filterClient))
      : items;
  })();

  const sorted = [...filtered].sort((a, b) => {
    let av = a[sortField], bv = b[sortField];
    if (av == null) av = '';
    if (bv == null) bv = '';
    if (sortField === 'annual_cases') { av = Number(av) || 0; bv = Number(bv) || 0; }
    if (sortField === 'stage') { av = STAGES.indexOf(av); bv = STAGES.indexOf(bv); }
    const cmp = av < bv ? -1 : av > bv ? 1 : 0;
    return sortDir === 'asc' ? cmp : -cmp;
  });

  const oppRowCount = sorted.filter(o => !o._type).length;
  const iniRowCount = sorted.filter(o => o._type === 'initiative').length;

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
          <h1 className="text-2xl font-semibold tracking-tight text-gray-900">Pipeline</h1>
          <p className="text-gray-500 text-sm">
            {oppRowCount} opportunities{iniRowCount > 0 ? ` + ${iniRowCount} initiative${iniRowCount !== 1 ? 's' : ''}` : ''} — {loading ? '…' : periodLabel}
          </p>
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
        <div>
        <p className="text-xs text-gray-500 mb-2">
          Deals and annual cases by stage, for deals closing in {periodLabel}. A deal's annual cases is the total of its SKU lines.
          The Won total is the same Annual Cases Won figure the dashboards show for this period. It is not shipped cases.
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {STAGES.map(stage => {
            const s = pipeline.stages.find(x => x.stage === stage) || { count: 0, total_annual_cases: 0 };
            return (
              <div key={stage} className={`rounded-xl border-l-4 p-4 shadow-sm ${STAGE_COLORS[stage]}`}>
                <div className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">{STAGE_LABELS[stage]}</div>
                <div className="text-2xl font-bold text-gray-900">{s.count}</div>
                <div className="text-xs text-gray-600 mt-0.5">{fmt(s.total_annual_cases)} {stage === 'won' ? 'annual cases won' : 'annual cases'}</div>
              </div>
            );
          })}
        </div>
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
                    <Th field="account_name" label="Account" />
                    <th className="px-4 py-3 font-medium text-gray-500 text-xs uppercase tracking-wide text-left">Distributor</th>
                    <Th field="stage"        label="Stage" />
                    <Th field="annual_cases" label="Annual Cases" align="right" />
                    <th className="px-4 py-3 font-medium text-gray-500 text-xs uppercase tracking-wide">Clients / Products</th>
                    <th className="px-4 py-3 w-16" />
                  </tr>
                </thead>
                <tbody>
                  {sorted.map((o, idx) => {
                    const isInitiative = o._type === 'initiative';
                    const rowBg = isInitiative
                      ? 'bg-violet-50 border-b border-violet-100'
                      : (idx % 2 === 0 ? 'border-b border-gray-50' : 'bg-gray-50/40 border-b border-gray-50');
                    const clients = o.client_names ? o.client_names.split('||').slice(0, 3) : [];
                    const createdDate = o.created_at ? new Date(o.created_at).toLocaleDateString('en-US', { month: 'numeric', day: 'numeric', year: 'numeric' }) : '—';
                    return (
                      <tr key={o.id} className={`${isInitiative ? 'hover:bg-violet-100/70' : 'hover:bg-blue-50/40'} transition-colors ${rowBg}`}>
                        {/* Date Created */}
                        <td className="px-4 py-3 text-gray-500 text-sm whitespace-nowrap">{createdDate}</td>

                        {/* Account / Distributor */}
                        <td className="px-4 py-3">
                          {isInitiative ? (
                            <>
                              <span className="text-gray-800 font-medium">{o.account_name}</span>
                              {o.contact_name && <div className="text-xs text-gray-400">{o.contact_name}</div>}
                              <div className="mt-1">
                                <span className="inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full bg-violet-600 text-white">
                                  ★ Initiative
                                </span>
                              </div>
                            </>
                          ) : (
                            <>
                              <Link to={`/accounts/${o.account_id}`} className="text-gray-700 hover:text-brand-600">{o.account_name}</Link>
                              {o.contact_name && <div className="text-xs text-gray-400">{o.contact_name}</div>}
                              {(o.initiative_id || o.has_initiative > 0) && (
                                <div className="mt-0.5">
                                  <span className="inline-flex items-center gap-1 text-xs font-medium px-1.5 py-0.5 rounded-full bg-violet-100 text-violet-700 border border-violet-200">
                                    <span>★</span> Initiative
                                  </span>
                                </div>
                              )}
                            </>
                          )}
                        </td>

                        {/* Distributor */}
                        <td className="px-4 py-3 text-gray-500 text-sm">
                          {o.distributor_name || <span className="text-gray-300">—</span>}
                        </td>

                        {/* Stage — inline editable for opportunities only */}
                        <td className="px-4 py-3">
                          {!isInitiative && editingId === o.id && editField === 'stage' ? (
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
                              className={`flex items-center gap-1 w-fit ${!isInitiative ? 'cursor-pointer group' : ''}`}
                              onClick={!isInitiative ? () => startEdit(o, 'stage') : undefined}
                              title={!isInitiative ? 'Click to edit stage' : undefined}
                            >
                              <StageBadge stage={o.stage} />
                              {!isInitiative && <span className="opacity-0 group-hover:opacity-60 text-gray-400 text-xs">✎</span>}
                            </div>
                          )}
                        </td>

                        {/* Annual Cases — inline editable for opportunities only */}
                        <td className="px-4 py-3 text-right">
                          {!isInitiative && !(o.sku_count > 0) && editingId === o.id && editField === 'annual_cases' ? (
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
                              className={`flex items-center justify-end gap-1 ${!isInitiative && !(o.sku_count > 0) ? 'cursor-pointer group' : ''}`}
                              onClick={!isInitiative && !(o.sku_count > 0) ? () => startEdit(o, 'annual_cases') : undefined}
                              title={isInitiative ? undefined
                                : o.sku_count > 0 ? 'Total of this deal\'s SKU lines. Open the deal to change SKU quantities.'
                                : 'Click to edit annual cases'}
                            >
                              <span className="font-medium text-gray-900">{fmt(o.annual_cases)}</span>
                              {!isInitiative && !(o.sku_count > 0) && <span className="opacity-0 group-hover:opacity-60 text-gray-400 text-xs">✎</span>}
                            </div>
                          )}
                        </td>

                        {/* Clients / Products */}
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
                            {isInitiative ? (
                              <Link to="/distributor-initiatives" className="text-xs text-violet-600 hover:text-violet-800 font-medium">View</Link>
                            ) : (
                              <>
                                <button className="text-gray-400 hover:text-brand-600 text-xs" onClick={() => openEdit(o)}>Edit</button>
                                <button className="text-gray-400 hover:text-red-600 text-xs" onClick={() => handleDelete(o.id)}>Del</button>
                              </>
                            )}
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
