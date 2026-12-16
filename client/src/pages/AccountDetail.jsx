import { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { api } from '../api';
import { AccountStatusBadge, AccountTypeBadge, StageBadge, ActivityTypeBadge } from '../components/StatusBadge';
import Modal from '../components/Modal';
import CalendarView from '../components/CalendarView';
import KeyStar, { KeyBadge } from '../components/KeyStar';
import { useUser } from '../context/UserContext';

const fmt = (n) => n != null ? new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(n) : '—';

function ContactForm({ initial = {}, accountId, onSubmit, onCancel }) {
  const [form, setForm] = useState({
    first_name: '', last_name: '', title: '', phone: '', mobile: '', email: '', notes: '', is_primary: false,
    ...initial, account_id: accountId,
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
          <label className="label">Title / Role</label>
          <input className="input" value={form.title || ''} onChange={set('title')} placeholder="e.g. Executive Chef, Purchasing Manager" />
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
          <input type="checkbox" id="is_primary" checked={!!form.is_primary}
            onChange={e => setForm(f => ({ ...f, is_primary: e.target.checked }))} className="rounded" />
          <label htmlFor="is_primary" className="text-sm text-gray-700">Primary contact</label>
        </div>
      </div>
      <div className="flex justify-end gap-3">
        <button type="button" className="btn-secondary" onClick={onCancel}>Cancel</button>
        <button type="submit" className="btn-primary">Save Contact</button>
      </div>
    </form>
  );
}

function ActivityForm({ initial = {}, accountId, contacts = [], onSubmit, onCancel }) {
  const [form, setForm] = useState({
    type: 'call', subject: '', description: '', outcome: '',
    activity_date: new Date().toISOString().slice(0, 10),
    contact_id: '', duration_minutes: '',
    ...initial, account_id: accountId,
  });
  const set = k => e => setForm(f => ({ ...f, [k]: e.target.value }));
  return (
    <form onSubmit={e => { e.preventDefault(); onSubmit({ ...form, contact_id: form.contact_id || null, duration_minutes: form.duration_minutes || null }); }} className="space-y-4">
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="label">Type</label>
          <select className="input" value={form.type} onChange={set('type')}>
            {['call', 'visit', 'email', 'demo', 'other'].map(t => <option key={t} value={t} className="capitalize">{t.charAt(0).toUpperCase() + t.slice(1)}</option>)}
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
          <label className="label">Contact</label>
          <select className="input" value={form.contact_id || ''} onChange={set('contact_id')}>
            <option value="">— None —</option>
            {contacts.map(c => <option key={c.id} value={c.id}>{c.first_name} {c.last_name}</option>)}
          </select>
        </div>
        <div>
          <label className="label">Duration (minutes)</label>
          <input className="input" type="number" min="1" value={form.duration_minutes || ''} onChange={set('duration_minutes')} />
        </div>
        <div className="col-span-2">
          <label className="label">Description / Notes</label>
          <textarea className="input" rows={2} value={form.description || ''} onChange={set('description')} />
        </div>
        <div className="col-span-2">
          <label className="label">Outcome</label>
          <input className="input" value={form.outcome || ''} onChange={set('outcome')} placeholder="e.g. Sent proposal, Scheduled follow-up" />
        </div>
      </div>
      <div className="flex justify-end gap-3">
        <button type="button" className="btn-secondary" onClick={onCancel}>Cancel</button>
        <button type="submit" className="btn-primary">Save Activity</button>
      </div>
    </form>
  );
}

// Menu items (pasted or typed) feed Generate Leads' product matching.
function MenuCard({ account, onSaved }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(account.menu_text || '');
  const [saving, setSaving] = useState(false);
  const save = async () => {
    setSaving(true);
    try {
      const r = await api.updateAccountMenu(account.id, text);
      onSaved(r);
      setEditing(false);
    } finally { setSaving(false); }
  };
  return (
    <div className="card p-5 mb-6">
      <div className="flex items-center justify-between mb-2">
        <h2 className="font-semibold text-gray-900">Menu</h2>
        {!editing && (
          <button onClick={() => { setText(account.menu_text || ''); setEditing(true); }} className="text-sm text-brand-600 hover:underline">
            {account.menu_text ? 'Edit' : 'Add menu'}
          </button>
        )}
      </div>
      {editing ? (
        <>
          <textarea className="input text-sm" rows={6} value={text} onChange={e => setText(e.target.value)}
            placeholder="Paste menu items or a menu link, e.g. Fish tacos, shrimp po' boy, wings (buffalo, BBQ), Caesar salad…" />
          <div className="flex gap-2 mt-2">
            <button onClick={save} disabled={saving} className="btn-primary text-sm px-3 disabled:opacity-50">{saving ? 'Saving…' : 'Save'}</button>
            <button onClick={() => setEditing(false)} className="text-sm text-gray-500 px-2">Cancel</button>
          </div>
        </>
      ) : account.menu_text ? (
        <>
          <p className="text-sm text-gray-700 whitespace-pre-line">{account.menu_text}</p>
          {account.menu_updated_at && <p className="text-xs text-gray-400 mt-2">Updated {account.menu_updated_at.slice(0, 10)}</p>}
        </>
      ) : (
        <p className="text-sm text-gray-500">No menu on file. Adding menu items helps Generate Leads match the right products to this operator.</p>
      )}
    </div>
  );
}

export default function AccountDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { currentUser } = useUser();
  const isRep = currentUser?.role === 'rep';
  const [keyBusy, setKeyBusy] = useState(false);
  const [keyError, setKeyError] = useState(null);
  const [account, setAccount] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showContactForm, setShowContactForm] = useState(false);
  const [editingContact, setEditingContact] = useState(null);
  const [showActivityForm, setShowActivityForm] = useState(false);
  const [activeTab, setActiveTab] = useState('overview');
  const [generatingReport, setGeneratingReport] = useState(false);
  const [reportError, setReportError] = useState(null);

  const load = async () => {
    try {
      const data = await api.getAccount(id, isRep ? currentUser.id : null);
      setAccount(data);
    } catch {
      navigate('/accounts');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { if (currentUser) load(); }, [id, currentUser?.id]);

  if (loading) return <div className="p-8 text-gray-500">Loading...</div>;
  if (!account) return null;

  const handleAddContact = async (data) => {
    await api.createContact(data);
    setShowContactForm(false);
    load();
  };

  const handleUpdateContact = async (data) => {
    await api.updateContact(editingContact.id, data);
    setEditingContact(null);
    load();
  };

  const handleDeleteContact = async (cid) => {
    if (!confirm('Delete this contact?')) return;
    await api.deleteContact(cid);
    load();
  };

  const handleAddActivity = async (data) => {
    await api.createActivity(data);
    setShowActivityForm(false);
    load();
  };

  const handleDeleteActivity = async (aid) => {
    if (!confirm('Delete this activity?')) return;
    await api.deleteActivity(aid);
    load();
  };

  const toggleKey = async () => {
    setKeyBusy(true);
    setKeyError(null);
    try {
      const r = await api.setKeyAccount(account.id, currentUser.id, !account.is_key);
      setAccount(a => ({ ...a, is_key: r.is_key }));
    } catch (e) {
      setKeyError(e.message);
    } finally {
      setKeyBusy(false);
    }
  };

  const handleGenerateReport = async () => {
    setGeneratingReport(true);
    setReportError(null);
    try {
      const blob = await api.generateAccountReport(id, null);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${account.name.replace(/[^a-z0-9]/gi, '_')}_Report_${new Date().toISOString().slice(0, 10)}.pptx`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setReportError(err.message);
    } finally {
      setGeneratingReport(false);
    }
  };

  const tabs = ['overview', 'contacts', 'opportunities', 'activities'];

  return (
    <div className="p-6">
      {/* Breadcrumb */}
      <div className="text-sm text-gray-500 mb-4">
        <Link to="/accounts" className="hover:text-brand-600">Accounts</Link>
        <span className="mx-2">/</span>
        <span className="text-gray-900 font-medium">{account.name}</span>
      </div>

      {/* Header */}
      <div className="card p-5 mb-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-gray-900">{account.name}</h1>
            <div className="flex gap-2 mt-2">
              <AccountTypeBadge type={account.type} />
              <AccountStatusBadge status={account.status} />
              {isRep && account.is_key && <KeyBadge />}
            </div>
            {!isRep && account.key_reps?.length > 0 && (
              <div className="text-xs text-amber-700 mt-2">★ On the Key 50 for {account.key_reps.join(', ')}</div>
            )}
            <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
              {account.phone && <div><span className="text-gray-500">Phone: </span>{account.phone}</div>}
              {account.email && <div><span className="text-gray-500">Email: </span><a href={`mailto:${account.email}`} className="text-brand-600">{account.email}</a></div>}
              {account.city && <div><span className="text-gray-500">Location: </span>{[account.city, account.state].filter(Boolean).join(', ')}</div>}
              {account.annual_revenue && <div><span className="text-gray-500">Revenue: </span><span className="font-medium">{fmt(account.annual_revenue)}</span></div>}
              {account.cuisine && <div><span className="text-gray-500">Cuisine: </span><span className="capitalize">{account.cuisine}</span>{account.segment && account.segment !== account.cuisine && <span className="text-gray-400"> ({account.segment})</span>}</div>}
              {account.unit_count != null && <div><span className="text-gray-500">Units: </span>{account.unit_count.toLocaleString()}</div>}
              {account.purchase_potential != null && <div><span className="text-gray-500">Purchase Potential: </span><span className="font-medium">{fmt(account.purchase_potential)}</span></div>}
            </div>
          </div>
          <div className="flex flex-col items-end gap-2 shrink-0">
            {isRep && <KeyStar label isKey={account.is_key} busy={keyBusy} onToggle={toggleKey} />}
            {keyError && <p className="text-xs text-red-500 max-w-[200px] text-right">{keyError}</p>}
            <button
              onClick={handleGenerateReport}
              disabled={generatingReport}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-brand-600 text-white text-sm font-medium hover:bg-brand-700 disabled:opacity-60 disabled:cursor-not-allowed transition-colors shadow-sm"
            >
              {generatingReport ? (
                <>
                  <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" fill="none">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"/>
                  </svg>
                  Preparing…
                </>
              ) : (
                <>📊 Client Report</>
              )}
            </button>
            {reportError && (
              <p className="text-xs text-red-500 mt-1 max-w-[200px] text-right">{reportError}</p>
            )}
          </div>
        </div>
        {account.notes && (
          <div className="mt-4 pt-4 border-t border-gray-100 text-sm text-gray-600">{account.notes}</div>
        )}
      </div>

      <MenuCard account={account} onSaved={r => setAccount(a => ({ ...a, ...r }))} />

      {/* Quick stats */}
      <div className="grid grid-cols-3 gap-4 mb-6">
        <div className="card p-4 text-center">
          <div className="text-2xl font-bold text-gray-900">{account.contacts?.length ?? 0}</div>
          <div className="text-xs text-gray-500 mt-0.5">Contacts</div>
        </div>
        <div className="card p-4 text-center">
          <div className="text-2xl font-bold text-gray-900">{account.opportunities?.length ?? 0}</div>
          <div className="text-xs text-gray-500 mt-0.5">Opportunities</div>
        </div>
        <div className="card p-4 text-center">
          <div className="text-2xl font-bold text-gray-900">{account.activities?.length ?? 0}</div>
          <div className="text-xs text-gray-500 mt-0.5">Activities</div>
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b border-gray-200 mb-5">
        <div className="flex gap-1">
          {tabs.map(t => (
            <button
              key={t}
              onClick={() => setActiveTab(t)}
              className={`px-4 py-2.5 text-sm font-medium capitalize border-b-2 transition-colors ${
                activeTab === t
                  ? 'border-brand-500 text-brand-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {/* Contacts Tab */}
      {activeTab === 'contacts' && (
        <div>
          <div className="flex justify-end mb-4">
            <button className="btn-primary" onClick={() => setShowContactForm(true)}>+ Add Contact</button>
          </div>
          <div className="card overflow-hidden">
            {account.contacts?.length === 0 ? (
              <div className="p-8 text-center text-gray-500">No contacts yet.</div>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-200">
                    <th className="text-left px-4 py-3 font-medium text-gray-600">Name</th>
                    <th className="text-left px-4 py-3 font-medium text-gray-600">Title</th>
                    <th className="text-left px-4 py-3 font-medium text-gray-600">Phone</th>
                    <th className="text-left px-4 py-3 font-medium text-gray-600">Email</th>
                    <th className="px-4 py-3"></th>
                  </tr>
                </thead>
                <tbody>
                  {account.contacts.map(c => (
                    <tr key={c.id} className="table-row">
                      <td className="px-4 py-3">
                        <Link to={`/contacts/${c.id}`} className="font-medium hover:text-brand-600">{c.first_name} {c.last_name}</Link>
                        {c.is_primary ? <span className="ml-2 text-xs bg-brand-100 text-brand-700 px-1.5 py-0.5 rounded">Primary</span> : null}
                      </td>
                      <td className="px-4 py-3 text-gray-600">{c.title || '—'}</td>
                      <td className="px-4 py-3 text-gray-600">{c.phone || c.mobile || '—'}</td>
                      <td className="px-4 py-3 text-gray-600">{c.email ? <a href={`mailto:${c.email}`} className="text-brand-600">{c.email}</a> : '—'}</td>
                      <td className="px-4 py-3">
                        <div className="flex gap-2 justify-end">
                          <button className="text-gray-400 hover:text-brand-600 text-xs" onClick={() => setEditingContact(c)}>Edit</button>
                          <button className="text-gray-400 hover:text-red-600 text-xs" onClick={() => handleDeleteContact(c.id)}>Delete</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* Opportunities Tab */}
      {activeTab === 'opportunities' && (
        <div>
          <div className="flex justify-end mb-4">
            <Link to={`/opportunities/new?account_id=${id}`} className="btn-primary">+ New Opportunity</Link>
          </div>
          <div className="card overflow-hidden">
            {account.opportunities?.length === 0 ? (
              <div className="p-8 text-center text-gray-500">No opportunities yet.</div>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-200">
                    <th className="text-left px-4 py-3 font-medium text-gray-600">Title</th>
                    <th className="text-left px-4 py-3 font-medium text-gray-600">Stage</th>
                    <th className="text-left px-4 py-3 font-medium text-gray-600">Value</th>
                    <th className="text-left px-4 py-3 font-medium text-gray-600">Close Date</th>
                  </tr>
                </thead>
                <tbody>
                  {account.opportunities.map(o => (
                    <tr key={o.id} className="table-row">
                      <td className="px-4 py-3">
                        <Link to={`/opportunities/${o.id}`} className="text-brand-600 hover:underline font-medium">{o.title}</Link>
                      </td>
                      <td className="px-4 py-3"><StageBadge stage={o.stage} /></td>
                      <td className="px-4 py-3 font-medium">{fmt(o.value)}</td>
                      <td className="px-4 py-3 text-gray-600">{o.expected_close_date || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* Activities Tab */}
      {activeTab === 'activities' && (
        <div>
          <div className="flex justify-end mb-4">
            <button className="btn-primary" onClick={() => setShowActivityForm(true)}>+ Log Activity</button>
          </div>
          <div className="space-y-3">
            {account.activities?.length === 0 ? (
              <div className="card p-8 text-center text-gray-500">No activities yet.</div>
            ) : account.activities.map(a => (
              <div key={a.id} className="card p-4">
                <div className="flex items-start justify-between">
                  <div className="flex gap-3">
                    <div className="w-9 h-9 bg-gray-100 rounded-full flex items-center justify-center text-lg flex-shrink-0">
                      {{'call':'📞','visit':'🚗','email':'✉️','demo':'🎯'}[a.type] || '📌'}
                    </div>
                    <div>
                      <div className="font-medium text-gray-900">{a.subject}</div>
                      <div className="text-xs text-gray-500 mt-0.5">
                        <ActivityTypeBadge type={a.type} />
                        <span className="ml-2">{a.activity_date}</span>
                        {a.contact_name && <span className="ml-2">· {a.contact_name}</span>}
                        {a.duration_minutes && <span className="ml-2">· {a.duration_minutes}min</span>}
                      </div>
                      {a.description && <p className="text-sm text-gray-600 mt-2">{a.description}</p>}
                      {a.outcome && <p className="text-sm text-brand-700 mt-1 font-medium">Outcome: {a.outcome}</p>}
                    </div>
                  </div>
                  <button className="text-gray-400 hover:text-red-500 text-xs" onClick={() => handleDeleteActivity(a.id)}>Delete</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Overview Tab */}
      {activeTab === 'overview' && (() => {
        const calendarEvents = [
          ...(account.activities || []).map(a => ({
            date: a.activity_date,
            type: a.type,
            label: a.subject,
            sublabel: a.contact_name ? `with ${a.contact_name}` : undefined,
            id: `act-${a.id}`,
          })),
          ...(account.opportunities || [])
            .filter(o => o.expected_close_date)
            .map(o => ({
              date: o.expected_close_date,
              type: 'opportunity',
              label: o.title,
              sublabel: `Close date · ${o.stage}`,
              id: `opp-${o.id}`,
            })),
        ];
        return (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="card p-5">
                <h3 className="font-semibold text-gray-900 mb-3">Primary Contact</h3>
                {account.contacts?.find(c => c.is_primary) ? (() => {
                  const c = account.contacts.find(c => c.is_primary);
                  return (
                    <div className="text-sm space-y-1.5">
                      <div className="font-medium text-lg">{c.first_name} {c.last_name}</div>
                      {c.title && <div className="text-gray-500">{c.title}</div>}
                      {c.phone && <div>📞 {c.phone}</div>}
                      {c.email && <div>✉️ <a href={`mailto:${c.email}`} className="text-brand-600">{c.email}</a></div>}
                    </div>
                  );
                })() : <p className="text-gray-500 text-sm">No primary contact set.</p>}
              </div>
              <div className="card p-5">
                <h3 className="font-semibold text-gray-900 mb-3">Recent Activity</h3>
                {account.activities?.length === 0 ? (
                  <p className="text-gray-500 text-sm">No activities yet.</p>
                ) : (
                  <div className="space-y-2">
                    {account.activities.slice(0, 3).map(a => (
                      <div key={a.id} className="flex gap-2 text-sm">
                        <span>{{'call':'📞','visit':'🚗','email':'✉️','demo':'🎯'}[a.type] || '📌'}</span>
                        <div>
                          <span className="font-medium">{a.subject}</span>
                          <span className="text-gray-400 ml-2">{a.activity_date}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
            <div className="card p-5">
              <CalendarView events={calendarEvents} />
            </div>
          </div>
        );
      })()}

      {/* Modals */}
      {showContactForm && (
        <Modal title="Add Contact" onClose={() => setShowContactForm(false)}>
          <ContactForm accountId={id} onSubmit={handleAddContact} onCancel={() => setShowContactForm(false)} />
        </Modal>
      )}
      {editingContact && (
        <Modal title="Edit Contact" onClose={() => setEditingContact(null)}>
          <ContactForm initial={editingContact} accountId={id} onSubmit={handleUpdateContact} onCancel={() => setEditingContact(null)} />
        </Modal>
      )}
      {showActivityForm && (
        <Modal title="Log Activity" onClose={() => setShowActivityForm(false)}>
          <ActivityForm accountId={id} contacts={account.contacts || []} onSubmit={handleAddActivity} onCancel={() => setShowActivityForm(false)} />
        </Modal>
      )}
    </div>
  );
}
