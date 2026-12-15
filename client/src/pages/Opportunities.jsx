import { useState, useEffect, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api';
import DealBubble, { StagePill } from '../components/DealBubble';
import Modal from '../components/Modal';
import EmptyState from '../components/EmptyState';

const STAGES = ['planning', 'in_process', 'won', 'lost'];
const STAGE_LABELS = {
  planning: 'Planning', in_process: 'In Process', won: 'Won', lost: 'Lost',
};
const STAGE_DOT = { planning: 'bg-blue-400', in_process: 'bg-amber-400', won: 'bg-green-500', lost: 'bg-red-400' };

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
  const navigate = useNavigate();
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

  // Pop-ups
  const [showForm, setShowForm] = useState(searchParams.get('account_id') ? true : false);
  const [open, setOpen] = useState(null);       // { opp, anchor } for the deal pop-up
  const [emailFor, setEmailFor] = useState(null); // { opp, full, contact }

  const defaultNew = searchParams.get('account_id') ? { account_id: searchParams.get('account_id') } : {};

  // quiet: refresh in place (after an edit in the deal pop-up) without the loading state,
  // so the row the pop-up points at stays on screen.
  const load = useCallback(async ({ quiet = false } = {}) => {
    if (!quiet) setLoading(true);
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

  const openDeal = (opp, rowEl) => {
    const anchor = rowEl.querySelector('[data-anchor]') || rowEl;
    setOpen(o => (o?.opp.id === opp.id ? null : { opp, anchor }));
  };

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
      className={`px-4 py-3 font-mono text-[10px] uppercase tracking-[0.1em] font-medium text-gray-400 cursor-pointer select-none hover:text-gray-700 text-${align}`}
      onClick={() => handleSort(field)}
    >
      {label}<SortIcon field={field} sortField={sortField} sortDir={sortDir} />
    </th>
  );

  return (
    <div className="p-6 space-y-5 max-w-7xl">
      {/* ── Header ───────────────────────────────────────────────────────── */}
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <p className="font-mono text-[10px] font-medium uppercase tracking-[0.1em] text-gray-500">
            {loading ? '…' : periodLabel}
          </p>
          <h1 className="font-display text-2xl font-bold text-gray-900 mt-0.5">Pipeline</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            {oppRowCount} deals{iniRowCount > 0 ? ` and ${iniRowCount} initiative${iniRowCount !== 1 ? 's' : ''}` : ''}. Click any deal to work on it.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <select value={year} onChange={e => setYear(e.target.value)} className="text-sm rounded-full border border-gray-200 pl-3 pr-8 py-1.5 bg-white text-gray-700 hover:border-gray-300 focus:outline-none focus:ring-2 focus:ring-brand-200">
            {YEARS.map(y => <option key={y} value={y}>{y}</option>)}
          </select>
          <select value={quarter} onChange={e => setQuarter(e.target.value)} className="text-sm rounded-full border border-gray-200 pl-3 pr-8 py-1.5 bg-white text-gray-700 hover:border-gray-300 focus:outline-none focus:ring-2 focus:ring-brand-200">
            {QUARTERS.map(q => <option key={q.value} value={q.value}>{q.label}</option>)}
          </select>
          <select value={filterClient} onChange={e => setFilterClient(e.target.value)} className="text-sm rounded-full border border-gray-200 pl-3 pr-8 py-1.5 bg-white text-gray-700 hover:border-gray-300 focus:outline-none focus:ring-2 focus:ring-brand-200 max-w-[14rem]">
            <option value="">All clients</option>
            {clientOptions.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
      </div>

      {/* ── Stages: click one to filter ───────────────────────────────────── */}
      {pipeline && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {STAGES.map(stage => {
            const s = pipeline.stages.find(x => x.stage === stage) || { count: 0, total_annual_cases: 0 };
            const active = filterStage === stage;
            return (
              <button key={stage} onClick={() => setFilterStage(active ? '' : stage)}
                title={stage === 'won' ? 'Annual Cases Won, the same figure the dashboards show. Not shipped cases.' : `Deals in ${STAGE_LABELS[stage]} closing in this period`}
                className={`text-left rounded-xl border bg-white p-4 shadow-sm transition-all ${active ? 'border-brand-400 ring-2 ring-brand-200' : 'border-gray-200 hover:border-gray-300'}`}>
                <div className="flex items-center gap-1.5">
                  <span className={`w-2 h-2 rounded-full ${STAGE_DOT[stage]}`} />
                  <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-gray-500">{STAGE_LABELS[stage]}</span>
                  {active && <span className="ml-auto text-[10px] font-semibold text-brand-700">FILTERED ✕</span>}
                </div>
                <div className="font-display text-2xl font-bold text-gray-900 mt-1">{s.count}</div>
                <div className="text-xs text-gray-500">{fmt(s.total_annual_cases)} {stage === 'won' ? 'annual cases won' : 'annual cases'}</div>
              </button>
            );
          })}
        </div>
      )}

      {/* ── Deals ────────────────────────────────────────────────────────── */}
      {loading ? (
        <div className="p-8 text-center text-gray-500">Loading…</div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
          {sorted.length === 0 ? (
            <EmptyState icon="📈" title="No deals found" />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-100">
                    <Th field="account_name" label="Operator" />
                    <th className="px-4 py-3 font-mono text-[10px] uppercase tracking-[0.1em] text-gray-400 font-medium text-left">Clients</th>
                    <Th field="stage"        label="Stage" />
                    <Th field="annual_cases" label="Annual cases" align="right" />
                    <Th field="created_at"   label="Created" align="right" />
                    <th className="w-8" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {sorted.map(o => {
                    const isInitiative = o._type === 'initiative';
                    const clients = o.client_names ? o.client_names.split('||') : [];
                    const createdDate = o.created_at ? new Date(o.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '—';
                    const isOpen = open?.opp.id === o.id;
                    const cells = (
                      <>
                        <td className="px-4 py-3" data-anchor>
                          <p className="font-medium text-gray-900">{o.account_name}</p>
                          <p className="text-xs text-gray-500">
                            {[o.contact_name, !isInitiative && o.distributor_name].filter(Boolean).join(' · ') || '\u00a0'}
                          </p>
                          {(isInitiative || o.initiative_id || o.has_initiative > 0) && (
                            <span className="mt-1 inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-violet-50 text-violet-700 ring-1 ring-violet-200">★ Initiative</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {clients.length ? (
                            <div className="flex flex-wrap gap-1 max-w-xs">
                              {clients.slice(0, 3).map((name, i) => (
                                <span key={i} className="text-[11px] px-2 py-0.5 rounded-full bg-gray-50 text-gray-700 ring-1 ring-gray-200">{name}</span>
                              ))}
                              {clients.length > 3 && <span className="text-[11px] text-gray-400 px-1">+{clients.length - 3}</span>}
                            </div>
                          ) : <span className="text-gray-300">—</span>}
                        </td>
                        <td className="px-4 py-3"><StagePill stage={o.stage} /></td>
                        <td className="px-4 py-3 text-right font-display font-semibold text-gray-900">{fmt(o.annual_cases)}</td>
                        <td className="px-4 py-3 text-right text-xs text-gray-500 whitespace-nowrap">{createdDate}</td>
                        <td className="pr-3 text-gray-300 group-hover:text-brand-600">›</td>
                      </>
                    );
                    return isInitiative ? (
                      <tr key={o.id} className="group bg-violet-50/40 hover:bg-violet-50 cursor-pointer"
                        onClick={() => navigate('/distributor-initiatives')}>{cells}</tr>
                    ) : (
                      <tr key={o.id} onClick={e => openDeal(o, e.currentTarget)}
                        className={`group cursor-pointer transition-colors ${isOpen ? 'bg-brand-50' : 'hover:bg-gray-50'}`}>{cells}</tr>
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
      {open && (
        <DealBubble key={open.opp.id} opp={open.opp} anchor={open.anchor} contacts={contacts} initiatives={initiatives}
          onClose={() => setOpen(null)} onChanged={() => load({ quiet: true })}
          onEmail={(opp, full, contact) => { setOpen(null); setEmailFor({ opp, full, contact }); }} />
      )}
      {emailFor && <OppEmailModal opp={emailFor.opp} full={emailFor.full} contact={emailFor.contact} onClose={() => setEmailFor(null)} />}
    </div>
  );
}
