import { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useSearchParams, Link } from 'react-router-dom';
import { api } from '../api';
import SegmentInitiatives from '../components/SegmentInitiatives';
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

// ── Quick add: type, then tap a match ────────────────────────────────────────
function QuickAdd({ placeholder, options, onPick, className = '' }) {
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(null);
  const t = q.trim().toLowerCase();
  const matches = t ? options.filter(o => `${o.label} ${o.sub || ''}`.toLowerCase().includes(t)).slice(0, 6) : [];
  const pick = async (o) => {
    setBusy(o.id);
    try { await onPick(o); setQ(''); } finally { setBusy(null); }
  };
  return (
    <div className={className}>
      <input value={q} onChange={e => setQ(e.target.value)} placeholder={placeholder}
        onKeyDown={e => { if (e.key === 'Enter' && matches[0]) pick(matches[0]); if (e.key === 'Escape') setQ(''); }}
        className="w-full text-xs bg-transparent border-0 border-b border-dashed border-gray-200 hover:border-gray-300 focus:border-brand-400 focus:outline-none px-1 py-1 placeholder:text-gray-400" />
      {matches.length > 0 && (
        <div className="mt-1 flex flex-wrap gap-1">
          {matches.map(o => (
            <button key={o.id} onClick={() => pick(o)} disabled={busy != null}
              className="text-xs px-2 py-0.5 rounded-full ring-1 ring-brand-200 bg-white text-gray-800 hover:bg-brand-50 disabled:opacity-60">
              {busy === o.id ? 'Adding…' : <>+ {o.label}{o.sub && <span className="text-gray-400"> · {o.sub}</span>}</>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Client rows (one client with all its SKU lines) ─────────────────────────
function ClientBlock({ client, allProducts, onRefresh, onDelete }) {
  const oppId = client.opportunity_id;
  const ensureOpp = async () => oppId || (await api.ensureClientOpportunity(client.id)).opportunity_id;
  const onDeal = new Set(client.opp_products.map(p => p.product_id));
  const own = allProducts.filter(p => (p.manufacturer_name || '').toLowerCase() === (client.client_name || '').toLowerCase());
  const options = (own.length ? own : allProducts)
    .filter(p => !onDeal.has(p.id))
    .map(p => ({ id: p.id, label: p.name, sub: own.length ? p.sku : p.manufacturer_name }));

  return (
    <div className="grid gap-x-3 py-1.5 border-t border-gray-100 first:border-t-0 sm:grid-cols-[13rem_minmax(0,1fr)]">
      <div className="flex items-start gap-1 min-w-0 pt-0.5">
        <InlineText value={client.client_name} placeholder="Client…"
          onSave={name => name && api.patchInitiativeClient(client.id, { client_name: name }).then(onRefresh)}
          className="flex-1 min-w-0 text-sm font-semibold text-gray-900" />
        {oppId && <Link to={`/opportunities/${oppId}`} title="Open in Pipeline" className="text-brand-600 hover:text-brand-800 text-xs pt-1">↗</Link>}
        <button onClick={onDelete} title="Remove client" className="text-gray-300 hover:text-red-500 text-sm leading-none pt-1">×</button>
      </div>
      <div className="min-w-0">
        {client.opp_products.map(prod => (
          <div key={prod.id} className="grid items-center gap-2 grid-cols-[minmax(0,1fr)_4.5rem_6.5rem_1rem] py-0.5">
            <span className="text-sm text-gray-800 truncate" title={prod.product_name}>{prod.product_name}</span>
            <InlineNumber value={prod.quantity} placeholder="0"
              onSave={async qty => { await api.updateOpportunityProduct(oppId, prod.id, { quantity: qty ?? 0 }); onRefresh(); }}
              className="text-right font-mono text-xs" />
            <StageSelect value={prod.stage} lossReason={prod.loss_reason}
              onSave={async (stage, loss_reason) => { await api.updateOpportunityProduct(oppId, prod.id, { stage, loss_reason }); onRefresh(); }} />
            <button onClick={async () => { await api.deleteOpportunityProduct(oppId, prod.id); onRefresh(); }}
              title="Remove product" className="text-gray-300 hover:text-red-500 text-sm leading-none">×</button>
          </div>
        ))}
        <QuickAdd placeholder={client.opp_products.length ? '+ product' : '+ add a product'} options={options}
          className="max-w-md"
          onPick={async o => { await api.addOpportunityProduct(await ensureOpp(), { product_id: o.id, quantity: 0 }); await onRefresh(); }} />
      </div>
    </div>
  );
}

// ── Suggested clients & products for an initiative ──────────────────────────
function Suggestions({ targetId, version, onAdded }) {
  const [recs, setRecs] = useState(null);
  const [adding, setAdding] = useState(null);
  useEffect(() => {
    let live = true;
    api.getInitiativeRecommendations(targetId).then(r => live && setRecs(r)).catch(() => live && setRecs({ ideas: [], has_menu: false }));
    return () => { live = false; };
  }, [targetId, version]);

  const add = async (idea, p) => {
    setAdding(p.product_id);
    try {
      await api.addInitiativeClient(targetId, { client_name: idea.manufacturer, product_id: p.product_id, quantity: p.est_cases || 0 });
      await onAdded();
    } finally { setAdding(null); }
  };

  return (
    <div>
      <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-brand-700 mb-1.5">✦ Bring next</p>
      {!recs ? (
        <p className="text-xs text-gray-400">Reading the menu…</p>
      ) : !recs.ideas.length ? (
        <p className="text-xs text-gray-500">{recs.has_menu
          ? 'Everything on the menu that we carry is already here or has been shown before.'
          : 'No menu on file for this operator. Add one on the account page to get ideas.'}</p>
      ) : (
        <ul className="space-y-2">
          {recs.ideas.map(i => (
            <li key={i.manufacturer_id}>
              <p className="text-xs font-semibold text-gray-900">{i.manufacturer}
                {i.tier && <span className="ml-1 font-mono text-[10px] text-gray-400">{i.tier === 'KH' ? 'KH' : `T${i.tier}`}</span>}</p>
              <p className="text-[11px] text-gray-500 leading-snug line-clamp-2" title={i.why}>{i.why}</p>
              <div className="mt-1 flex flex-wrap gap-1">
                {i.products.map(p => (
                  <button key={p.product_id} onClick={() => add(i, p)} disabled={adding != null}
                    className="text-[11px] px-2 py-0.5 rounded-full ring-1 ring-brand-200 bg-white text-gray-800 hover:bg-brand-100 disabled:opacity-60">
                    {adding === p.product_id ? 'Adding…' : <>+ {p.name} <span className="font-mono text-brand-700">~{Math.round(p.est_cases || 0).toLocaleString()} cs</span></>}
                  </button>
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}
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

// ── Initiative (inline editable; suggestions alongside) ─────────────────────
function InitiativeCard({
  target, allProducts, distributors, showRep,
  onDelete, contact, manufacturers,
}) {
  const distListId = useRef(`dist-${Math.random().toString(36).slice(2)}`);
  const [clients, setClients] = useState(target.clients || []);
  const [version, setVersion] = useState(0);
  const [showDraftEmail, setShowDraftEmail] = useState(false);
  const [showDraftText, setShowDraftText] = useState(false);

  useEffect(() => setClients(target.clients || []), [target]);

  const patchHeader = (field, value) => api.patchOperatorTarget(target.id, { [field]: value });

  // Re-read just this initiative so the page doesn't reload around you.
  const refresh = useCallback(async () => {
    const all = await api.getOperatorTargets({ year: target.year, quarter: target.quarter, manufacturer_id: target.manufacturer_id });
    const found = all.find(t => t.id === target.id);
    if (found) setClients(found.clients || []);
    setVersion(v => v + 1);
  }, [target.id, target.year, target.quarter, target.manufacturer_id]);

  const onIt = new Set(clients.map(c => (c.client_name || '').toLowerCase()));
  const mfrOptions = (manufacturers || [])
    .filter(m => !onIt.has(m.name.toLowerCase()))
    .map(m => ({ id: m.id, label: m.name, sub: m.tier ? (m.tier === 'KH' ? 'KH' : `Tier ${m.tier}`) : null }));
  const totalCases = clients.reduce((s, c) => s + c.opp_products.reduce((a, p) => a + (Number(p.quantity) || 0), 0), 0);
  const due = target.due_date
    ? new Date(target.due_date + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
    : null;

  return (
    <>
    {showDraftText && <DraftTextModal target={target} contact={contact} clients={clients} onClose={() => setShowDraftText(false)} />}
    {showDraftEmail && <DraftEmailModal target={target} contact={contact} clients={clients} onClose={() => setShowDraftEmail(false)} />}
    <div className="border-t border-gray-100 first:border-t-0">
      {/* Header: one line */}
      <div className="px-4 py-1.5 flex items-center gap-x-3 gap-y-1 flex-wrap bg-white border-b border-gray-100">
        <span className="font-display text-sm font-semibold text-gray-900">
          {target.planned && clients.length > 1 ? clients.map(c => c.client_name).join(' + ') : target.manufacturer_name}
        </span>
        {target.planned ? (
          <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-brand-50 text-brand-800 border border-brand-100"
            title="Planned during quarter planning">Planned by {target.created_by_name || 'client manager'}</span>
        ) : null}
        {due && <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-gray-400">Due {due}</span>}
        {showRep && target.rep_name && <span className="text-xs text-gray-500">{target.rep_name}</span>}
        <span className="flex items-center gap-1 text-xs text-gray-400">
          via
          <datalist id={distListId.current}>
            {(distributors || []).map(d => <option key={d.id} value={d.name} />)}
          </datalist>
          <input list={distListId.current} defaultValue={target.distributor_name || ''}
            onBlur={e => patchHeader('distributor_name', e.target.value.trim() || null)}
            placeholder="distributor…"
            className="w-36 text-xs text-gray-600 bg-transparent border-0 border-b border-transparent hover:border-gray-200 focus:border-brand-400 focus:outline-none px-1 py-0.5" />
        </span>
        <input type="text" defaultValue={target.notes || ''}
          onBlur={e => patchHeader('notes', e.target.value || null)}
          placeholder="Add a note…"
          className="flex-1 min-w-[10rem] text-xs text-gray-500 italic bg-transparent border-0 border-b border-transparent hover:border-gray-200 focus:border-brand-400 focus:outline-none px-1 py-0.5 placeholder:not-italic placeholder:text-gray-300" />
        <span className="font-mono text-[11px] text-gray-500" title="Annual cases on this initiative">{totalCases.toLocaleString()} cs/yr</span>
        <span className="flex items-center gap-1">
          <button onClick={() => setShowDraftEmail(true)} title="Draft email"
            className="text-xs text-brand-700 hover:bg-brand-50 px-2 py-0.5 rounded-md">✉ Email</button>
          <button onClick={() => setShowDraftText(true)} title="Draft text"
            className="text-xs text-brand-700 hover:bg-brand-50 px-2 py-0.5 rounded-md">💬 Text</button>
          <button onClick={onDelete} title="Delete initiative"
            className="text-xs text-gray-400 hover:text-red-600 hover:bg-red-50 px-1.5 py-0.5 rounded-md">✕</button>
        </span>
      </div>

      {/* Body: clients and products | suggestions */}
      <div className="grid lg:grid-cols-[minmax(0,1fr)_19rem]">
        <div className="px-4 py-2 min-w-0">
          <div className="hidden sm:grid gap-x-3 grid-cols-[13rem_minmax(0,1fr)] font-mono text-[10px] uppercase tracking-[0.1em] text-gray-400 pb-0.5">
            <span>Client</span>
            <span className="grid gap-2 grid-cols-[minmax(0,1fr)_4.5rem_6.5rem_1rem]">
              <span>Product</span><span className="text-right">Cases/yr</span><span>Stage</span><span />
            </span>
          </div>
          {clients.map(client => (
            <ClientBlock key={client.id} client={client} allProducts={allProducts} onRefresh={refresh}
              onDelete={async () => {
                if (client.opp_products.length && !confirm(`Remove ${client.client_name} and its products from this initiative?`)) return;
                await api.deleteInitiativeClient(client.id);
                refresh();
              }} />
          ))}
          {clients.length === 0 && <p className="text-xs text-gray-400 italic py-1">No clients yet</p>}
          <QuickAdd placeholder="+ Add a client: type a manufacturer" options={mfrOptions}
            className="mt-1 max-w-sm"
            onPick={async o => { await api.addInitiativeClient(target.id, { client_name: o.label }); await refresh(); }} />
        </div>
        <div className="px-4 py-2 border-t lg:border-t-0 lg:border-l border-brand-100 bg-brand-50/40">
          <Suggestions targetId={target.id} version={version} onAdded={refresh} />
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
function OperatorGroup({ operatorName, targets, highlightMfrId, allProducts, distributors, showRep, onRefresh, accounts, contacts, manufacturers }) {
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
    <div className={`bg-white rounded-xl border shadow-sm overflow-hidden ${hasHighlight ? 'border-brand-300' : 'border-gray-200'}`}>
      <div className="px-4 py-2.5 bg-brand-100 border-b border-brand-200 flex items-center gap-x-4 gap-y-0.5 flex-wrap">
        {account
          ? <Link to={`/accounts/${account.id}`} className="font-display font-semibold text-gray-900 hover:text-brand-700">{operatorName}</Link>
          : <span className="font-display font-semibold text-gray-900">{operatorName}</span>}
        {primaryContact && (
          <span className="flex flex-wrap items-center gap-x-3 text-xs text-gray-500">
            <span className="text-gray-700">
              {primaryContact.first_name} {primaryContact.last_name}
              {primaryContact.title && <span className="text-gray-400"> · {primaryContact.title}</span>}
            </span>
            {primaryContact.email && <a href={`mailto:${primaryContact.email}`} className="text-brand-600 hover:underline">{primaryContact.email}</a>}
            {primaryContact.mobile && <a href={`tel:${primaryContact.mobile}`} className="hover:text-gray-700">{primaryContact.mobile}</a>}
          </span>
        )}
        <span className="ml-auto font-mono text-[10px] uppercase tracking-[0.1em] text-brand-800">
          {targets.length} initiative{targets.length !== 1 ? 's' : ''}
        </span>
      </div>
      {targets.map(target => (
        <InitiativeCard
          key={target.id}
          target={target}
          allProducts={allProducts}
          distributors={distributors}
          showRep={showRep}
          onDelete={() => handleDelete(target.id)}
          contact={primaryContact}
          manufacturers={manufacturers}
        />
      ))}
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
        <div className="px-4 py-2 border-b bg-blue-50 border-blue-100">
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
        <div className="px-4 py-2 bg-white">
          <div className="flex items-start justify-between gap-3 mb-2">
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
  const [segmentCount, setSegmentCount]   = useState(0);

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
    <div className="p-4 lg:p-6 space-y-3">
      {/* Header: title, filters, counts and Add on one line */}
      <div className="flex items-center gap-x-3 gap-y-2 flex-wrap">
        <h1 className="text-2xl font-semibold tracking-tight text-gray-900 mr-2">
          {manufacturer ? `${manufacturer.name} — Initiatives` : 'Initiatives'}
        </h1>
        <select value={year} onChange={e => setYear(e.target.value)} className="text-sm border border-gray-300 rounded-lg px-2.5 py-1 bg-white text-gray-700 focus:outline-none focus:ring-2 focus:ring-brand-500">
          {YEARS.map(y => <option key={y} value={String(y)}>{y}</option>)}
        </select>
        <select value={quarter} onChange={e => setQuarter(e.target.value)} className="text-sm border border-gray-300 rounded-lg px-2.5 py-1 bg-white text-gray-700 focus:outline-none focus:ring-2 focus:ring-brand-500">
          {QUARTERS.map(q => <option key={q.value} value={q.value}>{q.label}</option>)}
        </select>
        {isCeo && divisions.length > 0 && (
          <select value={selectedDivisionId} onChange={e => setSelectedDivisionId(e.target.value)} className="text-sm border border-gray-300 rounded-lg px-2.5 py-1 bg-white text-gray-700 focus:outline-none focus:ring-2 focus:ring-brand-500">
            <option value="">All Divisions</option>
            {divisions.map(d => <option key={d.id} value={String(d.id)}>{d.name}</option>)}
          </select>
        )}
        {isManager && (
          <select value={selectedUserId} onChange={e => setSelectedUserId(e.target.value)} className="text-sm border border-gray-300 rounded-lg px-2.5 py-1 bg-white text-gray-700 focus:outline-none focus:ring-2 focus:ring-brand-500">
            <option value="">All Reps</option>
            {reps.map(u => <option key={u.id} value={String(u.id)}>{u.name}</option>)}
          </select>
        )}
        {(targets.length > 0 || segmentCount === 0) && <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-gray-500">
          {groups.length} operators · {targets.length} initiatives{distInitiatives.length > 0 && ` · ${distInitiatives.length} distributor`}
        </span>}
        <button onClick={() => setShowNewForm(true)} disabled={showNewForm} className="btn-primary ml-auto disabled:opacity-50">
          + Add Initiative
        </button>
      </div>

      {/* Segment initiatives planned by the client manager (e.g. "Q1 Pizza") */}
      {!manufacturerId && currentUser && (
        <SegmentInitiatives
          year={year} quarter={quarter}
          userId={isCeo ? null : (!isManager ? currentUser.id : (selectedUserId || null))}
          divisionId={isCeo ? (selectedDivisionId || null) : null}
          showRep={isManager || isCeo}
          onLoaded={setSegmentCount}
        />
      )}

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
      ) : groups.length === 0 && distInitiatives.length === 0 && segmentCount > 0 ? null
        : groups.length === 0 && distInitiatives.length === 0 ? (
        <div className="text-center py-12 text-gray-400 border-2 border-dashed border-gray-100 rounded-xl">
          <p className="font-medium text-gray-500">No initiatives for this period</p>
          <p className="text-sm mt-1">Click "Add Initiative" above to create the first one.</p>
        </div>
      ) : (
        <div className="space-y-5">
          {groups.map(([operatorName, opTargets]) => (
            <OperatorGroup
              key={operatorName}
              operatorName={operatorName}
              targets={opTargets}
              highlightMfrId={manufacturerId}
              allProducts={allProducts}
              distributors={distributors}
              showRep={isManager || isCeo}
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
