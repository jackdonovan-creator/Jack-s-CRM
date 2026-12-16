import { useState, useEffect, Fragment } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import Modal from '../components/Modal';
import EmptyState from '../components/EmptyState';
import KeyStar from '../components/KeyStar';
import { useUser } from '../context/UserContext';

const KEY_LIMIT = 50;

const ACCOUNT_TYPES = ['restaurant', 'hotel', 'school', 'healthcare', 'catering', 'other'];
const ACCOUNT_STATUSES = ['lead', 'prospect', 'customer', 'inactive'];

const digits = (p) => String(p || '').replace(/[^\d+]/g, '');

/** Tap-to-call / text / email links for the operator's main contact. */
function ReachLinks({ a }) {
  const link = 'inline-flex items-center justify-center w-8 h-8 rounded-full border border-gray-200 text-gray-600 hover:border-brand-600 hover:text-brand-600 hover:bg-brand-50';
  const icon = { width: 15, height: 15, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' };
  if (!a.contact_phone && !a.contact_email) return <span className="text-gray-300">—</span>;
  const who = a.contact_name ? ` ${a.contact_name}` : '';
  return (
    <div>
      <div className="flex items-center gap-1.5">
        {a.contact_phone && (
          <a href={`tel:${digits(a.contact_phone)}`} className={link} title={`Call${who} · ${a.contact_phone}`} aria-label={`Call${who}`}>
            <svg {...icon}><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z" /></svg>
          </a>
        )}
        {a.contact_mobile && (
          <a href={`sms:${digits(a.contact_mobile)}`} className={link} title={`Text${who} · ${a.contact_mobile}`} aria-label={`Text${who}`}>
            <svg {...icon}><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg>
          </a>
        )}
        {a.contact_email && (
          <a href={`mailto:${a.contact_email}`} className={link} title={`Email${who} · ${a.contact_email}`} aria-label={`Email${who}`}>
            <svg {...icon}><rect x="2" y="4" width="20" height="16" rx="2" /><path d="m22 7-10 6L2 7" /></svg>
          </a>
        )}
      </div>
      {a.contact_name && <div className="text-xs text-gray-400 mt-1 truncate max-w-[9rem]">{a.contact_name}</div>}
    </div>
  );
}

function AccountForm({ initial = {}, distributors = [], onSubmit, onCancel }) {
  const [form, setForm] = useState({
    name: '', type: 'restaurant', status: 'prospect', address: '', city: '',
    state: '', zip: '', phone: '', email: '', website: '', annual_revenue: '', notes: '',
    ...initial,
  });

  const set = (k) => (e) => setForm(f => ({ ...f, [k]: e.target.value }));

  const handleSubmit = (e) => {
    e.preventDefault();
    onSubmit({ ...form, annual_revenue: form.annual_revenue ? parseFloat(form.annual_revenue) : null });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid grid-cols-2 gap-4">
        <div className="col-span-2">
          <label className="label">Account Name *</label>
          <input className="input" value={form.name} onChange={set('name')} required />
        </div>
        <div>
          <label className="label">Type</label>
          <select className="input" value={form.type} onChange={set('type')}>
            {ACCOUNT_TYPES.map(t => <option key={t} value={t} className="capitalize">{t.charAt(0).toUpperCase() + t.slice(1)}</option>)}
          </select>
        </div>
        <div>
          <label className="label">Status</label>
          <select className="input" value={form.status} onChange={set('status')}>
            {ACCOUNT_STATUSES.map(s => <option key={s} value={s} className="capitalize">{s.charAt(0).toUpperCase() + s.slice(1)}</option>)}
          </select>
        </div>
        <div className="col-span-2">
          <label className="label">Street Address</label>
          <input className="input" value={form.address || ''} onChange={set('address')} />
        </div>
        <div>
          <label className="label">City</label>
          <input className="input" value={form.city || ''} onChange={set('city')} />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="label">State</label>
            <input className="input" value={form.state || ''} onChange={set('state')} maxLength={2} placeholder="IL" />
          </div>
          <div>
            <label className="label">ZIP</label>
            <input className="input" value={form.zip || ''} onChange={set('zip')} />
          </div>
        </div>
        <div>
          <label className="label">Phone</label>
          <input className="input" type="tel" value={form.phone || ''} onChange={set('phone')} />
        </div>
        <div>
          <label className="label">Email</label>
          <input className="input" type="email" value={form.email || ''} onChange={set('email')} />
        </div>
        <div className="col-span-2">
          <label className="label">Distributor</label>
          <select className="input" value={form.distributor_id || ''} onChange={set('distributor_id')}>
            <option value="">— None —</option>
            {distributors.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </div>
        <div>
          <label className="label">Website</label>
          <input className="input" type="url" value={form.website || ''} onChange={set('website')} placeholder="https://" />
        </div>
        <div>
          <label className="label">Annual Revenue ($)</label>
          <input className="input" type="number" value={form.annual_revenue || ''} onChange={set('annual_revenue')} min="0" />
        </div>
        <div className="col-span-2">
          <label className="label">Notes</label>
          <textarea className="input" rows={3} value={form.notes || ''} onChange={set('notes')} />
        </div>
      </div>
      <div className="flex justify-end gap-3 pt-2">
        <button type="button" className="btn-secondary" onClick={onCancel}>Cancel</button>
        <button type="submit" className="btn-primary">Save Account</button>
      </div>
    </form>
  );
}

export default function Accounts() {
  const { currentUser } = useUser();
  const isRep = currentUser?.role === 'rep';
  const [accounts, setAccounts] = useState([]);
  const [keyOnly, setKeyOnly] = useState(false);
  const [keyBusy, setKeyBusy] = useState(null);
  const [keyError, setKeyError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState('');
  const [filterSegment, setFilterSegment] = useState('');
  const [distributors, setDistributors] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);

  const load = async () => {
    setLoading(true);
    const params = {};
    if (search) params.search = search;
    if (filterType) params.type = filterType;
    if (isRep) params.user_id = currentUser.id;
    const data = await api.getAccounts(params);
    setAccounts(data);
    setLoading(false);
  };

  useEffect(() => { if (currentUser) load(); }, [search, filterType, currentUser?.id]);
  useEffect(() => { api.getDistributors().then(setDistributors).catch(() => {}); }, []);

  const keyCount = accounts.filter(a => a.is_key).length;
  const segments = [...new Set(accounts.map(a => a.segment_label).filter(Boolean))].sort();
  const shown = accounts.filter(a => (!keyOnly || a.is_key) && (!filterSegment || a.segment_label === filterSegment));
  const firstOther = shown.findIndex(a => !a.is_key);
  const hasKeyRows = isRep && shown.some(a => a.is_key);

  const toggleKey = async (a) => {
    setKeyBusy(a.id);
    setKeyError(null);
    try {
      await api.setKeyAccount(a.id, currentUser.id, !a.is_key);
      // Update in place, then re-sort so Key 50 stay on top (alphabetical within each group).
      setAccounts(list => list
        .map(x => x.id === a.id ? { ...x, is_key: !a.is_key } : x)
        .sort((x, y) => (y.is_key - x.is_key) || x.name.localeCompare(y.name)));
    } catch (e) {
      setKeyError(e.message);
    } finally {
      setKeyBusy(null);
    }
  };

  const handleCreate = async (data) => {
    await api.createAccount(data);
    setShowForm(false);
    load();
  };

  const handleUpdate = async (data) => {
    await api.updateAccount(editing.id, data);
    setEditing(null);
    load();
  };

  const handleDelete = async (id) => {
    if (!confirm('Delete this account? All related data will be removed.')) return;
    await api.deleteAccount(id);
    load();
  };

  const fmt = (n) => n ? new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(n) : '—';

  return (
    <div className="p-6">
      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight text-gray-900">Accounts</h1>
        <p className="text-gray-500 text-sm">{accounts.length} accounts</p>
      </div>

      {isRep && (
        <div className="card p-4 mb-5 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4">
          <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
            <span className="text-2xl text-amber-500">★</span>
            <div className="min-w-0">
              <div className="font-display font-semibold text-gray-900">My Key 50 <span className="font-mono text-xs text-gray-500 ml-1">{keyCount} of {KEY_LIMIT}</span></div>
              <div className="text-xs text-gray-500">Operators you know well enough to book an easy appointment. They're listed first and weighted up when you generate leads. Tap ☆ on any operator to add it.</div>
            </div>
          </div>
          <div className="flex items-center gap-4">
          <div className="h-2 flex-1 sm:flex-none sm:w-40 rounded-full bg-gray-100 overflow-hidden" title={`${keyCount} of ${KEY_LIMIT}`}>
            <div className="h-full bg-amber-400" style={{ width: `${Math.min(100, (keyCount / KEY_LIMIT) * 100)}%` }} />
          </div>
          <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer select-none whitespace-nowrap">
            <input type="checkbox" className="rounded border-gray-300" checked={keyOnly} onChange={e => setKeyOnly(e.target.checked)} />
            Key 50 only
          </label>
          </div>
          {keyError && <div className="w-full text-sm text-red-600">{keyError}</div>}
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-wrap gap-3 mb-5">
        <input
          className="input max-w-xs"
          placeholder="Search accounts..."
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
        <select className="input w-auto" value={filterType} onChange={e => setFilterType(e.target.value)}>
          <option value="">All Types</option>
          {ACCOUNT_TYPES.map(t => <option key={t} value={t} className="capitalize">{t.charAt(0).toUpperCase() + t.slice(1)}</option>)}
        </select>
        <select className="input w-auto" value={filterSegment} onChange={e => setFilterSegment(e.target.value)}>
          <option value="">All Segments</option>
          {segments.map(s => <option key={s} value={s}>{s}</option>)}
        </select>
      </div>

      {/* Table */}
      <div className="card overflow-x-auto">
        {loading ? (
          <div className="p-8 text-center text-gray-500">Loading...</div>
        ) : shown.length === 0 ? (
          keyOnly
            ? <EmptyState icon="★" title="Your Key 50 is empty" description="Tap ☆ next to an operator you know well to add it." />
            : <EmptyState icon="🏢" title="No accounts found" description="No accounts match the current filters." />
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200">
                {isRep && <th className="w-10 px-2 py-3"></th>}
                <th className="text-left px-4 py-3 font-medium text-gray-600">Operator</th>
                <th className="hidden md:table-cell text-left px-4 py-3 font-medium text-gray-600">Segment</th>
                <th className="hidden md:table-cell text-left px-4 py-3 font-medium text-gray-600">Distributor</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">Contact</th>
                <th className="hidden md:table-cell text-left px-4 py-3 font-medium text-gray-600">Revenue</th>
                <th className="hidden md:table-cell text-left px-4 py-3 font-medium text-gray-600">Pipeline</th>
                <th className="hidden md:table-cell px-4 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {shown.map((a, i) => (
                <Fragment key={a.id}>
                {hasKeyRows && (i === 0 || i === firstOther) && (
                  <tr className="bg-white border-b border-gray-200">
                    <td colSpan={8} className="px-4 pt-4 pb-2 font-mono text-[11px] uppercase tracking-wider text-gray-500">
                      {a.is_key ? `★ My Key 50 · ${keyCount}` : 'All other operators'}
                    </td>
                  </tr>
                )}
                <tr className={`table-row ${a.is_key && isRep ? 'bg-amber-50/40' : ''}`}>
                  {isRep && (
                    <td className="px-2 py-2 text-center">
                      <KeyStar isKey={a.is_key} busy={keyBusy === a.id} onToggle={() => toggleKey(a)} size="sm" />
                    </td>
                  )}
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Link to={`/accounts/${a.id}`} className="font-medium text-brand-600 hover:underline">{a.name}</Link>
                    </div>
                    <div className="text-xs text-gray-400">{[a.city, a.state].filter(Boolean).join(', ')}</div>
                    {/* Phones: segment and distributor sit under the name so the contact links stay on screen. */}
                    <div className="md:hidden mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                      {a.segment_label && <span className="badge bg-brand-50 text-brand-700">{a.segment_label}</span>}
                      {a.distributor_name && <span className="text-gray-600">{a.distributor_name}</span>}
                    </div>
                    {!isRep && a.key_reps?.length > 0 && (
                      <div className="text-xs text-amber-700 mt-0.5">★ Key 50 for {a.key_reps.join(', ')}</div>
                    )}
                  </td>
                  <td className="hidden md:table-cell px-4 py-3">
                    {a.segment_label
                      ? <span className="badge bg-brand-50 text-brand-700 whitespace-nowrap">{a.segment_label}</span>
                      : <span className="text-gray-300">—</span>}
                  </td>
                  <td className="hidden md:table-cell px-4 py-3 text-gray-700">{a.distributor_name || <span className="text-gray-300">—</span>}</td>
                  <td className="px-4 py-3"><ReachLinks a={a} /></td>
                  <td className="hidden md:table-cell px-4 py-3 text-gray-700">{fmt(a.annual_revenue)}</td>
                  <td className="hidden md:table-cell px-4 py-3 text-gray-700">{a.opportunity_count > 0 ? `${a.opportunity_count} (${fmt(a.pipeline_value)})` : '—'}</td>
                  <td className="hidden md:table-cell px-4 py-3">
                    <div className="flex gap-2 justify-end">
                      <button className="text-gray-400 hover:text-brand-600 text-xs" onClick={() => setEditing(a)}>Edit</button>
                      <button className="text-gray-400 hover:text-red-600 text-xs" onClick={() => handleDelete(a.id)}>Delete</button>
                    </div>
                  </td>
                </tr>
                </Fragment>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {editing && (
        <Modal title={`Edit: ${editing.name}`} onClose={() => setEditing(null)} size="lg">
          <AccountForm initial={editing} distributors={distributors} onSubmit={handleUpdate} onCancel={() => setEditing(null)} />
        </Modal>
      )}
    </div>
  );
}
