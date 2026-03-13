import { useState, useEffect } from 'react';
import { api } from '../api';
import Modal from '../components/Modal';

export default function Manufacturers() {
  const [manufacturers, setManufacturers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({});
  const [error, setError] = useState('');

  useEffect(() => {
    load();
  }, []);

  async function load() {
    setLoading(true);
    try {
      const data = await api.getManufacturers();
      setManufacturers(data);
    } finally {
      setLoading(false);
    }
  }

  const filtered = manufacturers.filter(m =>
    !search || m.name.toLowerCase().includes(search.toLowerCase()) ||
    (m.contact_name || '').toLowerCase().includes(search.toLowerCase())
  );

  function openNew() {
    setEditing(null);
    setForm({ name: '', contact_name: '', contact_email: '', contact_phone: '', website: '', notes: '', active: true });
    setError('');
    setModalOpen(true);
  }

  function openEdit(mfr) {
    setEditing(mfr);
    setForm({ ...mfr, active: mfr.active === 1 });
    setError('');
    setModalOpen(true);
  }

  async function save() {
    if (!form.name) { setError('Name is required'); return; }
    try {
      if (editing) {
        await api.updateManufacturer(editing.id, form);
      } else {
        await api.createManufacturer(form);
      }
      setModalOpen(false);
      load();
    } catch (e) {
      setError(e.message);
    }
  }

  async function del(mfr) {
    if (!confirm(`Delete ${mfr.name}?`)) return;
    try {
      await api.deleteManufacturer(mfr.id);
      load();
    } catch (e) {
      alert(e.message);
    }
  }

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Manufacturers</h1>
          <p className="text-sm text-gray-500 mt-1">The product lines we represent</p>
        </div>
        <button onClick={openNew} className="btn-primary">+ Add Manufacturer</button>
      </div>

      <div className="mb-4">
        <input
          className="input w-64"
          placeholder="Search manufacturers..."
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
      </div>

      {loading ? (
        <div className="text-center py-12 text-gray-400">Loading...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map(mfr => (
            <div key={mfr.id} className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm hover:shadow-md transition-shadow">
              <div className="flex items-start justify-between mb-3">
                <div>
                  <h3 className="font-semibold text-gray-900">{mfr.name}</h3>
                  {mfr.contact_name && (
                    <p className="text-sm text-gray-500">{mfr.contact_name}</p>
                  )}
                </div>
                <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${mfr.active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                  {mfr.active ? 'Active' : 'Inactive'}
                </span>
              </div>

              <div className="space-y-1 text-sm text-gray-600 mb-3">
                {mfr.contact_email && <p>📧 {mfr.contact_email}</p>}
                {mfr.contact_phone && <p>📞 {mfr.contact_phone}</p>}
                {mfr.website && (
                  <p>🌐 <a href={mfr.website} target="_blank" rel="noreferrer" className="text-brand-600 hover:underline">{mfr.website.replace(/^https?:\/\//, '')}</a></p>
                )}
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-gray-100">
                <span className="text-sm font-medium text-brand-600">{mfr.product_count} products</span>
                <div className="flex gap-2">
                  <button onClick={() => openEdit(mfr)} className="text-xs text-gray-500 hover:text-gray-800 px-2 py-1 rounded hover:bg-gray-100">Edit</button>
                  <button onClick={() => del(mfr)} className="text-xs text-red-500 hover:text-red-700 px-2 py-1 rounded hover:bg-red-50">Delete</button>
                </div>
              </div>

              {mfr.notes && (
                <p className="mt-3 text-xs text-gray-400 line-clamp-2">{mfr.notes}</p>
              )}
            </div>
          ))}

          {filtered.length === 0 && (
            <div className="col-span-3 text-center py-12 text-gray-400">
              No manufacturers found
            </div>
          )}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit Manufacturer' : 'Add Manufacturer'}>
        {error && <p className="text-red-500 text-sm mb-3">{error}</p>}
        <div className="space-y-3">
          <div>
            <label className="label">Name *</label>
            <input className="input" value={form.name || ''} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} />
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
            <label className="label">Website</label>
            <input className="input" value={form.website || ''} onChange={e => setForm(f => ({ ...f, website: e.target.value }))} />
          </div>
          <div>
            <label className="label">Notes</label>
            <textarea className="input" rows={3} value={form.notes || ''} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} />
          </div>
          <div className="flex items-center gap-2">
            <input type="checkbox" id="active" checked={!!form.active} onChange={e => setForm(f => ({ ...f, active: e.target.checked }))} />
            <label htmlFor="active" className="text-sm text-gray-700">Active</label>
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
