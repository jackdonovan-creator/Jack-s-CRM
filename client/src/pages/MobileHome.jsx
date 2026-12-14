import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useUser } from '../context/UserContext';
import DayRecapModal from '../components/DayRecapModal';
import RecapInbox, { useRecapInbox } from '../components/RecapInbox';

const LOG_ACTIONS = [
  {
    to: '/sales-logs/new?type=operator_call',
    icon: '🍽️',
    label: 'Operator Call',
    desc: 'Restaurant, hotel, school, or food service operator',
    color: '#0176D3',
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
  const d = new Date(dateStr);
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
    <div className="flex flex-col min-h-full bg-[#F3F2F2]">
      {recapModal && (
        <DayRecapModal
          initialItem={recapModal.item}
          autoVoice={recapModal.autoVoice}
          onClose={() => { setRecapModal(null); setInboxKey(k => k + 1); }}
          onSaved={() => { refreshActivities(); setInboxKey(k => k + 1); }}
        />
      )}

      {/* Greeting */}
      <div className="px-4 pt-5 pb-3">
        <p className="text-xs text-gray-500 uppercase tracking-wider font-semibold">Hey, {firstName}</p>
        <h1 className="text-xl font-bold text-[#032D60] mt-0.5">How did today go?</h1>
      </div>

      {/* Recap My Day: the main way to log */}
      <div className="px-4 mb-4">
        <div className="bg-[#032D60] text-white rounded-2xl px-4 py-5 flex flex-col items-center text-center">
          <button
            onClick={() => setRecapModal({ item: null, autoVoice: true })}
            aria-label="Recap my day by voice"
            className="w-20 h-20 rounded-full bg-[#0176D3] flex items-center justify-center shadow-lg active:scale-95 transition-transform"
          >
            <svg viewBox="0 0 20 20" fill="currentColor" className="w-9 h-9">
              <path d="M7 4a3 3 0 016 0v6a3 3 0 11-6 0V4z" />
              <path d="M5.5 9.643a.75.75 0 00-1.5 0V10c0 3.06 2.29 5.585 5.25 5.954V17.5h-1.5a.75.75 0 000 1.5h4.5a.75.75 0 000-1.5H10.5v-1.546A6.001 6.001 0 0016 10v-.357a.75.75 0 00-1.5 0V10a4.5 4.5 0 01-9 0v-.357z" />
            </svg>
          </button>
          <p className="text-base font-bold mt-3">Recap My Day</p>
          <p className="text-xs text-blue-200 mt-0.5">Tap and talk through every stop. AI logs each call for you to check.</p>
          <div className="flex gap-4 mt-3 text-xs">
            <button onClick={() => setRecapModal({ item: null, autoVoice: false })} className="text-blue-100 underline underline-offset-2">Type instead</button>
            <Link to="/recaps" className="text-blue-100 underline underline-offset-2">Email or text a recap</Link>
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

      {/* Generate Leads: multi-manufacturer opportunities aimed at this quarter's gaps */}
      {currentUser?.role === 'rep' && <div className="px-4 mb-4">
        <Link
          to="/leads?generate=1"
          className="flex items-center gap-3 bg-white rounded-xl px-4 py-3 shadow-sm active:opacity-80"
          style={{ borderLeft: '4px solid #7C3AED' }}
        >
          <span className="text-xl">✦</span>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-bold text-[#032D60]">Generate Leads</p>
            <p className="text-xs text-gray-500 truncate">Fill your quarterly gaps with multi-client pitches</p>
          </div>
        </Link>
      </div>}

      {/* Single-call forms: the fallback */}
      <div className="px-4 mb-6">
        <button
          onClick={() => setShowSingle(x => !x)}
          className="text-xs font-semibold text-gray-500 uppercase tracking-wider flex items-center gap-1"
        >
          Log one call with a form {showSingle ? '▲' : '▼'}
        </button>
        {showSingle && (
          <div className="flex flex-col gap-2 mt-2">
            {LOG_ACTIONS.map(({ to, icon, label, desc, color }) => (
              <Link
                key={to}
                to={to}
                className="flex items-center gap-3 bg-white rounded-xl px-4 py-3 shadow-sm active:opacity-80 transition-opacity"
                style={{ borderLeft: `4px solid ${color}` }}
              >
                <span className="text-xl">{icon}</span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-[#032D60]">{label}</p>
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
          <h2 className="text-sm font-bold text-[#032D60] uppercase tracking-wider">Recent Activity</h2>
          <Link to="/activities" className="text-xs font-semibold" style={{ color: '#0176D3' }}>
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
                className="bg-white rounded-xl px-4 py-3 shadow-sm flex items-start gap-3"
              >
                <span className="text-xl mt-0.5 flex-shrink-0">
                  {TYPE_ICON[act.activity_type] ?? TYPE_ICON[act.type] ?? '📌'}
                </span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-[#032D60] truncate">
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
