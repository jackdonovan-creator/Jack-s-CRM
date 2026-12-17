import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import Bubble from './Bubble';

const STAGES = ['planning', 'in_process', 'won', 'lost'];
const STAGE_LABEL = { planning: 'Planning', in_process: 'In process', won: 'Won', lost: 'Lost' };
const STAGE_PILL = {
  planning: 'bg-blue-50 text-blue-700 ring-blue-200',
  in_process: 'bg-amber-50 text-amber-800 ring-amber-200',
  won: 'bg-green-50 text-green-700 ring-green-200',
  lost: 'bg-red-50 text-red-700 ring-red-200',
};
const LOSS_REASONS = { price: 'Price', quality: 'Quality', distribution: 'Distribution', no_activity: 'No activity', inactivity: 'Inactivity' };
const num = n => Math.round(Number(n) || 0).toLocaleString();

export function StagePill({ stage, className = '' }) {
  return (
    <span className={`inline-flex items-center text-[11px] font-semibold px-2 py-0.5 rounded-full ring-1 ${STAGE_PILL[stage] || STAGE_PILL.planning} ${className}`}>
      {STAGE_LABEL[stage] || stage}
    </span>
  );
}

function Label({ children }) {
  return <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-gray-400 mb-1">{children}</p>;
}

/** One SKU line: cases you can click to change, and its stage as four pills. */
function SkuLine({ oppId, p, onChanged }) {
  const [qty, setQty] = useState(null); // null = not editing
  const [busy, setBusy] = useState(false);
  const run = async fn => { setBusy(true); try { await fn(); await onChanged(); } finally { setBusy(false); } };

  const saveQty = () => {
    const n = parseInt(qty, 10);
    setQty(null);
    if (!isNaN(n) && n >= 0 && n !== Number(p.quantity)) run(() => api.updateOpportunityProduct(oppId, p.id, { quantity: n }));
  };
  const setStage = (stage, loss_reason = null) =>
    run(() => api.updateOpportunityProduct(oppId, p.id, { stage, loss_reason }));

  return (
    <li className={`rounded-lg ring-1 ring-gray-200 px-2.5 py-2 ${busy ? 'opacity-60' : ''}`}>
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm text-gray-900 leading-snug">{p.product_name}</p>
        <div className="flex items-center gap-1 flex-shrink-0">
          {qty !== null ? (
            <input autoFocus type="number" min="0" value={qty} onChange={e => setQty(e.target.value)}
              onBlur={saveQty} onKeyDown={e => { if (e.key === 'Enter') saveQty(); if (e.key === 'Escape') setQty(null); }}
              className="w-20 text-right text-sm rounded-md border border-brand-300 px-1.5 py-0.5 focus:outline-none focus:ring-2 focus:ring-brand-200" />
          ) : (
            <button onClick={() => setQty(String(p.quantity || 0))} title="Change annual cases"
              className="font-mono text-xs text-gray-700 rounded-md px-1.5 py-0.5 hover:bg-gray-100">
              {num(p.quantity)} cs
            </button>
          )}
          <button onClick={() => run(() => api.deleteOpportunityProduct(oppId, p.id))} aria-label={`Remove ${p.product_name}`}
            className="w-6 h-6 rounded-full text-gray-300 hover:text-red-600 hover:bg-red-50">✕</button>
        </div>
      </div>
      <div className="mt-1.5 flex flex-wrap gap-1">
        {STAGES.map(s => (
          <button key={s} onClick={() => p.stage !== s && setStage(s)}
            className={`text-[11px] px-2 py-0.5 rounded-full ring-1 transition-colors ${p.stage === s ? `${STAGE_PILL[s]} font-semibold` : 'ring-gray-200 text-gray-500 hover:bg-gray-50'}`}>
            {STAGE_LABEL[s]}
          </button>
        ))}
      </div>
      {p.stage === 'lost' && (
        <div className="mt-1.5 flex flex-wrap items-center gap-1">
          <span className="text-[11px] text-gray-400">Why?</span>
          {Object.entries(LOSS_REASONS).map(([k, label]) => (
            <button key={k} onClick={() => setStage('lost', k)}
              className={`text-[11px] px-2 py-0.5 rounded-full ring-1 ${p.loss_reason === k ? 'bg-red-50 text-red-700 ring-red-200 font-semibold' : 'ring-gray-200 text-gray-500 hover:bg-gray-50'}`}>
              {label}
            </button>
          ))}
        </div>
      )}
    </li>
  );
}

