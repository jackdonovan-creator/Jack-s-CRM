import { useState, useEffect } from 'react';
import { api } from '../api';
import { useUser } from '../context/UserContext';
import Modal from '../components/Modal';

const STATUS_COLORS = {
  draft: 'bg-gray-100 text-gray-600',
  sent: 'bg-green-100 text-green-700',
  scheduled: 'bg-blue-100 text-blue-700',
};

// ── Generate Emails Modal ──────────────────────────────────────────────────
function GenerateEmailsModal({ campaign, accounts, users, onGenerated, onClose }) {
  const { currentUser } = useUser();
  const [repId, setRepId] = useState(String(currentUser?.id || ''));
  const [selected, setSelected] = useState([]);
  const [generating, setGenerating] = useState(false);
  const [progress, setProgress] = useState(null); // { created, total }
  const [error, setError] = useState('');

  const reps = users.filter(u => u.role === 'rep' || u.id === currentUser?.id);

  function toggleAccount(id) {
    setSelected(s => s.includes(id) ? s.filter(x => x !== id) : [...s, id]);
  }

  function selectAll() { setSelected(accounts.map(a => a.id)); }
  function clearAll() { setSelected([]); }

  async function generate() {
    if (!selected.length) return;
    setGenerating(true);
    setError('');
    setProgress({ created: 0, total: selected.length });
    try {
      const result = await api.generateCampaignEmails(campaign.id, {
        user_id: repId || null,
        account_ids: selected,
      });
      setProgress({ created: result.created, total: selected.length });
      onGenerated(result.created);
    } catch (e) {
      setError(e.message || 'Generation failed.');
    } finally {
      setGenerating(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Campaign goal reminder */}
      {campaign.goal && (
        <div className="bg-brand-50 border border-brand-200 rounded-lg p-3 text-sm text-brand-800">
          <span className="font-medium">Campaign goal: </span>{campaign.goal}
        </div>
      )}

      {/* Rep selector */}
      <div>
        <label className="label">Sending Rep</label>
        <select className="input" value={repId} onChange={e => setRepId(e.target.value)}>
          <option value="">— No specific rep —</option>
          {reps.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
        </select>
        <p className="text-xs text-gray-400 mt-1">All generated emails will be queued for this rep to send.</p>
      </div>

      {/* Account selector */}
      <div>
        <div className="flex items-center justify-between mb-1">
          <label className="label !mb-0">Select Accounts ({selected.length} selected)</label>
          <div className="flex gap-2 text-xs">
            <button className="text-brand-600 hover:underline" onClick={selectAll}>All</button>
            <button className="text-gray-400 hover:underline" onClick={clearAll}>None</button>
          </div>
        </div>
        <div className="border border-gray-200 rounded-lg max-h-64 overflow-y-auto">
          {accounts.map(a => (
            <label key={a.id} className="flex items-center gap-2 px-3 py-2 border-b border-gray-100 last:border-0 hover:bg-gray-50 cursor-pointer text-sm">
              <input
                type="checkbox"
                checked={selected.includes(a.id)}
                onChange={() => toggleAccount(a.id)}
              />
              <span className="font-medium flex-1">{a.name}</span>
              {a.city && <span className="text-gray-400 text-xs">{a.city}</span>}
              {a.distributor_name && <span className="text-xs text-gray-400">· {a.distributor_name}</span>}
            </label>
          ))}
          {accounts.length === 0 && <p className="text-gray-400 text-sm px-3 py-3">No accounts found.</p>}
        </div>
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      {/* Progress / result */}
      {progress && !generating && (
        <div className="bg-green-50 border border-green-200 rounded-lg p-3 text-sm text-green-800">
          ✓ {progress.created} emails generated and added to the rep's draft queue.
        </div>
      )}

      <div className="flex justify-end gap-3">
        <button className="btn-secondary" onClick={onClose}>{progress && !generating ? 'Close' : 'Cancel'}</button>
        {!progress && (
          <button
            className="btn-primary"
            onClick={generate}
            disabled={generating || selected.length === 0}
          >
            {generating
              ? `✨ Generating… (${selected.length} emails)`
              : `✨ Generate ${selected.length || ''} Emails with AI`}
          </button>
        )}
      </div>

      {generating && (
        <p className="text-xs text-center text-gray-400 italic">
          Claude is writing personalized emails for each account — usually 10–20 seconds for a large batch.
        </p>
      )}
    </div>
  );
}

// ── Create Campaign Form ───────────────────────────────────────────────────
function CampaignForm({ manufacturers, onSubmit, onCancel }) {
  const [form, setForm] = useState({ name: '', goal: '', manufacturer_id: '', type: 'email' });
  const set = k => e => setForm(f => ({ ...f, [k]: e.target.value }));

  return (
    <form onSubmit={e => { e.preventDefault(); onSubmit(form); }} className="space-y-4">
      <div>
        <label className="label">Campaign Name *</label>
        <input className="input" value={form.name} onChange={set('name')} required placeholder="e.g. Spring Menu Push — New Pasta Line" />
      </div>
      <div>
        <label className="label">Campaign Goal / AI Brief *</label>
        <textarea
          className="input"
          rows={3}
          value={form.goal}
          onChange={set('goal')}
          required
          placeholder="Describe what Claude should write about. e.g. 'Introduce our new line of Italian sauces launching in April. Mention our limited-time distributor pricing and invite operators to a tasting demo. Tone: warm and personal.'"
        />
        <p className="text-xs text-gray-400 mt-1">This is what Claude uses to write each personalized email.</p>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label">Product Line / Manufacturer</label>
          <select className="input" value={form.manufacturer_id} onChange={set('manufacturer_id')}>
            <option value="">— None —</option>
            {manufacturers.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
        </div>
        <div>
          <label className="label">Type</label>
          <select className="input" value={form.type} onChange={set('type')}>
            <option value="email">Email</option>
            <option value="newsletter">Newsletter</option>
            <option value="flyer">Flyer</option>
          </select>
        </div>
      </div>
      <div className="flex justify-end gap-3">
        <button type="button" className="btn-secondary" onClick={onCancel}>Cancel</button>
        <button type="submit" className="btn-primary">Create Campaign</button>
      </div>
    </form>
  );
}

// ── Main Page ──────────────────────────────────────────────────────────────
// `embedded`: shown inside the Communication Hub (no page title, response rates on each card).
export default function Campaigns({ embedded = false }) {
  const { currentUser, users } = useUser();
  const isManager = currentUser?.role === 'manager';

  const [campaigns, setCampaigns] = useState([]);
  const [responses, setResponses] = useState({});
  useEffect(() => { if (embedded) api.getCampaignResponses().then(setResponses).catch(() => {}); }, [embedded]);
  const [manufacturers, setManufacturers] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterMfr, setFilterMfr] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [generateTarget, setGenerateTarget] = useState(null); // campaign to generate for
  const [emailStats, setEmailStats] = useState([]);
  const [editingGoal, setEditingGoal] = useState(null);
  const [goalDraft, setGoalDraft] = useState('');

  useEffect(() => {
    load();
    api.getManufacturers().then(setManufacturers);
    api.getAccounts().then(setAccounts);
    api.getCampaignEmailStats().then(setEmailStats).catch(() => {});
  }, []);

  async function load() {
    setLoading(true);
    try { setCampaigns(await api.getCampaigns()); }
    finally { setLoading(false); }
  }

  async function handleCreate(data) {
    await api.createCampaign(data);
    setShowCreateForm(false);
    load();
  }

  const filtered = campaigns.filter(c => {
    if (filterMfr && String(c.manufacturer_id) !== filterMfr) return false;
    if (filterStatus && c.status !== filterStatus) return false;
    return true;
  });

  // Build email stats lookup: campaign_id → { total, pending, sent }
  const statsById = Object.fromEntries(emailStats.map(s => [s.campaign_id, s]));

  async function cycleStatus(c) {
    const next = { draft: 'sent', sent: 'scheduled', scheduled: 'draft' };
    await api.updateCampaign(c.id, { status: next[c.status] || 'draft' });
    load();
  }

  async function saveGoal(c) {
    await api.updateCampaign(c.id, { goal: goalDraft });
    setEditingGoal(null);
    load();
  }

  // Compute the Monday deployment date for a campaign at position `index`
  // (3 campaigns per Monday, starting from the next Monday after today)
  function deployDateForIndex(index) {
    const today = new Date();
    const dow = today.getDay(); // 0=Sun … 6=Sat
    const daysUntilMonday = dow === 1 ? 7 : ((8 - dow) % 7 || 7);
    const base = new Date(today);
    base.setDate(today.getDate() + daysUntilMonday);
    base.setHours(0, 0, 0, 0);
    const weekOffset = Math.floor(index / 3);
    base.setDate(base.getDate() + weekOffset * 7);
    return base;
  }

  function formatDateParts(d) {
    return {
      mon: d.toLocaleString('en-US', { month: 'short' }).toUpperCase(),
      day: d.getDate(),
      year: d.getFullYear(),
    };
  }

  return (
    <div className={embedded ? '' : 'p-6'}>
      <div className={`flex items-center justify-between ${embedded ? 'mb-4' : 'mb-6'}`}>
        {embedded ? (
          <p className="text-sm text-gray-500">Create a campaign, have Claude write each customer's email, then review and send them from <span className="font-medium text-gray-700">To send</span>.</p>
        ) : (
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-gray-900">Campaigns</h1>
          <p className="text-sm text-gray-500 mt-1">AI-generated personalized email campaigns</p>
        </div>
        )}
        <button className="btn-primary" onClick={() => setShowCreateForm(true)}>+ New Campaign</button>
      </div>

      {/* Filters */}
      <div className="flex gap-3 mb-5">
        <select className="input w-52" value={filterMfr} onChange={e => setFilterMfr(e.target.value)}>
          <option value="">All Manufacturers</option>
          {manufacturers.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
        <select className="input w-40" value={filterStatus} onChange={e => setFilterStatus(e.target.value)}>
          <option value="">All Statuses</option>
          <option value="draft">Draft</option>
          <option value="sent">Sent</option>
          <option value="scheduled">Scheduled</option>
        </select>
      </div>

      {loading ? (
        <div className="text-center py-12 text-gray-400">Loading...</div>
      ) : (
        <div className="relative">
          {/* Timeline spine */}
          {filtered.length > 0 && (
            <div className="absolute left-[3.25rem] top-0 bottom-0 w-px bg-gray-200 z-0" />
          )}
          <div className="space-y-2">
            {filtered.map((c, i) => {
              const stats = statsById[c.id];
              const deployDate = deployDateForIndex(i);
              const dp = formatDateParts(deployDate);
              const isFirstOfGroup = i % 3 === 0; // show date block only for first in each Monday group
              const isEditingGoal = editingGoal === c.id;
              return (
                <div key={c.id} className="relative flex gap-4 items-stretch">
                  {/* Date block — shown only for the first of each Monday group */}
                  <div className="flex-shrink-0 w-[3.75rem] flex flex-col items-center justify-start pt-3 z-10">
                    {isFirstOfGroup ? (
                      <div className="bg-white border border-gray-200 rounded-lg shadow-sm text-center w-full py-1 px-1">
                        <div className="text-[9px] font-bold text-brand-600 tracking-widest leading-none">{dp.mon}</div>
                        <div className="text-xl font-bold text-gray-900 leading-tight">{dp.day}</div>
                        <div className="text-[9px] text-gray-400 leading-none">{dp.year}</div>
                      </div>
                    ) : (
                      <div className="w-full" /> // spacer keeps alignment
                    )}
                  </div>

                  {/* Card */}
                  <div className="flex-1 bg-white border border-gray-200 rounded-xl shadow-sm hover:shadow-md transition-shadow py-3 px-4 z-10">
                    <div className="flex items-start gap-3">
                      <div className="flex-1 min-w-0">
                        {/* Row 1: name + status + manufacturer */}
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="font-semibold text-gray-900 text-sm leading-snug">{c.name}</h3>
                          <button
                            title="Click to cycle status"
                            onClick={() => cycleStatus(c)}
                            className={`text-xs px-2 py-0.5 rounded-full font-medium capitalize cursor-pointer hover:opacity-80 transition-opacity ${STATUS_COLORS[c.status] || STATUS_COLORS.draft}`}
                          >
                            {c.status}
                          </button>
                          {c.manufacturer_name && (
                            <span className="text-xs text-gray-400">🏭 {c.manufacturer_name}</span>
                          )}
                        </div>

                        {/* Row 2: goal — inline editable */}
                        {isEditingGoal ? (
                          <div className="mt-1.5 flex gap-2 items-start">
                            <textarea
                              autoFocus
                              className="input text-sm flex-1 min-h-[3rem] py-1"
                              value={goalDraft}
                              onChange={e => setGoalDraft(e.target.value)}
                              onKeyDown={e => { if (e.key === 'Escape') setEditingGoal(null); }}
                            />
                            <div className="flex flex-col gap-1">
                              <button onClick={() => saveGoal(c)} className="btn-primary text-xs px-2 py-1">Save</button>
                              <button onClick={() => setEditingGoal(null)} className="btn-secondary text-xs px-2 py-1">Cancel</button>
                            </div>
                          </div>
                        ) : (
                          <p
                            className="text-xs text-gray-500 mt-1 italic line-clamp-1 cursor-pointer hover:text-gray-700 hover:line-clamp-none transition-all"
                            title="Click to edit"
                            onClick={() => { setEditingGoal(c.id); setGoalDraft(c.goal || ''); }}
                          >
                            {c.goal ? `"${c.goal}"` : <span className="text-gray-300 not-italic">+ Add goal…</span>}
                          </p>
                        )}

                        {/* Row 3: email stats */}
                        {embedded && responses[c.id] && (responses[c.id].sent > 0 || responses[c.id].responses > 0) && (
                          <div className="flex gap-2 mt-1.5 text-xs">
                            <span className="bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full">{responses[c.id].sent} sent</span>
                            {responses[c.id].opened > 0 && <span className="bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full">{responses[c.id].opened} opened</span>}
                            <span className={`px-2 py-0.5 rounded-full ${responses[c.id].responses ? 'bg-brand-100 text-brand-800 font-medium' : 'bg-gray-100 text-gray-400'}`}>
                              {responses[c.id].responses} response{responses[c.id].responses === 1 ? '' : 's'}
                              {responses[c.id].positive > 0 && ` · ${responses[c.id].positive} interested`}
                            </span>
                          </div>
                        )}
                        {stats && (
                          <div className="flex gap-2 mt-1.5 text-xs">
                            <span className="bg-gray-100 text-gray-500 px-2 py-0.5 rounded-full">{stats.total} generated</span>
                            {stats.pending > 0 && <span className="bg-yellow-50 text-yellow-700 px-2 py-0.5 rounded-full">{stats.pending} pending</span>}
                            {stats.sent > 0 && <span className="bg-green-50 text-green-700 px-2 py-0.5 rounded-full">{stats.sent} sent</span>}
                          </div>
                        )}
                      </div>

                      <button
                        onClick={() => setGenerateTarget(c)}
                        className="flex-shrink-0 text-xs bg-brand-50 text-brand-700 hover:bg-brand-100 px-3 py-1.5 rounded-lg font-medium whitespace-nowrap"
                      >
                        ✨ Generate Emails
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
            {filtered.length === 0 && (
              <div className="text-center py-12 text-gray-400">
                <p className="text-4xl mb-3">📧</p>
                <p className="font-medium">No campaigns yet</p>
                <p className="text-sm mt-1">Click "New Campaign" to create one and start generating personalized outreach emails.</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Create campaign modal */}
      {showCreateForm && (
        <Modal title="New Campaign" onClose={() => setShowCreateForm(false)} size="lg">
          <CampaignForm manufacturers={manufacturers} onSubmit={handleCreate} onCancel={() => setShowCreateForm(false)} />
        </Modal>
      )}

      {/* Generate emails modal */}
      {generateTarget && (
        <Modal title={`Generate Emails — ${generateTarget.name}`} onClose={() => setGenerateTarget(null)} size="lg">
          <GenerateEmailsModal
            campaign={generateTarget}
            accounts={accounts}
            users={users}
            onGenerated={(count) => {
              api.getCampaignEmailStats().then(setEmailStats).catch(() => {});
            }}
            onClose={() => setGenerateTarget(null)}
          />
        </Modal>
      )}
    </div>
  );
}
