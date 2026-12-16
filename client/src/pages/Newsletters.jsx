import { useState, useEffect, useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../api';
import { useUser } from '../context/UserContext';
import Modal from '../components/Modal';
import { localISO } from '../lib/dates';

// Client newsletters: one per top client and segment (Kraft Heinz for Mexican
// kitchens...). Contacts are read live from the contact list, and each issue's
// key message goes to the reps as a follow-up email to the same operators.

const shortDate = (d) => d ? new Date(`${d.slice(0, 10)}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '';
const tierLabel = (t) => (t === 'KH' ? 'Key account' : `Tier ${t}`);

function StatusPill({ status }) {
  return status === 'sent'
    ? <span className="badge bg-green-100 text-green-800">Sent</span>
    : <span className="badge bg-amber-50 text-amber-800">Draft</span>;
}

function SeriesCard({ s, active, onOpen }) {
  const latest = s.issues[0];
  return (
    <button onClick={() => onOpen(latest.id)}
      className={`card w-full text-left p-3 transition-all hover:border-brand-300 hover:shadow-md ${active ? 'border-brand-500 ring-1 ring-brand-500' : ''}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="font-semibold text-gray-900 leading-snug truncate">{s.manufacturer_name}</div>
          <div className="text-sm text-gray-600">{s.segment_label}</div>
        </div>
        <span className="font-mono text-[10px] uppercase tracking-wide text-gray-400 whitespace-nowrap">{tierLabel(s.tier)}</span>
      </div>
      <div className="mt-2 flex items-baseline gap-1.5">
        <span className="text-lg font-bold text-gray-900">{s.audience}</span>
        <span className="text-xs text-gray-500">contacts at {s.operators} operators</span>
      </div>
      {s.new_since_last > 0 && <div className="text-xs text-brand-700 font-semibold">+{s.new_since_last} new since the last issue</div>}
      <div className="mt-2 text-xs text-gray-500 flex flex-wrap gap-x-3 gap-y-1">
        {s.draft && <span><StatusPill status="draft" /> {shortDate(s.draft.send_date)}</span>}
        {s.last_sent_at && <span>Last sent {shortDate(s.last_sent_at)}</span>}
        <span>{s.issues.length} issue{s.issues.length === 1 ? '' : 's'}</span>
      </div>
    </button>
  );
}

function NewNewsletterModal({ meta, userId, defaultClientId, onClose, onCreated }) {
  const [clientId, setClientId] = useState(defaultClientId || meta.clients[0]?.id || '');
  const [segment, setSegment] = useState('mexican');
  const [sendDate, setSendDate] = useState(() => localISO(new Date(Date.now() + 7 * 864e5)));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const seg = meta.segments.find(s => s.key === segment);

  async function create() {
    setBusy(true); setError('');
    try {
      const nl = await api.createNewsletter({ user_id: userId, manufacturer_id: clientId, segment, send_date: sendDate });
      onCreated(nl);
    } catch (e) { setError(e.message); setBusy(false); }
  }

  return (
    <Modal title="New client newsletter" onClose={onClose}>
      <div className="space-y-4">
        <label className="block">
          <span className="label">Client</span>
          <select className="input" value={clientId} onChange={e => setClientId(Number(e.target.value))}>
            {meta.clients.map(c => <option key={c.id} value={c.id}>{c.rank}. {c.name} ({tierLabel(c.tier)})</option>)}
          </select>
          <span className="text-xs text-gray-500">Top 10 clients: Kraft Heinz, then the most cases won this year.</span>
        </label>
        <label className="block">
          <span className="label">Segment</span>
          <select className="input" value={segment} onChange={e => setSegment(e.target.value)}>
            {meta.segments.map(s => <option key={s.key} value={s.key}>{s.label} ({s.contacts} contacts)</option>)}
          </select>
          {seg && <span className="text-xs text-gray-500">Right now {seg.contacts} contacts at {seg.operators} {seg.label.toLowerCase()} operators. Anyone added before the send date is included.</span>}
        </label>
        <label className="block">
          <span className="label">Send date</span>
          <input type="date" className="input" value={sendDate} onChange={e => setSendDate(e.target.value)} />
        </label>
        <p className="text-sm text-gray-600 bg-brand-50 border border-brand-100 rounded-lg p-3">
          {meta.ai ? 'Claude' : 'The CRM'} drafts the issue from this quarter's initiative for the segment (its plan and products) so it says what the reps are saying on their calls. You edit it before anything is sent.
        </p>
        {error && <div className="text-sm text-red-700">{error}</div>}
        <div className="flex justify-end gap-2">
          <button className="btn-neutral" onClick={onClose}>Cancel</button>
          <button className="btn-primary" disabled={busy || !clientId} onClick={create}>{busy ? 'Drafting…' : 'Draft newsletter'}</button>
        </div>
      </div>
    </Modal>
  );
}

