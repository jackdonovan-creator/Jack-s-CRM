import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { AccountStatusBadge, AccountTypeBadge } from '../components/StatusBadge';
import Modal from '../components/Modal';
import EmptyState from '../components/EmptyState';

const ACCOUNT_TYPES = ['restaurant', 'hotel', 'school', 'healthcare', 'catering', 'other'];
const ACCOUNT_STATUSES = ['lead', 'prospect', 'customer', 'inactive'];

function AccountForm({ initial = {}, accounts = [], onSubmit, onCancel }) {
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
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);

  const load = async () => {
    setLoading(true);
    const params = {};
    if (search) params.search = search;
    if (filterType) params.type = filterType;
    if (filterStatus) params.status = filterStatus;
    const data = await api.getAccounts(params);
    setAccounts(data);
    setLoading(false);
  };

  useEffect(() => { load(); }, [search, filterType, filterStatus]);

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
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Accounts</h1>
          <p className="text-gray-500 text-sm">{accounts.length} accounts</p>
        </div>
        <button className="btn-primary" onClick={() => setShowForm(true)}>+ New Account</button>
      </div>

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
        <select className="input w-auto" value={filterStatus} onChange={e => setFilterStatus(e.target.value)}>
          <option value="">All Statuses</option>
          {ACCOUNT_STATUSES.map(s => <option key={s} value={s} className="capitalize">{s.charAt(0).toUpperCase() + s.slice(1)}</option>)}
        </select>
      </div>

      {/* Table */}
      <div className="card overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-gray-500">Loading...</div>
        ) : accounts.length === 0 ? (
          <EmptyState
            icon="🏢"
            title="No accounts found"
            description="Add your first account to get started."
            action={<button className="btn-primary" onClick={() => setShowForm(true)}>+ New Account</button>}
          />
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200">
                <th className="text-left px-4 py-3 font-medium text-gray-600">Account</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">Type</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">Status</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">Location</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">Revenue</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">Contacts</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">Pipeline</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {accounts.map(a => (
                <tr key={a.id} className="table-row">
                  <td className="px-4 py-3">
                    <Link to={`/accounts/${a.id}`} className="font-medium text-brand-600 hover:underline">{a.name}</Link>
                    {a.phone && <div className="text-xs text-gray-400">{a.phone}</div>}
                  </td>
                  <td className="px-4 py-3"><AccountTypeBadge type={a.type} /></td>
                  <td className="px-4 py-3"><AccountStatusBadge status={a.status} /></td>
                  <td className="px-4 py-3 text-gray-600">{[a.city, a.state].filter(Boolean).join(', ') || '—'}</td>
                  <td className="px-4 py-3 text-gray-700">{fmt(a.annual_revenue)}</td>
                  <td className="px-4 py-3 text-gray-700">{a.contact_count}</td>
                  <td className="px-4 py-3 text-gray-700">{a.opportunity_count > 0 ? `${a.opportunity_count} (${fmt(a.pipeline_value)})` : '—'}</td>
                  <td className="px-4 py-3">
                    <div className="flex gap-2 justify-end">
                      <button className="text-gray-400 hover:text-brand-600 text-xs" onClick={() => setEditing(a)}>Edit</button>
                      <button className="text-gray-400 hover:text-red-600 text-xs" onClick={() => handleDelete(a.id)}>Delete</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {showForm && (
        <Modal title="New Account" onClose={() => setShowForm(false)} size="lg">
          <AccountForm onSubmit={handleCreate} onCancel={() => setShowForm(false)} />
        </Modal>
      )}
      {editing && (
        <Modal title={`Edit: ${editing.name}`} onClose={() => setEditing(null)} size="lg">
          <AccountForm initial={editing} onSubmit={handleUpdate} onCancel={() => setEditing(null)} />
        </Modal>
      )}
    </div>
  );
}
