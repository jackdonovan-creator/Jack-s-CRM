import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { StageBadge, ActivityTypeBadge } from '../components/StatusBadge';

function StatCard({ label, value, sub, color = 'brand', icon }) {
  const colors = {
    brand: 'from-brand-500 to-brand-600',
    blue: 'from-blue-500 to-blue-600',
    green: 'from-green-500 to-green-600',
    purple: 'from-purple-500 to-purple-600',
  };
  return (
    <div className={`card p-5 bg-gradient-to-br ${colors[color]} text-white`}>
      <div className="flex items-start justify-between">
        <div>
          <div className="text-3xl font-bold">{value}</div>
          <div className="text-sm font-medium mt-1 opacity-90">{label}</div>
          {sub && <div className="text-xs opacity-75 mt-0.5">{sub}</div>}
        </div>
        <div className="text-3xl opacity-80">{icon}</div>
      </div>
    </div>
  );
}

const STAGE_ORDER = ['prospecting', 'discovery', 'proposal', 'negotiation'];
const STAGE_LABELS = {
  prospecting: 'Prospecting', discovery: 'Discovery',
  proposal: 'Proposal', negotiation: 'Negotiation',
};

export default function Dashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.getDashboard().then(setData).finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="p-8 text-gray-500">Loading dashboard...</div>;
  if (!data) return <div className="p-8 text-red-500">Failed to load dashboard.</div>;

  const fmt = (n) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(n || 0);

  const pipelineByStage = {};
  (data.pipeline || []).forEach(s => { pipelineByStage[s.stage] = s; });
  const maxPipelineVal = Math.max(...(data.pipeline || []).map(s => s.total_value), 1);

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
        <p className="text-gray-500 text-sm">Foodservice Sales Overview</p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Total Accounts" value={data.totals?.total_accounts ?? 0} icon="🏢" color="blue" />
        <StatCard label="Contacts" value={data.totals?.total_contacts ?? 0} icon="👤" color="purple" />
        <StatCard label="Open Opportunities" value={data.totals?.open_opportunities ?? 0} icon="📈" color="brand" />
        <StatCard label="Weighted Pipeline" value={fmt(data.totals?.weighted_pipeline)} icon="💰" color="green" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Pipeline by Stage */}
        <div className="card p-5">
          <h2 className="font-semibold text-gray-900 mb-4">Pipeline by Stage</h2>
          <div className="space-y-3">
            {STAGE_ORDER.map(stage => {
              const s = pipelineByStage[stage] || { count: 0, total_value: 0 };
              const pct = Math.round((s.total_value / maxPipelineVal) * 100);
              return (
                <div key={stage}>
                  <div className="flex justify-between text-sm mb-1">
                    <span className="text-gray-700 font-medium">{STAGE_LABELS[stage]}</span>
                    <span className="text-gray-500">{s.count} deals · {fmt(s.total_value)}</span>
                  </div>
                  <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                    <div className="h-full bg-brand-500 rounded-full transition-all" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mt-4 pt-4 border-t border-gray-100 flex justify-between text-sm">
            <span className="text-gray-500">Closed Won</span>
            <span className="font-semibold text-green-600">{data.closedWon?.count ?? 0} deals · {fmt(data.closedWon?.total_value)}</span>
          </div>
          <Link to="/opportunities" className="mt-3 block text-center text-sm text-brand-600 hover:text-brand-700 font-medium">
            View full pipeline →
          </Link>
        </div>

        {/* Account breakdown */}
        <div className="card p-5">
          <h2 className="font-semibold text-gray-900 mb-4">Accounts by Type</h2>
          <div className="space-y-2">
            {(data.accountsByType || []).map(({ type, count }) => (
              <div key={type} className="flex items-center justify-between py-1.5">
                <span className="text-gray-700 capitalize">{type}</span>
                <div className="flex items-center gap-3">
                  <div className="w-24 h-1.5 bg-gray-100 rounded-full overflow-hidden">
                    <div className="h-full bg-brand-400 rounded-full" style={{ width: `${(count / data.totals.total_accounts) * 100}%` }} />
                  </div>
                  <span className="text-sm font-medium text-gray-900 w-4 text-right">{count}</span>
                </div>
              </div>
            ))}
          </div>
          <div className="mt-4 pt-4 border-t border-gray-100 space-y-1.5">
            {(data.accountsByStatus || []).map(({ status, count }) => (
              <div key={status} className="flex justify-between text-sm">
                <span className="text-gray-500 capitalize">{status}</span>
                <span className="font-medium text-gray-900">{count}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Activities */}
        <div className="card p-5">
          <h2 className="font-semibold text-gray-900 mb-4">Recent Activities</h2>
          {(data.recentActivities || []).length === 0 ? (
            <p className="text-gray-500 text-sm">No activities yet.</p>
          ) : (
            <div className="space-y-3">
              {data.recentActivities.map(a => (
                <div key={a.id} className="flex gap-3">
                  <div className="flex-shrink-0 w-8 h-8 bg-gray-100 rounded-full flex items-center justify-center text-sm">
                    {{'call':'📞','visit':'🚗','email':'✉️','demo':'🎯'}[a.type] || '📌'}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium text-gray-900 truncate">{a.subject}</div>
                    <div className="text-xs text-gray-500">{a.account_name} · {a.activity_date}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
          <Link to="/activities" className="mt-4 block text-center text-sm text-brand-600 hover:text-brand-700 font-medium">
            View all activities →
          </Link>
        </div>

        {/* Upcoming Close Dates */}
        <div className="card p-5">
          <h2 className="font-semibold text-gray-900 mb-4">Closing Soon</h2>
          {(data.upcomingCloseDates || []).length === 0 ? (
            <p className="text-gray-500 text-sm">No upcoming close dates.</p>
          ) : (
            <div className="space-y-3">
              {data.upcomingCloseDates.map(o => (
                <div key={o.id} className="flex items-start justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <Link to={`/opportunities/${o.id}`} className="text-sm font-medium text-brand-600 hover:underline truncate block">{o.title}</Link>
                    <div className="text-xs text-gray-500">{o.account_name}</div>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <div className="text-sm font-semibold text-gray-900">{new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(o.value||0)}</div>
                    <div className="text-xs text-gray-500">{o.expected_close_date}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
