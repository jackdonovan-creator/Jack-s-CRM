import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useUser } from '../context/UserContext';
import DayRecapModal from '../components/DayRecapModal';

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
  const [showRecap, setShowRecap] = useState(false);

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
      {showRecap && (
        <DayRecapModal
          onClose={() => setShowRecap(false)}
          onSaved={refreshActivities}
        />
      )}

      {/* Greeting */}
      <div className="px-4 pt-5 pb-3">
        <p className="text-xs text-gray-500 uppercase tracking-wider font-semibold">Hey, {firstName}</p>
        <h1 className="text-xl font-bold text-[#032D60] mt-0.5">What did you log today?</h1>
      </div>

      {/* Recap My Day — prominent shortcut */}
      <div className="px-4 mb-3">
        <button
          onClick={() => setShowRecap(true)}
          className="w-full flex items-center gap-3 bg-[#032D60] text-white rounded-xl px-4 py-3.5 active:opacity-80 transition-opacity"
        >
          <span className="text-xl">🎙️</span>
          <div className="flex-1 text-left">
            <p className="text-sm font-bold">Recap My Day</p>
            <p className="text-xs text-blue-200">Describe all your calls at once — AI logs them</p>
          </div>
          <svg className="w-4 h-4 text-blue-300 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
          </svg>
        </button>
      </div>

      <div className="px-4 mb-2">
        <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Or log a single call</p>
      </div>

      {/* Log Activity cards */}
      <div className="px-4 flex flex-col gap-3 mb-6">
        {LOG_ACTIONS.map(({ to, icon, label, desc, color }) => (
          <Link
            key={to}
            to={to}
            className="flex items-center gap-4 bg-white rounded-xl px-4 py-4 shadow-sm active:opacity-80 transition-opacity"
            style={{ borderLeft: `4px solid ${color}` }}
          >
            <span className="text-2xl">{icon}</span>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-bold text-[#032D60]">{label}</p>
              <p className="text-xs text-gray-500 truncate">{desc}</p>
            </div>
            <svg className="w-4 h-4 text-gray-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
            </svg>
          </Link>
        ))}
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