function EmailCard({ label, tone, from, subject, body, note }) {
  return (
    <div className="card overflow-hidden flex flex-col">
      <div className={`px-4 py-2 border-b border-gray-100 flex items-center justify-between ${tone}`}>
        <span className="font-mono text-[11px] uppercase tracking-wide">{label}</span>
        {note && <span className="text-[11px]">{note}</span>}
      </div>
      <div className="px-4 py-3 border-b border-gray-100 text-sm">
        <div className="text-gray-500">From <span className="text-gray-800">{from}</span></div>
        <div className="font-semibold text-gray-900 mt-0.5">{subject}</div>
      </div>
      <pre className="px-4 py-3 text-sm text-gray-800 whitespace-pre-wrap font-sans leading-relaxed flex-1">{body}</pre>
    </div>
  );
}

// The designed email, in an iframe so its inline styles can't clash with the CRM's.
function EmailFrame({ html, maxWidth = 680, title = 'Newsletter preview' }) {
  const [height, setHeight] = useState(900);
  const fit = (e) => {
    const doc = e.target.contentDocument;
    if (doc?.body) setHeight(doc.documentElement.scrollHeight + 4);
  };
  return (
    <iframe title={title} srcDoc={html} onLoad={fit} sandbox="allow-same-origin"
      className="w-full block mx-auto rounded-xl border border-gray-200 bg-[#EFEAE4]" style={{ maxWidth, height }} />
  );
}

