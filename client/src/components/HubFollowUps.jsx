import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useUser } from '../context/UserContext';
import Modal from './Modal';

// Communication Hub "Follow up" and "Team" tabs, shared by every role.
// Emails that got no answer come back here once they've waited long enough.

const SOURCE_ICON = { campaign_email: '📣', reply: '↩️', hub_email: '✉️', sample_order: '📦', prospect: '🤝' };

const fmtDate = (ts) => {
  if (!ts) return '';
  const d = new Date(String(ts).replace(' ', 'T') + (String(ts).length <= 10 ? 'T12:00:00Z' : 'Z'));
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
};
const daysLabel = (n) => (n === 1 ? '1 day' : `${n} days`);

export function FollowUps({ onChange, onOpenResponse }) {
  const { currentUser } = useUser();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [composing, setComposing] = useState(false);
  const [showUpcoming, setShowUpcoming] = useState(false);
  const [flash, setFlash] = useState('');

  const load = useCallback(() => {
    if (!currentUser?.id) return;
    api.getFollowUps(currentUser.id).then(setData).catch(e => setError(e.message));
  }, [currentUser?.id]);
  useEffect(() => { load(); }, [load]);

  function done(msg) {
    setFlash(msg || '');
    load();
    onChange?.();
  }

  if (error) return <p className="text-sm text-red-600">{error}</p>;
  if (!data) return <div className="space-y-2">{[0, 1, 2].map(i => <div key={i} className="bg-white rounded-xl h-20 animate-pulse border border-gray-100" />)}</div>;

  const nothing = !data.due.length && !data.waiting_on_you.length && !data.newsletters.length;

  return (
    <div className="space-y-6">
      {composing && <ComposeEmail onClose={() => setComposing(false)} onSent={(m) => { setComposing(false); done(m); }} />}

      <div className="flex items-center gap-3">
        <p className="hidden sm:block text-sm text-gray-500 flex-1">
          Emails you sent that haven't been answered come back here after a few days, so nothing slips. Responses waiting more than a day are flagged too.
        </p>
        <button onClick={() => setComposing(true)} className="btn-primary ml-auto flex-shrink-0">+ New email</button>
      </div>
      {flash && <p className="text-xs text-gray-700 bg-brand-50 border border-brand-200 rounded px-3 py-2">{flash}</p>}

      {data.waiting_on_you.length > 0 && (
        <section>
          <SectionTitle tone="red" count={data.waiting_on_you.length}>Waiting on your answer</SectionTitle>
          <div className="bg-white rounded-xl border border-red-200 divide-y divide-gray-100 overflow-hidden">
            {data.waiting_on_you.map(r => (
              <button key={r.id} onClick={() => onOpenResponse?.(r.id)} className="w-full text-left px-4 py-3 flex gap-3 hover:bg-red-50/40">
                <span className="mt-0.5 text-[11px] font-mono font-semibold text-red-700 bg-red-50 rounded px-1.5 py-0.5 h-fit flex-shrink-0">{daysLabel(r.days_waiting)}</span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-900 truncate">{r.from_name} <span className="font-normal text-gray-500">· {r.account_name || r.manufacturer_name || r.from_email}</span></p>
                  <p className="text-xs text-gray-600 truncate">{r.summary || r.subject}</p>
                </div>
                <span className="text-sm text-brand-700 self-center flex-shrink-0">Answer →</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {data.newsletters.length > 0 && (
        <section>
          <SectionTitle tone="amber" count={data.newsletters.length}>Newsletters still missing the rep's email</SectionTitle>
          <div className="bg-white rounded-xl border border-gray-200 divide-y divide-gray-100 overflow-hidden">
            {data.newsletters.map(n => (
              <Link key={n.id} to={`/newsletters?id=${n.id}`} className="block px-4 py-3 hover:bg-gray-50">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="text-sm font-medium text-gray-900 truncate">{n.title}</p>
                  <span className="text-xs text-gray-400 flex-shrink-0">Sent {fmtDate(n.sent_at)}</span>
                </div>
                <p className="text-xs text-gray-600 mt-0.5">
                  <span className="font-semibold text-amber-700">{n.missing}</span> of {n.with_rep} operators with a rep haven't heard from them yet
                  {n.rep_drafted > 0 ? ` · ${n.rep_drafted} drafted, waiting on the rep` : ''}
                </p>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section>
        <SectionTitle tone="brand" count={data.due.length}>Follow up now</SectionTitle>
        {data.due.length === 0 ? (
          <div className="bg-white rounded-xl p-6 text-center text-sm text-gray-400 border border-gray-200">
            {nothing ? 'All caught up. Every email you sent has been answered or followed up.' : 'No emails need a follow-up right now.'}
          </div>
        ) : (
          <div className="space-y-3">
            {data.due.map(item => <FollowUpCard key={item.key} item={item} onDone={done} />)}
          </div>
        )}
      </section>

      {data.upcoming.length > 0 && (
        <section>
          <button onClick={() => setShowUpcoming(v => !v)} className="font-mono text-[11px] uppercase tracking-wider text-gray-500 hover:text-gray-800">
            {showUpcoming ? '▾' : '▸'} Coming up ({data.upcoming.length})
          </button>
          {showUpcoming && (
            <div className="mt-2 bg-white rounded-xl border border-gray-200 divide-y divide-gray-100 overflow-hidden">
              {data.upcoming.map(i => (
                <div key={i.key} className="px-4 py-2.5 flex items-center gap-3 text-sm">
                  <span className="w-5 text-center">{SOURCE_ICON[i.source]}</span>
                  <div className="flex-1 min-w-0">
                    <p className="text-gray-800 truncate">{i.to_name || i.to_email} <span className="text-gray-400">· {i.subject}</span></p>
                  </div>
                  <span className="text-xs text-gray-500 flex-shrink-0">{i.snoozed ? 'Snoozed to' : 'Follow up'} {fmtDate(i.due_at)}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

function SectionTitle({ children, count, tone }) {
  const dot = { red: 'bg-red-600 text-white', amber: 'bg-amber-100 text-amber-800', brand: 'bg-brand-100 text-brand-800' }[tone];
  return (
    <h2 className="font-mono text-[11px] uppercase tracking-wider text-gray-500 mb-2 flex items-center gap-2">
      {children}
      {count > 0 && <span className={`font-mono text-[11px] rounded-full px-1.5 py-0.5 normal-case ${dot}`}>{count}</span>}
    </h2>
  );
}

function FollowUpCard({ item, onDone }) {
  const { currentUser } = useUser();
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const [showOriginal, setShowOriginal] = useState(false);

  async function write() {
    setBusy('draft'); setErr('');
    try { setDraft(await api.draftFollowUp(item.key, currentUser.id)); }
    catch (e) { setErr(e.message); }
    finally { setBusy(''); }
  }
  async function send() {
    setBusy('send'); setErr('');
    try {
      const r = await api.sendFollowUp({ key: item.key, user_id: currentUser.id, subject: draft.subject, body: draft.body });
      onDone(r.simulated
        ? `Follow-up saved as sent to ${r.to_email}. Real sending starts once the email (SMTP) settings are added. It comes back in a few days if there's still no answer.`
        : `Follow-up sent to ${r.to_email}. It comes back in a few days if there's still no answer.`);
    } catch (e) { setErr(e.message); setBusy(''); }
  }
  async function mark(status, days) {
    setBusy(status); setErr('');
    try {
      await api.markFollowUp({ key: item.key, user_id: currentUser.id, status, days });
      onDone(status === 'done' ? `Marked done: no follow-up for ${item.to_name || item.to_email}.` : `Snoozed ${item.to_name || item.to_email} for ${days} days.`);
    } catch (e) { setErr(e.message); setBusy(''); }
  }

  const where = item.account_name || item.company || item.manufacturer_name;
  return (
    <div className="bg-white rounded-xl border border-gray-200 shadow-sm">
      <div className="p-4 flex gap-3">
        <span className="text-lg leading-6 w-6 text-center flex-shrink-0">{SOURCE_ICON[item.source]}</span>
        <div className="flex-1 min-w-0">
          <div className="flex items-baseline justify-between gap-3">
            <p className="text-sm font-semibold text-gray-900 truncate">
              {item.to_name || item.to_email}
              {where && <span className="font-normal text-gray-500"> · {where}</span>}
            </p>
            <span className="text-[11px] font-mono font-semibold text-amber-800 bg-amber-50 rounded px-1.5 py-0.5 flex-shrink-0">
              {daysLabel(item.days_waiting)}, no answer
            </span>
          </div>
          <p className="text-sm text-gray-700 truncate mt-0.5">{item.subject}</p>
          <p className="text-xs text-gray-500 mt-1">
            {item.context} · Sent {fmtDate(item.sent_at)}
            {item.attempts > 0 && <> · Followed up {item.attempts}× (last {fmtDate(item.last_touch_at)})</>}
          </p>
          {item.suggest_call && (
            <p className="text-xs text-amber-800 bg-amber-50 rounded px-2 py-1 mt-2 inline-block">
              {item.attempts} follow-ups with no answer. A call may work better{item.phone ? ': ' : '.'}
              {item.phone && <a href={`tel:${item.phone}`} className="font-semibold underline">{item.phone}</a>}
            </p>
          )}
          {item.body && (
            <button onClick={() => setShowOriginal(v => !v)} className="block text-xs text-gray-400 hover:text-gray-600 mt-1.5">
              {showOriginal ? 'Hide' : 'Show'} what you sent
            </button>
          )}
          {showOriginal && <pre className="whitespace-pre-wrap font-sans text-xs text-gray-600 bg-gray-50 rounded p-2 mt-1">{item.body}</pre>}
        </div>
      </div>

      {draft && (
        <div className="px-4 pb-3 space-y-2">
          <p className="text-xs text-gray-500">To {item.to_name ? `${item.to_name} <${item.to_email}>` : item.to_email}</p>
          <input className="input text-sm" value={draft.subject} onChange={e => setDraft(d => ({ ...d, subject: e.target.value }))} />
          <textarea className="input text-sm min-h-[8rem]" value={draft.body} onChange={e => setDraft(d => ({ ...d, body: e.target.value }))} />
          <p className="text-xs text-gray-400">{draft.drafted_by === 'claude' ? 'Drafted by Claude.' : 'Started from a template.'} Edit anything before you send.</p>
        </div>
      )}
      {err && <p className="mx-4 mb-3 text-xs text-red-600">{err}</p>}

      <div className="px-4 pb-4 flex flex-wrap gap-2">
        {draft ? (
          <>
            <button onClick={send} disabled={!!busy} className="btn-primary disabled:opacity-60">{busy === 'send' ? 'Sending…' : 'Send follow-up'}</button>
            <button onClick={() => setDraft(null)} className="btn-secondary">Cancel</button>
          </>
        ) : (
          <>
            <button onClick={write} disabled={!!busy} className="btn-primary disabled:opacity-60">{busy === 'draft' ? 'Writing…' : '✨ Draft follow-up'}</button>
            <button onClick={() => mark('snoozed', 3)} disabled={!!busy} className="btn-secondary">Snooze 3 days</button>
            <button onClick={() => mark('done')} disabled={!!busy} className="text-sm text-gray-400 hover:text-gray-600 px-2">No follow-up needed</button>
            {item.phone && !item.suggest_call && <a href={`tel:${item.phone}`} className="text-sm text-brand-700 hover:underline px-2 self-center">Call</a>}
          </>
        )}
      </div>
    </div>
  );
}

// ── New email, tracked for follow-up ─────────────────────────────────────────

function ComposeEmail({ onClose, onSent }) {
  const { currentUser } = useUser();
  const [q, setQ] = useState('');
  const [matches, setMatches] = useState([]);
  const [to, setTo] = useState(null); // picked recipient
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [days, setDays] = useState(3);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (to || q.trim().length < 2) { setMatches([]); return; }
    const t = setTimeout(() => api.searchRecipients(q.trim()).then(setMatches).catch(() => setMatches([])), 200);
    return () => clearTimeout(t);
  }, [q, to]);

  const typedEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(q.trim()) ? q.trim() : '';

  async function send() {
    setBusy(true); setErr('');
    try {
      const r = await api.composeEmail({
        user_id: currentUser.id,
        to_email: to?.email || typedEmail,
        to_name: to?.name || '',
        account_id: to?.account_id, contact_id: to?.contact_id, manufacturer_id: to?.manufacturer_id, prospect_id: to?.prospect_id,
        subject, body, follow_up_days: days,
      });
      const who = to?.name || to?.email || typedEmail;
      onSent(`${r.simulated ? 'Saved as sent' : 'Sent'} to ${who}. If they don't answer, it comes back here on ${new Date(r.follow_up_on + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}.${r.simulated ? ' Real sending starts once the email (SMTP) settings are added.' : ''}`);
    } catch (e) { setErr(e.message); setBusy(false); }
  }

  const TYPE_LABEL = { operator: 'Operator', client: 'Client', prospect: 'New client prospect' };
  return (
    <Modal title="New email" onClose={onClose} size="lg">
      <div className="space-y-3">
        <div>
          <label className="text-xs font-medium text-gray-600">To</label>
          {to ? (
            <div className="flex items-center gap-2 mt-1 px-3 py-2 rounded-lg bg-gray-50 border border-gray-200 text-sm">
              <span className="flex-1 truncate"><span className="font-medium">{to.name || to.email}</span> <span className="text-gray-500">· {to.org} · {to.email}</span></span>
              <button onClick={() => { setTo(null); setQ(''); }} className="text-gray-400 hover:text-gray-700">×</button>
            </div>
          ) : (
            <div className="relative">
              <input className="input mt-1 text-sm" autoFocus placeholder="Name, company or email address" value={q} onChange={e => setQ(e.target.value)} />
              {matches.length > 0 && (
                <div className="absolute z-10 left-0 right-0 mt-1 bg-white border border-gray-200 rounded-lg shadow-lg max-h-64 overflow-y-auto">
                  {matches.map((m, i) => (
                    <button key={i} onClick={() => setTo(m)} className="w-full text-left px-3 py-2 hover:bg-gray-50 text-sm">
                      <span className="font-medium text-gray-900">{m.name || m.email}</span>
                      <span className="text-gray-500"> · {m.org}</span>
                      <span className="block text-xs text-gray-400">{TYPE_LABEL[m.type]} · {m.email}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
        <input className="input text-sm" placeholder="Subject" value={subject} onChange={e => setSubject(e.target.value)} />
        <textarea className="input text-sm min-h-[10rem]" placeholder="Write your email" value={body} onChange={e => setBody(e.target.value)} />
        <div className="flex flex-wrap items-center gap-2 text-sm text-gray-600">
          Remind me to follow up if there's no answer in
          <select className="input w-24 py-1 text-sm" value={days} onChange={e => setDays(Number(e.target.value))}>
            {[2, 3, 5, 7, 14].map(d => <option key={d} value={d}>{d} days</option>)}
          </select>
        </div>
        {err && <p className="text-xs text-red-600">{err}</p>}
        <div className="flex justify-end gap-2 pt-1">
          <button onClick={onClose} className="btn-secondary">Cancel</button>
          <button onClick={send} disabled={busy || !(to || typedEmail) || !subject.trim() || !body.trim()} className="btn-primary disabled:opacity-50">
            {busy ? 'Sending…' : 'Send'}
          </button>
        </div>
      </div>
    </Modal>
  );
}

// ── Team: who has emails waiting (managers see their reps, the CEO everyone) ─

const ROLE_LABEL = {
  rep: 'Sales Rep', manager: 'Manager', ceo: 'CEO', client_manager: 'Client Manager', office_manager: 'Office Manager',
  warehouse_manager: 'Warehouse Manager', marketing: 'Marketing', business_developer: 'Business Developer',
};

export function TeamFollowUps() {
  const { currentUser } = useUser();
  const [rows, setRows] = useState(null);
  const [open, setOpen] = useState(null);

  useEffect(() => {
    if (currentUser?.id) api.getTeamFollowUps(currentUser.id).then(setRows).catch(() => setRows([]));
  }, [currentUser?.id]);

  if (!rows) return <div className="bg-white rounded-xl h-40 animate-pulse border border-gray-100" />;
  const totals = rows.reduce((t, r) => ({ waiting: t.waiting + r.waiting_on_them, due: t.due + r.follow_ups_due }), { waiting: 0, due: 0 });

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
        <div className="card p-3">
          <p className="font-mono text-[10px] uppercase tracking-wider text-gray-500">Responses waiting 1+ day</p>
          <p className={`font-display text-2xl font-semibold mt-1 ${totals.waiting ? 'text-red-700' : 'text-gray-900'}`}>{totals.waiting}</p>
        </div>
        <div className="card p-3">
          <p className="font-mono text-[10px] uppercase tracking-wider text-gray-500">Follow-ups due</p>
          <p className="font-display text-2xl font-semibold text-gray-900 mt-1">{totals.due}</p>
        </div>
        <div className="card p-3 col-span-2 md:col-span-1">
          <p className="font-mono text-[10px] uppercase tracking-wider text-gray-500">People all caught up</p>
          <p className="font-display text-2xl font-semibold text-gray-900 mt-1">{rows.filter(r => !r.waiting_on_them && !r.follow_ups_due).length} <span className="text-sm font-normal text-gray-400">of {rows.length}</span></p>
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="bg-white rounded-xl p-6 text-center text-sm text-gray-400 border border-gray-200">Everyone is caught up on their email.</div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 divide-y divide-gray-100 overflow-hidden">
          <div className="hidden md:grid grid-cols-[minmax(0,1fr)_9rem_9rem_8rem] gap-3 px-4 py-2 text-[11px] font-mono uppercase tracking-wider text-gray-400">
            <span>Person</span><span className="text-right">Waiting on them</span><span className="text-right">Oldest</span><span className="text-right">Follow-ups due</span>
          </div>
          {rows.map(r => (
            <div key={r.user_id}>
              <button onClick={() => setOpen(o => (o === r.user_id ? null : r.user_id))}
                className="w-full text-left px-4 py-3 grid grid-cols-[minmax(0,1fr)_auto] md:grid-cols-[minmax(0,1fr)_9rem_9rem_8rem] gap-3 items-center hover:bg-gray-50">
                <span className="min-w-0">
                  <span className="text-sm font-medium text-gray-900">{r.name}</span>
                  <span className="text-xs text-gray-400 ml-2">{ROLE_LABEL[r.role] || r.role}</span>
                </span>
                <span className="md:hidden text-xs text-gray-600">
                  {r.waiting_on_them > 0 && <span className="text-red-700 font-semibold">{r.waiting_on_them} waiting</span>}
                  {r.waiting_on_them > 0 && r.follow_ups_due > 0 && ' · '}
                  {r.follow_ups_due > 0 && `${r.follow_ups_due} to follow up`}
                  {!r.waiting_on_them && !r.follow_ups_due && <span className="text-brand-700">Caught up</span>}
                </span>
                <span className={`hidden md:block text-right tabular-nums text-sm ${r.waiting_on_them ? 'text-red-700 font-semibold' : 'text-gray-400'}`}>{r.waiting_on_them}</span>
                <span className={`hidden md:block text-right text-sm ${r.oldest_waiting_days >= 3 ? 'text-red-700' : 'text-gray-500'}`}>{r.oldest_waiting_days ? daysLabel(r.oldest_waiting_days) : '—'}</span>
                <span className={`hidden md:block text-right tabular-nums text-sm ${r.follow_ups_due ? 'text-gray-900 font-medium' : 'text-gray-400'}`}>{r.follow_ups_due}</span>
              </button>
              {open === r.user_id && (
                <div className="px-4 pb-3 bg-gray-50/60">
                  {r.items.length === 0 ? <p className="text-xs text-gray-400 py-2">Nothing waiting.</p> : (
                    <ul className="divide-y divide-gray-100">
                      {r.items.map(i => (
                        <li key={i.type + (i.key || i.id)} className="py-2 text-sm flex gap-3">
                          <span className={`text-[11px] font-mono rounded px-1.5 py-0.5 h-fit flex-shrink-0 ${i.type === 'waiting' ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-800'}`}>
                            {i.type === 'waiting' ? `answer · ${daysLabel(i.days_waiting)}` : `follow up · ${daysLabel(i.days_waiting)}`}
                          </span>
                          <span className="min-w-0 truncate text-gray-700">
                            {i.type === 'waiting' ? i.from_name : (i.to_name || i.to_email)}
                            <span className="text-gray-400"> · {i.type === 'waiting' ? (i.summary || i.subject) : i.subject}</span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
