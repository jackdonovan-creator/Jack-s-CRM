import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useUser } from '../context/UserContext';
import DayRecapModal from '../components/DayRecapModal';
import RecapInbox, { useRecapInbox } from '../components/RecapInbox';
import TodayPanel, { useToday } from '../components/TodayPanel';
import { parseLocalDate } from '../lib/dates';

const LOG_ACTIONS = [
  {
    to: '/sales-logs/new?type=operator_call',
    icon: '🍽️',
    label: 'Operator Call',
    desc: 'Restaurant, hotel, school, or food service operator',
    color: '#3B8060',
  },
  {
    to: '/sales-logs/new?type=distributor_call',
    icon: '🚚',
    label: 'Distributor Call',
    desc: 'Distributor sales rep, buyer, or category manager',
    color: '#059669',
  },
  {
    to: '/sales-logs/new?type=trade_show',
    icon: '🎪',
    label: 'Trade Show',
    desc: 'Distributor or industry trade show event',
    color: '#7C3AED',
  },
];

const TYPE_LABEL = {
  operator_call:            'Operator Call',
  distributor_call:         'Distributor Call',
  trade_show:               'Trade Show',
  distributor_presentation: 'Distributor Presentation',
  call:  'Call',
  visit: 'Visit',
  email: 'Email',
  demo:  'Demo',
  other: 'Other',
};

const TYPE_ICON = {
  operator_call:            '🍽️',
  distributor_call:         '🚚',
  trade_show:               '🎪',
  distributor_presentation: '📊',
  call:  '📞',
  visit: '🚗',
  email: '✉️',
  demo:  '🎯',
  other: '📌',
};

