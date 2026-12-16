import { useState, useEffect, useRef } from 'react';
import { api } from '../api';
import { useUser } from '../context/UserContext';

// ── Campaign Emails Tab ────────────────────────────────────────────────────
function CampaignEmailsTab() {
  const { currentUser } = useUser();
  const isManager = currentUser?.role === 'manager';

  const [emails, setEmails] = useState([]);
  const [campaigns, setCampaigns] = useState([]);
  const [loading, setLoading] = useState(false);
  const [filterCampaign, setFilterCampaign] = useState('');
  const [filterStatus, setFilterStatus] = useState('draft');
  const [expandedId, setExpandedId] = useState(null);
  const [editBody, setEditBody] = useState({});
  const [saving, setSaving] = useState(false);
  const [sending, setSending] = useState(null);

  async function load() {
    setLoading(true);
    try {
      const params = {};
      if (filterCampaign) params.campaign_id = filterCampaign;
      if (filterStatus) params.status = filterStatus;
      if (!isManager && currentUser?.id) params.user_id = currentUser.id;
      setEmails(await api.getCampaignEmails(params));
    } finally { setLoading(false); }
  }

  useEffect(() => {
    api.getCampaigns().then(setCampaigns).catch(() => {});
    load();
  }, []);

  useEffect(() => { load(); }, [filterCampaign, filterStatus]);

  function openEmail(e) {
    if (expandedId === e.id) { setExpandedId(null); return; }
    setExpandedId(e.id);
    setEditBody({ subject: e.subject, body: e.body, to_email: e.to_email, to_name: e.to_name });
  }

  async function save(id) {
    setSaving(true);
    try {
      const updated = await api.updateCampaignEmail(id, editBody);
      setEmails(es => es.map(e => e.id === id ? updated : e));
    } catch (err) { alert(err.message); }
    finally { setSaving(false); }
  }

  async function send(id) {
    setSending(id);
    try {
      const res = await api.sendCampaignEmail(id);
      setEmails(es => es.map(e => e.id === id ? res.email : e));
      setExpandedId(null);
      if (res.simulated) alert('Logged as sent. (No SMTP configured — set SMTP_HOST, SMTP_USER, SMTP_PASS to send real emails.)');
    } catch (err) { alert(err.message); }
    finally { setSending(null); }
  }

  async function discard(id) {
    if (!confirm('Discard this draft?')) return;
    try {
      await api.discardCampaignEmail(id);
      setEmails(es => es.map(e => e.id === id ? { ...e, status: 'discarded' } : e));
      if (expandedId === id) setExpandedId(null);
    } catch (err) { alert(err.message); }
  }

  const ef = key => ({
    value: editBody[key] ?? '',
    onChange: e => setEditBody(b => ({ ...b, [key]: e.target.value })),
  });

  const STATUS_STYLES = {
    draft:     'bg-yellow-50 text-yellow-700',
    sent:      'bg-green-50  text-green-700',
    discarded: 'bg-gray-100  text-gray-400',
  };

  return (
    <div>
      {/* Filters */}
      <div className="flex gap-3 mb-4">
        <select className="input text-sm py-1 w-40" value={filterStatus} onChange={e => setFilterStatus(e.target.value)}>
          <option value="">All statuses</option>
          <option value="draft">Draft</option>
          <option value="sent">Sent</option>
          <option value="discarded">Discarded</option>
        </select>
        <select className="input text-sm py-1 w-56" value={filterCampaign} onChange={e => setFilterCampaign(e.target.value)}>
          <option value="">All campaigns</option>
          {campaigns.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </div>

      {loading && <div className="text-center py-12 text-gray-400">Loading…</div>}

      {!loading && emails.length === 0 && (
        <div className="text-center py-16 text-gray-400">
          <p className="text-4xl mb-3">📤</p>
          <p className="font-medium">No campaign emails yet</p>
          <p className="text-sm mt-1">Managers can generate emails from the Campaigns page.</p>
        </div>
      )}

      <div className="space-y-2">
        {emails.map(e => {
          const isOpen = expandedId === e.id;
          return (
            <div key={e.id} className={`bg-white rounded-xl border transition-colors shadow-sm ${isOpen ? 'border-brand-200' : 'border-gray-200'}`}>
              <button onClick={() => openEmail(e)} className="w-full text-left p-4 flex items-start gap-3">
                <span className={`flex-shrink-0 text-xs px-2 py-0.5 rounded-full font-medium mt-0.5 ${STATUS_STYLES[e.status]}`}>
                  {e.status}
                </span>
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-gray-800 text-sm truncate">{e.subject}</p>
                  <div className="flex gap-2 text-xs text-gray-500 mt-0.5 flex-wrap">
                    <span>To: {e.to_name || e.to_email || '—'}</span>
                    {e.account_name && <><span>·</span><span>{e.account_name}</span></>}
                    <span>·</span>
                    <span className="text-brand-600">{e.campaign_name}</span>
                    {e.user_name && <><span>·</span><span>From: {e.user_name}</span></>}
                    {e.sent_at && <><span>·</span><span className="text-green-600">Sent {e.sent_at.slice(0, 10)}</span></>}
                  </div>
                </div>
                <span className="text-gray-400 text-xs flex-shrink-0 mt-1">{isOpen ? '▲' : '▼'}</span>
              </button>

              {isOpen && (
                <div className="border-t border-brand-100 p-4 space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="flex flex-col gap-0.5">
                      <label className="text-xs font-medium text-gray-500">To (Name)</label>
                      <input type="text" className="input text-sm py-1" {...ef('to_name')} disabled={e.status === 'sent'} />
                    </div>
                    <div className="flex flex-col gap-0.5">
                      <label className="text-xs font-medium text-gray-500">To (Email)</label>
                      <input type="email" className="input text-sm py-1" {...ef('to_email')} disabled={e.status === 'sent'} />
                    </div>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <label className="text-xs font-medium text-gray-500">Subject</label>
                    <input type="text" className="input text-sm py-1" {...ef('subject')} disabled={e.status === 'sent'} />
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <label className="text-xs font-medium text-gray-500">Email Body</label>
                    <textarea className="input text-sm py-1.5 leading-relaxed font-mono" rows={14} {...ef('body')} disabled={e.status === 'sent'} />
                  </div>

                  {e.status !== 'sent' && e.status !== 'discarded' && (
                    <div className="flex justify-between items-center pt-1 border-t border-brand-100">
                      <button onClick={() => discard(e.id)} className="text-xs text-red-400 hover:text-red-600">Discard</button>
                      <div className="flex gap-2">
                        <button onClick={() => save(e.id)} disabled={saving} className="btn-secondary text-sm py-1 px-3 disabled:opacity-50">
                          {saving ? 'Saving…' : 'Save Changes'}
                        </button>
                        <button onClick={() => send(e.id)} disabled={sending === e.id} className="btn-primary text-sm py-1 px-3 disabled:opacity-50">
                          {sending === e.id ? 'Sending…' : '✉️ Send Email'}
                        </button>
                      </div>
                    </div>
                  )}

                  {e.status === 'sent' && (
                    <p className="text-xs text-green-600 text-center pt-1 border-t border-brand-100">
                      Sent on {e.sent_at?.slice(0, 10)}
                    </p>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── Period helpers ─────────────────────────────────────────────────────────
function fmt(d) { return d.toISOString().slice(0, 10); }

const PERIODS = [
  { value: 'last_week',    label: 'Last Week' },
  { value: 'this_week',   label: 'This Week' },
  { value: 'last_month',  label: 'Last Month' },
  { value: 'this_month',  label: 'This Month' },
  { value: 'last_quarter',label: 'Last Quarter' },
  { value: 'custom',      label: 'Custom Range' },
];

function getPeriodRange(period) {
  const t = new Date(); t.setHours(12, 0, 0, 0);
  const iso = d => fmt(d);
  const monday = d => { const n = new Date(d); const dy = n.getDay(); n.setDate(n.getDate() - (dy === 0 ? 6 : dy - 1)); return n; };

  if (period === 'last_week') {
    const m = monday(t); m.setDate(m.getDate() - 7);
    const s = new Date(m); s.setDate(m.getDate() + 6);
    return { date_from: iso(m), date_to: iso(s), label: 'Last Week' };
  }
  if (period === 'this_week') {
    return { date_from: iso(monday(t)), date_to: iso(t), label: 'This Week' };
  }
  if (period === 'last_month') {
    const s = new Date(t.getFullYear(), t.getMonth() - 1, 1);
    const e = new Date(t.getFullYear(), t.getMonth(), 0);
    return { date_from: iso(s), date_to: iso(e), label: s.toLocaleString('default', { month: 'long', year: 'numeric' }) };
  }
  if (period === 'this_month') {
    const s = new Date(t.getFullYear(), t.getMonth(), 1);
    return { date_from: iso(s), date_to: iso(t), label: t.toLocaleString('default', { month: 'long', year: 'numeric' }) };
  }
  if (period === 'last_quarter') {
    const q = Math.floor(t.getMonth() / 3);
    const s = new Date(q === 0 ? t.getFullYear() - 1 : t.getFullYear(), ((q - 1) * 3 + 12) % 12, 1);
    const e = new Date(s.getFullYear(), s.getMonth() + 3, 0);
    return { date_from: iso(s), date_to: iso(e), label: `Q${Math.floor(s.getMonth() / 3) + 1} ${s.getFullYear()}` };
  }
  return null; // custom — caller provides dates
}

const STATUS_STYLES = {
  draft:      'bg-yellow-50 text-yellow-700',
  sent:       'bg-green-50  text-green-700',
  discarded:  'bg-gray-100  text-gray-400',
};
const STATUS_LABELS = { draft: 'needs approval', sent: 'sent', discarded: 'discarded' };

// Roles that can approve and send an auto-drafted weekly recap.
const APPROVER_ROLES = ['manager', 'ceo', 'client_manager'];
const WEEKDAYS = ['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

function scheduleText(schedule) {
  if (!schedule) return '';
  if (!schedule.enabled) return 'Automatic drafting is off.';
  const h = schedule.scheduleHour;
  const time = h === 0 ? '12 AM' : h < 12 ? `${h} AM` : h === 12 ? '12 PM' : `${h - 12} PM`;
  const zone = schedule.timeZone === 'America/Chicago' ? 'Central' : schedule.timeZone;
  return `Claude drafts them every ${WEEKDAYS[schedule.scheduleDay]} at ${time} ${zone}.`;
}

// `embedded`: shown on the Communication Hub's "To send" tab. `initialTab`: 'weekly' or 'campaigns'.
export default function EmailDrafts({ embedded = false, initialTab = 'weekly' }) {
  const { currentUser, users } = useUser();
  const isManager = currentUser?.role === 'manager';
  const [tab, setTab] = useState(initialTab); // 'weekly' | 'campaigns'

  const [manufacturers, setManufacturers] = useState([]);
  const [drafts, setDrafts] = useState([]);
  const [statsRows, setStatsRows] = useState([]);
  const [loading, setLoading] = useState(false);

  // Generate form
  const [showForm, setShowForm] = useState(false);
  const [selectedMfrIds, setSelectedMfrIds] = useState([]);
  const [mfrDropdownOpen, setMfrDropdownOpen] = useState(false);
  const mfrDropdownRef = useRef(null);
  const [genForm, setGenForm] = useState({
    period: 'last_week',
    custom_from: '',
    custom_to: '',
  });
  const [generating, setGenerating] = useState(false);

  // Draft expansion / editing
  const [expandedId, setExpandedId] = useState(null);
  const [editBody, setEditBody] = useState({});
  const [saving, setSaving] = useState(false);
  const [sending, setSending] = useState(null);
  const [showSourceId, setShowSourceId] = useState(null);

  // Weekly recap automation
  const [recapStatus, setRecapStatus] = useState(null);
  const [runningRecaps, setRunningRecaps] = useState(false);
  const [recapRunResult, setRecapRunResult] = useState(null);
  const canApproveRecaps = APPROVER_ROLES.includes(currentUser?.role);

  // Filters
  const [filterStatus, setFilterStatus] = useState('');
  const [filterMfr, setFilterMfr] = useState('');

  useEffect(() => {
    api.getManufacturers({ active: 'true' }).then(setManufacturers);
    load();
    loadRecapStatus();
    if (isManager) api.getEmailDraftStats().then(setStatsRows);
  }, []);

  function loadRecapStatus() {
    api.getRecapStatus().then(setRecapStatus).catch(() => {});
  }

  async function runWeeklyRecaps() {
    setRunningRecaps(true);
    setRecapRunResult(null);
    try {
      const res = await api.runWeeklyRecaps({ user_id: currentUser?.id });
      setRecapRunResult(res);
      if (res.drafts.length) {
        setFilterStatus('draft');
        await load();
      }
      loadRecapStatus();
    } catch (e) { alert(e.message); }
    finally { setRunningRecaps(false); }
  }

  // Close manufacturer dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(e) {
      if (mfrDropdownRef.current && !mfrDropdownRef.current.contains(e.target)) {
        setMfrDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  async function load() {
    setLoading(true);
    try {
      const params = {};
      if (filterStatus) params.status = filterStatus;
      if (filterMfr) params.manufacturer_id = filterMfr;
      setDrafts(await api.getEmailDrafts(params));
    } finally { setLoading(false); }
  }

  // Re-fetch when filters change
  useEffect(() => { load(); }, [filterStatus, filterMfr]);

  function toggleMfr(id) {
    setSelectedMfrIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  }

  async function generate() {
    if (selectedMfrIds.length === 0) return;
    const range = genForm.period === 'custom'
      ? { date_from: genForm.custom_from, date_to: genForm.custom_to, label: `${genForm.custom_from} – ${genForm.custom_to}` }
      : getPeriodRange(genForm.period);
    if (!range?.date_from || !range?.date_to) return alert('Please select a valid period');
    setGenerating(true);
    try {
      const newDrafts = [];
      for (const mfrId of selectedMfrIds) {
        const draft = await api.generateEmailDraft({
          manufacturer_id: mfrId,
          user_id: String(currentUser.id),
          date_from: range.date_from,
          date_to: range.date_to,
          period_label: range.label,
        });
        newDrafts.push(draft);
      }
      setDrafts(d => [...newDrafts, ...d]);
      if (newDrafts.length > 0) {
        setExpandedId(newDrafts[0].id);
        setEditBody({ subject: newDrafts[0].subject, body: newDrafts[0].body, to_email: newDrafts[0].to_email, to_name: newDrafts[0].to_name });
      }
      setShowForm(false);
      setSelectedMfrIds([]);
    } catch (e) { alert(e.message); }
    finally { setGenerating(false); }
  }

  function openDraft(d) {
    if (expandedId === d.id) { setExpandedId(null); return; }
    setExpandedId(d.id);
    setEditBody({ subject: d.subject, body: d.body, to_email: d.to_email, to_name: d.to_name });
  }

  async function saveDraft(id) {
    setSaving(true);
    try {
      const updated = await api.updateEmailDraft(id, editBody);
      setDrafts(ds => ds.map(d => d.id === id ? updated : d));
    } catch (e) { alert(e.message); }
    finally { setSaving(false); }
  }

  async function sendDraft(d) {
    const to = editBody.to_email || d.to_email;
    if (!to) return alert('Add the recipient\'s email address first.');
    if (!confirm(`Approve this recap and send it to ${editBody.to_name || d.to_name || to} <${to}>?`)) return;
    const id = d.id;
    setSending(id);
    try {
      // Save any edits first so the approved text is what goes out.
      await api.updateEmailDraft(id, editBody);
      const res = await api.sendEmailDraft(id, currentUser?.id);
      setDrafts(ds => ds.map(d => d.id === id ? res.draft : d));
      setExpandedId(null);
      if (res.simulated) alert('Email logged as sent. (No SMTP configured — set SMTP_HOST, SMTP_USER, SMTP_PASS env vars to send real emails.)');
      if (isManager) api.getEmailDraftStats().then(setStatsRows);
      loadRecapStatus();
    } catch (e) { alert(e.message); }
    finally { setSending(null); }
  }

  async function discardDraft(id) {
    if (!confirm('Discard this draft?')) return;
    try {
      await api.discardEmailDraft(id);
      setDrafts(ds => ds.map(d => d.id === id ? { ...d, status: 'discarded' } : d));
      if (expandedId === id) setExpandedId(null);
      loadRecapStatus();
    } catch (e) { alert(e.message); }
  }

  const ef = key => ({
    value: editBody[key] ?? '',
    onChange: e => setEditBody(b => ({ ...b, [key]: e.target.value })),
  });

  // ── Manager stats grouping ─────────────────────────────────────────────────
  const statsByRep = {};
  statsRows.forEach(r => {
    const key = r.user_name || r.salesperson_name;
    if (!statsByRep[key]) statsByRep[key] = { name: key, manufacturers: [], total_sent: 0 };
    statsByRep[key].manufacturers.push(r);
    statsByRep[key].total_sent += r.emails_sent;
  });

  return (
    <div className={embedded ? 'max-w-4xl' : 'p-6 max-w-4xl mx-auto'}>
      <div className="flex items-center justify-between mb-4">
        {embedded
          ? <p className="text-sm text-gray-500">Nothing goes out until you press Send.</p>
          : <h1 className="text-2xl font-semibold tracking-tight text-gray-900">Email Drafts</h1>}
        {tab === 'weekly' && (
          <button onClick={() => setShowForm(s => !s)} className="btn-primary">
            {showForm ? 'Cancel' : '+ Generate Draft'}
          </button>
        )}
      </div>

      {/* Tab switcher */}
      <div className="flex gap-1 mb-6 bg-gray-100 p-1 rounded-lg w-fit">
        <button
          onClick={() => setTab('weekly')}
          className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${tab === 'weekly' ? 'bg-white shadow text-gray-900' : 'text-gray-500 hover:text-gray-700'}`}
        >
          Weekly Summaries
        </button>
        <button
          onClick={() => setTab('campaigns')}
          className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${tab === 'campaigns' ? 'bg-white shadow text-gray-900' : 'text-gray-500 hover:text-gray-700'}`}
        >
          Campaign Emails
        </button>
      </div>

      {tab === 'campaigns' && <CampaignEmailsTab />}
      {tab === 'weekly' && (<>

      {/* ── Weekly recap automation ──────────────────────────────────────── */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5 mb-6">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div className="min-w-0 flex-1">
            <h2 className="font-semibold text-gray-800">Weekly manufacturer recaps</h2>
            <p className="text-sm text-gray-500 mt-1">
              One recap per manufacturer, written from the week's logged calls, deals and trade shows.
              {' '}{scheduleText(recapStatus?.schedule)} Nothing goes out until a manager approves it.
            </p>
            {recapStatus?.pending > 0 && (
              <button onClick={() => setFilterStatus('draft')}
                className="mt-2 text-sm font-medium text-amber-700 hover:underline">
                {recapStatus.pending} waiting for approval →
              </button>
            )}
          </div>
          <button onClick={runWeeklyRecaps} disabled={runningRecaps}
            className="btn-secondary text-sm disabled:opacity-50 flex items-center gap-2 flex-shrink-0">
            {runningRecaps ? <><span className="animate-spin">⟳</span> Drafting recaps…</> : "Draft this week's recaps now"}
          </button>
        </div>
        {runningRecaps && (
          <p className="text-xs text-gray-400 italic mt-3">This takes a few seconds per manufacturer.</p>
        )}
        {recapRunResult && (
          <div className="text-xs text-gray-600 mt-3 space-y-0.5">
            <p>
              Drafted {recapRunResult.created.length} recap{recapRunResult.created.length === 1 ? '' : 's'}.
              {' '}{recapRunResult.skipped.filter(x => x.reason === 'already drafted').length > 0 &&
                `${recapRunResult.skipped.filter(x => x.reason === 'already drafted').length} already drafted this week. `}
              {recapRunResult.skipped.filter(x => x.reason !== 'already drafted').length > 0 &&
                `${recapRunResult.skipped.filter(x => x.reason !== 'already drafted').length} had no activity this week.`}
            </p>
            {recapRunResult.failed.map(f => (
              <p key={f.manufacturer} className="text-red-600">{f.manufacturer}: {f.error}</p>
            ))}
          </div>
        )}
      </div>

      {/* ── Generate form ────────────────────────────────────────────────── */}
      {showForm && (
        <div className="bg-white rounded-xl border border-brand-200 shadow-sm p-5 mb-6 space-y-4">
          <h2 className="font-semibold text-gray-800">Generate New Email Draft</h2>
          <div className="grid grid-cols-2 gap-3">
            {/* Multi-select manufacturer dropdown */}
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-gray-500">Manufacturer (Client)</label>
              <div className="relative" ref={mfrDropdownRef}>
                <button
                  type="button"
                  onClick={() => setMfrDropdownOpen(o => !o)}
                  className="input text-sm py-1.5 w-full text-left flex items-center justify-between"
                >
                  <span className={selectedMfrIds.length === 0 ? 'text-gray-400' : 'text-gray-800'}>
                    {selectedMfrIds.length === 0
                      ? '— Select clients —'
                      : selectedMfrIds.length === 1
                        ? manufacturers.find(m => String(m.id) === selectedMfrIds[0])?.name
                        : `${selectedMfrIds.length} clients selected`}
                  </span>
                  <span className="text-gray-400 ml-2">{mfrDropdownOpen ? '▲' : '▼'}</span>
                </button>
                {mfrDropdownOpen && (
                  <div className="absolute z-20 top-full left-0 right-0 mt-1 bg-white border border-gray-200 rounded-lg shadow-lg max-h-52 overflow-y-auto">
                    {manufacturers.map(m => (
                      <label key={m.id} className="flex items-center gap-2.5 px-3 py-2 hover:bg-gray-50 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={selectedMfrIds.includes(String(m.id))}
                          onChange={() => toggleMfr(String(m.id))}
                          className="rounded border-gray-300 text-brand-600 focus:ring-brand-500"
                        />
                        <span className="text-sm text-gray-700">{m.name}</span>
                      </label>
                    ))}
                  </div>
                )}
              </div>
              {selectedMfrIds.length > 1 && (
                <p className="text-xs text-gray-400">Will generate one draft per client ({selectedMfrIds.length} total)</p>
              )}
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-gray-500">Period</label>
              <select className="input text-sm py-1.5"
                value={genForm.period}
                onChange={e => setGenForm(f => ({ ...f, period: e.target.value }))}>
                {PERIODS.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
              </select>
            </div>
          </div>
          {genForm.period === 'custom' && (
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1">
                <label className="text-xs font-medium text-gray-500">From</label>
                <input type="date" className="input text-sm py-1.5"
                  value={genForm.custom_from}
                  onChange={e => setGenForm(f => ({ ...f, custom_from: e.target.value }))} />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs font-medium text-gray-500">To</label>
                <input type="date" className="input text-sm py-1.5"
                  value={genForm.custom_to}
                  onChange={e => setGenForm(f => ({ ...f, custom_to: e.target.value }))} />
              </div>
            </div>
          )}
          <div className="flex justify-end">
            <button onClick={generate} disabled={selectedMfrIds.length === 0 || generating}
              className="btn-primary disabled:opacity-50 flex items-center gap-2">
              {generating ? (
                <><span className="animate-spin">⟳</span> Claude is writing…</>
              ) : '✨ Generate with Claude'}
            </button>
          </div>
          {generating && (
            <p className="text-xs text-center text-gray-400 italic">
              Pulling this week's CRM data and drafting the email… usually takes 5–10 seconds.
            </p>
          )}
        </div>
      )}

      {/* ── Manager stats panel ───────────────────────────────────────────── */}
      {isManager && Object.keys(statsByRep).length > 0 && (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5 mb-6">
          <h2 className="font-semibold text-gray-800 mb-3">Rep Email Activity (CRM-sent)</h2>
          <div className="space-y-3">
            {Object.values(statsByRep).map(rep => (
              <div key={rep.name}>
                <div className="flex items-center gap-2 mb-1">
                  <span className="font-medium text-sm text-gray-800">{rep.name}</span>
                  <span className="text-xs bg-green-50 text-green-700 px-2 py-0.5 rounded-full font-medium">
                    {rep.total_sent} sent
                  </span>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-1.5">
                  {rep.manufacturers.map(r => (
                    <div key={r.manufacturer_id} className="text-xs bg-gray-50 rounded-lg px-2.5 py-1.5 flex justify-between items-center">
                      <span className="text-gray-700">{r.manufacturer_name}</span>
                      <span className="text-gray-400">{r.emails_sent}/{r.total_drafts}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <p className="text-xs text-gray-400 mt-3 italic">
            Showing emails sent via this CRM. For full Gmail/Outlook tracking, see the integration note below.
          </p>
        </div>
      )}

      {/* ── Filters ───────────────────────────────────────────────────────── */}
      <div className="flex gap-3 mb-4">
        <select className="input text-sm py-1 w-40" value={filterStatus} onChange={e => setFilterStatus(e.target.value)}>
          <option value="">All statuses</option>
          <option value="draft">Needs approval</option>
          <option value="sent">Sent</option>
          <option value="discarded">Discarded</option>
        </select>
        <select className="input text-sm py-1 w-52" value={filterMfr} onChange={e => setFilterMfr(e.target.value)}>
          <option value="">All manufacturers</option>
          {manufacturers.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
      </div>

      {/* ── Draft list ────────────────────────────────────────────────────── */}
      {loading && <div className="text-center py-12 text-gray-400">Loading drafts…</div>}

      {!loading && drafts.length === 0 && (
        <div className="text-center py-16 text-gray-400">
          <p className="text-4xl mb-3">✉️</p>
          <p className="font-medium">No drafts yet</p>
          <p className="text-sm mt-1">Click "Generate Draft" to create your first AI-written weekly summary</p>
        </div>
      )}

      <div className="space-y-2">
        {drafts.map(d => {
          const isOpen = expandedId === d.id;
          return (
            <div key={d.id} className={`bg-white rounded-xl border transition-colors shadow-sm ${isOpen ? 'border-brand-200' : 'border-gray-200'}`}>
              {/* Summary row */}
              <button onClick={() => openDraft(d)} className="w-full text-left p-4 flex items-start gap-3">
                <span className={`flex-shrink-0 text-xs px-2 py-0.5 rounded-full font-medium mt-0.5 ${STATUS_STYLES[d.status]}`}>
                  {STATUS_LABELS[d.status] || d.status}
                </span>
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-gray-800 text-sm truncate">{d.subject}</p>
                  <div className="flex gap-3 text-xs text-gray-500 mt-0.5 flex-wrap">
                    <span className="font-medium text-gray-700">{d.manufacturer_name}</span>
                    <span>·</span>
                    <span>To: {d.to_name || d.to_email || '—'}</span>
                    <span>·</span>
                    <span>From: {d.salesperson_name}</span>
                    <span>·</span>
                    <span>📅 {d.week_of}{d.date_to ? ` – ${d.date_to}` : ''}</span>
                    {d.source === 'auto' && <><span>·</span><span className="text-brand-600">Auto-drafted</span></>}
                    {d.sent_at && <><span>·</span><span className="text-green-600">Sent {d.sent_at?.slice(0, 10)}</span></>}
                  </div>
                </div>
                <span className="text-gray-400 text-xs flex-shrink-0 mt-1">{isOpen ? '▲' : '▼'}</span>
              </button>

              {/* Expanded editor */}
              {isOpen && (
                <div className="border-t border-brand-100 p-4 space-y-3">
                  {/* To / Subject row */}
                  <div className="grid grid-cols-2 gap-3">
                    <div className="flex flex-col gap-0.5">
                      <label className="text-xs font-medium text-gray-500">To (Name)</label>
                      <input type="text" className="input text-sm py-1" {...ef('to_name')}
                        disabled={d.status === 'sent'} />
                    </div>
                    <div className="flex flex-col gap-0.5">
                      <label className="text-xs font-medium text-gray-500">To (Email)</label>
                      <input type="email" className="input text-sm py-1" {...ef('to_email')}
                        disabled={d.status === 'sent'} />
                    </div>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <label className="text-xs font-medium text-gray-500">Subject</label>
                    <input type="text" className="input text-sm py-1" {...ef('subject')}
                      disabled={d.status === 'sent'} />
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <label className="text-xs font-medium text-gray-500">Email Body</label>
                    <textarea className="input text-sm py-1.5 leading-relaxed font-mono" rows={16}
                      {...ef('body')} disabled={d.status === 'sent'} />
                  </div>

                  {d.source_data && (
                    <div>
                      <button type="button" onClick={() => setShowSourceId(showSourceId === d.id ? null : d.id)}
                        className="text-xs text-brand-600 hover:underline">
                        {showSourceId === d.id ? 'Hide' : 'Check'} the CRM data Claude used
                      </button>
                      {showSourceId === d.id && (
                        <pre className="mt-2 text-xs bg-gray-50 border border-gray-200 rounded-lg p-3 whitespace-pre-wrap max-h-72 overflow-y-auto text-gray-600">
                          {d.source_data}
                        </pre>
                      )}
                    </div>
                  )}

                  {d.status !== 'sent' && d.status !== 'discarded' && (
                    <div className="flex justify-between items-center pt-1 border-t border-brand-100">
                      <button onClick={() => discardDraft(d.id)} className="text-xs text-red-400 hover:text-red-600">
                        Discard
                      </button>
                      <div className="flex gap-2">
                        <button onClick={() => saveDraft(d.id)} disabled={saving}
                          className="btn-secondary text-sm py-1 px-3 disabled:opacity-50">
                          {saving ? 'Saving…' : 'Save Changes'}
                        </button>
                        {d.source === 'auto' && !canApproveRecaps ? (
                          <span className="text-xs text-gray-400 self-center">A manager approves and sends weekly recaps</span>
                        ) : (
                          <button onClick={() => sendDraft(d)} disabled={sending === d.id || !(editBody.to_email || '').includes('@')}
                            title={(editBody.to_email || '').includes('@') ? '' : 'Add the recipient\'s email address first'}
                            className="btn-primary text-sm py-1 px-3 disabled:opacity-50">
                            {sending === d.id ? 'Sending…' : '✓ Approve & Send'}
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {d.status === 'sent' && (
                    <p className="text-xs text-green-600 text-center pt-1 border-t border-brand-100">
                      Sent on {d.sent_at?.slice(0, 10)}{d.approved_by_name ? `, approved by ${d.approved_by_name}` : ''}
                    </p>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* ── Gmail/Outlook integration note ───────────────────────────────── */}
      {isManager && (
        <div className="mt-8 bg-blue-50 border border-blue-200 rounded-xl p-5">
          <h3 className="font-semibold text-blue-900 mb-2">📬 Full Email Tracking (Gmail / Outlook)</h3>
          <p className="text-sm text-blue-800 mb-3">
            The stats above show emails sent <strong>from this CRM</strong>. To track all back-and-forth
            email between reps and clients (including replies, externally composed emails, etc.), you need:
          </p>
          <ul className="text-sm text-blue-800 space-y-1 list-disc list-inside">
            <li><strong>Gmail:</strong> Register a Google OAuth 2.0 app in Google Cloud Console → grant <code>gmail.readonly</code> scope → each rep authorizes once → we sync thread counts nightly</li>
            <li><strong>Outlook / Microsoft 365:</strong> Register an Azure AD app → grant <code>Mail.Read</code> Microsoft Graph scope → same OAuth flow</li>
          </ul>
          <p className="text-sm text-blue-700 mt-3 italic">
            This requires your IT team to register the OAuth app and provide credentials. Once set up, we can show full conversation history and reply counts per rep/client pair here.
          </p>
        </div>
      )}
      </>)}
    </div>
  );
}
