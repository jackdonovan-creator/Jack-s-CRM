import { useEffect, useState, useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api';
import { useUser } from '../context/UserContext';
import { useIsMobile } from '../hooks/useIsMobile';
import RecapInbox, { useRecapInbox } from '../components/RecapInbox';
import DayRecapModal from '../components/DayRecapModal';
import EmailDrafts from './EmailDrafts';
import Campaigns from './Campaigns';
import Reports from './Reports';

import { FollowUps, TeamFollowUps } from '../components/HubFollowUps';

// Everyone's one place for email: what came back (Inbox), emails that still
// need a follow-up, what is waiting to go out, and, by role, campaigns,
// reports and the team's follow-ups.

const ALL_TABS = {
  inbox: 'Inbox',
  followup: 'Follow up',
  team: 'Team',
  outbox: 'To send',
  campaigns: 'Campaigns',
  reports: 'Reports',
};
const TABS_BY_ROLE = {
  rep: ['inbox', 'followup', 'outbox', 'campaigns', 'reports'],
  manager: ['inbox', 'followup', 'team', 'outbox', 'campaigns', 'reports'],
  ceo: ['inbox', 'followup', 'team'],
  client_manager: ['inbox', 'followup', 'outbox', 'reports'],
  marketing: ['inbox', 'followup'],
  business_developer: ['inbox', 'followup'],
  office_manager: ['inbox', 'followup'],
  warehouse_manager: ['inbox', 'followup'],
};
const INTRO_BY_ROLE = {
  ceo: 'Responses from clients, emails you sent that still need a follow-up, and who on the team has email waiting.',
  manager: 'Responses, follow-ups, emails waiting to go out, and which reps have customers waiting on an answer.',
  client_manager: 'Responses from clients, follow-ups on what you sent, weekly recaps to send and client reports.',
  marketing: 'Responses to newsletters and campaigns, and follow-ups, including newsletters still missing the rep\'s email.',
  business_developer: 'Responses from companies we\'re working to sign, and prospects that have gone quiet.',
  office_manager: 'Responses from clients about samples, and sample orders that haven\'t shipped yet.',
  warehouse_manager: 'Responses to your emails and anything that still needs a follow-up.',
};
// Reports "For me" is a seller's own activity report.
const SELLS = ['rep', 'manager'];

const INTENT_STYLE = {
  interested: 'bg-brand-100 text-brand-800',
  sample_request: 'bg-amber-100 text-amber-800',
  order: 'bg-emerald-100 text-emerald-800',
  question: 'bg-sky-100 text-sky-800',
  not_interested: 'bg-gray-100 text-gray-500',
  out_of_office: 'bg-gray-100 text-gray-500',
  other: 'bg-gray-100 text-gray-600',
};

function when(ts) {
  if (!ts) return '';
  const d = new Date(ts.replace(' ', 'T') + 'Z');
  const mins = Math.round((Date.now() - d.getTime()) / 60000);
  if (mins < 60) return `${Math.max(1, mins)}m ago`;
  if (mins < 24 * 60) return `${Math.round(mins / 60)}h ago`;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

// A response with no answer after a day is overdue.
const overdue = (ts) => ts && Date.now() - new Date(ts.replace(' ', 'T') + 'Z').getTime() > 24 * 3600 * 1000;

export default function CommunicationHub() {
  const { currentUser } = useUser();
  const role = currentUser?.role || 'rep';
  const tabs = (TABS_BY_ROLE[role] || TABS_BY_ROLE.rep).map(key => ({ key, label: ALL_TABS[key] }));
  const [params, setParams] = useSearchParams();
  const tab = tabs.some(t => t.key === params.get('tab')) ? params.get('tab') : 'inbox';
  const openParam = Number(params.get('open')) || null;
  const [summary, setSummary] = useState(null);

  const loadSummary = useCallback(() => {
    if (currentUser?.id) api.getCommsSummary(currentUser.id).then(setSummary).catch(() => {});
  }, [currentUser?.id]);
  useEffect(() => { loadSummary(); }, [loadSummary, tab]);

  const counts = summary ? {
    inbox: summary.responses_new + summary.recaps_to_review,
    followup: summary.followups_due + summary.waiting_overdue + summary.newsletter_gaps,
    outbox: summary.campaign_drafts + summary.recap_drafts,
    campaigns: summary.campaigns_active,
  } : {};
  const badge = { inbox: 'bg-red-600 text-white', followup: 'bg-amber-500 text-white' };

  return (
    <div className="p-4 md:p-6 max-w-6xl mx-auto">
      <div className="mb-4">
        <h1 className="text-2xl font-semibold tracking-tight text-gray-900">Communication Hub</h1>
        <p className="text-sm text-gray-500 mt-1">{INTRO_BY_ROLE[role] || 'Responses from customers and clients, follow-ups, emails waiting to go out, campaigns and reports.'}</p>
      </div>

      <div className="flex gap-1 mb-5 border-b border-gray-200 overflow-x-auto">
        {tabs.map(t => (
          <button
            key={t.key}
            onClick={() => setParams(t.key === 'inbox' ? {} : { tab: t.key })}
            className={`px-3 md:px-4 py-2 text-sm font-medium whitespace-nowrap border-b-2 -mb-px transition-colors ${
              tab === t.key ? 'border-brand-600 text-gray-900' : 'border-transparent text-gray-500 hover:text-gray-800'
            }`}
          >
            {t.label}
            {counts[t.key] > 0 && (
              <span className={`ml-1.5 text-[11px] font-mono rounded-full px-1.5 py-0.5 ${badge[t.key] || 'bg-gray-100 text-gray-600'}`}>
                {counts[t.key]}
              </span>
            )}
          </button>
        ))}
      </div>

      {tab === 'inbox' && <Inbox onChange={loadSummary} initialOpen={openParam} />}
      {tab === 'followup' && <FollowUps onChange={loadSummary} onOpenResponse={(id) => setParams({ open: String(id) })} />}
      {tab === 'team' && <TeamFollowUps />}
      {tab === 'outbox' && <EmailDrafts embedded initialTab={summary && summary.campaign_drafts > 0 && !summary.recap_drafts ? 'campaigns' : 'weekly'} />}
      {tab === 'campaigns' && <Campaigns embedded />}
      {tab === 'reports' && <ReportsTab canSelf={SELLS.includes(role)} />}
    </div>
  );
}

// ── Inbox: responses to our emails, plus recaps waiting for review ──────────

function Inbox({ onChange, initialOpen }) {
  const { currentUser } = useUser();
  const isMobile = useIsMobile();
  const [filter, setFilter] = useState('open');
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [openId, setOpenId] = useState(initialOpen || null);
  const [recapKey, setRecapKey] = useState(0);
  const recaps = useRecapInbox(recapKey);
  const [recapModal, setRecapModal] = useState(null);

  const load = useCallback(() => {
    if (!currentUser?.id) return;
    setLoading(true);
    api.getResponses({ user_id: currentUser.id, ...(filter ? { status: filter } : {}) })
      .then(rows => {
        setItems(rows);
        setOpenId(id => (rows.some(r => r.id === id) ? id : isMobile ? null : rows[0]?.id ?? null));
      })
      .catch(() => setItems([]))
      .finally(() => setLoading(false));
  }, [currentUser?.id, filter, isMobile]);
  useEffect(() => { load(); }, [load]);

  const open = items.find(i => i.id === openId) || null;

  function updated(row) {
    setItems(list => {
      const keep = filter === 'open' ? row.status === 'new' : filter ? row.status === filter : true;
      return keep ? list.map(i => (i.id === row.id ? row : i)) : list.filter(i => i.id !== row.id);
    });
    if (filter === 'open' && row.status !== 'new') {
      const rest = items.filter(i => i.id !== row.id);
      setOpenId(isMobile ? null : rest[0]?.id ?? null);
    }
    onChange();
  }

  const list = (
    <div className="space-y-4">
      {recapModal && (
        <DayRecapModal
          initialItem={recapModal}
          onClose={() => { setRecapModal(null); setRecapKey(k => k + 1); onChange(); }}
          onSaved={() => { setRecapKey(k => k + 1); onChange(); }}
        />
      )}
      {recaps.items.length > 0 && (
        <section>
          <h2 className="font-mono text-[11px] uppercase tracking-wider text-gray-500 mb-2">Your recaps to review</h2>
          <RecapInbox items={recaps.items} loading={recaps.loading} onReview={setRecapModal} compact />
        </section>
      )}

      <section>
        <div className="flex items-center justify-between mb-2">
          <h2 className="font-mono text-[11px] uppercase tracking-wider text-gray-500">Responses</h2>
          <div className="flex gap-1 text-xs">
            {[['open', 'Needs you'], ['handled', 'Handled'], ['', 'All']].map(([v, l]) => (
              <button key={l} onClick={() => setFilter(v)}
                className={`px-2 py-1 rounded-md ${filter === v ? 'bg-gray-900 text-white' : 'text-gray-500 hover:bg-gray-100'}`}>{l}</button>
            ))}
          </div>
        </div>
        {loading ? (
          <div className="space-y-2">{[0, 1, 2].map(i => <div key={i} className="bg-white rounded-xl h-16 animate-pulse border border-gray-100" />)}</div>
        ) : items.length === 0 ? (
          <div className="bg-white rounded-xl p-6 text-center text-sm text-gray-400 border border-gray-200">
            {filter === 'open' ? 'All caught up. Replies to the emails you send land here.' : 'Nothing here yet.'}
          </div>
        ) : (
          <div className="bg-white rounded-xl border border-gray-200 divide-y divide-gray-100 overflow-hidden">
            {items.map(r => (
              <button key={r.id} onClick={() => setOpenId(r.id)}
                className={`w-full text-left px-4 py-3 flex gap-3 hover:bg-gray-50 ${openId === r.id && !isMobile ? 'bg-brand-50/60' : ''}`}>
                <span className={`mt-1.5 w-2 h-2 rounded-full flex-shrink-0 ${r.status === 'new' ? 'bg-brand-600' : 'bg-transparent'}`} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className={`text-sm truncate ${r.status === 'new' ? 'font-semibold text-gray-900' : 'text-gray-700'}`}>{r.from_name}</p>
                    <span className={`text-xs flex-shrink-0 ${r.status === 'new' && overdue(r.received_at) ? 'text-red-600 font-medium' : 'text-gray-400'}`}>
                      {r.status === 'new' && overdue(r.received_at) ? `waiting ${when(r.received_at).replace(' ago', '')}` : when(r.received_at)}
                    </span>
                  </div>
                  <p className="text-xs text-gray-500 truncate">
                    {r.account_name || r.manufacturer_name || r.from_email}
                    {r.kind === 'manufacturer' && <span className="ml-1 text-gray-400">· client</span>}
                  </p>
                  <div className="flex items-center gap-2 mt-1">
                    <span className={`text-[11px] px-1.5 py-0.5 rounded font-medium flex-shrink-0 ${INTENT_STYLE[r.intent]}`}>{r.intent_label}</span>
                    <span className="text-xs text-gray-600 truncate">{r.summary}</span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );

  if (isMobile) {
    return open
      ? <ResponseDetail key={open.id} reply={open} onBack={() => setOpenId(null)} onUpdated={updated} />
      : list;
  }
  return (
    <div className="grid grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-5 items-start">
      {list}
      <div className="sticky top-4">
        {open
          ? <ResponseDetail key={open.id} reply={open} onUpdated={updated} />
          : <div className="bg-white rounded-xl border border-dashed border-gray-200 p-10 text-center text-sm text-gray-400">Pick a response to read it.</div>}
      </div>
    </div>
  );
}

function ResponseDetail({ reply, onBack, onUpdated }) {
  const { currentUser } = useUser();
  const [draft, setDraft] = useState(null); // { subject, body, drafted_by }
  const [busy, setBusy] = useState('');
  const [note, setNote] = useState('');

  async function writeReply() {
    setBusy('draft'); setNote('');
    try { setDraft(await api.draftResponseReply(reply.id, currentUser.id)); }
    catch (e) { setNote(e.message); }
    finally { setBusy(''); }
  }
  async function send() {
    setBusy('send'); setNote('');
    try {
      const row = await api.sendResponseReply(reply.id, { subject: draft.subject, body: draft.body });
      setDraft(null);
      setNote(row.simulated ? 'Saved as sent. Real sending starts once the email (SMTP) settings are added.' : `Sent to ${reply.from_email}.`);
      onUpdated(row);
    } catch (e) { setNote(e.message); }
    finally { setBusy(''); }
  }
  async function setStatus(status) {
    setBusy(status);
    try { onUpdated(await api.updateResponse(reply.id, { status })); }
    catch (e) { setNote(e.message); }
    finally { setBusy(''); }
  }

  return (
    <div className="bg-white rounded-xl border border-gray-200 shadow-sm">
      <div className="p-4 md:p-5 border-b border-gray-100">
        {onBack && <button onClick={onBack} className="text-sm text-brand-700 mb-3">← Inbox</button>}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-semibold text-gray-900">{reply.from_name}</p>
            <p className="text-xs text-gray-500 truncate">
              {reply.contact_title ? `${reply.contact_title} · ` : ''}{reply.from_email}
            </p>
          </div>
          <span className="text-xs text-gray-400 flex-shrink-0">{when(reply.received_at)}</span>
        </div>
        <p className="text-sm text-gray-800 mt-3 font-medium">{reply.subject}</p>
        <div className="flex flex-wrap gap-1.5 mt-2 text-xs">
          {reply.account_id && <Link to={`/accounts/${reply.account_id}`} className="px-2 py-0.5 rounded-full bg-gray-100 text-gray-700 hover:bg-gray-200">🍽️ {reply.account_name}</Link>}
          {reply.prospect_id && <Link to="/business-development" className="px-2 py-0.5 rounded-full bg-gray-100 text-gray-700 hover:bg-gray-200">🤝 New client prospect</Link>}
          {reply.manufacturer_id && <Link to="/manufacturers" className="px-2 py-0.5 rounded-full bg-gray-100 text-gray-700 hover:bg-gray-200">🏭 {reply.manufacturer_name}</Link>}
          {reply.campaign_name && <span className="px-2 py-0.5 rounded-full bg-gray-100 text-gray-500">Campaign: {reply.campaign_name}</span>}
          {reply.email_draft_id && <span className="px-2 py-0.5 rounded-full bg-gray-100 text-gray-500">Reply to weekly recap</span>}
        </div>
      </div>

      <div className="p-4 md:p-5 space-y-4">
        <div className="rounded-lg bg-brand-50 border border-brand-200 px-3 py-2.5">
          <div className="flex items-center gap-2">
            <span className={`text-[11px] px-1.5 py-0.5 rounded font-medium ${INTENT_STYLE[reply.intent]}`}>{reply.intent_label}</span>
            <span className="text-sm text-gray-800">{reply.summary}</span>
          </div>
          {reply.suggested_action && <p className="text-xs text-brand-800 mt-1.5"><span className="font-semibold">Next step:</span> {reply.suggested_action}</p>}
        </div>

        <pre className="whitespace-pre-wrap font-sans text-sm text-gray-700 leading-relaxed">{reply.body}</pre>

        {reply.replied_at && (
          <div className="border-l-2 border-brand-300 pl-3">
            <p className="font-mono text-[11px] uppercase tracking-wider text-gray-400 mb-1">You replied {when(reply.replied_at)}{reply.reply_simulated ? ' (not sent: email settings missing)' : ''}</p>
            <pre className="whitespace-pre-wrap font-sans text-sm text-gray-600">{reply.reply_body}</pre>
          </div>
        )}

        {draft && (
          <div className="space-y-2 border-t border-gray-100 pt-4">
            <input className="input text-sm" value={draft.subject} onChange={e => setDraft(d => ({ ...d, subject: e.target.value }))} />
            <textarea className="input text-sm min-h-[10rem]" value={draft.body} onChange={e => setDraft(d => ({ ...d, body: e.target.value }))} />
            <p className="text-xs text-gray-400">{draft.drafted_by === 'claude' ? 'Drafted by Claude.' : 'Started from a template.'} Edit anything before you send.</p>
          </div>
        )}

        {note && <p className="text-xs text-gray-600 bg-gray-50 rounded px-2 py-1.5">{note}</p>}

        <div className="flex flex-wrap gap-2 pt-1">
          {draft ? (
            <>
              <button onClick={send} disabled={!!busy} className="btn-primary disabled:opacity-60">{busy === 'send' ? 'Sending…' : 'Send reply'}</button>
              <button onClick={() => setDraft(null)} className="btn-secondary">Cancel</button>
            </>
          ) : (
            <>
              <button onClick={writeReply} disabled={!!busy} className="btn-primary disabled:opacity-60">{busy === 'draft' ? 'Writing…' : '✨ Draft a reply'}</button>
              {reply.status === 'new'
                ? <button onClick={() => setStatus('handled')} disabled={!!busy} className="btn-secondary">Mark handled</button>
                : <button onClick={() => setStatus('new')} disabled={!!busy} className="btn-secondary">Move back to inbox</button>}
              {reply.status !== 'archived' && <button onClick={() => setStatus('archived')} disabled={!!busy} className="text-sm text-gray-400 hover:text-gray-600 px-2">Archive</button>}
              {reply.intent === 'sample_request' && <Link to="/samples" className="text-sm text-brand-700 hover:underline px-2 self-center">Sample Room →</Link>}
              {reply.intent === 'order' && <Link to="/opportunities" className="text-sm text-brand-700 hover:underline px-2 self-center">Pipeline →</Link>}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Reports: for a client (manufacturer) or for myself ──────────────────────

function ReportsTab({ canSelf = true }) {
  const [who, setWho] = useState('client');
  if (!canSelf) return <Reports embedded />;
  return (
    <div>
      <div className="flex gap-1 mb-5 bg-gray-100 p-1 rounded-lg w-fit text-sm">
        {[['client', 'For a client'], ['me', 'For me']].map(([v, l]) => (
          <button key={v} onClick={() => setWho(v)}
            className={`px-4 py-1.5 rounded-md font-medium ${who === v ? 'bg-white shadow text-gray-900' : 'text-gray-500 hover:text-gray-700'}`}>{l}</button>
        ))}
      </div>
      {who === 'client' ? <Reports embedded /> : <MyReport />}
    </div>
  );
}

const PERIODS = [['week', 'This week'], ['month', 'This month'], ['quarter', 'This quarter'], ['year', 'This year']];

function MyReport() {
  const { currentUser } = useUser();
  const [period, setPeriod] = useState('week');
  const [report, setReport] = useState(null);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!currentUser?.id) return;
    setReport(null); setError(''); setNote('');
    api.getMyReport(currentUser.id, period).then(setReport).catch(e => setError(e.message));
  }, [currentUser?.id, period]);

  async function emailIt() {
    setSending(true); setNote('');
    try {
      const r = await api.emailMyReport(currentUser.id, period);
      setNote(r.simulated ? `Ready to email to ${r.sent_to}. Real sending starts once the email (SMTP) settings are added.` : `Emailed to ${r.sent_to}.`);
    } catch (e) { setNote(e.message); }
    finally { setSending(false); }
  }

  const t = report?.totals;
  const tiles = t ? [
    ['Calls', t.calls, `${t.operator_calls} operator · ${t.distributor_calls} distributor`],
    ['Operators visited', t.operators_visited],
    ['Calls with a sale', t.calls_with_sale],
    ['Products sold', t.products_sold, `of ${t.products_pitched} pitched`],
    ['Cases / week sold', t.weekly_cases_sold],
    ['Email responses', t.responses_received, `${t.responses_answered} answered`],
  ] : [];

  return (
    <div className="space-y-5 print:p-0">
      <div className="flex flex-wrap items-center gap-2 print:hidden">
        <select className="input w-44" value={period} onChange={e => setPeriod(e.target.value)}>
          {PERIODS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <div className="flex-1" />
        <button onClick={() => window.print()} className="btn-secondary" disabled={!report}>Print / PDF</button>
        <button onClick={emailIt} className="btn-primary disabled:opacity-60" disabled={!report || sending}>{sending ? 'Sending…' : 'Email it to me'}</button>
      </div>
      {note && <p className="text-xs text-gray-600 bg-gray-50 rounded px-2 py-1.5">{note}</p>}
      {error && <p className="text-sm text-red-600">{error}</p>}
      {!report && !error && <div className="bg-white rounded-xl h-40 animate-pulse border border-gray-100" />}

      {report && (
        <>
          <p className="text-sm text-gray-500">{report.user.name} · {report.label} · {report.from} to {report.to}</p>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
            {tiles.map(([label, value, sub]) => (
              <div key={label} className="card p-3">
                <p className="font-mono text-[10px] uppercase tracking-wider text-gray-500">{label}</p>
                <p className="font-display text-2xl font-semibold text-gray-900 mt-1">{Number(value).toLocaleString('en-US')}</p>
                {sub && <p className="text-[11px] text-gray-400 mt-0.5">{sub}</p>}
              </div>
            ))}
          </div>

          <div className="grid md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-4">
            <div className="card overflow-hidden">
              <p className="px-4 pt-3 pb-2 font-mono text-[11px] uppercase tracking-wider text-gray-500">By client</p>
              {report.by_manufacturer.length === 0 ? (
                <p className="px-4 pb-4 text-sm text-gray-400">No calls logged in this period.</p>
              ) : (
                <table className="w-full text-sm">
                  <thead className="text-left text-[11px] font-mono uppercase tracking-wider text-gray-400 border-y border-gray-100">
                    <tr><th className="px-4 py-1.5 font-normal">Client</th><th className="px-2 py-1.5 font-normal text-right">Calls</th><th className="px-2 py-1.5 font-normal text-right">Pitched</th><th className="px-4 py-1.5 font-normal text-right">Sold</th></tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {report.by_manufacturer.map(m => (
                      <tr key={m.manufacturer}>
                        <td className="px-4 py-1.5 text-gray-800">{m.manufacturer}</td>
                        <td className="px-2 py-1.5 text-right tabular-nums">{m.calls}</td>
                        <td className="px-2 py-1.5 text-right tabular-nums">{m.products_pitched}</td>
                        <td className="px-4 py-1.5 text-right tabular-nums font-medium">{m.products_sold}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
            <div className="card p-4">
              <p className="font-mono text-[11px] uppercase tracking-wider text-gray-500 mb-2">Top wins</p>
              {report.top_wins.length === 0 ? <p className="text-sm text-gray-400">No sales logged in this period yet.</p> : (
                <ul className="space-y-2">
                  {report.top_wins.map((w, i) => (
                    <li key={i} className="text-sm">
                      <p className="text-gray-900 font-medium">{w.product}</p>
                      <p className="text-xs text-gray-500">{[w.manufacturer, w.operator].filter(Boolean).join(' · ')}{w.weekly_volume ? ` · ${w.weekly_volume} cs/wk` : ''}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
