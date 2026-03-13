import { useState, useEffect } from 'react';
import { api } from '../api';
import Modal from '../components/Modal';

export default function Distributors() {
  const [distributors, setDistributors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({});
  const [error, setError] = useState('');

  useEffect(() => { load(); }, []);

  async function load() {
    setLoading(true);
    try {
      setDistributors(await api.getDistributors());
    } finally {
      setLoading(false);
    }
  }

  const filtered = distributors.filter(d =>
    !search || d.name.toLowerCase().includes(search.toLowerCase()) ||
    (d.territory || '').toLowerCase().includes(search.toLowerCase())
  );

  function openNew() {
    setEditing(null);
    setForm({ name: '', territory: '', contact_name: '', contact_email: '', contact_phone: '', address: '', city: '', state: 'IL', zip: '', notes: '', active: true });
    setError('');
    setModalOpen(true);
  }

  function openEdit(dist) {
    setEditing(dist);
    setForm({ ...dist, active: dist.active === 1 });
    setError('');
    setModalOpen(true);
  }

  async function save() {
    if (!form.name) { setError('Name is required'); return; }
    try {
      if (editing) {
        await api.updateDistributor(editing.id, form);
      } else {
        await api.createDistributor(form);
      }
      setModalOpen(false);
      load();
    } catch (e) {
      setError(e.message);
    }
  }

  async function del(dist) {
    if (!confirm(`Delete ${dist.name}?`)) return;
    try {
      await api.deleteDistributor(dist.id);
      load();
    } catch (e) {
      alert(e.message);
    }
  }

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Distributors</h1>
          <p className="text-sm text-gray-500 mt-1">Sysco, US Foods, and other delivery partners</p>
        </div>
        <button onClick={openNew} className="btn-primary">+ Add Distributor</button>
      </div>

      <div className="mb-4">
        <input className="input w-64" placeholder="Search distributors..." value={search} onChange={e => setSearch(e.target.value)} />
      </div>

      {loading ? (
        <div className="text-center py-12 text-gray-400">Loading...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map(dist => (
            <div key={dist.id} className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm hover:shadow-md transition-shadow">
              <div className="flex items-start justify-between mb-3">
                <div>
                  <h3 className="font-semibold text-gray-900 text-lg">{dist.name}</h3>
                  {dist.territory && <p className="text-sm text-gray-500">{dist.territory}</p>}
                </div>
                <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${dist.active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                  {dist.active ? 'Active' : 'Inactive'}
                </span>
              </div>

              <div className="space-y-1 text-sm text-gray-600 mb-3">
                {dist.contact_name && <p>👤 {dist.contact_name}</p>}
                {dist.contact_email && <p>📧 {dist.contact_email}</p>}
                {dist.contact_phone && <p>📞 {dist.contact_phone}</p>}
                {(dist.city || dist.state) && <p>📍 {[dist.city, dist.state].filter(Boolean).join(', ')}</p>}
              </div>

              <div className="flex items-center gap-4 pt-3 border-t border-gray-100">
                <span className="text-sm text-gray-600"><span className="font-semibold text-gray-900">{dist.account_count}</span> operators</span>
                <span className="text-sm text-gray-600"><span className="font-semibold text-gray-900">{dist.trade_show_count}</span> trade shows</span>
                <div className="ml-auto flex gap-2">
                  <button onClick={() => openEdit(dist)} className="text-xs text-gray-500 hover:text-gray-800 px-2 py-1 rounded hover:bg-gray-100">Edit</button>
                  <button onClick={() => del(dist)} className="text-xs text-red-500 hover:text-red-700 px-2 py-1 rounded hover:bg-red-50">Delete</button>
                </div>
              </div>

              {dist.notes && (
                <p className="mt-3 text-xs text-gray-400 line-clamp-2">{dist.notes}</p>
              )}
            </div>
          ))}

          {filtered.length === 0 && (
            <div className="col-span-2 text-center py-12 text-gray-400">No distributors found</div>
          )}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit Distributor' : 'Add Distributor'}>
        {error && <p className="text-red-500 text-sm mb-3">{error}</p>}
        <div className="space-y-3">
          <div>
            <label className="label">Name *</label>
            <input className="input" value={form.name || ''} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} />
          </div>
          <div>
            <label className="label">Territory</label>
            <input className="input" placeholder="e.g. Chicagoland & NW Indiana" value={form.territory || ''} onChange={e => setForm(f => ({ ...f, territory: e.target.value }))} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Contact Name</label>
              <input className="input" value={form.contact_name || ''} onChange={e => setForm(f => ({ ...f, contact_name: e.target.value }))} />
            </div>
            <div>
              <label className="label">Contact Phone</label>
              <input className="input" value={form.contact_phone || ''} onChange={e => setForm(f => ({ ...f, contact_phone: e.target.value }))} />
            </div>
          </div>
          <div>
            <label className="label">Contact Email</label>
            <input className="input" type="email" value={form.contact_email || ''} onChange={e => setForm(f => ({ ...f, contact_email: e.target.value }))} />
          </div>
          <div>
            <label className="label">Address</label>
            <input className="input" value={form.address || ''} onChange={e => setForm(f => ({ ...f, address: e.target.value }))} />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-1">
              <label className="label">City</label>
              <input className="input" value={form.city || ''} onChange={e => setForm(f => ({ ...f, city: e.target.value }))} />
            </div>
            <div>
              <label className="label">State</label>
              <input className="input" value={form.state || ''} onChange={e => setForm(f => ({ ...f, state: e.target.value }))} />
            </div>
            <div>
              <label className="label">Zip</label>
              <input className="input" value={form.zip || ''} onChange={e => setForm(f => ({ ...f, zip: e.target.value }))} />
            </div>
          </div>
          <div>
            <label className="label">Notes</label>
            <textarea className="input" rows={3} value={form.notes || ''} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} />
          </div>
        </div>
        <div className="flex justify-end gap-2 mt-4">
          <button onClick={() => setModalOpen(false)} className="btn-secondary">Cancel</button>
          <button onClick={save} className="btn-primary">Save</button>
        </div>
      </Modal>
    </div>
  );
}