/** Type to find a product and add it to the deal in one click. */
function AddProduct({ oppId, onDeal, onChanged }) {
  const [all, setAll] = useState(null);
  const [q, setQ] = useState('');
  const [adding, setAdding] = useState(null);
  useEffect(() => { api.getProducts({ active: 'true' }).then(setAll).catch(() => setAll([])); }, []);
  const matches = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t || !all) return [];
    return all.filter(p => !onDeal.has(p.id) && `${p.name} ${p.manufacturer_name || ''} ${p.sku || ''}`.toLowerCase().includes(t)).slice(0, 6);
  }, [q, all, onDeal]);
  async function add(p) {
    setAdding(p.id);
    try { await api.addOpportunityProduct(oppId, { product_id: p.id, quantity: 0 }); setQ(''); await onChanged(); }
    finally { setAdding(null); }
  }
  return (
    <div className="mt-2">
      <input className="input text-sm py-1.5" placeholder="+ Add a product: type a name or client" value={q} onChange={e => setQ(e.target.value)} />
      {matches.length > 0 && (
        <ul className="mt-1 flex flex-wrap gap-1">
          {matches.map(p => (
            <li key={p.id}>
              <button onClick={() => add(p)} disabled={adding != null}
                className="text-xs px-2 py-1 rounded-full ring-1 ring-brand-200 bg-white text-gray-800 hover:bg-brand-50 disabled:opacity-60">
                {adding === p.id ? 'Adding…' : <>+ {p.name}{p.manufacturer_name && <span className="text-gray-400"> · {p.manufacturer_name}</span>}</>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Products that match the operator's menu and have never been shown there. */
function Recommended({ oppId, onChanged, recs, reload }) {
  const [adding, setAdding] = useState(null);
  async function add(p) {
    setAdding(p.product_id);
    try { await api.addOpportunityProduct(oppId, { product_id: p.product_id, quantity: p.est_cases || 0 }); await onChanged(); await reload(); }
    finally { setAdding(null); }
  }
  if (!recs) return <p className="text-sm text-gray-500 py-4">Reading the menu…</p>;
  if (!recs.ideas.length) {
    return <p className="text-sm text-gray-500 py-4">{recs.has_menu
      ? "Everything on the menu that we carry is already on this deal or has been shown before."
      : 'No menu on file for this operator. Add one on the account page to get recommendations.'}</p>;
  }
  return (
    <ul className="space-y-3">
      {recs.ideas.map(i => (
        <li key={i.manufacturer_id} className="rounded-lg bg-brand-50/60 ring-1 ring-brand-100 p-2.5">
          <p className="text-sm font-semibold text-gray-900">{i.manufacturer}</p>
          <p className="text-xs text-gray-500 mb-1.5">{i.why}</p>
          <div className="flex flex-wrap gap-1">
            {i.products.map(p => (
              <button key={p.product_id} onClick={() => add(p)} disabled={adding != null}
                className="text-xs px-2 py-1 rounded-full ring-1 ring-brand-200 bg-white text-gray-800 hover:bg-brand-100 disabled:opacity-60">
                {adding === p.product_id ? 'Adding…' : <>+ {p.name} <span className="font-mono text-brand-700">~{num(p.est_cases)} cs</span></>}
              </button>
            ))}
          </div>
        </li>
      ))}
    </ul>
  );
}

/**
 * The pop-up behind a pipeline row. Three layers: the products on the deal
 * (cases and stage edited in place), products recommended from the menu, and
 * the deal's details. Every change saves as you make it.
 */
export default function DealBubble({ opp, anchor, contacts, initiatives = [], onClose, onChanged, onEmail }) {
  const [full, setFull] = useState(null);
  const [recs, setRecs] = useState(null);
  const [layer, setLayer] = useState('products');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [saved, setSaved] = useState('');

  const loadFull = () => api.getOpportunity(opp.id).then(setFull);
  const loadRecs = () => api.getOpportunityRecommendations(opp.id).then(setRecs).catch(() => setRecs({ ideas: [], has_menu: false }));
  useEffect(() => { loadFull(); loadRecs(); }, [opp.id]); // eslint-disable-line react-hooks/exhaustive-deps

  async function refresh() { await loadFull(); onChanged(); }
  async function saveField(data) {
    await api.updateOpportunity(opp.id, data);
    setSaved('Saved'); setTimeout(() => setSaved(''), 1500);
    await refresh();
  }

  const products = full?.products || [];
  const onDeal = useMemo(() => new Set(products.map(p => p.product_id)), [products]);
  const byMfr = useMemo(() => {
    const m = new Map();
    for (const p of products) { const k = p.manufacturer_name || 'Other'; if (!m.has(k)) m.set(k, []); m.get(k).push(p); }
    return [...m];
  }, [products]);
  const contact = contacts.find(c => c.id === full?.contact_id);
  const acctContacts = contacts.filter(c => c.account_id === opp.account_id);
  const stage = full?.stage || opp.stage;
  const total = full ? products.reduce((s, p) => s + (Number(p.quantity) || 0), 0) || full.annual_cases : opp.annual_cases;

  const LAYERS = [
    ['products', `Products${products.length ? ` · ${products.length}` : ''}`],
    ['recommended', `✦ Recommended${recs?.ideas?.length ? ` · ${recs.ideas.reduce((s, i) => s + i.products.length, 0)}` : ''}`],
    ['details', 'Details'],
  ];

  return (
    <Bubble anchor={anchor} onClose={onClose} width={460} label={`Deal: ${opp.account_name}`}>
      <div className="px-4 pt-3 pb-2 border-b border-gray-100">
        <div className="flex items-start justify-between gap-2 pr-7">
          <div className="min-w-0">
            <Link to={`/accounts/${opp.account_id}`} className="font-display text-base font-bold text-gray-900 hover:text-brand-700 leading-tight">{opp.account_name}</Link>
            <p className="text-xs text-gray-500 mt-0.5">
              {[opp.distributor_name, full?.expected_close_date && `closes ${full.expected_close_date}`].filter(Boolean).join(' · ')}
            </p>
          </div>
          <div className="text-right flex-shrink-0">
            <StagePill stage={stage} />
            <p className="font-display text-lg font-bold text-gray-900 leading-tight mt-0.5">{num(total)} <span className="text-xs font-normal text-gray-500">cs/yr</span></p>
          </div>
        </div>
        {contact && (
          <p className="text-xs text-gray-600 mt-1 flex flex-wrap gap-x-3">
            <span className="font-medium text-gray-800">{contact.first_name} {contact.last_name}{contact.title && <span className="font-normal text-gray-500"> · {contact.title}</span>}</span>
            {(contact.mobile || contact.phone) && <a href={`tel:${contact.mobile || contact.phone}`} className="hover:text-brand-700">{contact.mobile || contact.phone}</a>}
            {contact.email && <a href={`mailto:${contact.email}`} className="hover:text-brand-700">{contact.email}</a>}
          </p>
        )}
        <button onClick={onClose} aria-label="Close" className="absolute top-2 right-2 w-7 h-7 rounded-full text-gray-400 hover:bg-gray-100 hover:text-gray-700">✕</button>
        <div className="mt-2.5 flex gap-1 -mb-px">
          {LAYERS.map(([k, label]) => (
            <button key={k} onClick={() => setLayer(k)}
              className={`text-xs px-2.5 py-1 rounded-full transition-colors ${layer === k ? 'bg-brand-100 text-brand-800 font-semibold' : 'text-gray-500 hover:bg-gray-100'}`}>
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="px-4 py-3">
        {!full && <p className="text-sm text-gray-500 py-4">Loading deal…</p>}

        {full && layer === 'products' && (
          <>
            {byMfr.length ? byMfr.map(([mfr, prods]) => (
              <div key={mfr} className="mb-3">
                <div className="flex items-baseline justify-between mb-1">
                  <p className="text-sm font-semibold text-gray-900">{mfr}</p>
                  <p className="font-mono text-[11px] text-gray-500">{num(prods.reduce((s, p) => s + (Number(p.quantity) || 0), 0))} cs</p>
                </div>
                <ul className="space-y-1.5">{prods.map(p => <SkuLine key={p.id} oppId={opp.id} p={p} onChanged={refresh} />)}</ul>
              </div>
            )) : <p className="text-sm text-gray-500">No products on this deal yet. Add one below, or open ✦ Recommended.</p>}
            <AddProduct oppId={opp.id} onDeal={onDeal} onChanged={async () => { await refresh(); loadRecs(); }} />
          </>
        )}

        {full && layer === 'recommended' && (
          <Recommended oppId={opp.id} recs={recs} reload={loadRecs} onChanged={refresh} />
        )}

        {full && layer === 'details' && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label>Close date</Label>
                <input type="date" className="input text-sm py-1.5" defaultValue={full.expected_close_date || ''}
                  onChange={e => saveField({ expected_close_date: e.target.value || null })} />
              </div>
              <div>
                <Label>Contact</Label>
                <select className="input text-sm py-1.5" value={full.contact_id || ''} onChange={e => saveField({ contact_id: e.target.value ? parseInt(e.target.value) : null })}>
                  <option value="">None</option>
                  {acctContacts.map(c => <option key={c.id} value={c.id}>{c.first_name} {c.last_name}</option>)}
                </select>
              </div>
            </div>
            <div>
              <Label>Notes</Label>
              <textarea rows={3} className="input text-sm" defaultValue={full.notes || ''} placeholder="Anything to remember about this deal"
                onBlur={e => e.target.value !== (full.notes || '') && saveField({ notes: e.target.value })} />
            </div>
            {initiatives.length > 0 && (
              <div>
                <Label>Linked initiative</Label>
                <select className="input text-sm py-1.5" value={full.initiative_id || ''} onChange={e => saveField({ initiative_id: e.target.value || null })}>
                  <option value="">None</option>
                  {initiatives.map(i => <option key={i.id} value={i.id}>{i.distributor_name} · {i.manufacturer_name} · Q{i.quarter} {i.year}</option>)}
                </select>
              </div>
            )}
            <div className="flex items-center justify-between pt-1">
              {confirmDelete ? (
                <span className="text-xs text-gray-700">Delete this deal?{' '}
                  <button className="font-semibold text-red-600 hover:underline" onClick={async () => { await api.deleteOpportunity(opp.id); onChanged(); onClose(); }}>Delete</button>{' '}
                  <button className="text-gray-500 hover:underline" onClick={() => setConfirmDelete(false)}>Keep</button>
                </span>
              ) : (
                <button className="text-xs text-gray-400 hover:text-red-600" onClick={() => setConfirmDelete(true)}>Delete deal</button>
              )}
              <span className="text-xs text-brand-700">{saved}</span>
            </div>
          </div>
        )}
      </div>

      <div className="px-4 py-2.5 border-t border-gray-100 flex items-center justify-between">
        <button onClick={() => onEmail(opp, full, contact)} disabled={!full} className="text-xs font-semibold text-brand-700 hover:underline disabled:opacity-50">✉ Draft follow-up email</button>
        <Link to={`/accounts/${opp.account_id}`} className="text-xs text-gray-500 hover:text-brand-700">Open account →</Link>
      </div>
    </Bubble>
  );
}
