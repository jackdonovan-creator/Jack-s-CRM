import { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api';
import { StageBadge } from '../components/StatusBadge';
import Modal from '../components/Modal';
import EmptyState from '../components/EmptyState';

const STAGES = ['prospecting', 'discovery', 'proposal', 'negotiation', 'closed_won', 'closed_lost'];
const STAGE_LABELS = {
  prospecting: 'Prospecting', discovery: 'Discovery', proposal: 'Proposal',
  negotiation: 'Negotiation', closed_won: 'Closed Won', closed_lost: 'Closed Lost',
};

const STAGE_PROB = { prospecting: 10, discovery: 20, proposal: 50, negotiation: 75, closed_won: 100, closed_lost: 0 };

function OppForm({ initial = {}, accounts = [], contacts = [], onSubmit, onCancel }) {
  const [form, setForm] = useState({
    title: '', account_id: '', contact_id: '', stage: 'prospecting',
    value: '', probability: 10, expected_close_date: '', notes: '',
    ...initial,
  });
  const set = k => e => {
    const val = e.target.value;
    if (k === 'stage') {
      setForm(f => ({ ...f, stage: val, probability: STAGE_PROB[val] ?? f.probability }));
    } else {
      setForm(f => ({ ...f, [k]: val }));
    }
  };

  const accountContacts = contacts.filter(c => String(c.account_id) === String(form.account_id));

  return (
    <form onSubmit={e => {
      e.preventDefault();
      onSubmit({
        ...form,
        account_id: form.account_id || null,
        contact_id: form.contact_id || null,
        value: form.value ? parseFloat(form.value) : null,
        probability: parseInt(form.probability),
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
          <label className="label">Probability (%)</label>
          <input className="input" type="number" min="0" max="100" value={form.probability} onChange={set('probability')} />
        </div>
        <div>
          <label className="label">Value ($)</label>
          <input className="input" type="number" min="0" step="0.01" value={form.value || ''} onChange={set('value')} />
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

export default function Opportunities() {
  const [searchParams] = useSearchParams();
  const [opps, setOpps] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [pipeline, setPipeline] = useState(null);
  const [loading, setLoading] = useState(true);
  const [filterStage, setFilterStage] = useState('');
  const [showForm, setShowForm] = useState(searchParams.get('account_id') ? true : false);
  const [editing, setEditing] = useState(null);
  const [view, setView] = useState('list');

  const defaultNew = searchParams.get('account_id') ? { account_id: searchParams.get('account_id') } : {};

  const load = async () => {
    setLoading(true);
    const params = {};
    if (filterStage) params.stage = filterStage;
    const [o, a, c, p] = await Promise.all([
      api.getOpportunities(params),
      api.getAccounts(),
      api.getContacts(),
      api.getPipeline(),
    ]);
    setOpps(o);
    setAccounts(a);
    setContacts(c);
    setPipeline(p);
    setLoading(false);
  };

  useEffect(() => { load(); }, [filterStage]);

  const handleCreate = async (data) => {
    await api.createOpportunity(data);
    setShowForm(false);
    load();
  };

  const handleUpdate = async (data) => {
    await api.updateOpportunity(editing.id, data);
    setEditing(null);
    load();
  };

  const handleDelete = async (id) => {
    if (!confirm('Delete this opportunity?')) return;
    await api.deleteOpportunity(id);
    load();
  };

  const fmt = (n) => n != null ? new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(n) : '—';

  // Group by stage for kanban
  const byStage = {};
  STAGES.forEach(s => { byStage[s] = opps.filter(o => o.stage === s); });

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Pipeline</h1>
          {pipeline && (
            <p className="text-gray-500 text-sm">
              {opps.length} opportunities · Weighted: {fmt(pipeline.weighted_pipeline)}
            </p>
          )}
        </div>
        <div className="flex gap-3">
          <div className="flex bg-gray-100 rounded-lg p-0.5">
            <button onClick={() => setView('list')} className={`px-3 py-1.5 text-sm rounded-md transition-colors ${view === 'list' ? 'bg-white shadow-sm font-medium' : 'text-gray-600'}`}>List</button>
            <button onClick={() => setView('kanban')} className={`px-3 py-1.5 text-sm rounded-md transition-colors ${view === 'kanban' ? 'bg-white shadow-sm font-medium' : 'text-gray-600'}`}>Kanban</button>
          </div>
          <button className="btn-primary" onClick={() => setShowForm(true)}>+ New Opportunity</button>
        </div>
      </div>

      {/* Pipeline summary */}
      {pipeline && (
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-3 mb-6">
          {pipeline.stages.filter(s => s.stage !== 'closed_lost').map(s => (
            <div key={s.stage} className="card p-3 text-center">
              <div className="text-lg font-bold text-gray-900">{s.count}</div>
              <div className="text-xs text-gray-500 mt-0.5">{STAGE_LABELS[s.stage]}</div>
              <div className="text-xs font-medium text-brand-600 mt-0.5">{fmt(s.total_value)}</div>
            </div>
          ))}
        </div>
      )}

      {/* Filters (list view) */}
      {view === 'list' && (
        <div className="flex gap-3 mb-5">
          <select className="input w-auto" value={filterStage} onChange={e => setFilterStage(e.target.value)}>
            <option value="">All Stages</option>
            {STAGES.map(s => <option key={s} value={s}>{STAGE_LABELS[s]}</option>)}
          </select>
        </div>
      )}

      {loading ? (
        <div className="p-8 text-center text-gray-500">Loading...</div>
      ) : view === 'list' ? (
        <div className="card overflow-hidden">
          {opps.length === 0 ? (
            <EmptyState icon="📈" title="No opportunities found"
              action={<button className="btn-primary" onClick={() => setShowForm(true)}>+ New Opportunity</button>} />
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200">
                  <th className="text-left px-4 py-3 font-medium text-gray-600">Opportunity</th>
                  <th className="text-left px-4 py-3 font-medium text-gray-600">Account</th>
                  <th className="text-left px-4 py-3 font-medium text-gray-600">Stage</th>
                  <th className="text-left px-4 py-3 font-medium text-gray-600">Value</th>
                  <th className="text-left px-4 py-3 font-medium text-gray-600">Close Date</th>
                  <th className="text-left px-4 py-3 font-medium text-gray-600">Prob %</th>
                  <th className="px-4 py-3"></th>
                </tr>
              </thead>
              <tbody>
                {opps.map(o => (
                  <tr key={o.id} className="table-row">
                    <td className="px-4 py-3">
                      <Link to={`/opportunities/${o.id}`} className="font-medium text-brand-600 hover:underline">{o.title}</Link>
                      {o.contact_name && <div className="text-xs text-gray-400">{o.contact_name}</div>}
                    </td>
                    <td className="px-4 py-3">
                      <Link to={`/accounts/${o.account_id}`} className="text-gray-700 hover:text-brand-600">{o.account_name}</Link>
                    </td>
                    <td className="px-4 py-3"><StageBadge stage={o.stage} /></td>
                    <td className="px-4 py-3 font-medium">{fmt(o.value)}</td>
                    <td className="px-4 py-3 text-gray-600">{o.expected_close_date || '—'}</td>
                    <td className="px-4 py-3 text-gray-600">{o.probability}%</td>
                    <td className="px-4 py-3">
                      <div className="flex gap-2 justify-end">
                        <button className="text-gray-400 hover:text-brand-600 text-xs" onClick={() => setEditing(o)}>Edit</button>
                        <button className="text-gray-400 hover:text-red-600 text-xs" onClick={() => handleDelete(o.id)}>Delete</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      ) : (
        /* Kanban view */
        <div className="flex gap-4 overflow-x-auto pb-4">
          {STAGES.filter(s => s !== 'closed_lost').map(stage => (
            <div key={stage} className="flex-shrink-0 w-72">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-semibold text-sm text-gray-700">{STAGE_LABELS[stage]}</h3>
                <span className="text-xs text-gray-400 bg-gray-100 rounded-full px-2 py-0.5">
                  {byStage[stage].length} · {fmt(byStage[stage].reduce((s, o) => s + (o.value || 0), 0))}
                </span>
              </div>
              <div className="space-y-2">
                {byStage[stage].map(o => (
                  <div key={o.id} className="card p-3">
                    <Link to={`/opportunities/${o.id}`} className="text-sm font-medium text-brand-600 hover:underline block">{o.title}</Link>
                    <div className="text-xs text-gray-500 mt-1">{o.account_name}</div>
                    <div className="flex items-center justify-between mt-2">
                      <span className="text-sm font-semibold">{fmt(o.value)}</span>
                      <span className="text-xs text-gray-400">{o.expected_close_date || 'No date'}</span>
                    </div>
                  </div>
                ))}
                {byStage[stage].length === 0 && (
                  <div className="text-center text-gray-400 text-xs py-6 border-2 border-dashed border-gray-200 rounded-lg">
                    No deals
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {showForm && (
        <Modal title="New Opportunity" onClose={() => setShowForm(false)} size="lg">
          <OppForm initial={defaultNew} accounts={accounts} contacts={contacts} onSubmit={handleCreate} onCancel={() => setShowForm(false)} />
        </Modal>
      )}
      {editing && (
        <Modal title="Edit Opportunity" onClose={() => setEditing(null)} size="lg">
          <OppForm initial={editing} accounts={accounts} contacts={contacts} onSubmit={handleUpdate} onCancel={() => setEditing(null)} />
        </Modal>
      )}
    </div>
  );
}