// Live preview of the designed newsletter, following unsaved edits.
function useLivePreview(nl, form, contactId) {
  const [data, setData] = useState(null);
  const key = JSON.stringify([form.subject, form.key_message, form.body, form.send_date, form.products.map(p => p.id), contactId, nl.updated_at]);
  useEffect(() => {
    const t = setTimeout(() => {
      api.previewNewsletterDraft(nl.id, { contact_id: contactId || undefined, subject: form.subject, key_message: form.key_message, body: form.body,
        send_date: form.send_date, product_ids: form.products.map(p => p.id) }).then(setData).catch(() => {});
    }, 350);
    return () => clearTimeout(t);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return data;
}

function DesignedPreview({ nl, form }) {
  const people = nl.audience.filter(p => !p.opted_out);
  const [contactId, setContactId] = useState('');
  const [device, setDevice] = useState('desktop');
  const data = useLivePreview(nl, form, contactId);
  const p = data?.person;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-gray-600">See it as</span>
          <select className="input max-w-md" value={contactId || p?.contact_id || ''} onChange={e => setContactId(e.target.value)}>
            {people.map(x => <option key={x.contact_id} value={x.contact_id}>{x.name} · {x.account_name}{x.rep_name ? ` (rep: ${x.rep_name})` : ''}</option>)}
          </select>
        </div>
        <div className="inline-flex rounded-lg border border-gray-200 bg-white p-0.5">
          {[['desktop', 'Desktop'], ['phone', 'Phone']].map(([k, l]) => (
            <button key={k} onClick={() => setDevice(k)}
              className={`px-3 py-1.5 text-sm font-semibold rounded-md ${device === k ? 'bg-brand-600 text-white' : 'text-gray-600 hover:text-gray-900'}`}>{l}</button>
          ))}
        </div>
      </div>
      {data && (
        <div className="rounded-2xl bg-gray-100 border border-gray-200 p-4">
          <div className="mx-auto mb-3 text-sm text-gray-600" style={{ maxWidth: device === 'phone' ? 390 : 680 }}>
            <div><span className="text-gray-400">To</span> {p?.name} &lt;{p?.email}&gt;</div>
            <div><span className="text-gray-400">Subject</span> <b className="text-gray-900">{data.newsletter.subject}</b></div>
          </div>
          <EmailFrame html={data.newsletter.html} maxWidth={device === 'phone' ? 390 : 680} />
        </div>
      )}
    </div>
  );
}

// Phone-width live preview beside the editor on wide screens.
function LiveSide({ nl, form }) {
  const data = useLivePreview(nl, form, '');
  return (
    <div className="hidden 2xl:block sticky top-4">
      <div className="font-mono text-[11px] uppercase tracking-wide text-gray-500 mb-2">Live preview · phone</div>
      {data ? <EmailFrame html={data.newsletter.html} maxWidth={420} /> : <div className="text-sm text-gray-400">Loading…</div>}
    </div>
  );
}

function TwoShotsPreview({ nl }) {
  const people = nl.audience.filter(p => !p.opted_out);
  const [contactId, setContactId] = useState('');
  const [data, setData] = useState(null);
  useEffect(() => {
    api.getNewsletterPreview(nl.id, contactId).then(setData).catch(() => setData(null));
  }, [nl.id, nl.updated_at, nl.pairing.rep_drafted, nl.pairing.rep_sent, contactId]);
  if (!people.length) return <div className="text-sm text-gray-500 p-6">No contacts fit this newsletter yet.</div>;
  const p = data?.person;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-gray-600">See it as</span>
        <select className="input max-w-md" value={contactId || p?.contact_id || ''} onChange={e => setContactId(e.target.value)}>
          {people.map(x => <option key={x.contact_id} value={x.contact_id}>{x.name} · {x.account_name}{x.rep_name ? ` (rep: ${x.rep_name})` : ''}</option>)}
        </select>
      </div>
      {data && (
        <div className="grid md:grid-cols-2 gap-3 items-start">
          <div className="card overflow-hidden flex flex-col">
            <div className="px-4 py-2 border-b border-gray-100 flex items-center justify-between bg-brand-50 text-brand-800">
              <span className="font-mono text-[11px] uppercase tracking-wide">Shot 1 · Newsletter</span>
              <span className="text-[11px]">{nl.status === 'sent' ? `Sent ${shortDate(nl.sent_at)}` : `Goes out ${shortDate(nl.send_date)}`}</span>
            </div>
            <div className="p-2 bg-gray-50 flex-1"><EmailFrame html={data.newsletter.html} /></div>
          </div>
          {data.rep_email ? (
            <EmailCard label="Shot 2 · From their rep" tone="bg-gray-50 text-gray-700" from={data.rep_email.rep_name}
              subject={data.rep_email.subject} body={data.rep_email.body}
              note={data.rep_email.kind === 'sent' ? `Sent ${shortDate(data.rep_email.sent_at)}` : data.rep_email.kind === 'draft' ? 'In the rep’s To send' : 'Example: not drafted yet'} />
          ) : (
            <div className="card p-4 text-sm text-gray-500">{p?.account_name} has no rep yet, so there is no second shot. Put the operator on an initiative and the division manager will assign a rep.</div>
          )}
        </div>
      )}
    </div>
  );
}

