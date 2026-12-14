import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import Modal from '../components/Modal';
import EmptyState from '../components/EmptyState';

function ContactForm({ initial = {}, accounts = [], onSubmit, onCancel }) {
  const [form, setForm] = useState({
    first_name: '', last_name: '', title: '', phone: '', mobile: '', email: '', notes: '',
    is_primary: false, account_id: '',
    ...initial,
  });
  const set = k => e => setForm(f => ({ ...f, [k]: e.target.value }));
  return (
    <form onSubmit={e => { e.preventDefault(); onSubmit(form); }} className="space-y-4">
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="label">First Name *</label>
          <input className="input" value={form.first_name} onChange={set('first_name')} required />
        </div>
        <div>
          <label className="label">Last Name *</label>
          <input className="input" value={form.last_name} onChange={set('last_name')} required />
        </div>
        <div className="col-span-2">
          <label className="label">Account</label>
          <select className="input" value={form.account_id || ''} onChange={set('account_id')}>
            <option value="">— No Account —</option>
            {accounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </div>
        <div className="col-span-2">
          <label className="label">Title / Role</label>
          <input className="input" value={form.title || ''} onChange={set('title')} />
        </div>
        <div>
          <label className="label">Phone</label>
          <input className="input" type="tel" value={form.phone || ''} onChange={set('phone')} />
        </div>
        <div>
          <label className="label">Mobile</label>
          <input className="input" type="tel" value={form.mobile || ''} onChange={set('mobile')} />
        </div>
        <div className="col-span-2">
          <label className="label">Email</label>
          <input className="input" type="email" value={form.email || ''} onChange={set('email')} />
        </div>
        <div className="col-span-2">
          <label className="label">Notes</label>
          <textarea className="input" rows={2} value={form.notes || ''} onChange={set('notes')} />
        </div>
        <div className="col-span-2 flex items-center gap-2">
          <input type="checkbox" id="cp" checked={!!form.is_primary}
            onChange={e => setForm(f => ({ ...f, is_primary: e.target.checked }))} className="rounded" />
          <label htmlFor="cp" className="text-sm text-gray-700">Primary contact for account</label>
        </div>
      </div>
      <div className="flex justify-end gap-3">
        <button type="button" className="btn-secondary" onClick={onCancel}>Cancel</button>
        <button type="submit" className="btn-primary">Save Contact</button>
      </div>
    </form>
  );
}

export default function Contacts() {
  const [contacts, setContacts] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);

  const load = async () => {
    setLoading(true);
    const params = {};
    if (search) params.search = search;
    const [c, a] = await Promise.all([api.getContacts(params), api.getAccounts()]);
    setContacts(c);
    setAccounts(a);
    setLoading(false);
  };

  useEffect(() => { load(); }, [search]);

  const handleCreate = async (data) => {
    await api.createContact({ ...data, account_id: data.account_id || null });
    setShowForm(false);
    load();
  };

  const handleUpdate = async (data) => {
    await api.updateContact(editing.id, { ...data, account_id: data.account_id || null });
    setEditing(null);
    load();
  };

  const handleDelete = async (id) => {
    if (!confirm('Delete this contact?')) return;
    await api.deleteContact(id);
    load();
  };

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-gray-900">Contacts</h1>
          <p className="text-gray-500 text-sm">{contacts.length} contacts</p>
        </div>
        <button className="btn-primary" onClick={() => setShowForm(true)}>+ New Contact</button>
      </div>

      <div className="flex gap-3 mb-5">
        <input className="input max-w-xs" placeholder="Search contacts..." value={search} onChange={e => setSearch(e.target.value)} />
      </div>

      <div className="card overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-gray-500">Loading...</div>
        ) : contacts.length === 0 ? (
          <EmptyState icon="👤" title="No contacts found" description="Add your first contact."
            action={<button className="btn-primary" onClick={() => setShowForm(true)}>+ New Contact</button>} />
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200">
                <th className="text-left px-4 py-3 font-medium text-gray-600">Name</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">Title</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">Account</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">Phone</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">Email</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {contacts.map(c => (
                <tr key={c.id} className="table-row">
                  <td className="px-4 py-3">
                    <Link to={`/contacts/${c.id}`} className="font-medium text-gray-900 hover:text-brand-600">{c.first_name} {c.last_name}</Link>
                    {c.is_primary ? <span className="ml-2 text-xs bg-brand-100 text-brand-700 px-1.5 py-0.5 rounded">Primary</span> : null}
                  </td>
                  <td className="px-4 py-3 text-gray-600">{c.title || '—'}</td>
                  <td className="px-4 py-3">
                    {c.account_name
                      ? <Link to={`/accounts/${c.account_id}`} className="text-brand-600 hover:underline">{c.account_name}</Link>
                      : <span className="text-gray-400">—</span>}
                  </td>
                  <td className="px-4 py-3 text-gray-600">{c.phone || c.mobile || '—'}</td>
                  <td className="px-4 py-3">{c.email ? <a href={`mailto:${c.email}`} className="text-brand-600">{c.email}</a> : '—'}</td>
                  <td className="px-4 py-3">
                    <div className="flex gap-2 justify-end">
                      <button className="text-gray-400 hover:text-brand-600 text-xs" onClick={() => setEditing(c)}>Edit</button>
                      <button className="text-gray-400 hover:text-red-600 text-xs" onClick={() => handleDelete(c.id)}>Delete</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {showForm && (
        <Modal title="New Contact" onClose={() => setShowForm(false)}>
          <ContactForm accounts={accounts} onSubmit={handleCreate} onCancel={() => setShowForm(false)} />
        </Modal>
      )}
      {editing && (
        <Modal title="Edit Contact" onClose={() => setEditing(null)}>
          <ContactForm initial={editing} accounts={accounts} onSubmit={handleUpdate} onCancel={() => setEditing(null)} />
        </Modal>
      )}
    </div>
  );
}
