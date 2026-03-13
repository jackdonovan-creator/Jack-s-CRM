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
    orange: 'from-orange-500 to-orange-600',
    teal: 'from-teal-500 to-teal-600',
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

function GoalBar({ label, actual, target, type, icon }) {
  const pct = target ? Math.min(100, Math.round((actual / target) * 100)) : 0;
  const color = pct >= 100 ? 'bg-green-500' : pct >= 75 ? 'bg-brand-500' : pct >= 40 ? 'bg-yellow-400' : 'bg-red-400';
  const fmt = (v) => type === 'revenue'
    ? new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(v || 0)
    : Math.round(v || 0);
  return (
    <div>
      <div className="flex justify-between text-sm mb-1">
        <span className="text-gray-700 font-medium">{icon} {label}</span>
        <span className="text-gray-500">{fmt(actual)} <span className="text-gray-400">/ {fmt(target)}</span> <span className={`font-semibold ml-1 ${pct >= 100 ? 'text-green-600' : pct >= 60 ? 'text-yellow-600' : 'text-red-500'}`}>{pct}%</span></span>
      </div>
      <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
        <div className={`h-full rounded-full transition-all ${color}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

const STAGE_ORDER = ['prospecting', 'discovery', 'proposal', 'negotiation'];
const STAGE_LABELS = {
  prospecting: 'Prospecting', discovery: 'Discovery',
  proposal: 'Proposal', negotiation: 'Negotiation',
};

const ACTIVITY_ICONS = { call: '📞', visit: '🤝', email: '✉️', demo: '🎯' };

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

  const goalMap = {};
  (data.goalsWithActuals || []).forEach(g => { goalMap[g.goal_type] = g; });

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
        <p className="text-gray-500 text-sm">Foodservice Sales Agency — {data.currentYear} Overview</p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Operators" value={data.totals?.total_accounts ?? 0} icon="🏢" color="blue" />
        <StatCard label="Open Opportunities" value={data.totals?.open_opportunities ?? 0} icon="📈" color="brand" />
        <StatCard label="Weighted Pipeline" value={fmt(data.totals?.weighted_pipeline)} icon="💰" color="green" />
        <StatCard label="Closed Won" value={fmt(data.closedWon?.total_value)} sub={`${data.closedWon?.count ?? 0} deals`} icon="🏆" color="orange" />
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Manufacturers" value={data.totals?.total_manufacturers ?? 0} icon="🏭" color="purple" />
        <StatCard label="Distributors" value={data.totals?.total_distributors ?? 0} icon="🚚" color="teal" />
        <StatCard label="Campaigns" value={data.totals?.total_campaigns ?? 0} icon="📧" color="brand" />
        <StatCard label="Trade Shows" value={data.totals?.total_trade_shows ?? 0} icon="🎪" color="orange" />
      </div>

      {/* Goals vs Actuals */}
      {data.goalsWithActuals?.length > 0 && (
        <div className="card p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-gray-900">Goals vs. Actuals — {data.currentYear}</h2>
            <Link to="/goals" className="text-sm text-brand-600 hover:text-brand-700 font-medium">Manage goals →</Link>
          </div>
          <div className="space-y-3">
            {data.goalsWithActuals.map(g => (
              <GoalBar
                key={g.id}
                label={g.goal_type.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}
                actual={g.actual_value}
                target={g.target_value}
                type={g.goal_type}
                icon={{ sales_calls: '🤝', emails_sent: '📧', trade_shows: '🎪', new_accounts: '🏢', revenue: '💰' }[g.goal_type] || '🎯'}
              />
            ))}
          </div>
        </div>
      )}

      {/* Manufacturer Activity Summary */}
      {data.manufacturerActivity?.length > 0 && (
        <div className="card p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-gray-900">Manufacturer Activity</h2>
            <Link to="/reports" className="text-sm text-brand-600 hover:text-brand-700 font-medium">Full reports →</Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-gray-400 uppercase tracking-wider border-b border-gray-100">
                  <th className="pb-2 font-medium">Manufacturer</th>
                  <th className="pb-2 font-medium text-center">Sales Calls</th>
                  <th className="pb-2 font-medium text-center">Campaigns</th>
                  <th className="pb-2 font-medium text-center">Trade Shows</th>
                  <th className="pb-2 font-medium text-right">Report</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {data.manufacturerActivity.map(m => (
                  <tr key={m.id}>
                    <td className="py-2.5 font-medium text-gray-800">🏭 {m.name}</td>
                    <td className="py-2.5 text-center text-gray-600">{m.sales_call_count}</td>
                    <td className="py-2.5 text-center text-gray-600">{m.campaign_count}</td>
                    <td className="py-2.5 text-center text-gray-600">{m.trade_show_count}</td>
                    <td className="py-2.5 text-right">
                      <Link to="/reports" className="text-xs text-brand-600 hover:underline">View →</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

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

        {/* Top Operators */}
        <div className="card p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-gray-900">Top Operators</h2>
            <Link to="/accounts" className="text-sm text-brand-600 hover:text-brand-700 font-medium">View all →</Link>
          </div>
          <div className="space-y-2">
            {(data.topOperators || []).slice(0, 6).map(op => (
              <div key={op.id} className="flex items-center justify-between py-1.5">
                <div className="flex-1 min-w-0">
                  <Link to={`/accounts/${op.id}`} className="text-sm font-medium text-gray-800 hover:text-brand-600 truncate block">{op.name}</Link>
                  <div className="text-xs text-gray-400 capitalize">{op.type} · {op.city} · {op.activity_count} activities</div>
                </div>
                <div className="text-right flex-shrink-0 ml-3">
                  <div className="text-sm font-semibold text-gray-900">{fmt(op.total_pipeline)}</div>
                  <div className="text-xs text-gray-400">{op.opportunity_count} open opps</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Activities */}
        <div className="card p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-gray-900">Recent Activities</h2>
            <Link to="/activities" className="text-sm text-brand-600 hover:text-brand-700 font-medium">View all →</Link>
          </div>
          {(data.recentActivities || []).length === 0 ? (
            <p className="text-gray-500 text-sm">No activities yet.</p>
          ) : (
            <div className="space-y-3">
              {data.recentActivities.map(a => (
                <div key={a.id} className="flex gap-3">
                  <div className="flex-shrink-0 w-8 h-8 bg-gray-100 rounded-full flex items-center justify-center text-sm">
                    {ACTIVITY_ICONS[a.type] || '📌'}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium text-gray-900 truncate">{a.subject}</div>
                    <div className="text-xs text-gray-500">{a.account_name} · {a.activity_date}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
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
                    <div className="text-sm font-semibold text-gray-900">{fmt(o.value)}</div>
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