function formatDate(dateStr) {
  if (!dateStr) return '';
  const d = parseLocalDate(dateStr);
  const today = new Date();
  const diff = Math.floor((today - d) / 86400000);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  if (diff < 7) return `${diff}d ago`;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export default function MobileHome() {
  const { currentUser } = useUser();
  const [activities, setActivities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [recapModal, setRecapModal] = useState(null); // { item, autoVoice }
  const [showSingle, setShowSingle] = useState(false);
  const [inboxKey, setInboxKey] = useState(0);
  const inbox = useRecapInbox(inboxKey);
  const today = useToday();

  const refreshActivities = () => {
    api.getActivities({ limit: 10, user_id: currentUser?.id })
      .then(data => setActivities(Array.isArray(data) ? data.slice(0, 10) : []))
      .catch(() => setActivities([]))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    api.getActivities({ limit: 10, user_id: currentUser?.id })
      .then(data => setActivities(Array.isArray(data) ? data.slice(0, 10) : []))
      .catch(() => setActivities([]))
      .finally(() => setLoading(false));
  }, [currentUser?.id]);

  const firstName = currentUser?.name?.split(' ')[0] ?? 'there';

  return (
    <div className="flex flex-col min-h-full bg-[#F4F5F4]">
      {recapModal && (
        <DayRecapModal
          initialItem={recapModal.item}
          autoVoice={recapModal.autoVoice}
          onClose={() => { setRecapModal(null); setInboxKey(k => k + 1); }}
          onSaved={() => { refreshActivities(); setInboxKey(k => k + 1); today.reload(); }}
        />
      )}

      {/* Greeting */}
      <div className="px-4 pt-5 pb-3">
        <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-brand-600">Hey, {firstName}</p>
        <h1 className="text-3xl font-semibold tracking-tight text-gray-900 mt-0.5">How did today go?</h1>
      </div>

      {/* Recap My Day: the main way to log */}
      <div className="px-4 mb-4">
        <div className="relative overflow-hidden bg-brand-500 text-white rounded-2xl px-4 py-6 flex flex-col items-center text-center shadow-sm">
          <button
            onClick={() => setRecapModal({ item: null, autoVoice: true })}
            aria-label="Recap my day by voice"
            className="relative w-20 h-20 rounded-full bg-white text-brand-700 flex items-center justify-center shadow-xl ring-8 ring-white/15 active:scale-95 transition-transform"
          >
            <svg viewBox="0 0 20 20" fill="currentColor" className="w-9 h-9">
              <path d="M7 4a3 3 0 016 0v6a3 3 0 11-6 0V4z" />
              <path d="M5.5 9.643a.75.75 0 00-1.5 0V10c0 3.06 2.29 5.585 5.25 5.954V17.5h-1.5a.75.75 0 000 1.5h4.5a.75.75 0 000-1.5H10.5v-1.546A6.001 6.001 0 0016 10v-.357a.75.75 0 00-1.5 0V10a4.5 4.5 0 01-9 0v-.357z" />
            </svg>
          </button>
          <p className="relative font-display text-2xl font-semibold tracking-tight mt-4">Recap My Day</p>
          <p className="relative text-[13px] text-white/85 mt-1 max-w-xs">Tap and talk through every stop. AI logs each call for you to check.</p>
          <div className="relative flex gap-2 mt-4 text-xs">
            <button onClick={() => setRecapModal({ item: null, autoVoice: false })} className="px-3 py-1.5 rounded-full bg-white/15 ring-1 ring-white/25 font-semibold text-white active:bg-white/25">Type instead</button>
            <Link to="/recaps" className="px-3 py-1.5 rounded-full bg-white/15 ring-1 ring-white/25 font-semibold text-white active:bg-white/25">Email or text a recap</Link>
          </div>
        </div>
      </div>

      {/* Recaps that came in by email/text, or were saved for later */}
      {inbox.items.length > 0 && (
        <div className="px-4 mb-4">
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">Waiting for review</p>
          <RecapInbox compact items={inbox.items} loading={false} onReview={item => setRecapModal({ item, autoVoice: false })} />
        </div>
      )}

      {/* What to do today (reps) */}
      {currentUser?.role === 'rep' && (
        <div className="px-4 mb-5">
          <TodayPanel {...today} compact />
        </div>
      )}

      {/* Generate Leads: multi-manufacturer opportunities aimed at this quarter's gaps */}
      {currentUser?.role === 'rep' && <div className="px-4 mb-4">
        <Link
          to="/leads?generate=1"
          className="flex items-center gap-3 bg-white rounded-xl px-4 py-3 border border-gray-200 active:bg-gray-50"
        >
          <span className="w-10 h-10 rounded-lg bg-violet-50 ring-1 ring-violet-200/70 text-violet-600 flex items-center justify-center text-lg">✦</span>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-bold text-gray-900">Generate Leads</p>
            <p className="text-xs text-gray-500 truncate">Fill your quarterly gaps with multi-client pitches</p>
          </div>
        </Link>
      </div>}

      {/* Single-call forms: the fallback */}
      <div className="px-4 mb-6">
        <button
          onClick={() => setShowSingle(x => !x)}
          className="text-sm font-medium text-gray-600 flex items-center gap-1.5 py-1"
        >
          Log one call with a form <span className="text-[10px] text-gray-400">{showSingle ? '▲' : '▼'}</span>
        </button>
        {showSingle && (
          <div className="flex flex-col gap-2 mt-2">
            {LOG_ACTIONS.map(({ to, icon, label, desc, color }) => (
              <Link
                key={to}
                to={to}
                className="flex items-center gap-3 bg-white rounded-xl px-4 py-3 border border-gray-200 active:bg-gray-50 transition-colors"
              >
                <span className="w-10 h-10 rounded-lg flex items-center justify-center text-lg" style={{ background: `${color}14` }}>{icon}</span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-gray-900">{label}</p>
                  <p className="text-xs text-gray-500 truncate">{desc}</p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>

      {/* Recent activity feed */}
      <div className="px-4 flex-1">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-mono text-[11px] font-medium uppercase tracking-[0.1em] text-gray-500">Recent activity</h2>
          <Link to="/activities" className="text-sm font-semibold text-brand-600">
            See all
          </Link>
        </div>

        {loading ? (
          <div className="flex flex-col gap-2">
            {[1, 2, 3].map(i => (
              <div key={i} className="bg-white rounded-xl h-16 animate-pulse" />
            ))}
          </div>
        ) : activities.length === 0 ? (
          <div className="bg-white rounded-xl p-6 text-center text-sm text-gray-400">
            No recent activities yet.
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {activities.map(act => (
              <div
                key={act.id}
                className="bg-white rounded-xl px-4 py-3 border border-gray-200 flex items-center gap-3"
              >
                <span className="w-10 h-10 rounded-full bg-gray-100 flex items-center justify-center text-lg flex-shrink-0">
                  {TYPE_ICON[act.activity_type] ?? TYPE_ICON[act.type] ?? '📌'}
                </span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-gray-900 truncate">
                      {act.account_name ?? act.contact_name ?? 'Activity'}
                    </p>
                    <span className="text-xs text-gray-400 flex-shrink-0">
                      {formatDate(act.date ?? act.activity_date ?? act.created_at)}
                    </span>
                  </div>
                  <p className="text-xs text-gray-500 truncate">
                    {TYPE_LABEL[act.activity_type] ?? TYPE_LABEL[act.type] ?? 'Activity'}
                    {act.notes ? ` · ${act.notes}` : ''}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Bottom padding for tab bar */}
      <div className="h-6" />
    </div>
  );
}
