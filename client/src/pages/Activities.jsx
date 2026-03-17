import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { ActivityTypeBadge } from '../components/StatusBadge';
import Modal from '../components/Modal';
import EmptyState from '../components/EmptyState';
import VoiceDictateButton from '../components/VoiceDictateButton';

const ACTIVITY_TYPES = ['call', 'visit', 'email', 'demo', 'other'];

function ActivityForm({ initial = {}, accounts = [], contacts = [], opportunities = [], onSubmit, onCancel }) {
  const [form, setForm] = useState({
    type: 'call', subject: '', description: '', outcome: '', duration_minutes: '',
    activity_date: new Date().toISOString().slice(0, 10),
    account_id: '', contact_id: '', opportunity_id: '',
    ...initial,
  });
  const set = k => e => setForm(f => ({ ...f, [k]: e.target.value }));

  const accountContacts = contacts.filter(c => String(c.account_id) === String(form.account_id));
  const accountOpps = opportunities.filter(o => String(o.account_id) === String(form.account_id));

  return (
    <form onSubmit={e => {
      e.preventDefault();
      onSubmit({
        ...form,
        account_id: form.account_id || null,
        contact_id: form.contact_id || null,
        opportunity_id: form.opportunity_id || null,
        duration_minutes: form.duration_minutes ? parseInt(form.duration_minutes) : null,
      });
    }} className="space-y-4">
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="label">Type</label>
          <select className="input" value={form.type} onChange={set('type')}>
            {ACTIVITY_TYPES.map(t => <option key={t} value={t} className="capitalize">{t.charAt(0).toUpperCase() + t.slice(1)}</option>)}
          </select>
        </div>
        <div>
          <label className="label">Date</label>
          <input className="input" type="date" value={form.activity_date} onChange={set('activity_date')} />
        </div>
        <div className="col-span-2">
          <label className="label">Subject *</label>
          <input className="input" value={form.subject} onChange={set('subject')} required />
        </div>
        <div>
          <label className="label">Account</label>
          <select className="input" value={form.account_id || ''} onChange={e => {
            setForm(f => ({ ...f, account_id: e.target.value, contact_id: '', opportunity_id: '' }));
          }}>
            <option value="">— None —</option>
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
          <label className="label">Opportunity</label>
          <select className="input" value={form.opportunity_id || ''} onChange={set('opportunity_id')}>
            <option value="">— None —</option>
            {accountOpps.map(o => <option key={o.id} value={o.id}>{o.title}</option>)}
          </select>
        </div>
        <div>
          <label className="label">Duration (minutes)</label>
          <input className="input" type="number" min="1" value={form.duration_minutes || ''} onChange={set('duration_minutes')} />
        </div>
        <div className="col-span-2">
          <div className="flex items-center justify-between mb-1">
            <label className="label !mb-0">Description / Notes</label>
            <VoiceDictateButton
              onTranscript={text =>
                setForm(f => ({ ...f, description: f.description ? f.description + ' ' + text : text }))
              }
            />
          </div>
          <textarea className="input" rows={3} value={form.description || ''} onChange={set('description')} />
        </div>
        <div className="col-span-2">
          <label className="label">Outcome</label>
          <input className="input" value={form.outcome || ''} onChange={set('outcome')} placeholder="e.g. Sent proposal, Scheduled demo" />
        </div>
      </div>
      <div className="flex justify-end gap-3">
        <button type="button" className="btn-secondary" onClick={onCancel}>Cancel</button>
        <button type="submit" className="btn-primary">Save Activity</button>
      </div>
    </form>
  );
}

