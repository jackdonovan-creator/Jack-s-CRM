import { useState, useRef, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useUser } from '../context/UserContext';
import TodayPanel, { useToday } from '../components/TodayPanel';

const CALL_LABEL = { operator_call: 'Operator call', distributor_call: 'Distributor call', trade_show: 'Trade show' };

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

function toLocal(iso) { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); }
const fmt = (iso, opts) => toLocal(iso).toLocaleDateString('en-US', opts);

/** One weekday: its booked calls, the leads generated for it, and a button to add more. */
function DayColumn({ day, today, busy, onGenerate, canGenerate }) {
  const isToday = day.date === today;
  const past = day.date < today;
  const empty = day.calls.length === 0 && day.leads.length === 0;
  return (
    <section
      data-date={day.date}
      className={`snap-start h-full flex flex-col bg-white rounded-xl border shadow-sm min-h-[22rem] ${isToday ? 'border-brand-300 ring-1 ring-brand-200' : 'border-gray-200'} ${past ? 'opacity-70' : ''}`}
    >
      <header className="px-3 pt-3 pb-2 border-b border-gray-100">
        <p className={`font-mono text-[10px] uppercase tracking-[0.1em] ${isToday ? 'text-brand-700' : 'text-gray-400'}`}>
          {isToday ? 'Today' : fmt(day.date, { weekday: 'long' })}
        </p>
        <p className="font-display text-lg font-bold text-gray-900 leading-tight">{fmt(day.date, { month: 'short', day: 'numeric' })}</p>
      </header>

      <div className="flex-1 divide-y divide-gray-50">
        {day.calls.map(c => (
          <Link key={`c${c.id}`} to={c.account_id ? `/accounts/${c.account_id}` : '/calendar'} className="block px-3 py-2 hover:bg-gray-50">
            <div className="flex items-start justify-between gap-1">
              <p className="text-sm font-semibold text-gray-900 leading-snug">{c.name || 'Scheduled call'}</p>
              {c.stage === 'complete' && <span className="flex-shrink-0 text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-green-50 text-green-700 ring-1 ring-green-200">Logged</span>}
            </div>
            <p className="text-xs text-gray-500">{[CALL_LABEL[c.type] || 'Call', c.manufacturer_name].filter(Boolean).join(' · ')}</p>
          </Link>
        ))}
        {day.leads.map(l => (
          <Link key={`l${l.id}`} to={l.status === 'accepted' && l.opportunity_id ? `/opportunities/${l.opportunity_id}` : '/leads'}
            className="block px-3 py-2 bg-brand-50/50 hover:bg-brand-50">
            <div className="flex items-start justify-between gap-1">
              <p className="text-sm font-semibold text-gray-900 leading-snug">{l.account_name}</p>
              <span className="flex-shrink-0 text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-white text-brand-700 ring-1 ring-brand-200">
                {l.status === 'accepted' ? 'In pipeline' : 'Lead'}
              </span>
            </div>
            <p className="text-xs text-gray-500 line-clamp-2">{l.title.replace(`${l.account_name}: `, 'Pitch ')}</p>
          </Link>
        ))}
        {empty && <p className="px-3 py-3 text-xs text-gray-400">{past ? 'Nothing logged.' : 'Nothing booked yet.'}</p>}
      </div>

      {canGenerate && !past && (
        <div className="p-2 border-t border-gray-100">
          <button onClick={() => onGenerate(day.date)} disabled={busy}
            className="w-full text-xs font-semibold rounded-lg px-2 py-1.5 border border-brand-200 text-brand-700 hover:bg-brand-50 disabled:opacity-60">
            {busy ? 'Finding leads…' : day.leads.length ? '✦ New leads for this day' : '✦ Generate leads'}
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
  const [busyDay, setBusyDay] = useState(null);
  const [message, setMessage] = useState('');
  const [onNextWeek, setOnNextWeek] = useState(false);
  const stripRef = useRef(null);
  const days = data?.days ?? [];
  const thisWeek = days.slice(0, 5);
  const nextWeek = days.slice(5, 10);
  const shown = onNextWeek ? nextWeek : thisWeek;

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

  async function generate(date) {
    setBusyDay(date); setMessage('');
    try {
      const r = await api.planLeadsDay({ user_id: currentUser.id, date });
      if (r.warning) setMessage(r.warning);
      else if (!r.count) setMessage(`No new leads for ${fmt(date, { weekday: 'long' })}. Your best prospects are already planned or reviewed.`);
      reload();
    } catch (e) {
      setMessage(e.message || 'Could not generate leads.');
    } finally { setBusyDay(null); }
  }

  const range = shown.length ? `${fmt(shown[0].date, { month: 'short', day: 'numeric' })} – ${fmt(shown[shown.length - 1].date, { month: 'short', day: 'numeric' })}` : '';

  return (
    <div className="p-6 space-y-5 max-w-7xl">
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <p className="font-mono text-[10px] font-medium uppercase tracking-[0.1em] text-gray-500">
            {onNextWeek ? 'Next week' : 'This week'}{range && ` · ${range}`}
          </p>
          <h1 className="font-display text-2xl font-bold text-gray-900 mt-0.5">
            {greeting()}{firstName ? `, ${firstName}` : ''}. Here's your week.
          </h1>
        </div>
        <div className="inline-flex rounded-lg border border-gray-200 bg-white p-0.5 text-sm">
          <button onClick={() => scrollToWeek(false)} className={`px-3 py-1 rounded-md ${!onNextWeek ? 'bg-brand-100 text-brand-800 font-semibold' : 'text-gray-600'}`}>← This week</button>
          <button onClick={() => scrollToWeek(true)} className={`px-3 py-1 rounded-md ${onNextWeek ? 'bg-brand-100 text-brand-800 font-semibold' : 'text-gray-600'}`}>Next week →</button>
        </div>
      </div>

      {message && <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">{message}</p>}
      {error && <p className="text-sm text-red-600">Couldn't load your week: {error}</p>}

      {/* Mon–Fri of this week, then next week: scroll right (or use the toggle). */}
      <div ref={stripRef} className="overflow-x-auto snap-x snap-mandatory pb-2 -mx-1 px-1">
        <div className="grid grid-flow-col gap-3" style={{ gridAutoColumns: 'calc((100% - 4 * 0.75rem) / 5)', minWidth: '56rem' }}>
          {loading && !days.length
            ? Array.from({ length: 5 }).map((_, i) => <div key={i} className="h-80 rounded-xl bg-gray-100 animate-pulse" />)
            : days.map((d, i) => (
                <div key={d.date} className={i === 5 ? 'h-full pl-3 border-l-2 border-dashed border-gray-200' : 'h-full'}>
                  <DayColumn day={d} today={data.today} busy={busyDay === d.date}
                    canGenerate={currentUser?.role === 'rep'} onGenerate={generate} />
                </div>
              ))}
        </div>
      </div>

      <TodayPanel data={data} loading={loading} error={null} showCalendar={false} />
    </div>
  );
}