function AudienceTable({ nl, canEdit, userId, onChanged }) {
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('all');
  const rows = useMemo(() => nl.audience.filter(p => {
    if (filter === 'new' && !p.is_new) return false;
    if (filter === 'no_rep' && p.rep_id) return false;
    if (filter === 'opted_out' && !p.opted_out) return false;
    const t = `${p.name} ${p.account_name} ${p.email} ${p.rep_name || ''}`.toLowerCase();
    return t.includes(q.toLowerCase());
  }), [nl.audience, q, filter]);
  const draft = nl.status !== 'sent';

  async function toggle(p) {
    await api.setNewsletterOptOut(p.contact_id, userId, !p.opted_out);
    onChanged();
  }

  return (
    <div>
      <div className="flex flex-wrap gap-2 mb-3">
        <input className="input max-w-xs" placeholder="Search contacts, operators, reps" value={q} onChange={e => setQ(e.target.value)} />
        <select className="input max-w-[200px]" value={filter} onChange={e => setFilter(e.target.value)}>
          <option value="all">Everyone ({nl.audience.length})</option>
          {draft && <option value="new">New since last issue ({nl.counts.new_contacts})</option>}
          <option value="no_rep">No rep yet</option>
          {draft && <option value="opted_out">Opted out ({nl.counts.opted_out})</option>}
        </select>
      </div>
      <p className="text-xs text-gray-500 mb-2">
        {draft
          ? 'Read from the contact list just now: every contact with an email at an operator that fits the segment. The list is read again at send time.'
          : `The ${nl.sent_count} people this issue went to.`}
      </p>
      <div className="overflow-x-auto border border-gray-200 rounded-xl">
        <table className="w-full text-sm">
          <thead className="bg-gray-50">
            <tr>
              <th className="text-left px-3 py-2">Contact</th>
              <th className="text-left px-3 py-2">Operator</th>
              <th className="text-left px-3 py-2">Rep</th>
              <th className="text-left px-3 py-2">Rep email</th>
              {draft && canEdit && <th className="px-3 py-2" />}
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, 300).map(p => (
              <tr key={p.contact_id || p.email} className={`border-t border-gray-100 ${p.opted_out ? 'opacity-50' : ''}`}>
                <td className="px-3 py-2">
                  <div className="font-medium text-gray-900">{p.name} {p.is_new && <span className="badge bg-brand-100 text-brand-800 ml-1">New</span>}</div>
                  <div className="text-xs text-gray-500">{p.title ? `${p.title} · ` : ''}{p.email}</div>
                </td>
                <td className="px-3 py-2">
                  <div className="text-gray-900">{p.account_name}</div>
                  <div className="text-xs text-gray-500">{[p.city, p.why, p.initiative].filter(Boolean).join(' · ')}</div>
                </td>
                <td className="px-3 py-2 text-gray-700">{p.rep_name || <span className="text-gray-400">None</span>}</td>
                <td className="px-3 py-2">
                  {p.rep_email
                    ? <span className={`badge ${p.rep_email.status === 'sent' ? 'bg-green-100 text-green-800' : 'bg-amber-50 text-amber-800'}`}>{p.rep_email.status === 'sent' ? `Sent ${shortDate(p.rep_email.date)}` : 'Drafted'}</span>
                    : <span className="text-gray-400 text-xs">Not yet</span>}
                </td>
                {draft && canEdit && (
                  <td className="px-3 py-2 text-right">
                    <button className="text-xs text-gray-500 hover:text-red-700" onClick={() => toggle(p)}>{p.opted_out ? 'Opt back in' : 'Opt out'}</button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length > 300 && <div className="text-xs text-gray-500 p-2">Showing 300 of {rows.length}.</div>}
        {!rows.length && <div className="text-sm text-gray-500 p-4">Nobody matches.</div>}
      </div>
    </div>
  );
}

function Editor({ nl, canEdit, userId, meta, onReload, onDeleted }) {
  const [form, setForm] = useState(nl);
  const [tab, setTab] = useState('preview');
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const [confirmSend, setConfirmSend] = useState(false);
  const [clientProducts, setClientProducts] = useState([]);
  const draft = nl.status !== 'sent';
  const editable = draft && canEdit;
  useEffect(() => { setForm(nl); }, [nl]);
  useEffect(() => { setMsg(''); setTab('preview'); }, [nl.id]);
  useEffect(() => {
    if (editable) api.getProducts({ manufacturer_id: nl.manufacturer_id }).then(setClientProducts).catch(() => {});
  }, [nl.manufacturer_id, editable]);
  const dirty = ['title', 'subject', 'key_message', 'body', 'send_date'].some(k => form[k] !== nl[k])
    || form.products.map(p => p.id).join() !== nl.products.map(p => p.id).join();
  const set = (k) => (e) => setForm(f => ({ ...f, [k]: e.target.value }));

  async function run(label, fn) {
    setBusy(label); setMsg('');
    try { await fn(); } catch (e) { setMsg(e.message); }
    setBusy('');
  }
  const save = () => run('save', async () => {
    await api.updateNewsletter(nl.id, { user_id: userId, title: form.title, subject: form.subject, key_message: form.key_message, body: form.body, send_date: form.send_date, product_ids: form.products.map(p => p.id) });
    await onReload(); setMsg('Saved.');
  });
  const send = () => run('send', async () => {
    if (dirty) await api.updateNewsletter(nl.id, { user_id: userId, title: form.title, subject: form.subject, key_message: form.key_message, body: form.body, send_date: form.send_date, product_ids: form.products.map(p => p.id) });
    const r = await api.sendNewsletter(nl.id, userId);
    setConfirmSend(false);
    await onReload();
    setMsg(`Sent to ${r.sent} contacts${r.simulated ? ' (email isn’t set up yet, so the sends were logged, not delivered)' : ''}.`);
  });
  const repEmails = () => run('rep', async () => {
    const r = await api.draftNewsletterRepEmails(nl.id, userId);
    await onReload();
    setMsg(r.created
      ? `Drafted ${r.created} rep emails for ${r.reps.length} rep${r.reps.length === 1 ? '' : 's'} (${r.reps.join(', ')}). They are in each rep’s Communication Hub under To send.${r.skipped_no_rep ? ` ${r.skipped_no_rep} operators have no rep and were skipped.` : ''}`
      : 'Every operator with a rep already has a follow-up email.');
  });
  const remove = () => run('delete', async () => { await api.deleteNewsletter(nl.id, userId); onDeleted(); });

  const c = nl.counts, pr = nl.pairing;
  const repLeft = Math.max(0, pr.with_rep - pr.rep_sent - pr.rep_drafted);
  const pct = pr.accounts ? Math.round((pr.rep_sent / pr.accounts) * 100) : 0;

  return (
    <div className="space-y-4">
      <div className="card p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1 basis-[420px]">
            <div className="flex items-center gap-2"><StatusPill status={nl.status} /><span className="text-xs text-gray-500">{nl.manufacturer_name} · {nl.segment_label}</span></div>
            {editable
              ? <input className="text-xl font-display font-bold text-gray-900 mt-1 w-full bg-transparent border-b border-transparent hover:border-gray-200 focus:border-brand-400 focus:outline-none" value={form.title} onChange={set('title')} />
              : <div className="text-xl font-display font-bold text-gray-900 mt-1">{nl.title}</div>}
            <div className="text-xs text-gray-500 mt-1">
              {nl.status === 'sent' ? `Sent ${shortDate(nl.sent_at)} to ${nl.sent_count} contacts${nl.simulated ? ' (logged, email not set up)' : ''}` : nl.last_issue_at ? `Previous issue went out ${shortDate(nl.last_issue_at)}` : 'First issue for this client and segment'}
              {nl.initiative && <> · Message from <span className="text-gray-700 font-medium">{nl.initiative.name} {nl.initiative.year}</span> initiative</>}
            </div>
          </div>
          {editable && (
            <div className="flex flex-wrap items-center gap-2">
              <label className="text-xs text-gray-500 flex items-center gap-1">Send on <input type="date" className="input py-1 w-auto" value={form.send_date || ''} onChange={set('send_date')} /></label>
              <button className="btn-neutral" disabled={!dirty || !!busy} onClick={save}>{busy === 'save' ? 'Saving…' : 'Save'}</button>
              <button className="btn-primary" disabled={!!busy || !c.contacts} onClick={() => setConfirmSend(true)}>Send now</button>
            </div>
          )}
        </div>
      </div>

      {/* The two shots: the newsletter, then the rep's own email. */}
      <div className="grid sm:grid-cols-2 gap-3">
        <div className="card p-4">
          <div className="font-mono text-[11px] uppercase tracking-wide text-brand-700">Shot 1 · Newsletter</div>
          <div className="text-2xl font-bold text-gray-900 mt-1">{c.contacts} <span className="text-sm font-normal text-gray-500">contacts at {c.operators} operators</span></div>
          <div className="text-xs text-gray-500 mt-1">
            {draft && c.new_contacts > 0 && <span className="text-brand-700 font-semibold">{c.new_contacts} new since the last issue · </span>}
            {c.on_initiative} on the {nl.initiative?.name || 'segment'} initiative{draft && c.opted_out ? ` · ${c.opted_out} opted out` : ''}
          </div>
        </div>
        <div className="card p-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="font-mono text-[11px] uppercase tracking-wide text-gray-600">Shot 2 · Rep follow-up</div>
              <div className="text-2xl font-bold text-gray-900 mt-1">{pr.rep_sent} <span className="text-sm font-normal text-gray-500">of {pr.accounts} operators also heard from their rep</span></div>
              <div className="text-xs text-gray-500 mt-1">{pr.rep_drafted} drafted, waiting on the rep · {repLeft} with a rep but no email yet · {pr.accounts - pr.with_rep} with no rep</div>
            </div>
            {pr.accounts > 0 && <div className="text-right"><div className="text-lg font-bold text-brand-700">{pct}%</div><div className="text-[10px] text-gray-400 font-mono uppercase whitespace-nowrap">2 shots</div></div>}
          </div>
          {canEdit && repLeft > 0 && (
            <button className="btn-secondary mt-3 w-full" disabled={!!busy} onClick={repEmails}>
              {busy === 'rep' ? 'Drafting rep emails…' : `Draft matching rep emails (${repLeft})`}
            </button>
          )}
        </div>
      </div>

      {msg && <div className="text-sm rounded-lg border border-brand-200 bg-brand-50 text-brand-900 px-3 py-2">{msg}</div>}

      <div className="flex gap-1 border-b border-gray-200">
        {[['preview', 'Preview'], ['write', editable ? 'Write' : 'Text'], ['shots', 'Both shots'], ['audience', `Audience (${nl.audience.length})`]].map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)}
            className={`px-3 py-2 text-sm font-semibold border-b-2 -mb-px ${tab === k ? 'border-brand-600 text-brand-700' : 'border-transparent text-gray-500 hover:text-gray-800'}`}>{l}</button>
        ))}
      </div>

      {tab === 'write' && (
        <div className="grid 2xl:grid-cols-[1fr_420px] gap-4 items-start">
        <div className="card p-4 space-y-4">
          <label className="block">
            <span className="label">Subject</span>
            <input className="input" value={form.subject} onChange={set('subject')} disabled={!editable} />
          </label>
          <label className="block">
            <span className="label">Key message</span>
            <input className="input" value={form.key_message} onChange={set('key_message')} disabled={!editable} />
            <span className="text-xs text-gray-500">The one thing we're going for. The reps' follow-up emails carry this same message.</span>
          </label>
          <div>
            <span className="label">Featured products</span>
            <div className="flex flex-wrap gap-2">
              {form.products.map(p => (
                <span key={p.id} className="badge bg-gray-100 text-gray-800 gap-1">
                  {p.name}
                  {editable && <button className="text-gray-400 hover:text-red-700" onClick={() => setForm(f => ({ ...f, products: f.products.filter(x => x.id !== p.id) }))}>×</button>}
                </span>
              ))}
              {editable && (
                <select className="input py-1 w-auto text-xs" value="" onChange={e => {
                  const p = clientProducts.find(x => String(x.id) === e.target.value);
                  if (p) setForm(f => ({ ...f, products: [...f.products, { id: p.id, name: p.name }] }));
                }}>
                  <option value="">+ Add product</option>
                  {clientProducts.filter(p => !form.products.some(x => x.id === p.id)).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              )}
            </div>
          </div>
          <label className="block">
            <span className="label">Newsletter</span>
            <textarea className="input font-sans leading-relaxed" rows={18} value={form.body} onChange={set('body')} disabled={!editable} />
            <span className="text-xs text-gray-500 block">{'{{first_name}}'} becomes the contact's first name and {'{{rep_name}}'} the operator's rep.</span>
            <span className="text-xs text-gray-500 block mt-1">A line in CAPITALS starts a designed block: <b>BY THE NUMBERS</b> (lines like “5 min | to blend a batch”), <b>THIS MONTH: …</b>, <b>RECIPE: …</b> (“•” ingredients, “1.” steps), <b>MENU IDEA: …</b>, <b>FEATURED PRODUCTS</b> and <b>WANT TO TRY IT?</b></span>
          </label>
          {editable && (
            <div className="flex justify-between">
              <button className="text-sm text-gray-500 hover:text-red-700" disabled={!!busy} onClick={remove}>Delete draft</button>
              <button className="btn-neutral" disabled={!dirty || !!busy} onClick={save}>{busy === 'save' ? 'Saving…' : 'Save'}</button>
            </div>
          )}
        </div>
        <LiveSide nl={nl} form={form} />
        </div>
      )}
      {tab === 'preview' && <DesignedPreview nl={nl} form={form} />}
      {tab === 'shots' && <TwoShotsPreview nl={nl} />}
      {tab === 'audience' && <AudienceTable nl={nl} canEdit={canEdit} userId={userId} onChanged={onReload} />}

      {confirmSend && (
        <Modal title="Send this newsletter?" onClose={() => setConfirmSend(false)} size="sm">
          <p className="text-sm text-gray-700">“{form.subject}” goes to <b>{c.contacts}</b> contacts at {c.operators} {nl.segment_label.toLowerCase()} operators now. It can’t be unsent.</p>
          {repLeft > 0 && <p className="text-sm text-gray-600 mt-2">Tip: {repLeft} operators with a rep have no follow-up email yet. You can draft those after sending too.</p>}
          <div className="flex justify-end gap-2 mt-4">
            <button className="btn-neutral" onClick={() => setConfirmSend(false)}>Cancel</button>
            <button className="btn-primary" disabled={busy === 'send'} onClick={send}>{busy === 'send' ? 'Sending…' : `Send to ${c.contacts}`}</button>
          </div>
        </Modal>
      )}
    </div>
  );
}

