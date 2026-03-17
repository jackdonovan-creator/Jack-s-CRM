import { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { api } from '../api';

const PERIODS = [
  { value: '', label: 'All Time' },
  { value: '2026', label: '2026' },
  { value: '2026-01', label: 'Jan 2026' },
  { value: '2026-02', label: 'Feb 2026' },
  { value: '2026-03', label: 'Mar 2026' },
  { value: '2025', label: '2025' },
];

const TYPE_ICONS = { call: '📞', visit: '🤝', email: '📧', demo: '🍽️' };

const STAGE_LABELS = {
  planning:   { label: 'Planning',     color: 'bg-gray-100 text-gray-600' },
  in_process: { label: 'In Progress',  color: 'bg-blue-100 text-blue-700' },
  won:        { label: 'Won',          color: 'bg-green-100 text-green-700' },
  lost:       { label: 'Lost',         color: 'bg-red-100 text-red-500' },
};

const ACTIVITY_TYPES = ['call', 'visit', 'email', 'demo'];
const CAMPAIGN_STATUSES = ['draft', 'scheduled', 'sent'];

function EditRow({ children, onSave, onCancel, saving }) {
  return (
    <div className="border border-brand-200 bg-brand-50/40 rounded-lg p-3 space-y-2">
      {children}
      <div className="flex justify-end gap-2 pt-1">
        <button onClick={onCancel} className="text-xs px-3 py-1 rounded border border-gray-300 bg-white text-gray-600 hover:bg-gray-50">Cancel</button>
        <button onClick={onSave} disabled={saving} className="text-xs px-3 py-1 rounded bg-brand-600 text-white hover:bg-brand-700 disabled:opacity-50">
          {saving ? 'Saving…' : 'Save'}
        </button>
      </div>
    </div>
  );
}

export default function Reports() {
  const location = useLocation();
  const [manufacturers, setManufacturers] = useState([]);
  const [selectedMfr, setSelectedMfr] = useState('');
  const [period, setPeriod] = useState('2026');
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);

  // Inline editing state
  const [editKey, setEditKey] = useState(null); // "activity-5", "campaign-2", "opp-7", "ts-3"
  const [editForm, setEditForm] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.getManufacturers({ active: 'true' }).then(data => {
      setManufacturers(data);
      const navId = location.state?.manufacturer_id;
      if (navId) setSelectedMfr(String(navId));
      else if (data.length > 0) setSelectedMfr(String(data[0].id));
    });
  }, []);

  useEffect(() => {
    if (selectedMfr) loadReport();
  }, [selectedMfr, period]);

  async function loadReport() {
    setLoading(true);
    setEditKey(null);
    try {
      const params = {};
      if (period) params.period = period;
      setReport(await api.getManufacturerReport(selectedMfr, params));
    } catch {
      setReport(null);
    } finally {
      setLoading(false);
    }
  }

  function startEdit(key, defaults) {
    setEditKey(key);
    setEditForm(defaults);
  }

  function cancelEdit() {
    setEditKey(null);
    setEditForm({});
  }

  async function saveActivity(id) {
    setSaving(true);
    try {
      await api.updateActivity(id, editForm);
      await loadReport();
    } catch (e) { alert(e.message); } finally { setSaving(false); }
  }

  async function saveCampaign(id) {
    setSaving(true);
    try {
      await api.updateCampaign(id, editForm);
      await loadReport();
    } catch (e) { alert(e.message); } finally { setSaving(false); }
  }

  async function saveOpportunity(id) {
    setSaving(true);
    try {
      await api.updateOpportunity(id, editForm);
      await loadReport();
    } catch (e) { alert(e.message); } finally { setSaving(false); }
  }

  async function saveTradeShow(id) {
    setSaving(true);
    try {
      await api.updateTradeShow(id, editForm);
      await loadReport();
    } catch (e) { alert(e.message); } finally { setSaving(false); }
  }

  function field(label, children) {
    return (
      <div className="flex flex-col gap-0.5">
        <label className="text-xs font-medium text-gray-500">{label}</label>
        {children}
      </div>
    );
  }

  const ef = (key) => ({
    value: editForm[key] ?? '',
    onChange: e => setEditForm(f => ({ ...f, [key]: e.target.value })),
  });

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Client Reports</h1>
          <p className="text-sm text-gray-500 mt-1">Activity reports for each manufacturer client</p>
        </div>
        {report && (
          <button onClick={() => window.print()} className="btn-secondary">🖨️ Print / Export</button>
        )}
      </div>

      <div className="flex gap-3 mb-6">
        <select className="input w-64" value={selectedMfr} onChange={e => setSelectedMfr(e.target.value)}>
          <option value="">— Select manufacturer —</option>
          {manufacturers.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
        <select className="input w-40" value={period} onChange={e => setPeriod(e.target.value)}>
          {PERIODS.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
        </select>
      </div>

      {loading && <div className="text-center py-12 text-gray-400">Loading report...</div>}
      {!loading && !report && selectedMfr && <div className="text-center py-12 text-gray-400">No data found for this manufacturer</div>}
      {!loading && !selectedMfr && <div className="text-center py-12 text-gray-400">Select a manufacturer above to generate a report</div>}

      {!loading && report && (
        <div className="space-y-6" id="report-content">

          {/* Report header */}
          <div className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-xl font-bold text-gray-900">{report.manufacturer.name}</h2>
                <p className="text-gray-500 text-sm mt-1">Activity Report — {PERIODS.find(p => p.value === report.period)?.label || 'All Time'}</p>
                {report.manufacturer.contact_name && <p className="text-sm text-gray-500 mt-1">Contact: {report.manufacturer.contact_name} · {report.manufacturer.contact_email}</p>}
              </div>
              <div className="text-right text-sm text-gray-400">
                <p>Generated {new Date().toLocaleDateString()}</p>
              </div>
            </div>
          </div>

          {/* Summary stats */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[
              { label: 'Sales Calls', value: report.summary.total_activities, icon: '🤝', color: 'bg-blue-50 text-blue-700' },
              { label: 'Email Campaigns', value: report.summary.total_campaigns, icon: '📧', color: 'bg-purple-50 text-purple-700', sub: `${report.summary.total_campaign_recipients} recipients` },
              { label: 'Trade Shows', value: report.summary.total_trade_shows, icon: '🎪', color: 'bg-orange-50 text-orange-700', sub: `${report.summary.total_trade_show_attendees} attendees` },
              { label: 'Operators Reached', value: report.summary.unique_operators_reached, icon: '🏢', color: 'bg-green-50 text-green-700' },
            ].map(({ label, value, icon, color, sub }) => (
              <div key={label} className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm">
                <div className={`inline-flex items-center justify-center w-10 h-10 rounded-full text-xl mb-2 ${color}`}>{icon}</div>
                <p className="text-3xl font-bold text-gray-900">{value}</p>
                <p className="text-sm text-gray-500">{label}</p>
                {sub && <p className="text-xs text-gray-400">{sub}</p>}
              </div>
            ))}
          </div>

          {/* Products in Line */}
          {report.products.length > 0 && (
            <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
              <h3 className="font-semibold text-gray-800 mb-3">Product Line ({report.products.length} items)</h3>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                {report.products.map(p => (
                  <div key={p.id} className="flex items-center gap-2 text-sm">
                    <span className="w-2 h-2 rounded-full bg-brand-400 flex-shrink-0" />
                    <span className="text-gray-700">{p.name}</span>
                    <span className="text-gray-400 text-xs">({p.category})</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Sales Call Activity */}
          {report.activities.length > 0 && (
            <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
              <h3 className="font-semibold text-gray-800 mb-3">Sales Calls & Presentations ({report.activities.length})</h3>
              <div className="space-y-2">
                {report.activities.map(a => {
                  const key = `activity-${a.id}`;
                  return editKey === key ? (
                    <EditRow key={a.id} onSave={() => saveActivity(a.id)} onCancel={cancelEdit} saving={saving}>
                      <div className="grid grid-cols-2 gap-2">
                        {field('Date', <input type="date" className="input text-sm py-1" {...ef('activity_date')} />)}
                        {field('Type', (
                          <select className="input text-sm py-1" {...ef('type')}>
                            {ACTIVITY_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                          </select>
                        ))}
                      </div>
                      {field('Subject', <input type="text" className="input text-sm py-1" {...ef('subject')} />)}
                      {field('Outcome', <textarea className="input text-sm py-1" rows={2} {...ef('outcome')} />)}
                    </EditRow>
                  ) : (
                    <div key={a.id} className="border border-gray-100 rounded-lg p-3 group">
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex-shrink-0 text-xs text-gray-400 w-20 pt-0.5">{a.activity_date}</div>
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-1">
                            <span className="text-base">{TYPE_ICONS[a.type] || '📝'}</span>
                            <span className="font-medium text-gray-800 text-sm">{a.subject}</span>
                          </div>
                          <div className="flex flex-wrap gap-3 text-xs text-gray-500">
                            {a.account_name && <span>🏢 {a.account_name}</span>}
                            {a.contact_name && <span>👤 {a.contact_name}</span>}
                            {a.products_shown && <span className="text-brand-600">📦 {a.products_shown}</span>}
                          </div>
                          {a.outcome && <p className="text-xs text-gray-500 mt-1 italic">{a.outcome}</p>}
                        </div>
                        <button
                          onClick={() => startEdit(key, { activity_date: a.activity_date, type: a.type, subject: a.subject, outcome: a.outcome || '' })}
                          className="text-xs text-gray-300 hover:text-brand-500 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0"
                          title="Edit"
                        >✏️</button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Campaigns */}
          {report.campaigns.length > 0 && (
            <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
              <h3 className="font-semibold text-gray-800 mb-3">Email Campaigns ({report.campaigns.length})</h3>
              <div className="space-y-2">
                {report.campaigns.map(c => {
                  const key = `campaign-${c.id}`;
                  return editKey === key ? (
                    <EditRow key={c.id} onSave={() => saveCampaign(c.id)} onCancel={cancelEdit} saving={saving}>
                      <div className="grid grid-cols-2 gap-2">
                        {field('Status', (
                          <select className="input text-sm py-1" {...ef('status')}>
                            {CAMPAIGN_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
                          </select>
                        ))}
                        {field('Sent Date', <input type="date" className="input text-sm py-1" {...ef('sent_date')} />)}
                      </div>
                      {field('Name', <input type="text" className="input text-sm py-1" {...ef('name')} />)}
                      {field('Subject Line', <input type="text" className="input text-sm py-1" {...ef('subject')} />)}
                    </EditRow>
                  ) : (
                    <div key={c.id} className="flex items-center justify-between border border-gray-100 rounded-lg p-3 group">
                      <div>
                        <p className="font-medium text-sm text-gray-800">{c.name}</p>
                        {c.subject && <p className="text-xs text-gray-500">Subject: {c.subject}</p>}
                      </div>
                      <div className="flex items-center gap-3">
                        <div className="text-right text-xs text-gray-500">
                          <p className={`font-medium ${c.status === 'sent' ? 'text-green-600' : 'text-gray-400'}`}>{c.status}</p>
                          <p>{c.recipient_count} recipients</p>
                          {c.sent_date && <p>{c.sent_date}</p>}
                        </div>
                        <button
                          onClick={() => startEdit(key, { name: c.name, subject: c.subject || '', status: c.status, sent_date: c.sent_date || '' })}
                          className="text-xs text-gray-300 hover:text-brand-500 opacity-0 group-hover:opacity-100 transition-opacity"
                          title="Edit"
                        >✏️</button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Opportunities / Pipeline */}
          {report.opportunities && report.opportunities.length > 0 && (
            <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
              <h3 className="font-semibold text-gray-800 mb-3">Pipeline Opportunities ({report.opportunities.length})</h3>
              <div className="space-y-2">
                {report.opportunities.map(o => {
                  const key = `opp-${o.id}`;
                  const stage = STAGE_LABELS[o.stage] || STAGE_LABELS.planning;
                  return editKey === key ? (
                    <EditRow key={o.id} onSave={() => saveOpportunity(o.id)} onCancel={cancelEdit} saving={saving}>
                      <div className="grid grid-cols-3 gap-2">
                        {field('Stage', (
                          <select className="input text-sm py-1" {...ef('stage')}>
                            {Object.entries(STAGE_LABELS).map(([v, { label }]) => (
                              <option key={v} value={v}>{label}</option>
                            ))}
                          </select>
                        ))}
                        {field('Est. Cases / Year', <input type="number" className="input text-sm py-1" {...ef('annual_cases')} />)}
                        {field('Expected Close', <input type="date" className="input text-sm py-1" {...ef('expected_close_date')} />)}
                      </div>
                      {field('Title', <input type="text" className="input text-sm py-1" {...ef('title')} />)}
                      {field('Notes', <textarea className="input text-sm py-1" rows={2} {...ef('notes')} />)}
                    </EditRow>
                  ) : (
                    <div key={o.id} className="border border-gray-100 rounded-lg p-3 group">
                      <div className="flex items-start gap-3">
                        <div className="flex-shrink-0 pt-0.5">
                          <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${stage.color}`}>{stage.label}</span>
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-gray-800 text-sm">{o.title}</p>
                          <div className="flex flex-wrap gap-3 text-xs text-gray-500 mt-0.5">
                            {o.account_name && <span>🏢 {o.account_name}</span>}
                            {o.products && <span className="text-brand-600">📦 {o.products}</span>}
                            {o.annual_cases && <span>📊 {Number(o.annual_cases).toLocaleString()} cases/yr</span>}
                            {o.expected_close_date && <span>📅 Close: {o.expected_close_date}</span>}
                          </div>
                          {o.notes && <p className="text-xs text-gray-400 mt-1 italic line-clamp-1">{o.notes}</p>}
                        </div>
                        <button
                          onClick={() => startEdit(key, { title: o.title, stage: o.stage, annual_cases: o.annual_cases || '', expected_close_date: o.expected_close_date || '', notes: o.notes || '', account_id: o.account_id, contact_id: o.contact_id })}
                          className="text-xs text-gray-300 hover:text-brand-500 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0"
                          title="Edit"
                        >✏️</button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Unique Operators Reached */}
          {report.uniqueOperators.length > 0 && (
            <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
              <h3 className="font-semibold text-gray-800 mb-3">Operators Reached ({report.uniqueOperators.length})</h3>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                {report.uniqueOperators.map(op => (
                  <div key={op.id} className="flex items-center gap-2 text-sm">
                    <span className="w-2 h-2 rounded-full bg-green-400 flex-shrink-0" />
                    <span className="text-gray-700">{op.name}</span>
                    <span className="text-gray-400 text-xs capitalize">({op.type})</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Trade Shows — bottom */}
          {report.tradeShows.length > 0 && (
            <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
              <h3 className="font-semibold text-gray-800 mb-3">Trade Shows ({report.tradeShows.length})</h3>
              <div className="space-y-2">
                {report.tradeShows.map(ts => {
                  const key = `ts-${ts.id}`;
                  return editKey === key ? (
                    <EditRow key={ts.id} onSave={() => saveTradeShow(ts.id)} onCancel={cancelEdit} saving={saving}>
                      <div className="grid grid-cols-2 gap-2">
                        {field('Date', <input type="date" className="input text-sm py-1" {...ef('show_date')} />)}
                        {field('Location / Venue', <input type="text" className="input text-sm py-1" {...ef('location')} />)}
                      </div>
                      {field('Show Name', <input type="text" className="input text-sm py-1" {...ef('name')} />)}
                      {field('Description', <textarea className="input text-sm py-1" rows={2} {...ef('description')} />)}
                      {field('Notes / Outcomes', <textarea className="input text-sm py-1" rows={2} {...ef('notes')} />)}
                    </EditRow>
                  ) : (
                    <div key={ts.id} className="border border-gray-100 rounded-lg p-3 group">
                      <div className="flex items-start gap-3">
                        <div className="flex-shrink-0 text-xs text-gray-400 w-24 pt-0.5">{ts.show_date || '—'}</div>
                        <div className="flex-1">
                          <p className="font-medium text-sm text-gray-800">{ts.name}</p>
                          <div className="flex flex-wrap gap-3 text-xs text-gray-500 mt-0.5">
                            {ts.distributor_name && <span>🚚 {ts.distributor_name}</span>}
                            {ts.location && <span>📍 {ts.location}</span>}
                            <span>👥 {ts.attendee_count} attendees</span>
                            {ts.products_shown && <span className="text-brand-600">📦 {ts.products_shown}</span>}
                          </div>
                        </div>
                        <button
                          onClick={() => startEdit(key, { name: ts.name, show_date: ts.show_date || '', location: ts.location || '', description: ts.description || '', notes: ts.notes || '', distributor_id: ts.distributor_id || '' })}
                          className="text-xs text-gray-300 hover:text-brand-500 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0"
                          title="Edit"
                        >✏️</button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

        </div>
      )}
    </div>
  );
}
