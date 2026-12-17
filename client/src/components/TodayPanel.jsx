import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useUser } from '../context/UserContext';

// The rep's local date, so an evening check-in doesn't roll over to tomorrow on a UTC server.
export function localToday() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function useToday() {
  const { currentUser } = useUser();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(() => {
    if (!currentUser) return;
    setLoading(true);
    setError(null);
    api.getToday({ user_id: currentUser.id, date: localToday() })
      .then(setData)
      .catch(e => setError(e.message || 'Could not load today'))
      .finally(() => setLoading(false));
  }, [currentUser]);

  useEffect(() => { load(); }, [load]);
  return { data, loading, error, reload: load };
}

// "Mon 14"-style label for a YYYY-MM-DD date, and whether it's today.
function dayLabel(iso, today) {
  if (iso === today) return 'Today';
  const [y, m, d] = iso.split('-').map(Number);
  return `${new Date(y, m - 1, d).toLocaleDateString('en-US', { weekday: 'short' })} ${d}`;
}

const CALL_LABEL = { operator_call: 'Operator call', distributor_call: 'Distributor call', trade_show: 'Trade show' };

function Section({ title, hint, total, shown, moreLink, children, compact, tall = true }) {
  return (
    <section className={`bg-white rounded-xl border border-gray-200 shadow-sm flex flex-col ${compact || !tall ? '' : 'min-h-[12rem]'}`}>
      <header className="px-4 pt-3.5 pb-2 flex items-baseline justify-between gap-2">
        <h2 className="text-sm font-bold text-gray-900">
          {title}
          {total > 0 && <span className="ml-1.5 text-xs font-semibold text-gray-400">{total}</span>}
        </h2>
        {!compact && hint && <span className="text-xs text-gray-400">{hint}</span>}
      </header>
      <div className="flex-1">{children}</div>
      {total > shown && moreLink && (
        <Link to={moreLink} className="px-4 py-2.5 border-t border-gray-100 text-xs font-semibold text-brand-600 hover:text-brand-700">
          {total - shown} more →
        </Link>
      )}
    </section>
  );
}

function Row({ to, title, detail, badge, children }) {
  const body = (
    <>
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm font-semibold text-gray-900 leading-snug">{title}</p>
        {badge}
      </div>
      {detail && <p className="text-xs text-gray-500 mt-0.5">{detail}</p>}
      {children}
    </>
  );
  return to
    ? <Link to={to} className="block px-4 py-2.5 border-t border-gray-50 hover:bg-blue-50/40 transition-colors">{body}</Link>
    : <div className="px-4 py-2.5 border-t border-gray-50">{body}</div>;
}

function Empty({ children }) {
  return <p className="px-4 py-4 text-xs text-gray-400">{children}</p>;
}

function Skeleton({ rows = 3 }) {
  return (
    <div className="px-4 pb-3 space-y-2" aria-label="Loading">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-10 rounded-lg bg-gray-100 animate-pulse" />
      ))}
    </div>
  );
}

/**
 * "My week": this week's calendar plus the follow-ups due.
 * `compact` trims each list to 3 rows for the phone home screen.
 */
export default function TodayPanel({ data, loading, error, compact = false, showCalendar = true }) {
  const limit = compact ? 3 : 6;

  if (error) {
    return <div className="bg-white rounded-xl border border-red-200 p-4 text-sm text-red-600">Couldn't load your week: {error}</div>;
  }

  const scheduled = data?.scheduled ?? [];
  const follow = data?.follow_ups ?? { total: 0, items: [] };

  return (
    <div className="space-y-4">
      {/* This week's calendar (My Week on desktop draws its own day columns) */}
      {showCalendar && <Section title="On your calendar this week" total={scheduled.length} shown={scheduled.length} compact={compact} tall={false}>
        {loading ? <Skeleton rows={2} /> : scheduled.length === 0 ? (
          <Empty>Nothing booked this week. Generate leads to fill it.</Empty>
        ) : scheduled.map(s => (
          <Row key={s.id}
            to={s.account_id ? `/accounts/${s.account_id}` : '/calendar'}
            title={<><span className={`inline-block w-16 font-mono text-[11px] uppercase tracking-[0.06em] ${s.activity_date === data?.today ? 'text-brand-700' : 'text-gray-400'}`}>{dayLabel(s.activity_date, data?.today)}</span>{s.name || 'Scheduled call'}</>}
            detail={[CALL_LABEL[s.type] || 'Call', s.manufacturer_name, s.account_city].filter(Boolean).join(' · ')}
            badge={s.stage === 'complete' && (
              <span className="flex-shrink-0 text-[11px] font-semibold px-1.5 py-0.5 rounded-full ring-1 bg-green-50 text-green-700 ring-green-200">Logged</span>
            )} />
        ))}
      </Section>}

      <Section title="Follow-ups due" hint="Deals near close, calls to log"
          total={follow.total} shown={Math.min(limit, follow.items.length)} moreLink="/opportunities" compact={compact}>
          {loading ? <Skeleton /> : follow.items.length === 0 ? (
            <Empty>You're caught up on follow-ups.</Empty>
          ) : follow.items.slice(0, limit).map((f, i) => (
            <Row key={`${f.kind}-${f.opportunity_id ?? i}`} to={f.link} title={f.title} detail={f.detail}
              badge={f.days_overdue > 0 && (
                <span className="flex-shrink-0 text-[11px] font-semibold px-1.5 py-0.5 rounded-full ring-1 bg-red-50 text-red-700 ring-red-200">
                  {f.days_overdue}d late
                </span>
              )} />
          ))}
      </Section>
    </div>
  );
}
