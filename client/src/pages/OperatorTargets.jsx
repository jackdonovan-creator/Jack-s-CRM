import { useState, useEffect, useRef, useCallback } from 'react';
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

// ── Inline text cell (saves on blur) ────────────────────────────────────────
function InlineText({ value, onSave, placeholder = '', className = '' }) {
  const [local, setLocal] = useState(value ?? '');
  const saving = useRef(false);

  useEffect(() => setLocal(value ?? ''), [value]);

  const handleBlur = async () => {
    const trimmed = local.trim();
    if (trimmed === (value ?? '')) return;
    saving.current = true;
    try { await onSave(trimmed); } finally { saving.current = false; }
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

// ── Inline number cell (saves on blur) ──────────────────────────────────────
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

const LOSS_REASONS = [
  { value: 'price',        label: 'Price' },
  { value: 'quality',      label: 'Quality' },
  { value: 'distribution', label: 'Distribution' },
  { value: 'no_activity',  label: 'No Activity' },
];

// ── Stage select (saves on change, colored badge) ────────────────────────────
function StageSelect({ value, lossReason, onSave }) {
  const [local, setLocal] = useState(value || 'planning');
  const [showLossReason, setShowLossReason] = useState(false);

  useEffect(() => setLocal(value || 'planning'), [value]);

  const handleChange = async (e) => {
    const next = e.target.value;
    setLocal(next);
    if (next === 'lost') {
      setShowLossReason(true);
    } else {
      setShowLossReason(false);
      await onSave(next);
    }
  };

  const handleLossReason = async (e) => {
    const reason = e.target.value;
    if (reason) {
      setShowLossReason(false);
      await onSave('lost', reason);
    }
  };

  return (
    <div className="relative">
      <select
        value={local}
        onChange={handleChange}
        className={`text-xs font-medium px-2 py-0.5 rounded-full border-0 focus:outline-none focus:ring-2 focus:ring-brand-400 cursor-pointer ${STAGE_COLORS[local] || STAGE_COLORS.planning}`}
      >
        {STAGES.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
      </select>
      {local === 'lost' && lossReason && !showLossReason && (
        <div className="text-[10px] text-red-400 mt-0.5 pl-1 capitalize">{lossReason.replace('_', ' ')}</div>
      )}
      {showLossReason && (
        <select
          autoFocus
          value=""
          onChange={handleLossReason}
          onBlur={() => { setShowLossReason(false); setLocal(value || 'planning'); }}
          className="absolute top-full left-0 mt-1 z-10 text-xs border border-red-200 rounded-lg px-2 py-1 bg-white shadow-lg focus:outline-none focus:ring-2 focus:ring-red-300 min-w-[120px]"
        >
          <option value="">Why lost?</option>
          {LOSS_REASONS.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
        </select>
      )}
    </div>
  );
}

// ── Product (SKU) autocomplete write-in ──────────────────────────────────────
let _skuListCounter = 0;
function ProductAutocomplete({ value: currentProductId, products, onSave }) {
  const listId = `sku-list-${++_skuListCounter}`;
  const getLabel = p => p.sku ? `${p.sku} · ${p.name}` : p.name;
  const currentProduct = products.find(p => String(p.id) === String(currentProductId));

  const [text, setText] = useState(currentProduct ? getLabel(currentProduct) : '');
  const [error, setError] = useState(false);
  const listIdRef = useRef(`sku-list-${Math.random().toString(36).slice(2)}`);

  useEffect(() => {
    const p = products.find(p => String(p.id) === String(currentProductId));
    setText(p ? getLabel(p) : '');
  }, [currentProductId, products]);

  const handleBlur = async () => {
    const trimmed = text.trim();
    if (!trimmed) {
      const p = products.find(p => String(p.id) === String(currentProductId));
      setText(p ? getLabel(p) : '');
      return;
    }
    const match = products.find(p =>
      getLabel(p).toLowerCase() === trimmed.toLowerCase() ||
      p.name.toLowerCase() === trimmed.toLowerCase() ||
      (p.sku && p.sku.toLowerCase() === trimmed.toLowerCase())
    );
    if (match) {
      setError(false);
      if (String(match.id) !== String(currentProductId)) await onSave(match.id);
    } else {
      setError(true);
      setTimeout(() => {
        setError(false);
        const p = products.find(p => String(p.id) === String(currentProductId));
        setText(p ? getLabel(p) : '');
      }, 1400);
    }
  };

  return (
    <>
      <datalist id={listIdRef.current}>
        {products.map(p => <option key={p.id} value={getLabel(p)} />)}
      </datalist>
      <input
        list={listIdRef.current}
        value={text}
        onChange={e => { setText(e.target.value); setError(false); }}
        onBlur={handleBlur}
        placeholder="Type SKU or product name…"
        className={`text-xs rounded-lg px-2 py-1 w-full focus:outline-none focus:ring-2 transition-colors ${
          error
            ? 'border border-red-400 bg-red-50 focus:ring-red-300'
            : 'border border-gray-200 bg-white focus:ring-brand-400 hover:border-gray-300'
        }`}
      />
    </>
  );
}

// ── SKU row (one product line within a client) ───────────────────────────────
function SkuRow({ oppProd, oppId, mfrProducts, onUpdate, onDelete, isFirst, clientId, onEnsureOpp }) {
  const products = mfrProducts;

  const handleProductChange = async (productId) => {
    let resolvedOppId = oppId;
    if (!resolvedOppId) {
      const res = await onEnsureOpp(clientId);
      resolvedOppId = res.opportunity_id;
    }
    if (oppProd.id) {
      // Replace: delete old, add new — or update isn't supported, so delete + add
      await api.deleteOpportunityProduct(resolvedOppId, oppProd.id);
    }
    await api.addOpportunityProduct(resolvedOppId, { product_id: productId, quantity: oppProd.quantity || 1 });
    onUpdate();
  };

  const handleVolumeChange = async (quantity) => {
    if (!oppProd.id || !oppId) return;
    await api.updateOpportunityProduct(oppId, oppProd.id, { quantity: quantity ?? 0 });
    onUpdate();
  };

  const handleStageChange = async (stage, loss_reason) => {
    if (!oppProd.id || !oppId) return;
    await api.updateOpportunityProduct(oppId, oppProd.id, { stage, loss_reason });
    onUpdate();
  };

  const handleDelete = async () => {
    if (!oppProd.id || !oppId) return;
    await api.deleteOpportunityProduct(oppId, oppProd.id);
    onUpdate();
  };

  return (
    <div className={`grid items-center gap-2 ${isFirst ? '' : 'mt-1'}`}
      style={{ gridTemplateColumns: '2fr 3fr 1fr 1fr auto' }}>
      {/* Client name placeholder (only first row shows it, via parent) */}
      <div />
      {/* SKU select */}
      <ProductSelect
        value={oppProd.product_id ? String(oppProd.product_id) : ''}
        products={products}
        onSave={handleProductChange}
      />
      {/* Volume */}
      <InlineNumber
        value={oppProd.quantity}
        onSave={handleVolumeChange}
        placeholder="qty"
      />
      {/* Stage */}
      <StageSelect value={oppProd.stage} lossReason={oppProd.loss_reason} onSave={handleStageChange} />
      {/* Delete */}
      <button onClick={handleDelete}
        className="text-gray-300 hover:text-red-400 text-base leading-none transition-colors">×</button>
    </div>
  );
}

// ── Client block (one row per client with all its SKUs) ──────────────────────
function ClientBlock({ client, oppId, mfrId, mfrProducts, allProducts, onRefresh, onDelete, showRepColumn, reps }) {
  const [localName, setLocalName] = useState(client.client_name || '');
  const [addingProduct, setAddingProduct] = useState(false);
  const [newSkuId, setNewSkuId] = useState('');
  const [newSkuVolume, setNewSkuVolume] = useState('');
  const [newSkuStatus, setNewSkuStatus] = useState('planning');

  useEffect(() => setLocalName(client.client_name || ''), [client.client_name]);

  const saveName = async (name) => {
    if (!name.trim()) return;
    await api.patchInitiativeClient(client.id, { client_name: name.trim() });
  };

  const ensureOpp = async () => {
    const res = await api.ensureClientOpportunity(client.id);
    return res;
  };

  const handleAddProduct = async () => {
    if (!newSkuId) return;
    let resolvedOppId = oppId || client.opportunity_id;
    if (!resolvedOppId) {
      const res = await ensureOpp();
      resolvedOppId = res.opportunity_id;
    }
    await api.addOpportunityProduct(resolvedOppId, {
      product_id: parseInt(newSkuId),
      quantity: parseInt(newSkuVolume, 10) || 0,
      stage: newSkuStatus,
    });
    setNewSkuId('');
    setNewSkuVolume('');
    setNewSkuStatus('planning');
    setAddingProduct(false);
    onRefresh();
  };

  const products = mfrId ? allProducts.filter(p => p.manufacturer_id === parseInt(mfrId)) : allProducts;
  const resolvedOppId = oppId || client.opportunity_id;

  return (
    <div className="py-2 border-t border-gray-50 first:border-t-0">
      {/* Column layout: client name | SKU | Volume | Status | × */}
      <div className="grid items-start gap-2" style={{ gridTemplateColumns: '2fr 3fr 1fr 1fr auto' }}>

        {/* Client name cell (spans all SKU rows) */}
        <div className="pt-0.5 flex items-center gap-1">
          {resolvedOppId && (
            <Link to={`/opportunities/${resolvedOppId}`}
              title="View in Pipeline"
              className="text-green-500 hover:text-green-700 text-xs font-bold shrink-0">↗</Link>
          )}
          <input
            value={localName}
            onChange={e => setLocalName(e.target.value)}
            onBlur={() => saveName(localName)}
            placeholder="Client name…"
            className="flex-1 bg-transparent border-0 border-b border-transparent hover:border-gray-200 focus:border-brand-400 focus:outline-none px-1 py-0.5 text-sm font-semibold text-gray-800 transition-colors min-w-0"
          />
        </div>

        {/* SKU rows — first one aligns with client name row */}
        {client.opp_products.length > 0 ? (
          <div className="col-span-4 space-y-1">
            {client.opp_products.map((prod, i) => (
              <div key={prod.id} className="grid items-center gap-2"
                style={{ gridTemplateColumns: '3fr 1fr 1fr auto' }}>
                <ProductAutocomplete
                  value={prod.product_id ? String(prod.product_id) : ''}
                  products={products}
                  onSave={async (productId) => {
                    if (resolvedOppId && prod.id) {
                      await api.deleteOpportunityProduct(resolvedOppId, prod.id);
                    }
                    const oid = resolvedOppId || (await ensureOpp()).opportunity_id;
                    await api.addOpportunityProduct(oid, { product_id: productId, quantity: prod.quantity || 1 });
                    onRefresh();
                  }}
                />
                <InlineNumber
                  value={prod.quantity}
                  onSave={async (qty) => {
                    if (resolvedOppId && prod.id)
                      await api.updateOpportunityProduct(resolvedOppId, prod.id, { quantity: qty ?? 0 });
                    onRefresh();
                  }}
                  placeholder="wk vol"
                />
                <StageSelect
                  value={prod.stage}
                  lossReason={prod.loss_reason}
                  onSave={async (stage, loss_reason) => {
                    if (resolvedOppId && prod.id)
                      await api.updateOpportunityProduct(resolvedOppId, prod.id, { stage, loss_reason });
                    onRefresh();
                  }}
                />
                <button
                  onClick={async () => {
                    if (resolvedOppId && prod.id) {
                      await api.deleteOpportunityProduct(resolvedOppId, prod.id);
                      onRefresh();
                    }
                  }}
                  className="text-gray-300 hover:text-red-400 text-base leading-none transition-colors">×</button>
              </div>
            ))}
          </div>
        ) : (
          <div className="col-span-3 text-xs text-gray-300 pt-1 italic">no SKUs yet</div>
        )}

        {/* Delete client button (aligned right on first row) */}
        {client.opp_products.length === 0 && (
          <button onClick={onDelete}
            className="text-gray-200 hover:text-red-400 text-base leading-none transition-colors self-start pt-1">×</button>
        )}
      </div>

      {/* Add SKU row */}
      <div className="mt-2">
        {addingProduct ? (
          <div className="grid items-center gap-2" style={{ gridTemplateColumns: '3fr 1fr 1fr auto auto' }}>
            <select
              autoFocus
              value={newSkuId}
              onChange={e => setNewSkuId(e.target.value)}
              className="text-xs rounded-lg px-2 py-1 border border-brand-200 bg-white focus:outline-none focus:ring-2 focus:ring-brand-400"
            >
              <option value="">— select product —</option>
              {products.map(p => (
                <option key={p.id} value={String(p.id)}>
                  {p.sku ? `${p.sku} · ${p.name}` : p.name}
                </option>
              ))}
            </select>
            <input
              type="number"
              min={0}
              value={newSkuVolume}
              onChange={e => setNewSkuVolume(e.target.value)}
              placeholder="wk vol"
              className="text-xs rounded-lg px-2 py-1 border border-brand-200 bg-white focus:outline-none focus:ring-2 focus:ring-brand-400 text-right"
            />
            <select
              value={newSkuStatus}
              onChange={e => setNewSkuStatus(e.target.value)}
              className={`text-xs font-medium px-2 py-1 rounded-full border-0 focus:outline-none focus:ring-2 focus:ring-brand-400 cursor-pointer ${STAGE_COLORS[newSkuStatus]}`}
            >
              {STAGES.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
            <button onClick={handleAddProduct}
              className="text-xs bg-brand-600 text-white px-2 py-1 rounded-lg hover:bg-brand-700 font-medium">Add</button>
            <button onClick={() => { setAddingProduct(false); setNewSkuId(''); setNewSkuVolume(''); setNewSkuStatus('planning'); }}
              className="text-xs text-gray-400 hover:text-gray-600">Cancel</button>
          </div>
        ) : (
          <button onClick={() => setAddingProduct(true)}
            className="text-xs text-brand-500 hover:text-brand-700 font-medium">+ Add SKU</button>
        )}
      </div>
    </div>
  );
}

// ── Draft email modal ────────────────────────────────────────────────────────
function DraftEmailModal({ target, contact, clients, onClose }) {
  const [loading, setLoading] = useState(true);
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [error, setError] = useState(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    api.draftInitiativeEmail({
      rep_name: target.rep_name,
      operator_name: target.operator_name,
      contact_name: contact ? `${contact.first_name} ${contact.last_name}` : null,
      manufacturer_name: target.manufacturer_name,
      clients,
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
  const mailtoHref = contact?.email && !loading && !error
    ? `mailto:${contact.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
    : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl flex flex-col gap-4 p-6 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">Draft Email</h2>
            <p className="text-sm text-gray-500 mt-0.5">Appointment request — {target.manufacturer_name}</p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-2xl leading-none">×</button>
        </div>
        <div className="space-y-1">
          <div className="flex gap-2 text-sm">
            <span className="font-medium text-gray-500 w-16 shrink-0">To:</span>
            <span className="text-gray-800">
              {contact
                ? `${contact.first_name} ${contact.last_name}${contact.email ? ` <${contact.email}>` : ''}`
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

// ── Draft text modal ────────────────────────────────────────────────────────
const TEXT_TEMPLATES = [
  { id: 'ai', label: 'AI Generated' },
  { id: 'followup', label: 'Follow-up' },
  { id: 'appointment', label: 'Confirm Appointment' },
  { id: 'sample', label: 'Sample Check-in' },
  { id: 'checkin', label: 'Quick Check-in' },
];

function DraftTextModal({ target, contact, clients, onClose }) {
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [selectedTemplate, setSelectedTemplate] = useState('ai');
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');

  const contactPhone = contact?.mobile || contact?.phone;
  const contactFirst = contact ? `${contact.first_name}` : '';

  const generate = useCallback((template) => {
    setLoading(true);
    setError('');
    api.draftText({
      rep_name: target.rep_name,
      contact_name: contact ? `${contact.first_name} ${contact.last_name}` : null,
      operator_name: target.operator_name,
      manufacturer_name: target.manufacturer_name,
      clients,
      template: template === 'ai' ? null : template,
    })
      .then(data => setMessage(data.message || ''))
      .catch(err => setError(err.message))
      .finally(() => setLoading(false));
  }, [target, contact, clients]);

  useEffect(() => { generate('ai'); }, [generate]);

  const handleTemplateChange = (tmpl) => {
    setSelectedTemplate(tmpl);
    generate(tmpl);
  };

  const smsHref = contactPhone
    ? `sms:${contactPhone.replace(/[^\d+]/g, '')}${/iPhone|iPad|Mac/.test(navigator.userAgent) ? '&' : '?'}body=${encodeURIComponent(message)}`
    : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md flex flex-col gap-3 p-5 max-h-[80vh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">Draft Text Message</h2>
            <p className="text-sm text-gray-500 mt-0.5">{target.operator_name} — {target.manufacturer_name}</p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-2xl leading-none">×</button>
        </div>

        {/* To */}
        <div className="text-sm">
          <span className="font-medium text-gray-500">To: </span>
          <span className="text-gray-800">
            {contactFirst}{contactPhone ? ` (${contactPhone})` : ' — no phone on file'}
          </span>
        </div>

        {/* Template picker */}
        <div className="flex gap-1.5 flex-wrap">
          {TEXT_TEMPLATES.map(t => (
            <button
              key={t.id}
              onClick={() => handleTemplateChange(t.id)}
              className={`text-xs px-2.5 py-1 rounded-full font-medium transition-colors ${
                selectedTemplate === t.id
                  ? 'bg-brand-600 text-white'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Message */}
        {loading ? (
          <div className="text-sm text-gray-400 py-4 text-center">Drafting message...</div>
        ) : error ? (
          <div className="text-sm text-red-500 bg-red-50 rounded-lg p-3">{error}</div>
        ) : (
          <textarea
            value={message}
            onChange={e => setMessage(e.target.value)}
            rows={4}
            className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-brand-400 resize-none"
          />
        )}

        {/* Character count */}
        {!loading && message && (
          <div className={`text-xs ${message.length > 160 ? 'text-yellow-600' : 'text-gray-400'}`}>
            {message.length} characters {message.length > 160 ? '(may split into multiple texts)' : ''}
          </div>
        )}

        {/* Actions */}
        <div className="flex items-center gap-2 pt-1">
          {smsHref && (
            <a
              href={smsHref}
              className="flex-1 text-center bg-green-600 text-white text-sm px-4 py-2 rounded-lg hover:bg-green-700 font-medium transition-colors"
            >
              💬 Open in Messages
            </a>
          )}
          <button
            onClick={() => {
              navigator.clipboard.writeText(message);
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            }}
            className="text-sm px-4 py-2 rounded-lg border border-gray-200 hover:bg-gray-50 font-medium transition-colors text-gray-700"
          >
            {copied ? '✓ Copied!' : 'Copy'}
          </button>
          <button
            onClick={onClose}
            className="text-sm px-4 py-2 text-gray-400 hover:text-gray-600"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Initiative card (inline editable, no "Edit" button) ─────────────────────
function InitiativeCard({
  target, mfrId, allProducts, distributors, isManager, reps,
  onRefreshTarget, onDelete, contact, accounts, manufacturers,
}) {
  const distListId = useRef(`dist-${Math.random().toString(36).slice(2)}`);
  const [clients, setClients] = useState(target.clients || []);
  const [addingClient, setAddingClient] = useState(false);
  const [newClientName, setNewClientName] = useState('');
  const [showDraftEmail, setShowDraftEmail] = useState(false);
  const [showDraftText, setShowDraftText] = useState(false);

  useEffect(() => setClients(target.clients || []), [target]);

  const patchHeader = async (field, value) => {
    await api.patchOperatorTarget(target.id, { [field]: value });
  };

  const refresh = useCallback(() => {
    const params = { year: target.year, quarter: target.quarter };
    if (mfrId) params.manufacturer_id = mfrId;
    api.getOperatorTargets(params)
      .then(all => {
        const found = all.find(t => t.id === target.id);
        if (found) setClients(found.clients || []);
      });
  }, [target.id, target.year, target.quarter, mfrId]);

  const handleAddClient = async () => {
    if (!newClientName.trim()) return;
    // Create the client record + opportunity via the full PUT
    const updated = {
      operator_name:    target.operator_name,
      distributor_name: target.distributor_name,
      due_date:         target.due_date,
      notes:            target.notes,
      user_id:          target.user_id,
      clients: [
        ...clients.map(c => ({ client_name: c.client_name, products: [] })),
        { client_name: newClientName.trim(), products: [] },
      ],
    };
    await api.updateOperatorTarget(target.id, updated);
    setNewClientName('');
    setAddingClient(false);
    onRefreshTarget();
  };

  const handleDeleteClient = async (clientIdx) => {
    const updated = {
      operator_name:    target.operator_name,
      distributor_name: target.distributor_name,
      due_date:         target.due_date,
      notes:            target.notes,
      user_id:          target.user_id,
      clients: clients
        .filter((_, i) => i !== clientIdx)
        .map(c => ({ client_name: c.client_name, products: [] })),
    };
    await api.updateOperatorTarget(target.id, updated);
    onRefreshTarget();
  };

  const mfrProducts = mfrId
    ? allProducts.filter(p => p.manufacturer_id === parseInt(mfrId))
    : allProducts;

  return (
    <>
    {showDraftText && (
      <DraftTextModal
        target={target}
        contact={contact}
        clients={clients}
        onClose={() => setShowDraftText(false)}
      />
    )}
    {showDraftEmail && (
      <DraftEmailModal
        target={target}
        contact={contact}
        clients={clients}
        onClose={() => setShowDraftEmail(false)}
      />
    )}
    <div className="bg-white border border-gray-200 rounded-xl shadow-sm hover:shadow-md transition-shadow overflow-hidden">
      {/* ── Card header */}
      <div className="px-5 py-3 bg-gray-50/80 border-b border-gray-100">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2 flex-wrap flex-1 min-w-0">
            <span className="text-xs text-gray-400 shrink-0">via</span>
            <datalist id={distListId.current}>
              {(distributors || []).map(d => <option key={d.id} value={d.name} />)}
            </datalist>
            <input
              list={distListId.current}
              defaultValue={target.distributor_name || ''}
              onBlur={e => patchHeader('distributor_name', e.target.value.trim() || null)}
              placeholder="Distributor…"
              className="text-xs text-gray-500 bg-transparent border-0 border-b border-transparent hover:border-gray-200 focus:border-brand-400 focus:outline-none px-1 py-0.5 min-w-[100px]"
            />
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setShowDraftEmail(true)}
              className="text-xs text-brand-600 hover:text-brand-800 border border-brand-200 hover:bg-brand-50 px-2.5 py-1 rounded-lg font-medium transition-colors flex items-center gap-1"
            >
              ✉ Draft Email
            </button>
            <button
              onClick={() => setShowDraftText(true)}
              className="text-xs text-green-600 hover:text-green-800 border border-green-200 hover:bg-green-50 px-2.5 py-1 rounded-lg font-medium transition-colors flex items-center gap-1"
            >
              💬 Draft Text
            </button>
            <button onClick={onDelete}
              className="text-xs text-red-400 hover:text-red-600 font-medium transition-colors">
              Delete
            </button>
          </div>
        </div>
        {/* Notes */}
        <input
          type="text"
          defaultValue={target.notes || ''}
          onBlur={e => patchHeader('notes', e.target.value || null)}
          placeholder="Add a note…"
          className="mt-1 w-full text-xs text-gray-500 bg-transparent border-0 border-b border-transparent hover:border-gray-200 focus:border-brand-400 focus:outline-none px-1 py-0.5 italic placeholder:not-italic placeholder:text-gray-300"
        />
      </div>

      {/* ── Client + SKU table */}
      <div className="px-5 pb-4 pt-2">
        {/* Column headers */}
        <div className="grid gap-2 mb-1 px-1" style={{ gridTemplateColumns: '2fr 3fr 1fr 1fr auto' }}>
          <span className="text-xs font-semibold text-gray-400 uppercase tracking-wide">Manufacturer</span>
          <span className="text-xs font-semibold text-gray-400 uppercase tracking-wide">SKU</span>
          <span className="text-xs font-semibold text-gray-400 uppercase tracking-wide text-right">Weekly Volume</span>
          <span className="text-xs font-semibold text-gray-400 uppercase tracking-wide">Status</span>
          <span />
        </div>

        {clients.map((client, ci) => (
          <ClientBlock
            key={client.id}
            client={client}
            oppId={client.opportunity_id}
            mfrId={target.manufacturer_id}
            mfrProducts={mfrProducts}
            allProducts={allProducts}
            onRefresh={refresh}
            onDelete={() => handleDeleteClient(ci)}
            isManager={isManager}
            reps={reps}
          />
        ))}

        {clients.length === 0 && (
          <p className="text-xs text-gray-300 italic py-2">No clients yet</p>
        )}

        {/* Add client */}
        <div className="mt-2 pt-2 border-t border-gray-50">
          {addingClient ? (
            <div className="flex items-center gap-2">
              <select
                autoFocus
                value={newClientName}
                onChange={e => setNewClientName(e.target.value)}
                className="flex-1 text-sm border border-brand-200 rounded-lg px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-brand-400 bg-white"
              >
                <option value="">— select manufacturer —</option>
                {(manufacturers || []).map(m => (
                  <option key={m.id} value={m.name}>{m.name}</option>
                ))}
              </select>
              <button onClick={handleAddClient}
                className="text-sm bg-brand-600 text-white px-3 py-1.5 rounded-lg hover:bg-brand-700 font-medium">Add</button>
              <button onClick={() => { setAddingClient(false); setNewClientName(''); }}
                className="text-sm text-gray-400 hover:text-gray-600">Cancel</button>
            </div>
          ) : (
            <button onClick={() => setAddingClient(true)}
              className="text-xs text-gray-400 hover:text-brand-600 font-medium transition-colors">
              + Add client
            </button>
          )}
        </div>
      </div>
    </div>
    </>
  );
}

// ── New initiative form (only used for brand-new initiatives) ────────────────
const emptyProduct = () => ({ product_name: '', potential_volume: '' });
const emptyClient  = () => ({ client_name: '', products: [emptyProduct()] });
const emptyForm    = () => ({
  operator_name: '', distributor_name: '', due_date: '', notes: '',
  clients: [emptyClient(), emptyClient()],
});

function NewInitiativeForm({
  defaultMfrId, manufacturers, accounts, distributors, mfrProducts, allProducts,
  isManager, reps, year, quarter, currentUser, onSaved, onCancel,
}) {
  const [form, setForm]             = useState(emptyForm());
  const [formUserId, setFormUserId] = useState(isManager && reps.length ? String(reps[0].id) : String(currentUser?.id || ''));
  const [formMfrId, setFormMfrId]   = useState(defaultMfrId || '');
  const [saving, setSaving]         = useState(false);
  const [error, setError]           = useState('');

  const products = formMfrId
    ? allProducts.filter(p => p.manufacturer_id === parseInt(formMfrId))
    : allProducts;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.operator_name.trim()) { setError('Operator name is required.'); return; }
    if (!formUserId)  { setError('Please select a rep.'); return; }
    if (!formMfrId)   { setError('Please select a manufacturer.'); return; }

    const validClients = form.clients
      .filter(c => c.client_name?.trim())
      .map(c => ({
        client_name: c.client_name.trim(),
        products: c.products.filter(p => p.product_name.trim())
          .map(p => ({ product_name: p.product_name.trim(), potential_volume: parseInt(p.potential_volume) || null })),
      }));

    setSaving(true);
    setError('');
    try {
      await api.createOperatorTarget({
        user_id: parseInt(formUserId), manufacturer_id: parseInt(formMfrId),
        year: parseInt(year), quarter: parseInt(quarter),
        operator_name: form.operator_name.trim(),
        distributor_name: form.distributor_name.trim() || null,
        due_date: form.due_date || null, notes: form.notes || null,
        created_by: currentUser?.id,
        clients: validClients,
      });
      onSaved();
    } catch (err) {
      setError(err.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const inputCls = 'w-full text-sm border border-gray-200 rounded-lg px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-brand-500';

  return (
    <form onSubmit={handleSubmit}
      className="bg-white border border-brand-200 rounded-xl shadow-sm overflow-hidden">
      <div className="px-5 py-3 bg-brand-50 border-b border-brand-100 flex items-center justify-between">
        <span className="text-sm font-semibold text-brand-700">+ New Initiative</span>
        <button type="button" onClick={onCancel} className="text-gray-400 hover:text-gray-600 text-xl leading-none">×</button>
      </div>
      <div className="px-5 py-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {isManager && (
            <div>
              <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">Rep *</label>
              <select value={formUserId} onChange={e => setFormUserId(e.target.value)} className={inputCls}>
                <option value="">— select rep —</option>
                {reps.map(u => <option key={u.id} value={String(u.id)}>{u.name}</option>)}
              </select>
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">Manufacturer *</label>
            <select value={formMfrId} onChange={e => setFormMfrId(e.target.value)} className={inputCls} required>
              <option value="">— select —</option>
              {manufacturers.map(m => <option key={m.id} value={String(m.id)}>{m.name}</option>)}
            </select>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">Operator *</label>
            <input type="text" list="op-list" value={form.operator_name}
              onChange={e => setForm(p => ({ ...p, operator_name: e.target.value }))}
              placeholder="Restaurant / account…" className={inputCls} required />
            <datalist id="op-list">
              {accounts.map(a => <option key={a.id} value={a.name} />)}
            </datalist>
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">Distributor</label>
            <input type="text" list="dist-list" value={form.distributor_name}
              onChange={e => setForm(p => ({ ...p, distributor_name: e.target.value }))}
              placeholder="Optional…" className={inputCls} />
            <datalist id="dist-list">
              {distributors.map(d => <option key={d.id} value={d.name} />)}
            </datalist>
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">Due Date</label>
            <input type="date" value={form.due_date}
              onChange={e => setForm(p => ({ ...p, due_date: e.target.value }))} className={inputCls} />
          </div>
        </div>
        <div>
          <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">Notes</label>
          <input type="text" value={form.notes}
            onChange={e => setForm(p => ({ ...p, notes: e.target.value }))}
            placeholder="Brief description…" className={inputCls} />
        </div>
        {/* Clients */}
        <div className="space-y-2">
          <div className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Clients</div>
          {form.clients.map((client, ci) => (
            <div key={ci} className="flex items-center gap-2">
              <span className="text-xs text-gray-400 w-14 shrink-0">Client {ci + 1}</span>
              <input type="text" list={`cl-list-${ci}`}
                value={client.client_name}
                onChange={e => setForm(p => ({
                  ...p, clients: p.clients.map((c, i) => i === ci ? { ...c, client_name: e.target.value } : c)
                }))}
                placeholder="Manufacturer name…"
                className="flex-1 text-sm border border-gray-200 rounded-lg px-3 py-1.5 bg-white focus:outline-none focus:ring-2 focus:ring-brand-500" />
              <datalist id={`cl-list-${ci}`}>
                {manufacturers.map(m => <option key={m.id} value={m.name} />)}
              </datalist>
              {form.clients.length > 1 && (
                <button type="button"
                  onClick={() => setForm(p => ({ ...p, clients: p.clients.filter((_, i) => i !== ci) }))}
                  className="text-gray-300 hover:text-red-400 text-xl">×</button>
              )}
            </div>
          ))}
          <button type="button"
            onClick={() => setForm(p => ({ ...p, clients: [...p.clients, emptyClient()] }))}
            className="text-xs text-gray-400 hover:text-gray-600 border border-dashed border-gray-200 rounded-lg px-3 py-1.5 w-full">
            + Add client
          </button>
        </div>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <div className="flex items-center gap-3 pt-2 border-t border-gray-100">
          <button type="submit" disabled={saving}
            className="text-sm bg-brand-600 text-white px-5 py-2 rounded-lg hover:bg-brand-700 font-medium disabled:opacity-60">
            {saving ? 'Creating…' : 'Create Initiative'}
          </button>
          <button type="button" onClick={onCancel}
            className="text-sm text-gray-500 hover:text-gray-700 px-3 py-2">Cancel</button>
        </div>
      </div>
    </form>
  );
}

// ── Operator group ────────────────────────────────────────────────────────────
function OperatorGroup({ operatorName, targets, highlightMfrId, allProducts, distributors, isManager, reps, onRefresh, accounts, contacts, manufacturers }) {
  const hasHighlight = targets.some(t => String(t.manufacturer_id) === String(highlightMfrId));

  // Resolve operator contact info
  const account = accounts.find(a => a.name.toLowerCase() === operatorName.toLowerCase());
  const opContacts = account ? contacts.filter(c => c.account_id === account.id) : [];
  const primaryContact = opContacts.find(c => c.is_primary) || opContacts[0] || null;

  const handleDelete = async (id) => {
    if (!confirm('Delete this initiative? Any linked planning-stage pipeline opportunities will also be removed.')) return;
    await api.deleteOperatorTarget(id);
    onRefresh();
  };

  return (
    <div className={`rounded-xl border shadow-sm overflow-hidden ${hasHighlight ? 'border-brand-200' : 'border-gray-200'}`}>
      <div className={`px-5 py-3 border-b ${hasHighlight ? 'bg-brand-50 border-brand-100' : 'bg-gray-50 border-gray-100'}`}>
        <div className="flex items-center gap-3">
          <span className="font-bold text-gray-900">{operatorName}</span>
          <span className="text-xs text-gray-400 bg-white border border-gray-200 px-2 py-0.5 rounded-full">
            {targets.length} initiative{targets.length !== 1 ? 's' : ''}
          </span>
        </div>
        {/* Contact info */}
        {primaryContact && (
          <div className="mt-1.5 flex flex-wrap items-center gap-4 text-xs text-gray-500">
            <span className="font-medium text-gray-700">
              {primaryContact.first_name} {primaryContact.last_name}
              {primaryContact.title && <span className="font-normal text-gray-400"> · {primaryContact.title}</span>}
            </span>
            {primaryContact.email && (
              <a href={`mailto:${primaryContact.email}`}
                className="text-brand-600 hover:underline"
                onClick={e => e.stopPropagation()}>
                {primaryContact.email}
              </a>
            )}
            {primaryContact.mobile && (
              <a href={`tel:${primaryContact.mobile}`}
                className="text-gray-500 hover:text-gray-700">
                {primaryContact.mobile}
              </a>
            )}
          </div>
        )}
      </div>
      <div className="p-4 space-y-4 bg-white">
        {targets.map(target => (
          <InitiativeCard
            key={target.id}
            target={target}
            mfrId={target.manufacturer_id}
            allProducts={allProducts}
            distributors={distributors}
            isManager={isManager}
            reps={reps}
            onRefreshTarget={onRefresh}
            onDelete={() => handleDelete(target.id)}
            contact={primaryContact}
            accounts={accounts}
            manufacturers={manufacturers}
          />
        ))}
      </div>
    </div>
  );
}

// ── Distributor initiative group card (for combined Initiatives view) ─────────
function DistInitGroup({ initiative, onDelete }) {
  const [showDraftEmail, setShowDraftEmail] = useState(false);
  const products = initiative.products || [];

  return (
    <>
      {showDraftEmail && (
        <DraftEmailModal
          target={{
            operator_name: initiative.distributor_name,
            manufacturer_name: initiative.manufacturer_name,
            rep_name: initiative.rep_name,
          }}
          contact={initiative.contact_name ? {
            first_name: initiative.contact_name.split(' ')[0],
            last_name: initiative.contact_name.split(' ').slice(1).join(' '),
            email: null,
          } : null}
          clients={[{ opp_products: products.map(p => ({ product_name: p.product_name })) }]}
          onClose={() => setShowDraftEmail(false)}
        />
      )}
      <div className="rounded-xl border border-blue-100 shadow-sm overflow-hidden">
        <div className="px-5 py-3 border-b bg-blue-50 border-blue-100">
          <div className="flex items-center gap-3">
            <span className="font-bold text-gray-900">{initiative.distributor_name}</span>
            <span className="text-xs font-medium text-blue-600 bg-blue-100 border border-blue-200 px-2 py-0.5 rounded-full">
              Distributor
            </span>
          </div>
          {initiative.contact_name && (
            <div className="mt-1.5 flex flex-wrap items-center gap-4 text-xs text-gray-500">
              <span className="font-medium text-gray-700">
                {initiative.contact_name}
                {initiative.contact_title && <span className="font-normal text-gray-400"> · {initiative.contact_title}</span>}
              </span>
            </div>
          )}
        </div>
        <div className="p-4 bg-white">
          <div className="flex items-start justify-between gap-3 mb-3">
            <div>
              <span className="text-sm font-semibold text-gray-900">{initiative.manufacturer_name}</span>
              {initiative.due_date && (
                <span className="ml-2 text-xs text-gray-400">
                  Due {new Date(initiative.due_date + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                </span>
              )}
              {initiative.notes && <p className="text-xs text-gray-400 mt-0.5">{initiative.notes}</p>}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button onClick={() => setShowDraftEmail(true)}
                className="text-xs px-3 py-1.5 rounded-lg bg-brand-50 text-brand-700 hover:bg-brand-100 font-medium transition-colors">
                ✉ Draft Email
              </button>
              <button onClick={() => onDelete(initiative.id)}
                className="text-gray-300 hover:text-red-400 text-xl leading-none">×</button>
            </div>
          </div>
          {products.length > 0 && (
            <div className="border border-gray-100 rounded-xl overflow-hidden">
              <div className="grid grid-cols-[1fr_80px_120px] text-xs font-medium text-gray-400 bg-gray-50 px-3 py-2 gap-2">
                <span>Product</span>
                <span className="text-right">Target Vol.</span>
                <span className="text-center">Stage</span>
              </div>
              {products.map(p => (
                <div key={p.id} className="grid grid-cols-[1fr_80px_120px] items-center px-3 py-1.5 gap-2 border-t border-gray-50">
                  <span className="text-xs text-gray-700">{p.product_name}</span>
                  <span className="text-xs text-gray-400 text-right">{p.target_volume ?? '—'}</span>
                  <div className="flex justify-center">
                    <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${STAGE_COLORS[p.stage] || STAGE_COLORS.planning}`}>
                      {STAGES.find(s => s.value === p.stage)?.label || p.stage}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────
export default function OperatorTargets() {
  const { manufacturerId } = useParams();
  const [searchParams] = useSearchParams();
  const { currentUser, users } = useUser();

  const [year, setYear]       = useState(searchParams.get('year')    || String(new Date().getFullYear()));
  const [quarter, setQuarter] = useState(searchParams.get('quarter') || currentQuarterDefault());
  const [selectedUserId, setSelectedUserId] = useState(
    currentUser?.role === 'manager' ? (searchParams.get('user_id') || '') : null
  );
  const [selectedDivisionId, setSelectedDivisionId] = useState(searchParams.get('division_id') || '');

  const [manufacturer, setManufacturer] = useState(null);
  const [manufacturers, setManufacturers] = useState([]);
  const [accounts, setAccounts]           = useState([]);
  const [contacts, setContacts]           = useState([]);
  const [distributors, setDistributors]   = useState([]);
  const [allProducts, setAllProducts]     = useState([]);
  const [divisions, setDivisions]         = useState([]);
  const [targets, setTargets]             = useState([]);
  const [distInitiatives, setDistInitiatives] = useState([]);
  const [loading, setLoading]             = useState(true);
  const [showNewForm, setShowNewForm]     = useState(false);

  const isManager = currentUser?.role === 'manager';
  const isCeo     = currentUser?.role === 'ceo';
  const reps = users.filter(u => u.role === 'rep');

  useEffect(() => {
    Promise.all([
      manufacturerId ? api.getManufacturer(manufacturerId) : Promise.resolve(null),
      api.getManufacturers(),
      api.getAccounts(),
      api.getContacts(),
      api.getDistributors(),
      api.getProducts(),
      api.getDivisions(),
    ]).then(([mfr, mfrs, accts, ctcts, dists, prods, divs]) => {
      setManufacturer(mfr);
      setManufacturers(mfrs);
      setAccounts(accts);
      setContacts(ctcts);
      setDistributors(dists);
      setAllProducts(prods);
      setDivisions(divs);
    });
  }, [manufacturerId]);

  const loadTargets = useCallback(() => {
    if (!currentUser) return;
    setLoading(true);
    const params = { year, quarter };
    if (manufacturerId) params.manufacturer_id = manufacturerId;
    if (isCeo) {
      if (selectedDivisionId) params.division_id = selectedDivisionId;
    } else if (!isManager) {
      params.user_id = currentUser.id;
    } else if (selectedUserId) {
      params.user_id = selectedUserId;
    }
    const fetches = [api.getOperatorTargets(params)];
    if (!manufacturerId) fetches.push(api.getDistributorInitiatives(params));
    Promise.all(fetches)
      .then(([opTargets, distInits = []]) => {
        setTargets(opTargets);
        setDistInitiatives(distInits);
      })
      .finally(() => setLoading(false));
  }, [year, quarter, selectedUserId, selectedDivisionId, currentUser, isManager, isCeo, manufacturerId]);

  useEffect(() => { loadTargets(); }, [loadTargets]);

  // Group by operator_name
  const groups = (() => {
    const map = new Map();
    targets.forEach(t => {
      if (!map.has(t.operator_name)) map.set(t.operator_name, []);
      map.get(t.operator_name).push(t);
    });
    return Array.from(map.entries());
  })();

  const periodLabel = `${year} ${QUARTERS.find(q => q.value === quarter)?.label || ''}`;

  return (
    <div className="p-6 space-y-5 max-w-5xl mx-auto">
      {/* Header */}
      <div>
        <Link to={isCeo ? '/ceo-dashboard' : isManager ? '/manager-dashboard' : '/'} className="text-sm text-brand-600 hover:underline">
          ← Dashboard
        </Link>
        <div className="flex items-center justify-between gap-4 flex-wrap mt-1">
          <h1 className="text-2xl font-semibold tracking-tight text-gray-900">
            {manufacturer ? `${manufacturer.name} — Initiatives` : 'Initiatives'}
          </h1>
          <button onClick={() => setShowNewForm(true)} disabled={showNewForm}
            className="text-sm bg-brand-600 text-white px-4 py-2 rounded-lg hover:bg-brand-700 font-semibold disabled:opacity-50 transition-colors shadow-sm">
            + Add Initiative
          </button>
        </div>
      </div>

      {/* Filters bar */}
      <div className="flex items-center gap-2 flex-wrap bg-gray-50 rounded-xl px-4 py-3 border border-gray-100">
        <select value={year} onChange={e => setYear(e.target.value)}
          className="text-sm border border-gray-300 rounded-lg px-3 py-1.5 bg-white text-gray-700 focus:outline-none focus:ring-2 focus:ring-brand-500">
          {YEARS.map(y => <option key={y} value={String(y)}>{y}</option>)}
        </select>
        <select value={quarter} onChange={e => setQuarter(e.target.value)}
          className="text-sm border border-gray-300 rounded-lg px-3 py-1.5 bg-white text-gray-700 focus:outline-none focus:ring-2 focus:ring-brand-500">
          {QUARTERS.map(q => <option key={q.value} value={q.value}>{q.label}</option>)}
        </select>
        {isCeo && divisions.length > 0 && (
          <select value={selectedDivisionId} onChange={e => setSelectedDivisionId(e.target.value)}
            className="text-sm border border-gray-300 rounded-lg px-3 py-1.5 bg-white text-gray-700 focus:outline-none focus:ring-2 focus:ring-brand-500">
            <option value="">All Divisions</option>
            {divisions.map(d => <option key={d.id} value={String(d.id)}>{d.name}</option>)}
          </select>
        )}
        {isManager && (
          <select value={selectedUserId} onChange={e => setSelectedUserId(e.target.value)}
            className="text-sm border border-gray-300 rounded-lg px-3 py-1.5 bg-white text-gray-700 focus:outline-none focus:ring-2 focus:ring-brand-500">
            <option value="">All Reps</option>
            {reps.map(u => <option key={u.id} value={String(u.id)}>{u.name}</option>)}
          </select>
        )}
        <div className="ml-auto flex items-center gap-4 text-xs text-gray-500">
          <span><strong className="text-gray-700">{groups.length}</strong> operators</span>
          <span><strong className="text-gray-700">{targets.length}</strong> initiatives</span>
          {distInitiatives.length > 0 && <span><strong className="text-gray-700">{distInitiatives.length}</strong> distributor</span>}
        </div>
      </div>

      {/* New initiative form */}
      {showNewForm && (
        <NewInitiativeForm
          defaultMfrId={manufacturerId}
          manufacturers={manufacturers}
          accounts={accounts}
          distributors={distributors}
          allProducts={allProducts}
          isManager={isManager}
          reps={reps}
          year={year}
          quarter={quarter}
          currentUser={currentUser}
          onSaved={() => { setShowNewForm(false); loadTargets(); }}
          onCancel={() => setShowNewForm(false)}
        />
      )}

      {/* All initiatives (operator groups + distributor initiatives) */}
      {loading ? (
        <div className="text-center text-gray-400 text-sm py-12">Loading…</div>
      ) : groups.length === 0 && distInitiatives.length === 0 ? (
        <div className="text-center py-12 text-gray-400 border-2 border-dashed border-gray-100 rounded-xl">
          <p className="font-medium text-gray-500">No initiatives for this period</p>
          <p className="text-sm mt-1">Click "Add Initiative" above to create the first one.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {groups.map(([operatorName, opTargets]) => (
            <OperatorGroup
              key={operatorName}
              operatorName={operatorName}
              targets={opTargets}
              highlightMfrId={manufacturerId}
              allProducts={allProducts}
              distributors={distributors}
              isManager={isManager}
              reps={reps}
              onRefresh={loadTargets}
              accounts={accounts}
              contacts={contacts}
              manufacturers={manufacturers}
            />
          ))}
          {distInitiatives.map(di => (
            <DistInitGroup
              key={`dist-${di.id}`}
              initiative={di}
              onDelete={async (id) => {
                if (!confirm('Delete this distributor initiative?')) return;
                await api.deleteDistributorInitiative(id);
                loadTargets();
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
