import { useState, useEffect, useRef } from 'react';
import { api } from '../api';
import Modal from '../components/Modal';

function formatDateParts(iso) {
  if (!iso) return null;
  // Handle plain date strings like "2026-04-15" without timezone shift
  const d = iso.includes('T') ? new Date(iso) : new Date(iso + 'T00:00:00');
  return {
    mon: d.toLocaleString('en-US', { month: 'short' }).toUpperCase(),
    day: d.getDate(),
    year: d.getFullYear(),
  };
}

export default function TradeShows() {
  const [shows, setShows] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailShow, setDetailShow] = useState(null);
  const [addAttendeeForm, setAddAttendeeForm] = useState({ account_id: '', contact_id: '' });
  const [addProductForm, setAddProductForm] = useState({ product_id: '', manufacturer_id: '', notes: '' });
  const [contacts, setContacts] = useState([]);
  const [editingField, setEditingField] = useState(null); // { id, field }
  const [fieldDraft, setFieldDraft] = useState('');
  const editRef = useRef(null);

  useEffect(() => {
    load();
    api.getAccounts().then(setAccounts);
    api.getProducts().then(setProducts);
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

  async function toggleFollowUp(attendee, followed) {
    const row = await api.updateTradeShowAttendee(detailShow.id, attendee.id, { followed_up: followed });
    setDetailShow(s => ({ ...s, attendees: s.attendees.map(x => x.id === attendee.id ? { ...x, followed_up_at: row.followed_up_at } : x) }));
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

  useEffect(() => {
    if (addAttendeeForm.account_id) {
      api.getContacts({ account_id: addAttendeeForm.account_id }).then(setContacts);
    }
  }, [addAttendeeForm.account_id]);

  function startEdit(show, field) {
    setEditingField({ id: show.id, field });
    setFieldDraft(show[field] || '');
    setTimeout(() => editRef.current?.focus(), 0);
  }

  async function saveField(show) {
    if (!editingField) return;
    await api.updateTradeShow(show.id, { [editingField.field]: fieldDraft });
    setEditingField(null);
    load();
  }

  function cancelEdit() { setEditingField(null); }

  function isEditing(show, field) {
    return editingField?.id === show.id && editingField?.field === field;
  }

  return (
    <div className="p-6">
      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight text-gray-900">Trade Shows</h1>
        <p className="text-sm text-gray-500 mt-1">Distributor-hosted shows and demos with operators</p>
      </div>

      {loading ? (
        <div className="text-center py-12 text-gray-400">Loading...</div>
      ) : (
        <div className="relative">
          {shows.length > 0 && (
            <div className="absolute left-[3.25rem] top-0 bottom-0 w-px bg-gray-200 z-0" />
          )}
          <div className="space-y-2">
            {shows.map(show => {
              const dp = formatDateParts(show.show_date);
              return (
                <div key={show.id} className="relative flex gap-4 items-stretch">
                  {/* Date block */}
                  <div className="flex-shrink-0 w-[3.75rem] flex flex-col items-center justify-start pt-3 z-10">
                    {dp ? (
                      <div className="bg-white border border-gray-200 rounded-lg shadow-sm text-center w-full py-1 px-1">
                        <div className="text-[9px] font-bold text-brand-600 tracking-widest leading-none">{dp.mon}</div>
                        <div className="text-xl font-bold text-gray-900 leading-tight">{dp.day}</div>
                        <div className="text-[9px] text-gray-400 leading-none">{dp.year}</div>
                      </div>
                    ) : (
                      <div
                        className="w-full h-12 border-2 border-dashed border-gray-200 rounded-lg flex items-center justify-center cursor-pointer hover:border-brand-300 transition-colors"
                        title="Click to set date"
                        onClick={() => startEdit(show, 'show_date')}
                      >
                        <span className="text-gray-300 text-xs">date</span>
                      </div>
                    )}
                  </div>

                  {/* Card */}
                  <div className="flex-1 bg-white border border-gray-200 rounded-xl shadow-sm hover:shadow-md transition-shadow py-3 px-4 z-10">
                    <div className="flex items-start gap-3">
                      <div className="flex-1 min-w-0">
                        {/* Row 1: name (inline editable) + distributor + location */}
                        <div className="flex items-baseline gap-2 flex-wrap">
                          {isEditing(show, 'name') ? (
                            <input
                              ref={editRef}
                              className="input text-sm font-semibold py-0.5 flex-1"
                              value={fieldDraft}
                              onChange={e => setFieldDraft(e.target.value)}
                              onBlur={() => saveField(show)}
                              onKeyDown={e => { if (e.key === 'Enter') saveField(show); if (e.key === 'Escape') cancelEdit(); }}
                            />
                          ) : (
                            <h3
                              className="font-semibold text-gray-900 text-sm cursor-pointer hover:text-brand-700 transition-colors"
                              title="Click to edit"
                              onClick={() => startEdit(show, 'name')}
                            >
                              🎪 {show.name}
                            </h3>
                          )}
                          {show.distributor_name && (
                            <span className="text-xs text-gray-400">🚚 {show.distributor_name}</span>
                          )}
                          {show.location && !isEditing(show, 'location') && (
                            <span
                              className="text-xs text-gray-400 cursor-pointer hover:text-gray-600"
                              title="Click to edit location"
                              onClick={() => startEdit(show, 'location')}
                            >
                              📍 {show.location}
                            </span>
                          )}
                          {isEditing(show, 'location') && (
                            <input
                              ref={editRef}
                              className="input text-xs py-0.5 w-48"
                              value={fieldDraft}
                              onChange={e => setFieldDraft(e.target.value)}
                              onBlur={() => saveField(show)}
                              onKeyDown={e => { if (e.key === 'Enter') saveField(show); if (e.key === 'Escape') cancelEdit(); }}
                            />
                          )}
                        </div>

                        {/* Row 2: stats chips */}
                        <div className="flex gap-3 mt-1 text-xs text-gray-500">
                          <span className="bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full">👥 {show.attendee_count} operators</span>
                          <span className="bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full">📦 {show.product_count} products</span>
                        </div>

                        {/* Row 3: description (inline editable) */}
                        {isEditing(show, 'description') ? (
                          <div className="mt-1.5 flex gap-2 items-start">
                            <textarea
                              ref={editRef}
                              className="input text-xs flex-1 min-h-[2.5rem] py-1"
                              value={fieldDraft}
                              onChange={e => setFieldDraft(e.target.value)}
                              onKeyDown={e => { if (e.key === 'Escape') cancelEdit(); }}
                            />
                            <div className="flex flex-col gap-1">
                              <button onClick={() => saveField(show)} className="btn-primary text-xs px-2 py-0.5">Save</button>
                              <button onClick={cancelEdit} className="btn-secondary text-xs px-2 py-0.5">Cancel</button>
                            </div>
                          </div>
                        ) : (
                          <p
                            className="text-xs text-gray-400 mt-1 line-clamp-1 cursor-pointer hover:text-gray-600 hover:line-clamp-none transition-all italic"
                            title="Click to edit description"
                            onClick={() => startEdit(show, 'description')}
                          >
                            {show.description || <span className="text-gray-300 not-italic">+ Add description…</span>}
                          </p>
                        )}
                      </div>

                      <button
                        onClick={() => openDetail(show)}
                        className="flex-shrink-0 text-xs bg-brand-50 text-brand-700 hover:bg-brand-100 px-3 py-1.5 rounded-lg font-medium"
                      >
                        Details
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
            {shows.length === 0 && (
              <div className="text-center py-12 text-gray-400">No trade shows found</div>
            )}
          </div>
        </div>
      )}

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
                      <div className="flex items-center gap-3 shrink-0">
                        <label className="flex items-center gap-1 text-xs text-gray-500" title="Unfollowed contacts feed Generate Leads">
                          <input type="checkbox" checked={!!a.followed_up_at} onChange={e => toggleFollowUp(a, e.target.checked)} />
                          Followed up
                        </label>
                        <button onClick={() => removeAttendee(a.id)} className="text-xs text-red-400 hover:text-red-600">Remove</button>
                      </div>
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