// Pick a top-10 client and flip between them; the list below shows that client's newsletters.
function ClientPicker({ clients, value, onChange, series }) {
  const idx = clients.findIndex(c => c.id === value);
  const go = (d) => { const n = clients[(idx + d + clients.length) % clients.length]; if (n) onChange(n.id); };
  const count = (id) => (series || []).filter(s => s.manufacturer_id === id).reduce((n, s) => n + s.issues.length, 0);
  const cur = clients[idx];
  return (
    <div className="card p-3 flex flex-wrap items-center gap-3">
      <span className="font-mono text-[11px] uppercase tracking-wide text-gray-500">Top 10 clients</span>
      <div className="flex items-center gap-1 flex-1 min-w-[260px]">
        <button className="btn-neutral px-3" onClick={() => go(-1)} aria-label="Previous client">‹</button>
        <select className="input font-semibold text-gray-900" value={value || ''} onChange={e => onChange(Number(e.target.value))}>
          {clients.map(c => (
            <option key={c.id} value={c.id}>
              {c.rank}. {c.name} · {c.cases_won.toLocaleString()} cases won · {count(c.id) ? `${count(c.id)} newsletter${count(c.id) === 1 ? '' : 's'}` : 'none yet'}
            </option>
          ))}
        </select>
        <button className="btn-neutral px-3" onClick={() => go(1)} aria-label="Next client">›</button>
      </div>
      {cur && <span className="text-xs text-gray-500">{tierLabel(cur.tier)} · #{cur.rank} by cases won this year</span>}
    </div>
  );
}

export default function Newsletters() {
  const { currentUser } = useUser();
  const [params, setParams] = useSearchParams();
  const [meta, setMeta] = useState(null);
  const [series, setSeries] = useState(null);
  const [nl, setNl] = useState(null);
  const [showNew, setShowNew] = useState(false);
  const selectedId = Number(params.get('id')) || null;
  const canEdit = meta?.edit_roles.includes(currentUser?.role);

  const loadList = useCallback(() => api.getNewsletters().then(setSeries), []);
  useEffect(() => { api.getNewsletterMeta().then(setMeta); loadList(); }, [loadList]);
  const selectedSeries = series?.find(s => s.issues.some(i => i.id === selectedId));
  const clientId = Number(params.get('client')) || selectedSeries?.manufacturer_id || meta?.clients[0]?.id || null;
  const visible = (series || []).filter(s => s.manufacturer_id === clientId);
  const open = (id, client = clientId) => setParams(id ? { client: String(client), id: String(id) } : client ? { client: String(client) } : {});
  const firstIssue = (list) => { const s = list.find(x => x.draft) || list[0]; return s ? (s.draft?.id || s.issues[0].id) : null; };

  useEffect(() => {
    if (!series || !meta) return;
    if (!selectedId || (selectedSeries && selectedSeries.manufacturer_id !== clientId)) {
      const id = firstIssue(visible);
      if (id) { open(id); return; }
      setNl(null); return;
    }
    api.getNewsletter(selectedId).then(setNl).catch(() => setNl(null));
  }, [selectedId, series, meta, clientId]); // eslint-disable-line react-hooks/exhaustive-deps

  const pickClient = (id) => { const list = (series || []).filter(s => s.manufacturer_id === id); const first = firstIssue(list); open(first, id); };
  const reload = async () => { await loadList(); setNl(await api.getNewsletter(selectedId)); };
  const current = selectedSeries;
  const client = meta?.clients.find(c => c.id === clientId);

  return (
    <div className="p-4 md:p-6 space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-gray-900">Client newsletters</h1>
          <p className="text-sm text-gray-500 mt-1 max-w-2xl">One newsletter per top client and segment. Contacts come straight from the contact list, and each issue's message goes to the reps as a follow-up email, so operators hear it twice.</p>
        </div>
        {canEdit && meta && <button className="btn-primary" onClick={() => setShowNew(true)}>+ New newsletter</button>}
      </div>

      {meta && <ClientPicker clients={meta.clients} value={clientId} onChange={pickClient} series={series} />}

      {!series || !meta ? <div className="text-sm text-gray-500">Loading…</div> : (
        <div className="grid lg:grid-cols-[300px_1fr] gap-5 items-start">
          <div className="space-y-2">
            {visible.map(s => <SeriesCard key={s.key} s={s} active={current?.key === s.key} onOpen={open} />)}
            {!visible.length && (
              <div className="card p-4 text-sm text-gray-600 space-y-3">
                <div>No newsletters for {client?.name || 'this client'} yet.</div>
                {canEdit && <button className="btn-primary w-full" onClick={() => setShowNew(true)}>Start a {client?.name} newsletter</button>}
              </div>
            )}
            {current && current.issues.length > 1 && (
              <div className="card p-3">
                <div className="font-mono text-[10px] uppercase tracking-wide text-gray-400 mb-1">{current.manufacturer_name} · {current.segment_label} issues</div>
                {current.issues.map(i => (
                  <button key={i.id} onClick={() => open(i.id)} className={`w-full text-left text-sm py-1 flex justify-between gap-2 ${i.id === selectedId ? 'text-brand-700 font-semibold' : 'text-gray-700 hover:text-brand-700'}`}>
                    <span className="truncate">{i.title}</span><StatusPill status={i.status} />
                  </button>
                ))}
              </div>
            )}
          </div>
          <div>{nl && current && current.manufacturer_id === clientId ? <Editor nl={nl} canEdit={canEdit} userId={currentUser?.id} meta={meta} onReload={reload} onDeleted={() => { open(null); loadList(); }} /> : null}</div>
        </div>
      )}

      {showNew && meta && (
        <NewNewsletterModal meta={meta} userId={currentUser?.id} defaultClientId={clientId} onClose={() => setShowNew(false)}
          onCreated={async (created) => { setShowNew(false); await loadList(); open(created.id, created.manufacturer_id); }} />
      )}
    </div>
  );
}