export default function Activities() {
  const [activities, setActivities] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [opps, setOpps] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterType, setFilterType] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);

  const load = async () => {
    setLoading(true);
    const params = {};
    if (filterType) params.type = filterType;
    const [a, accs, c, o] = await Promise.all([
      api.getActivities(params),
      api.getAccounts(),
      api.getContacts(),
      api.getOpportunities(),
    ]);
    setActivities(a);
    setAccounts(accs);
    setContacts(c);
    setOpps(o);
    setLoading(false);
  };

  useEffect(() => { load(); }, [filterType]);

  const handleCreate = async (data) => {
    await api.createActivity(data);
    setShowForm(false);
    load();
  };

  const handleUpdate = async (data) => {
    await api.updateActivity(editing.id, data);
    setEditing(null);
    load();
  };

  const handleDelete = async (id) => {
    if (!confirm('Delete this activity?')) return;
    await api.deleteActivity(id);
    load();
  };

  // Group by date
  const grouped = {};
  activities.forEach(a => {
    const d = a.activity_date;
    if (!grouped[d]) grouped[d] = [];
    grouped[d].push(a);
  });
  const dates = Object.keys(grouped).sort((a, b) => b.localeCompare(a));

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Activities</h1>
          <p className="text-gray-500 text-sm">{activities.length} activities</p>
        </div>
        <button className="btn-primary" onClick={() => setShowForm(true)}>+ Log Activity</button>
      </div>

      <div className="flex gap-3 mb-5">
        <select className="input w-auto" value={filterType} onChange={e => setFilterType(e.target.value)}>
          <option value="">All Types</option>
          {ACTIVITY_TYPES.map(t => <option key={t} value={t} className="capitalize">{t.charAt(0).toUpperCase() + t.slice(1)}</option>)}
        </select>
      </div>

      {loading ? (
        <div className="p-8 text-center text-gray-500">Loading...</div>
      ) : activities.length === 0 ? (
        <EmptyState icon="📝" title="No activities logged" description="Track calls, visits, emails, and more."
          action={<button className="btn-primary" onClick={() => setShowForm(true)}>+ Log Activity</button>} />
      ) : (
        <div className="space-y-6">
          {dates.map(date => (
            <div key={date}>
              <h3 className="text-sm font-semibold text-gray-500 mb-3 flex items-center gap-2">
                <span className="bg-gray-200 text-gray-700 px-2 py-0.5 rounded">{date}</span>
                <span className="text-gray-300 font-normal">({grouped[date].length})</span>
              </h3>
              <div className="space-y-2">
                {grouped[date].map(a => (
                  <div key={a.id} className="card p-4 flex gap-4">
                    <div className="w-10 h-10 bg-gray-100 rounded-full flex items-center justify-center text-xl flex-shrink-0">
                      {{'call':'📞','visit':'🚗','email':'✉️','demo':'🎯'}[a.type] || '📌'}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between">
                        <div>
                          <span className="font-medium text-gray-900">{a.subject}</span>
                          <ActivityTypeBadge type={a.type} />
                          {a.duration_minutes && <span className="ml-2 text-xs text-gray-400">{a.duration_minutes}min</span>}
                        </div>
                        <div className="flex gap-2 ml-4 flex-shrink-0">
                          <button className="text-gray-400 hover:text-brand-600 text-xs" onClick={() => setEditing(a)}>Edit</button>
                          <button className="text-gray-400 hover:text-red-600 text-xs" onClick={() => handleDelete(a.id)}>Delete</button>
                        </div>
                      </div>
                      <div className="mt-1 text-xs text-gray-500 flex gap-3">
                        {a.account_name && (
                          <Link to={`/accounts/${a.account_id}`} className="text-brand-600 hover:underline">{a.account_name}</Link>
                        )}
                        {a.contact_name && <span>{a.contact_name}</span>}
                        {a.opportunity_title && <span>· {a.opportunity_title}</span>}
                      </div>
                      {a.description && <p className="mt-2 text-sm text-gray-600">{a.description}</p>}
                      {a.outcome && <p className="mt-1 text-sm font-medium text-brand-700">Outcome: {a.outcome}</p>}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {showForm && (
        <Modal title="Log Activity" onClose={() => setShowForm(false)} size="lg">
          <ActivityForm accounts={accounts} contacts={contacts} opportunities={opps} onSubmit={handleCreate} onCancel={() => setShowForm(false)} />
        </Modal>
      )}
      {editing && (
        <Modal title="Edit Activity" onClose={() => setEditing(null)} size="lg">
          <ActivityForm initial={editing} accounts={accounts} contacts={contacts} opportunities={opps} onSubmit={handleUpdate} onCancel={() => setEditing(null)} />
        </Modal>
      )}
    </div>
  );
}
