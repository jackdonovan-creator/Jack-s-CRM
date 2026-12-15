import { useState, useEffect, useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api';
import { useUser } from '../context/UserContext';
import { useIsMobile } from '../hooks/useIsMobile';
import Modal from '../components/Modal';
import { Stat } from '../components/samples/shared';

// New client pipeline: manufacturers the agency is working to sign.

export const STAGE_STYLE = {
  prospecting: { cls: 'bg-gray-100 text-gray-700',     bar: '#9CA3AF' },
  contacted:   { cls: 'bg-sky-50 text-sky-700',         bar: '#7AA7C7' },
  meeting:     { cls: 'bg-indigo-50 text-indigo-700',   bar: '#7C83C9' },
  proposal:    { cls: 'bg-amber-50 text-amber-800',     bar: '#C99A3B' },
  negotiating: { cls: 'bg-brand-100 text-brand-800',    bar: '#3B8060' },
  signed:      { cls: 'bg-green-100 text-green-800',    bar: '#2E844A' },
  lost:        { cls: 'bg-red-50 text-red-700',         bar: '#BA0517' },
};

export function money(n, { exact = false } = {}) {
  if (n == null || n === '') return '—';
  const v = Number(n);
  if (exact) return v.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  if (Math.abs(v) >= 1e9) return `$${(v / 1e9).toFixed(1).replace(/\.0$/, '')}B`;
  if (Math.abs(v) >= 1e6) return `$${(v / 1e6).toFixed(1).replace(/\.0$/, '')}M`;
  if (Math.abs(v) >= 1e3) return `$${Math.round(v / 1e3)}K`;
  return `$${Math.round(v)}`;
}

const shortDate = (d) => d ? new Date(`${d.slice(0, 10)}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '';
const EDIT_ROLES = ['business_developer', 'ceo', 'manager'];

function StagePill({ stage, stages }) {
  const label = stages.find(s => s.key === stage)?.label || stage;
  return <span className={`badge ${STAGE_STYLE[stage]?.cls || ''}`}>{label}</span>;
}

function NextStep({ p }) {
  if (!p.next_step && !p.next_step_date) return <span className="text-gray-400">No next step</span>;
  return (
    <span className={p.next_step_overdue ? 'text-red-700 font-semibold' : 'text-gray-600'}>
      {p.next_step_date && <span className="font-mono text-[11px] uppercase mr-1">{p.next_step_overdue ? 'Overdue ' : ''}{shortDate(p.next_step_date)}</span>}
      {p.next_step}
    </span>
  );
}

function ProspectCard({ p, onOpen }) {
  return (
    <button onClick={() => onOpen(p)} className="card w-full text-left p-3 hover:shadow-md hover:border-brand-300 transition-all">
      <div className="font-semibold text-gray-900 leading-snug">{p.company}</div>
      <div className="text-xs text-gray-500 truncate">{p.category}{p.hq_city ? ` · ${p.hq_city}` : ''}</div>
      <div className="flex items-baseline justify-between mt-2">
        <div>
          <div className="font-mono text-[10px] uppercase tracking-wide text-gray-400">Annual revenue</div>
          <div className="font-bold text-gray-900">{money(p.annual_revenue)}</div>
        </div>
        <div className="text-right">
          <div className="font-mono text-[10px] uppercase tracking-wide text-gray-400">Commission/yr</div>
          <div className="font-semibold text-brand-700">{money(p.est_commission)}</div>
        </div>
      </div>
      <div className="text-xs mt-2 line-clamp-2"><NextStep p={p} /></div>
    </button>
  );
}

const EMPTY = {
  company: '', category: '', hq_city: '', website: '', contact_name: '', contact_title: '', contact_email: '', contact_phone: '',
  annual_revenue: '', est_agency_sales: '', commission_rate: 5, stage: 'prospecting', probability: '', source: '',
  next_step: '', next_step_date: '', expected_close: '', last_contact_at: '', notes: '', lost_reason: '',
};

function Field({ label, children, className = '' }) {
  return <label className={`block ${className}`}><span className="label">{label}</span>{children}</label>;
}

function ProspectModal({ prospect, meta, canEdit, userId, onClose, onSaved }) {
  const isNew = !prospect.id;
  const [f, setF] = useState(() => {
    const base = { ...EMPTY };
    for (const k of Object.keys(EMPTY)) if (prospect[k] != null) base[k] = prospect[k];
    // Show the probability field empty when it's just the stage default.
    if (!isNew && prospect.probability === meta.stages.find(s => s.key === prospect.stage)?.probability) base.probability = '';
    return base;
  });
  const [mode, setMode] = useState(null); // 'sign' | 'lose'
  const [tier, setTier] = useState('3');
  const [addMfr, setAddMfr] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k) => (e) => setF(prev => ({ ...prev, [k]: e.target.value }));

  const commission = f.est_agency_sales && f.commission_rate ? Number(String(f.est_agency_sales).replace(/[$,]/g, '')) * Number(f.commission_rate) / 100 : null;
  const closed = ['signed', 'lost'].includes(prospect.stage);

  const run = async (fn) => {
    setBusy(true); setError('');
    try { await fn(); onSaved(); } catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  const save = () => run(() => isNew
    ? api.createProspect({ ...f, user_id: userId })
    : api.updateProspect(prospect.id, { ...f, user_id: userId }));
  const sign = () => run(() => api.signProspect(prospect.id, { user_id: userId, tier, add_manufacturer: addMfr }));
  const lose = () => run(() => api.updateProspect(prospect.id, { stage: 'lost', lost_reason: f.lost_reason, user_id: userId }));
  const reopen = () => run(() => api.updateProspect(prospect.id, { stage: 'negotiating', user_id: userId }));
  const remove = () => run(() => api.deleteProspect(prospect.id, userId));

  const input = (k, props = {}) => <input className="input" value={f[k] ?? ''} onChange={set(k)} disabled={!canEdit} {...props} />;

  return (
    <Modal title={isNew ? 'Add a prospect' : prospect.company} onClose={onClose} size="lg">
      {!isNew && (
        <div className="flex flex-wrap items-center gap-2 mb-4 text-sm">
          <StagePill stage={prospect.stage} stages={meta.stages} />
          {prospect.stage === 'signed' && <span className="text-gray-600">Signed {shortDate(prospect.signed_at)}{prospect.manufacturer_id && <> · <Link to="/manufacturers" className="text-brand-700 hover:underline">in Manufacturers as {prospect.manufacturer_name}</Link></>}</span>}
          {prospect.stage === 'lost' && <span className="text-gray-600">Lost {shortDate(prospect.lost_at)}{prospect.lost_reason ? ` · ${prospect.lost_reason}` : ''}</span>}
          {prospect.owner_name && <span className="text-gray-500">· Owner: {prospect.owner_name}</span>}
        </div>
      )}

      <div className="grid sm:grid-cols-2 gap-3">
        <Field label="Company *">{input('company', { placeholder: 'Manufacturer name' })}</Field>
        <Field label="Category">{input('category', { placeholder: 'e.g. Frozen appetizers' })}</Field>
        <Field label="Headquarters">{input('hq_city', { placeholder: 'City, ST' })}</Field>
        <Field label="Website">{input('website')}</Field>
      </div>

      <div className="font-mono text-[11px] uppercase tracking-wide text-gray-400 mt-5 mb-2">Money</div>
      <div className="grid sm:grid-cols-3 gap-3">
        <Field label="Company annual revenue ($)">{input('annual_revenue', { inputMode: 'decimal', placeholder: '38000000' })}</Field>
        <Field label="Est. sales through us / yr ($)">{input('est_agency_sales', { inputMode: 'decimal', placeholder: '1400000' })}</Field>
        <Field label="Commission rate (%)">{input('commission_rate', { inputMode: 'decimal' })}</Field>
      </div>
      <p className="text-xs text-gray-500 mt-1.5">
        Est. commission if signed: <span className="font-semibold text-gray-800">{commission ? money(commission, { exact: true }) : '—'}</span> a year
      </p>

      <div className="font-mono text-[11px] uppercase tracking-wide text-gray-400 mt-5 mb-2">Status</div>
      <div className="grid sm:grid-cols-3 gap-3">
        {!closed && (
          <Field label="Stage">
            <select className="input" value={f.stage} onChange={set('stage')} disabled={!canEdit}>
              {meta.stages.filter(s => s.key !== 'signed' && s.key !== 'lost').map(s => <option key={s.key} value={s.key}>{s.label}</option>)}
            </select>
          </Field>
        )}
        {!closed && <Field label="Chance of signing (%)">{input('probability', { inputMode: 'numeric', placeholder: `${meta.stages.find(s => s.key === f.stage)?.probability ?? ''} (stage default)` })}</Field>}
        <Field label="Source">
          <select className="input" value={f.source ?? ''} onChange={set('source')} disabled={!canEdit}>
            <option value="">—</option>
            {meta.sources.map(s => <option key={s}>{s}</option>)}
          </select>
        </Field>
        {!closed && <Field label="Next step" className="sm:col-span-2">{input('next_step')}</Field>}
        {!closed && <Field label="Next step date">{input('next_step_date', { type: 'date' })}</Field>}
        <Field label="Expected close">{input('expected_close', { type: 'date' })}</Field>
        <Field label="Last contact">{input('last_contact_at', { type: 'date' })}</Field>
      </div>

      <div className="font-mono text-[11px] uppercase tracking-wide text-gray-400 mt-5 mb-2">Contact</div>
      <div className="grid sm:grid-cols-2 gap-3">
        <Field label="Name">{input('contact_name')}</Field>
        <Field label="Title">{input('contact_title')}</Field>
        <Field label="Email">{input('contact_email', { type: 'email' })}</Field>
        <Field label="Phone">{input('contact_phone', { type: 'tel' })}</Field>
      </div>

      <Field label="Notes" className="mt-3">
        <textarea className="input min-h-[80px]" value={f.notes ?? ''} onChange={set('notes')} disabled={!canEdit} />
      </Field>

      {mode === 'sign' && (
        <div className="mt-4 rounded-xl border border-green-200 bg-green-50 p-3 space-y-2 text-sm">
          <div className="font-semibold text-green-900">Mark {prospect.company} as signed</div>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={addMfr} onChange={e => setAddMfr(e.target.checked)} />
            Add to Manufacturers so reps can start selling the line
          </label>
          {addMfr && (
            <label className="flex items-center gap-2">Tier
              <select className="input w-auto py-1" value={tier} onChange={e => setTier(e.target.value)}>
                <option value="KH">KH</option><option value="1">Tier 1</option><option value="2">Tier 2</option><option value="3">Tier 3</option>
              </select>
            </label>
          )}
          <div className="flex gap-2"><button className="btn-primary" disabled={busy} onClick={sign}>Confirm signed</button><button className="btn-secondary" onClick={() => setMode(null)}>Cancel</button></div>
        </div>
      )}
      {mode === 'lose' && (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 space-y-2 text-sm">
          <div className="font-semibold text-red-900">Mark {prospect.company} as lost</div>
          <input className="input" placeholder="Why? (e.g. stayed with current broker)" value={f.lost_reason ?? ''} onChange={set('lost_reason')} />
          <div className="flex gap-2"><button className="btn-danger" disabled={busy} onClick={lose}>Confirm lost</button><button className="btn-secondary" onClick={() => setMode(null)}>Cancel</button></div>
        </div>
      )}

      {error && <div className="mt-3 text-sm text-red-700">{error}</div>}

      {canEdit && !mode && (
        <div className="flex flex-wrap items-center gap-2 mt-5 pt-4 border-t border-gray-100">
          <button className="btn-primary" disabled={busy || !f.company} onClick={save}>{isNew ? 'Add prospect' : 'Save'}</button>
          {!isNew && !closed && <button className="btn-secondary" onClick={() => setMode('sign')}>✓ Signed</button>}
          {!isNew && !closed && <button className="btn-secondary" onClick={() => setMode('lose')}>Lost</button>}
          {!isNew && closed && <button className="btn-secondary" disabled={busy} onClick={reopen}>Reopen</button>}
          {!isNew && <button className="ml-auto text-sm text-gray-400 hover:text-red-700" disabled={busy} onClick={() => { if (window.confirm(`Delete ${prospect.company}?`)) remove(); }}>Delete</button>}
        </div>
      )}
      {!canEdit && <p className="mt-4 text-xs text-gray-500">Only business development, the CEO or a manager can change prospects.</p>}
    </Modal>
  );
}

export default function BusinessDevelopment() {
  const { currentUser } = useUser();
  const isMobile = useIsMobile();
  const year = String(new Date().getFullYear() > 2026 ? new Date().getFullYear() : 2026);
  const [meta, setMeta] = useState(null);
  const [rows, setRows] = useState(null);
  const [summary, setSummary] = useState(null);
  const [view, setView] = useState(null);
  const [open, setOpen] = useState(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const canEdit = EDIT_ROLES.includes(currentUser?.role);

  const load = useCallback(() => {
    api.getProspects().then(setRows);
    api.getProspectSummary({ year }).then(setSummary);
  }, [year]);
  useEffect(() => { api.getProspectMeta().then(setMeta); load(); }, [load]);
  // Opened from the top-bar search: show that prospect.
  const wanted = searchParams.get('q');
  useEffect(() => {
    if (!wanted || !rows) return;
    const hit = rows.find(r => r.company === wanted);
    if (hit) setOpen(hit);
    setSearchParams({}, { replace: true });
  }, [wanted, rows, setSearchParams]);

  if (!meta || !rows || !summary) return <div className="p-8 text-center text-gray-500">Loading pipeline…</div>;
  const mode = view || (isMobile ? 'list' : 'board');
  const openStages = meta.stages.filter(s => !['signed', 'lost'].includes(s.key));
  const openRows = rows.filter(r => openStages.some(s => s.key === r.stage));
  const closedRows = rows.filter(r => ['signed', 'lost'].includes(r.stage))
    .sort((a, b) => (b.signed_at || b.lost_at || '').localeCompare(a.signed_at || a.lost_at || ''));
  const o = summary.open;

  return (
    <div className="p-4 md:p-6 space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-gray-900">New client pipeline</h1>
          <p className="text-sm text-gray-500">Manufacturers we're working to sign, what they're worth, and what's next.</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-gray-200 bg-white p-0.5 text-sm">
            {['board', 'list'].map(v => (
              <button key={v} onClick={() => setView(v)} className={`px-3 py-1 rounded-md capitalize ${mode === v ? 'bg-brand-100 text-brand-800 font-semibold' : 'text-gray-600'}`}>{v}</button>
            ))}
          </div>
          {canEdit && <button className="btn-primary" onClick={() => setOpen({})}>+ Add prospect</button>}
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <Stat label="Open prospects" value={o.count} sub={o.overdue_next_steps ? `${o.overdue_next_steps} next step${o.overdue_next_steps === 1 ? '' : 's'} overdue` : 'All next steps on time'} tone={o.overdue_next_steps ? 'amber' : undefined} />
        <Stat label="Pipeline revenue" value={money(o.annual_revenue)} sub="Combined annual revenue" />
        <div className="hidden md:block"><Stat label="Commission if all sign" value={money(o.est_commission)} sub={`${money(o.est_agency_sales)} in sales through us`} tone="blue" /></div>
        <Stat label="Weighted commission" value={money(o.weighted_commission)} sub="By chance of signing" tone="blue" />
        <Stat label={`Signed in ${year}`} value={summary.signed.count} sub={`${money(summary.signed.annual_revenue)} revenue · ${money(summary.signed.est_commission)}/yr`} tone="green" />
      </div>

      {mode === 'board' ? (
        <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(${openStages.length}, minmax(200px, 1fr))`, overflowX: 'auto' }}>
          {openStages.map(s => {
            const items = openRows.filter(r => r.stage === s.key);
            const st = summary.by_stage.find(b => b.stage === s.key);
            return (
              <div key={s.key} className="min-w-0">
                <div className="flex items-center justify-between mb-2 px-1">
                  <span className="font-mono text-[11px] uppercase tracking-wide text-gray-500">{s.label} · {items.length}</span>
                  <span className="text-xs text-gray-500">{money(st?.annual_revenue)}</span>
                </div>
                <div className="h-1 rounded-full mb-2" style={{ background: STAGE_STYLE[s.key].bar }} />
                <div className="space-y-2">
                  {items.map(p => <ProspectCard key={p.id} p={p} onOpen={setOpen} />)}
                  {!items.length && <div className="text-xs text-gray-400 px-1 py-4 text-center border border-dashed border-gray-200 rounded-lg">None</div>}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="font-mono text-[11px] uppercase tracking-wide text-gray-500 border-b border-gray-100 bg-gray-50">
                <th className="text-left px-4 py-2 font-medium">Manufacturer</th>
                <th className="text-left px-3 py-2 font-medium">Stage</th>
                <th className="text-right px-3 py-2 font-medium">Annual revenue</th>
                <th className="text-right px-3 py-2 font-medium hidden md:table-cell">Commission/yr</th>
                <th className="text-left px-3 py-2 font-medium hidden md:table-cell">Next step</th>
              </tr>
            </thead>
            <tbody>
              {openRows.map(p => (
                <tr key={p.id} onClick={() => setOpen(p)} className="border-b border-gray-50 hover:bg-gray-50 cursor-pointer">
                  <td className="px-4 py-2.5">
                    <div className="font-semibold text-gray-900">{p.company}</div>
                    <div className="text-xs text-gray-500">{p.category}</div>
                    <div className="text-xs md:hidden mt-0.5"><NextStep p={p} /></div>
                  </td>
                  <td className="px-3 py-2.5"><StagePill stage={p.stage} stages={meta.stages} /><div className="text-[11px] text-gray-400 mt-0.5">{p.probability}%</div></td>
                  <td className="px-3 py-2.5 text-right font-semibold">{money(p.annual_revenue)}</td>
                  <td className="px-3 py-2.5 text-right text-brand-700 hidden md:table-cell">{money(p.est_commission)}</td>
                  <td className="px-3 py-2.5 text-xs hidden md:table-cell max-w-xs"><NextStep p={p} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="card overflow-x-auto">
        <div className="px-4 py-2.5 border-b border-gray-100 bg-gray-50 flex items-center justify-between">
          <h3 className="font-semibold text-gray-800 text-sm">Signed and lost</h3>
          {summary.win_rate != null && <span className="text-xs text-gray-500">{summary.win_rate}% win rate in {year}</span>}
        </div>
        <table className="w-full text-sm">
          <tbody>
            {closedRows.map(p => (
              <tr key={p.id} onClick={() => setOpen(p)} className="border-b border-gray-50 hover:bg-gray-50 cursor-pointer">
                <td className="px-4 py-2.5"><div className="font-semibold text-gray-900">{p.company}</div><div className="text-xs text-gray-500">{p.category}</div></td>
                <td className="px-3 py-2.5"><StagePill stage={p.stage} stages={meta.stages} /><div className="text-[11px] text-gray-500 mt-0.5">{shortDate(p.signed_at || p.lost_at)}</div></td>
                <td className="px-3 py-2.5 text-right font-semibold">{money(p.annual_revenue)}</td>
                <td className="px-3 py-2.5 text-xs text-gray-600 hidden md:table-cell">{p.stage === 'lost' ? p.lost_reason : p.est_commission ? `${money(p.est_commission)} commission/yr` : ''}</td>
              </tr>
            ))}
            {!closedRows.length && <tr><td className="px-4 py-4 text-gray-400 text-center">Nothing signed or lost yet.</td></tr>}
          </tbody>
        </table>
      </div>

      {open && (
        <ProspectModal
          prospect={open} meta={meta} canEdit={canEdit} userId={currentUser?.id}
          onClose={() => setOpen(null)} onSaved={() => { setOpen(null); load(); }}
        />
      )}
    </div>
  );
}
