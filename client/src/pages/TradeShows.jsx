import { useState, useEffect } from 'react';
import { api } from '../api';
import Modal from '../components/Modal';

export default function TradeShows() {
  const [shows, setShows] = useState([]);
  const [distributors, setDistributors] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [products, setProducts] = useState([]);
  const [manufacturers, setManufacturers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailShow, setDetailShow] = useState(null);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({});
  const [error, setError] = useState('');
  // For adding attendees/products
  const [addAttendeeForm, setAddAttendeeForm] = useState({ account_id: '', contact_id: '' });
  const [addProductForm, setAddProductForm] = useState({ product_id: '', manufacturer_id: '', notes: '' });
  const [contacts, setContacts] = useState([]);

  useEffect(() => {
    load();
    api.getDistributors().then(setDistributors);
    api.getAccounts().then(setAccounts);
    api.getProducts().then(setProducts);
    api.getManufacturers().then(setManufacturers);
  }, []);

  async function load() {
    setLoading(true);
    try {
      setShows(await api.getTradeShows());
    } finally {
      setLoading(false);
    }
  }

  async function openDetail(show) {
    const full = await api.getTradeShow(show.id);
    setDetailShow(full);
    setAddAttendeeForm({ account_id: '', contact_id: '' });
    setAddProductForm({ product_id: '', manufacturer_id: '', notes: '' });
    setDetailOpen(true);
  }

  async function refreshDetail() {
    if (!detailShow) return;
    const full = await api.getTradeShow(detailShow.id);
    setDetailShow(full);
  }

  async function addAttendee() {
    if (!addAttendeeForm.account_id) return;
    try {
      await api.addTradeShowAttendee(detailShow.id, addAttendeeForm);
      setAddAttendeeForm({ account_id: '', contact_id: '' });
      refreshDetail();
      load();
    } catch (e) { alert(e.message); }
  }

  async function removeAttendee(id) {
    await api.removeTradeShowAttendee(detailShow.id, id);
    refreshDetail();
    load();
  }

  async function addProduct() {
    if (!addProductForm.product_id && !addProductForm.manufacturer_id) return;
    try {
      await api.addTradeShowProduct(detailShow.id, addProductForm);
      setAddProductForm({ product_id: '', manufacturer_id: '', notes: '' });
      refreshDetail();
      load();
    } catch (e) { alert(e.message); }
  }

  async function removeProduct(id) {
    await api.removeTradeShowProduct(detailShow.id, id);
    refreshDetail();
    load();
  }

  function openNew() {
    setEditing(null);
    setForm({ name: '', distributor_id: '', location: '', show_date: '', description: '', notes: '' });
    setError('');
    setModalOpen(true);
  }

  function openEdit(show) {
    setEditing(show);
    setForm({ ...show, distributor_id: show.distributor_id || '' });
    setError('');
    setModalOpen(true);
  }

  async function save() {
    if (!form.name) { setError('Name is required'); return; }
    try {
      const data = { ...form, distributor_id: form.distributor_id || null };
      if (editing) {
        await api.updateTradeShow(editing.id, data);
      } else {
        await api.createTradeShow(data);
      }
      setModalOpen(false);
      load();
    } catch (e) {
      setError(e.message);
    }
  }

  async function del(show) {
    if (!confirm(`Delete "${show.name}"?`)) return;
    await api.deleteTradeShow(show.id);
    load();
  }

  // Load contacts when account selected for attendee
  useEffect(() => {
    if (addAttendeeForm.account_id) {
      api.getContacts({ account_id: addAttendeeForm.account_id }).then(setContacts);
    }
  }, [addAttendeeForm.account_id]);

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Trade Shows</h1>
          <p className="text-sm text-gray-500 mt-1">Distributor-hosted shows and demos with operators</p>
        </div>
        <button onClick={openNew} className="btn-primary">+ New Trade Show</button>
      </div>

      {loading ? (
        <div className="text-center py-12 text-gray-400">Loading...</div>
      ) : (
        <div className="space-y-4">
          {shows.map(show => (
            <div key={show.id} className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm hover:shadow-md transition-shadow">
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <div className="flex items-center gap-3 mb-1">
                    <h3 className="font-semibold text-gray-900 text-lg">🎪 {show.name}</h3>
                    {show.show_date && (
                      <span className="text-sm bg-brand-50 text-brand-700 px-2 py-0.5 rounded-full">{show.show_date}</span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-4 text-sm text-gray-600 mt-1">
                    {show.distributor_name && <span>🚚 {show.distributor_name}</span>}
                    {show.location && <span>📍 {show.location}</span>}
                    <span>👥 {show.attendee_count} operators</span>
                    <span>📦 {show.product_count} products shown</span>
                  </div>
                  {show.description && (
                    <p className="text-sm text-gray-500 mt-2 line-clamp-2">{show.description}</p>
                  )}
                </div>
                <div className="flex gap-2 flex-shrink-0 ml-4">
                  <button onClick={() => openDetail(show)} className="text-xs bg-brand-50 text-brand-700 hover:bg-brand-100 px-3 py-1.5 rounded-lg font-medium">Details</button>
                  <button onClick={() => openEdit(show)} className="text-xs text-gray-500 hover:text-gray-800 px-2 py-1 rounded hover:bg-gray-100">Edit</button>
                  <button onClick={() => del(show)} className="text-xs text-red-500 hover:text-red-700 px-2 py-1 rounded hover:bg-red-50">Delete</button>
                </div>
              </div>
            </div>
          ))}
          {shows.length === 0 && (
            <div className="text-center py-12 text-gray-400">No trade shows yet. Add your first!</div>
          )}
        </div>
      )}

      {/* New/Edit modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit Trade Show' : 'New Trade Show'}>
        {error && <p className="text-red-500 text-sm mb-3">{error}</p>}
        <div className="space-y-3">
          <div>
            <label className="label">Name *</label>
            <input className="input" value={form.name || ''} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Distributor</label>
              <select className="input" value={form.distributor_id || ''} onChange={e => setForm(f => ({ ...f, distributor_id: e.target.value }))}>
                <option value="">— Select distributor —</option>
                {distributors.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </div>
            <div>
              <label className="label">Date</label>
              <input className="input" type="date" value={form.show_date || ''} onChange={e => setForm(f => ({ ...f, show_date: e.target.value }))} />
            </div>
          </div>
          <div>
            <label className="label">Location / Venue</label>
            <input className="input" value={form.location || ''} onChange={e => setForm(f => ({ ...f, location: e.target.value }))} />
          </div>
          <div>
            <label className="label">Description</label>
            <textarea className="input" rows={3} value={form.description || ''} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} />
          </div>
          <div>
            <label className="label">Notes / Outcomes</label>
            <textarea className="input" rows={2} value={form.notes || ''} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} />
          </div>
        </div>
        <div className="flex justify-end gap-2 mt-4">
          <button onClick={() => setModalOpen(false)} className="btn-secondary">Cancel</button>
          <button onClick={save} className="btn-primary">Save</button>
        </div>
      </Modal>

      {/* Detail modal */}
      {detailShow && (
        <Modal open={detailOpen} onClose={() => setDetailOpen(false)} title={detailShow.name}>
          <div className="space-y-5">
            {/* Show info */}
            <div className="text-sm text-gray-600 space-y-1">
              {detailShow.distributor_name && <p>🚚 {detailShow.distributor_name}</p>}
              {detailShow.show_date && <p>📅 {detailShow.show_date}</p>}
              {detailShow.location && <p>📍 {detailShow.location}</p>}
              {detailShow.description && <p className="text-gray-500">{detailShow.description}</p>}
              {detailShow.notes && <p className="text-gray-400 italic">{detailShow.notes}</p>}
            </div>

            {/* Attendees */}
            <div>
              <h4 className="font-semibold text-gray-800 mb-2">Operators Attending ({detailShow.attendees?.length || 0})</h4>
              {detailShow.attendees?.length > 0 && (
                <div className="mb-3 max-h-32 overflow-y-auto border border-gray-200 rounded-lg">
                  {detailShow.attendees.map(a => (
                    <div key={a.id} className="flex items-center justify-between px-3 py-2 border-b border-gray-100 last:border-0 text-sm">
                      <div>
                        <span className="font-medium">{a.account_name}</span>
                        {a.contact_name && <span className="text-gray-400 ml-2">({a.contact_name})</span>}
                      </div>
                      <button onClick={() => removeAttendee(a.id)} className="text-xs text-red-400 hover:text-red-600">Remove</button>
                    </div>
                  ))}
                </div>
              )}
              <div className="flex gap-2">
                <select className="input flex-1 text-sm" value={addAttendeeForm.account_id} onChange={e => setAddAttendeeForm(f => ({ ...f, account_id: e.target.value, contact_id: '' }))}>
                  <option value="">Select operator...</option>
                  {accounts.filter(a => !detailShow.attendees?.find(att => att.account_id === a.id))
                    .map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
                {addAttendeeForm.account_id && (
                  <select className="input flex-1 text-sm" value={addAttendeeForm.contact_id} onChange={e => setAddAttendeeForm(f => ({ ...f, contact_id: e.target.value }))}>
                    <option value="">Contact (optional)</option>
                    {contacts.map(c => <option key={c.id} value={c.id}>{c.first_name} {c.last_name}</option>)}
                  </select>
                )}
                <button onClick={addAttendee} disabled={!addAttendeeForm.account_id} className="btn-primary text-sm px-3 disabled:opacity-50">Add</button>
              </div>
            </div>

            {/* Products/Manufacturers */}
            <div>
              <h4 className="font-semibold text-gray-800 mb-2">Products Featured ({detailShow.products?.length || 0})</h4>
              {detailShow.products?.length > 0 && (
                <div className="mb-3 max-h-32 overflow-y-auto border border-gray-200 rounded-lg">
                  {detailShow.products.map(p => (
                    <div key={p.id} className="flex items-center justify-between px-3 py-2 border-b border-gray-100 last:border-0 text-sm">
                      <div>
                        {p.product_name && <span className="font-medium">{p.product_name}</span>}
                        {p.manufacturer_name && <span className="text-gray-400 ml-2">— {p.manufacturer_name}</span>}
                      </div>
                      <button onClick={() => removeProduct(p.id)} className="text-xs text-red-400 hover:text-red-600">Remove</button>
                    </div>
                  ))}
                </div>
              )}
              <div className="flex gap-2">
                <select className="input flex-1 text-sm" value={addProductForm.product_id} onChange={e => setAddProductForm(f => ({ ...f, product_id: e.target.value }))}>
                  <option value="">Select product...</option>
                  {products.map(p => <option key={p.id} value={p.id}>{p.name} {p.manufacturer_name ? `— ${p.manufacturer_name}` : ''}</option>)}
                </select>
                <button onClick={addProduct} disabled={!addProductForm.product_id && !addProductForm.manufacturer_id} className="btn-primary text-sm px-3 disabled:opacity-50">Add</button>
              </div>
            </div>
          </div>
          <div className="flex justify-end mt-4">
            <button onClick={() => setDetailOpen(false)} className="btn-secondary">Close</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
