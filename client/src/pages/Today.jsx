import { useState, useRef, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useUser } from '../context/UserContext';
import TodayPanel, { useToday } from '../components/TodayPanel';
import Bubble from '../components/Bubble';

const CALL_LABEL = { operator_call: 'Operator call', distributor_call: 'Distributor call', trade_show: 'Trade show' };

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

function toLocal(iso) { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); }
const fmt = (iso, opts) => toLocal(iso).toLocaleDateString('en-US', opts);

const cases = n => Math.round(n || 0).toLocaleString();

const RESULT_STYLE = {
  sale: 'bg-green-50 text-green-700 ring-green-200',
  no_sale: 'bg-red-50 text-red-700 ring-red-200',
};

function Label({ children }) {
  return <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-gray-400 mb-1">{children}</p>;
}

function Spinner({ text }) {
  return <p className="px-4 py-6 text-sm text-gray-500 flex items-center gap-2"><span className="w-3 h-3 rounded-full border-2 border-brand-300 border-t-transparent animate-spin" />{text}</p>;
}

/** The pop-up behind a call: who to see, how to reach them, what you're showing. */
function CallBubble({ call, anchor, onClose, onChanged }) {
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const [adding, setAdding] = useState(null);
  async function addIdea(idea) {
    setAdding(idea.manufacturer_id);
    try { setD(await api.addClientToCall(call.id, { manufacturer: idea.manufacturer, products: idea.products })); onChanged?.(); }
    catch (e) { setErr(e.message); }
    finally { setAdding(null); }
  }
  useEffect(() => {
    let live = true;
    api.getTodayCall(call.id).then(r => live && setD(r)).catch(e => live && setErr(e.message));
    return () => { live = false; };
  }, [call.id]);

  const a = d?.account;
  const addr = a && [a.address, [a.city, a.state].filter(Boolean).join(', '), a.zip].filter(Boolean).join(' ');
  return (
    <Bubble anchor={anchor} onClose={onClose} width={380} label={`Call with ${call.name}`}>
      <div className="px-4 pt-3 pb-2 border-b border-gray-100">
        <p className="font-display text-base font-bold text-gray-900 leading-tight pr-6">{call.name || 'Scheduled call'}</p>
        <p className="text-xs text-gray-500 mt-0.5">
          {[fmt(call.activity_date, { weekday: 'short', month: 'short', day: 'numeric' }), CALL_LABEL[call.type] || 'Call'].join(' · ')}
          {call.stage === 'complete' && <span className="ml-1.5 text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-green-50 text-green-700 ring-1 ring-green-200">Logged</span>}
        </p>
        {d?.est_cases > 0 && <p className="text-xs font-semibold text-brand-700 mt-1">~{cases(d.est_cases)} annual cases at stake</p>}
        <button onClick={onClose} aria-label="Close" className="absolute top-2 right-2 w-7 h-7 rounded-full text-gray-400 hover:bg-gray-100 hover:text-gray-700">✕</button>
      </div>
      {err && <p className="px-4 py-3 text-sm text-red-600">Couldn't load this call: {err}</p>}
      {!d && !err && <Spinner text="Loading call…" />}
      {d && (
        <div className="px-4 py-3 space-y-3 text-sm">
          {a ? (
            <div>
              <Label>Operator</Label>
              {addr && <a href={`https://maps.google.com/?q=${encodeURIComponent(addr)}`} target="_blank" rel="noreferrer" className="block text-gray-800 hover:text-brand-700">📍 {addr}</a>}
              {a.phone && <a href={`tel:${a.phone}`} className="block text-gray-800 hover:text-brand-700">📞 {a.phone}</a>}
              {a.distributor_name && <p className="text-xs text-gray-500 mt-0.5">Buys through {a.distributor_name}</p>}
            </div>
          ) : d.operator_name && <p className="text-xs text-gray-500">{d.operator_name} isn't in Accounts yet.</p>}

          <div>
            <Label>Contacts</Label>
            {d.contacts.length ? (
              <ul className="space-y-1.5">
                {d.contacts.slice(0, 4).map(c => (
                  <li key={c.id}>
                    <p className="font-medium text-gray-900">{c.first_name} {c.last_name}
                      {c.title && <span className="font-normal text-gray-500"> · {c.title}</span>}
                      {!!c.is_primary && <span className="ml-1 text-[10px] font-semibold text-brand-700">PRIMARY</span>}
                    </p>
                    <p className="text-xs text-gray-600 flex flex-wrap gap-x-3">
                      {(c.mobile || c.phone) && <a href={`tel:${c.mobile || c.phone}`} className="hover:text-brand-700">{c.mobile || c.phone}</a>}
                      {c.email && <a href={`mailto:${c.email}`} className="hover:text-brand-700 truncate">{c.email}</a>}
                    </p>
                  </li>
                ))}
              </ul>
            ) : <p className="text-xs text-gray-400">No contacts on file.</p>}
          </div>

          <div>
            <Label>In the bag{d.showing.length > 1 ? ` · ${d.showing.length} clients` : ''}</Label>
            {d.showing.length ? d.showing.map(cl => (
              <div key={cl.client_name} className="mb-1.5">
                <p className="font-medium text-gray-900 flex justify-between gap-2">{cl.client_name}
                  {cl.est_cases > 0 && <span className="font-mono text-[11px] font-normal text-gray-500">~{cases(cl.est_cases)} cs/yr</span>}
                </p>
                {cl.products.length ? (
                  <ul className="mt-0.5 flex flex-wrap gap-1">
                    {cl.products.map((p, i) => (
                      <li key={i} className={`text-xs px-2 py-0.5 rounded-full ring-1 ${RESULT_STYLE[p.result] || 'bg-gray-50 text-gray-700 ring-gray-200'}`}>
                        {p.product_name}{p.weekly_volume ? ` · ${p.weekly_volume}/wk` : ''}
                      </li>
                    ))}
                  </ul>
                ) : <p className="text-xs text-gray-400">No products picked yet.</p>}
              </div>
            )) : <p className="text-xs text-gray-400">{d.manufacturer_name ? `${d.manufacturer_name} (no products picked yet)` : 'No products picked yet.'}</p>}
          </div>

          {d.type === 'operator_call' && call.stage !== 'complete' && (
            <div className="rounded-lg bg-brand-50/60 ring-1 ring-brand-100 p-2.5 -mx-1">
              <Label>✦ Also bring up</Label>
              {d.ideas.length ? (
                <ul className="space-y-2">
                  {d.ideas.map(i => (
                    <li key={i.manufacturer_id}>
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-medium text-gray-900">{i.manufacturer}
                          {i.est_cases > 0 && <span className="ml-1.5 font-mono text-[11px] font-normal text-brand-700">+~{cases(i.est_cases)} cs/yr</span>}
                        </p>
                        <button onClick={() => addIdea(i)} disabled={adding != null}
                          className="flex-shrink-0 text-[11px] font-semibold text-brand-700 hover:underline disabled:opacity-60">
                          {adding === i.manufacturer_id ? 'Adding…' : '+ Add to call'}
                        </button>
                      </div>
                      <ul className="mt-0.5 flex flex-wrap gap-1">
                        {i.products.map(p => <li key={p.product_id} className="text-xs px-2 py-0.5 rounded-full bg-white text-gray-700 ring-1 ring-gray-200">{p.name}</li>)}
                      </ul>
                      <p className="text-xs text-gray-500 mt-0.5">{i.why}</p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-gray-500">
                  {d.ideas_reason === 'no_menu' ? 'No menu on file for this operator. Add one on the account to get ideas.' : 'Nothing new on the menu that the bag doesn\'t already cover.'}
                </p>
              )}
            </div>
          )}

          {d.notes && <div><Label>Notes</Label><p className="text-gray-700 whitespace-pre-line">{d.notes}</p></div>}
          {d.last_visit && (
            <div><Label>Last visit · {fmt(d.last_visit.activity_date, { month: 'short', day: 'numeric' })}</Label>
              <p className="text-xs text-gray-600 line-clamp-3">{d.last_visit.notes || 'No notes.'}</p></div>
          )}
        </div>
      )}
      {a && (
        <div className="px-4 py-2.5 border-t border-gray-100 flex justify-end">
          <Link to={`/accounts/${a.id}`} className="text-xs font-semibold text-brand-700 hover:underline">Open account →</Link>
        </div>
      )}
    </Bubble>
  );
}

/** Five suggested operators for one day; clicking one adds it to that day. */
function LeadOptionsBubble({ date, anchor, userId, onClose, onAdded }) {
  const [state, setState] = useState({ loading: true, options: [], warning: null, error: '' });
  const [adding, setAdding] = useState(null);
  useEffect(() => {
    let live = true;
    api.dayLeadOptions({ user_id: userId, date })
      .then(r => live && setState({ loading: false, options: r.options, warning: r.warning, error: '' }))
      .catch(e => live && setState({ loading: false, options: [], warning: null,
        error: /fetch/i.test(e.message) ? "Couldn't reach the server. It may be waking up, so try again in a moment." : e.message }));
    return () => { live = false; };
  }, [date, userId]);

  async function pick(o) {
    setAdding(o.account_id);
    try { await api.addDayLead({ user_id: userId, date, lead: o }); onAdded(); onClose(); }
    catch (e) { setState(s => ({ ...s, error: e.message })); setAdding(null); }
  }

  // "Near your other stops" only helps when it sets an option apart.
  const someFar = state.options.some(o => !o.near_day_calls);
  return (
    <Bubble anchor={anchor} onClose={onClose} width={400} label="Lead options">
      <div className="px-4 pt-3 pb-2 border-b border-gray-100">
        <p className="font-display text-base font-bold text-gray-900">Leads for {fmt(date, { weekday: 'long', month: 'short', day: 'numeric' })}</p>
        <p className="text-xs text-gray-500">Pick the best one and it goes on your day.</p>
        <button onClick={onClose} aria-label="Close" className="absolute top-2 right-2 w-7 h-7 rounded-full text-gray-400 hover:bg-gray-100 hover:text-gray-700">✕</button>
      </div>
      {state.loading && <Spinner text="Finding five good options…" />}
      {state.error && <p className="px-4 py-3 text-sm text-red-600">{state.error}</p>}
      {state.warning && <p className="mx-4 mt-3 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2 py-1.5">{state.warning}</p>}
      {!state.loading && !state.error && !state.options.length && (
        <p className="px-4 py-4 text-sm text-gray-500">No new options for this day. Your best prospects are already planned or reviewed.</p>
      )}
      <ul className="p-2 space-y-1">
        {state.options.map((o, i) => (
          <li key={o.account_id}>
            <button onClick={() => pick(o)} disabled={adding != null}
              className="w-full text-left rounded-lg px-3 py-2 hover:bg-brand-50 focus:bg-brand-50 disabled:opacity-60 group">
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm font-semibold text-gray-900 leading-snug">
                  <span className="font-mono text-[10px] text-gray-400 mr-1.5">{i + 1}</span>{o.account_name}
                </p>
                <span className="flex-shrink-0 text-[10px] font-semibold text-brand-700 opacity-0 group-hover:opacity-100">
                  {adding === o.account_id ? 'Adding…' : '+ Add'}
                </span>
              </div>
              <p className="text-xs text-gray-500">
                {[o.city, someFar && o.near_day_calls && 'near your other stops', o.est_annual_cases && `~${o.est_annual_cases.toLocaleString()} cases/yr`].filter(Boolean).join(' · ')}
              </p>
              <p className="text-xs text-gray-700 mt-0.5 line-clamp-2">
                {(o.lines || []).map(l => l.manufacturer).filter(Boolean).join(' + ') || o.title.replace(`${o.account_name}: `, '')}
                {o.pitch && <span className="text-gray-500"> · {o.pitch}</span>}
              </p>
            </button>
          </li>
        ))}
      </ul>
    </Bubble>
  );
}

/** A lead already on a day: the pitch, why it was picked, and a way to drop it. */
function LeadBubble({ lead, anchor, onClose, onRemoved }) {
  const [busy, setBusy] = useState(false);
  async function remove() {
    setBusy(true);
    try { await api.dismissLead(lead.id, 'Removed from My Week'); onRemoved(); onClose(); }
    catch { setBusy(false); }
  }
  return (
    <Bubble anchor={anchor} onClose={onClose} width={360} label={`Lead: ${lead.account_name}`}>
      <div className="px-4 pt-3 pb-2 border-b border-gray-100">
        <p className="font-display text-base font-bold text-gray-900 pr-6">{lead.account_name}</p>
        <p className="text-xs text-gray-500">{lead.status === 'accepted' ? 'In your pipeline' : 'Lead for this day'}</p>
        <button onClick={onClose} aria-label="Close" className="absolute top-2 right-2 w-7 h-7 rounded-full text-gray-400 hover:bg-gray-100 hover:text-gray-700">✕</button>
      </div>
      <div className="px-4 py-3 space-y-2 text-sm">
        <p className="font-medium text-gray-900">{lead.title.replace(`${lead.account_name}: `, 'Pitch ')}</p>
        {lead.pitch && <p className="text-gray-700">{lead.pitch}</p>}
      </div>
      <div className="px-4 py-2.5 border-t border-gray-100 flex items-center justify-between">
        {lead.status !== 'accepted'
          ? <button onClick={remove} disabled={busy} className="text-xs text-gray-500 hover:text-red-600">{busy ? 'Removing…' : 'Remove from day'}</button>
          : <span />}
        <Link to={lead.status === 'accepted' && lead.opportunity_id ? `/opportunities/${lead.opportunity_id}` : '/leads'}
          className="text-xs font-semibold text-brand-700 hover:underline">
          {lead.status === 'accepted' ? 'Open deal →' : 'Review in Leads →'}
        </Link>
      </div>
    </Bubble>
  );
}

/** Product names without pack sizes, so a card can list several on one line. */
const shortName = n => String(n || '').replace(/\s+(#?\d[\w./×x-]*\s*)+$/i, '').replace(/\s+\d+(\.\d+)?\s*(lb|oz|gal|ct|in)\b.*$/i, '');

/** A call on a day: what's in the bag by client, and up to two more clients to bring, one tap to add. */
function CallCard({ c, open, onOpen, onAdded }) {
  const [adding, setAdding] = useState(null);
  async function add(e, idea) {
    e.stopPropagation();
    setAdding(idea.manufacturer_id);
    try { await api.addClientToCall(c.id, { manufacturer: idea.manufacturer, products: idea.products }); await onAdded(); }
    finally { setAdding(null); }
  }
  return (
    <div role="button" tabIndex={0} onClick={e => onOpen({ kind: 'call', item: c }, e.currentTarget)}
      onKeyDown={e => e.key === 'Enter' && onOpen({ kind: 'call', item: c }, e.currentTarget)}
      className={`rounded-lg ring-1 px-2.5 py-2 cursor-pointer transition-colors ${open ? 'ring-brand-300 bg-brand-50/60' : 'ring-gray-200 hover:ring-gray-300 hover:bg-gray-50/60'}`}>
      <div className="flex items-start justify-between gap-1">
        <p className="text-sm font-semibold text-gray-900 leading-snug">{c.name || 'Scheduled call'}</p>
        {c.stage === 'complete'
          ? <span className="flex-shrink-0 text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-green-50 text-green-700 ring-1 ring-green-200">Logged</span>
          : c.est_cases > 0 && <span className="flex-shrink-0 font-mono text-[10px] text-gray-500 mt-0.5">~{cases(c.est_cases)}</span>}
      </div>
      {c.bag?.length ? (
        <ul className="mt-1 space-y-0.5">
          {c.bag.map(b => (
            <li key={b.client_name} className="text-[11px] leading-snug">
              <span className="font-medium text-gray-700">{b.client_name}</span>
              <span className="text-gray-400"> · {b.products.map(shortName).join(', ')}</span>
            </li>
          ))}
        </ul>
      ) : <p className="text-[11px] text-gray-500">{[CALL_LABEL[c.type] || 'Call', c.manufacturer_name].filter(Boolean).join(' · ')}</p>}
      {c.ideas?.length > 0 && (
        <div className="mt-1.5 pt-1.5 border-t border-dashed border-gray-200">
          <p className="font-mono text-[9px] uppercase tracking-[0.1em] text-brand-700 mb-1">✦ Also bring</p>
          <div className="space-y-1">
            {c.ideas.map(i => (
              <button key={i.manufacturer_id} onClick={e => add(e, i)} disabled={adding != null}
                title={`${i.products.map(p => p.name).join(', ')}. ${i.why}`}
                className="w-full truncate text-[11px] px-1.5 py-0.5 rounded-md bg-brand-50 text-brand-800 ring-1 ring-brand-200 hover:bg-brand-100 disabled:opacity-60 text-left">
                {adding === i.manufacturer_id ? 'Adding…' : <>+ {i.manufacturer} <span className="text-gray-500">· {shortName(i.products[0]?.name)}{i.products.length > 1 ? ` +${i.products.length - 1}` : ''}</span></>}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/** One weekday: its booked calls, the leads generated for it, and a button to add more. */
function DayColumn({ day, today, onOpen, canGenerate, openKey, maxCases, onAdded }) {
  const isToday = day.date === today;
  const past = day.date < today;
  const empty = day.calls.length === 0 && day.leads.length === 0;
  return (
    <section
      data-date={day.date}
      className={`snap-start h-full flex flex-col bg-white rounded-xl border shadow-sm ${isToday ? 'border-brand-300 ring-1 ring-brand-200' : 'border-gray-200'} ${past ? 'opacity-70' : ''}`}
    >
      <header className="px-3 py-2 border-b border-gray-100 flex items-baseline justify-between gap-2">
        <p className="font-display text-base font-bold text-gray-900 leading-tight">
          {fmt(day.date, { weekday: 'short' })} <span className="font-normal text-gray-500">{fmt(day.date, { month: 'short', day: 'numeric' })}</span>
        </p>
        {isToday && <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-brand-700">Today</span>}
      </header>

      <div className="flex-1 p-2 space-y-1.5">
        {day.calls.map(c => (
          <CallCard key={`c${c.id}`} c={c} open={openKey === `call${c.id}`} onOpen={onOpen} onAdded={onAdded} />
        ))}
        {day.leads.map(l => (
          <button key={`l${l.id}`} onClick={e => onOpen({ kind: 'lead', item: l }, e.currentTarget)}
            className={`block w-full text-left rounded-lg ring-1 ring-dashed ring-brand-200 px-2.5 py-2 hover:bg-brand-50 ${openKey === `lead${l.id}` ? 'bg-brand-50' : 'bg-brand-50/40'}`}>
            <div className="flex items-start justify-between gap-1">
              <p className="text-sm font-semibold text-gray-900 leading-snug">{l.account_name}</p>
              <span className="flex-shrink-0 text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-white text-brand-700 ring-1 ring-brand-200">
                {l.status === 'accepted' ? 'In pipeline' : 'Lead'}
              </span>
            </div>
            <p className="text-[11px] text-gray-500 line-clamp-2">{l.title.replace(`${l.account_name}: `, '')}</p>
          </button>
        ))}
        {empty && <p className="px-1 py-1 text-xs text-gray-400">{past ? 'Nothing logged.' : 'Open day. Generate leads to fill it.'}</p>}
      </div>

      {!empty && (
        <div className="px-3 py-2 border-t border-brand-100 bg-brand-50" title="Estimated yearly cases across every product on this day's calls and leads">
          <div className="flex items-baseline justify-between gap-2">
            <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-brand-700">Total annual cases</p>
            <p className="font-display text-base font-bold text-gray-900">~{cases(day.total_cases)}</p>
          </div>
          <div className="mt-1 h-1.5 rounded-full bg-white overflow-hidden">
            <div className="h-full rounded-full bg-brand-500" style={{ width: `${maxCases ? Math.max(4, (day.total_cases / maxCases) * 100) : 0}%` }} />
          </div>
        </div>
      )}

      {canGenerate && !past && (
        <div className="p-2 border-t border-gray-100">
          <button onClick={e => onOpen({ kind: 'options', item: day }, e.currentTarget)}
            className={`w-full text-xs font-semibold rounded-lg px-2 py-1.5 border border-brand-200 text-brand-700 hover:bg-brand-50 ${openKey === `options${day.date}` ? 'bg-brand-50' : ''}`}>
            {day.leads.length ? '✦ Add another lead' : '✦ Generate leads'}
          </button>
        </div>
      )}
    </section>
  );
}

// Rep home screen: Monday–Friday day columns for this week, scrolling right to
// next week, with a Generate leads button on each day. The goal-vs-actual
// scoreboard lives at /scoreboard; Recap My Day lives in the top bar.
export default function Today() {
  const { currentUser } = useUser();
  const { data, loading, error, reload } = useToday();
  const firstName = currentUser?.name?.split(' ')[0] ?? '';
  const [open, setOpen] = useState(null); // { kind: 'call'|'lead'|'options', item, anchor }
  const [onNextWeek, setOnNextWeek] = useState(false);
  const stripRef = useRef(null);
  const days = data?.days ?? [];
  const thisWeek = days.slice(0, 5);
  const nextWeek = days.slice(5, 10);
  const shown = onNextWeek ? nextWeek : thisWeek;
  // The bar under each day is sized against the biggest day in view: big fish vs small fish.
  const maxCases = Math.max(0, ...days.map(d => d.total_cases || 0));

  // Keep the header label in step with whichever week is scrolled into view.
  useEffect(() => {
    const el = stripRef.current;
    if (!el) return;
    const onScroll = () => setOnNextWeek(el.scrollLeft > el.scrollWidth / 4);
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, [days.length]);

  function scrollToWeek(next) {
    const el = stripRef.current;
    if (!el) return;
    const target = el.querySelector(`[data-date="${(next ? nextWeek : thisWeek)[0]?.date}"]`);
    if (target) el.scrollTo({ left: target.offsetLeft - el.offsetLeft, behavior: 'smooth' });
  }

  const close = useCallback(() => setOpen(null), []);
  const openKey = open && `${open.kind}${open.kind === 'options' ? open.item.date : open.item.id}`;
  function onOpen(target, anchor) {
    const key = `${target.kind}${target.kind === 'options' ? target.item.date : target.item.id}`;
    setOpen(key === openKey ? null : { ...target, anchor });
  }

  const range = shown.length ? `${fmt(shown[0].date, { month: 'short', day: 'numeric' })} – ${fmt(shown[shown.length - 1].date, { month: 'short', day: 'numeric' })}` : '';

  return (
    <div className="px-5 py-4 space-y-4">
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <p className="font-mono text-[10px] font-medium uppercase tracking-[0.1em] text-gray-500">
            {onNextWeek ? 'Next week' : 'This week'}{range && ` · ${range}`}
          </p>
          <h1 className="font-display text-xl font-bold text-gray-900 mt-0.5">
            {greeting()}{firstName ? `, ${firstName}` : ''}. Here's your week.
          </h1>
        </div>
        <div className="inline-flex rounded-lg border border-gray-200 bg-white p-0.5 text-sm">
          <button onClick={() => scrollToWeek(false)} className={`px-3 py-1 rounded-md ${!onNextWeek ? 'bg-brand-100 text-brand-800 font-semibold' : 'text-gray-600'}`}>← This week</button>
          <button onClick={() => scrollToWeek(true)} className={`px-3 py-1 rounded-md ${onNextWeek ? 'bg-brand-100 text-brand-800 font-semibold' : 'text-gray-600'}`}>Next week →</button>
        </div>
      </div>

      {error && <p className="text-sm text-red-600">Couldn't load your week: {error}</p>}

      {/* Mon–Fri of this week, then next week: scroll right (or use the toggle). */}
      <div ref={stripRef} className="overflow-x-auto snap-x snap-mandatory pb-2 -mx-1 px-1">
        <div className="grid grid-flow-col gap-3" style={{ gridAutoColumns: 'calc((100% - 4 * 0.75rem) / 5)', minWidth: '56rem' }}>
          {loading && !days.length
            ? Array.from({ length: 5 }).map((_, i) => <div key={i} className="h-80 rounded-xl bg-gray-100 animate-pulse" />)
            : days.map((d, i) => (
                <div key={d.date} className={i === 5 ? 'h-full pl-3 border-l-2 border-dashed border-gray-200' : 'h-full'}>
                  <DayColumn day={d} today={data.today} openKey={openKey} maxCases={maxCases} onAdded={reload}
                    canGenerate={currentUser?.role === 'rep'} onOpen={onOpen} />
                </div>
              ))}
        </div>
      </div>

      <TodayPanel data={data} loading={loading} error={null} showCalendar={false} />

      {open?.kind === 'call' && <CallBubble key={openKey} call={open.item} anchor={open.anchor} onClose={close} onChanged={reload} />}
      {open?.kind === 'lead' && <LeadBubble key={openKey} lead={open.item} anchor={open.anchor} onClose={close} onRemoved={reload} />}
      {open?.kind === 'options' && (
        <LeadOptionsBubble key={openKey} date={open.item.date} anchor={open.anchor} userId={currentUser.id} onClose={close} onAdded={reload} />
      )}
    </div>
  );
}
