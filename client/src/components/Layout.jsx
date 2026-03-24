import { useState, useRef, useEffect } from 'react';
import { NavLink, Outlet, Link } from 'react-router-dom';
import { useUser } from '../context/UserContext';

const ACTIVITY_TYPES = [
  { to: '/sales-logs/new?type=operator_call',            icon: '🍽️', label: 'Sales Call – Operator' },
  { to: '/sales-logs/new?type=distributor_call',         icon: '🚚', label: 'Sales Call – Distributor' },
  { to: '/sales-logs/new?type=trade_show',               icon: '🎪', label: 'Trade Show' },
  { to: '/sales-logs/new?type=distributor_presentation', icon: '📊', label: 'Distributor Presentation' },
];

const baseNavGroups = [
  {
    label: 'Overview',
    items: [
      { to: '/', label: 'Dashboard', icon: '📊', end: true },
      { to: '/initiatives', label: 'Initiatives', icon: '🎯' },
      { to: '/opportunities', label: 'Pipeline', icon: '📈' },
    ],
  },
  {
    label: 'Information',
    items: [
      { to: '/accounts', label: 'Operators', icon: '🏢' },
      { to: '/contacts', label: 'Contacts', icon: '👤' },
      { to: '/manufacturers', label: 'Manufacturers', icon: '🏭' },
      { to: '/products', label: 'Products', icon: '📦' },
      { to: '/distributors', label: 'Distributors', icon: '🚚' },
    ],
  },
  {
    label: 'Marketing',
    items: [
      { to: '/campaigns', label: 'Campaigns', icon: '📧' },
      { to: '/trade-shows', label: 'Trade Shows', icon: '🎪' },
    ],
  },
  {
    label: 'Reporting',
    items: [
      { to: '/client-dashboard', label: 'Client Dashboard', icon: '📊' },
      { to: '/reports', label: 'Client Reports', icon: '📋' },
      { to: '/email-drafts', label: 'Email Drafts', icon: '✉️' },
    ],
  },
];

const managerGroup = {
  label: 'Management',
  items: [
    { to: '/manager-dashboard', label: 'Team Dashboard', icon: '📊' },
    { to: '/manager-goals', label: 'Sales Targets', icon: '📐' },
  ],
};

const ceoGroup = {
  label: 'Executive',
  items: [
    { to: '/ceo-dashboard', label: 'Executive Dashboard', icon: '🏢' },
  ],
};

const clientManagerGroup = {
  label: 'Client Management',
  items: [
    { to: '/client-manager-dashboard', label: 'KH & T1 Dashboard', icon: '⭐' },
    { to: '/client-manager-targets',   label: 'Set Targets',        icon: '📐' },
    { to: '/client-manager-reports',   label: 'Revenue Reports',    icon: '📊' },
  ],
};

const roleIcon = (role) => {
  if (role === 'ceo')            return '🏢';
  if (role === 'client_manager') return '⭐';
  if (role === 'manager')        return '👔';
  return '👤';
};

const roleLabel = (role) => {
  if (role === 'ceo')            return 'CEO';
  if (role === 'client_manager') return 'Client Manager';
  if (role === 'manager')        return 'Manager';
  if (role === 'rep')            return 'Rep';
  return role;
};

export default function Layout() {
  const { currentUser, users, switchUser } = useUser();
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [activityOpen, setActivityOpen] = useState(false);
  const activityRef = useRef(null);

  useEffect(() => {
    function close(e) {
      if (activityRef.current && !activityRef.current.contains(e.target)) setActivityOpen(false);
    }
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const isManager       = currentUser?.role === 'manager';
  const isCeo           = currentUser?.role === 'ceo';
  const isClientManager = currentUser?.role === 'client_manager';
  const navGroups = isCeo
    ? [ceoGroup, ...baseNavGroups.slice(1)]
    : isClientManager
    ? [baseNavGroups[0], clientManagerGroup, ...baseNavGroups.slice(1)]
    : isManager
    ? [baseNavGroups[0], managerGroup, ...baseNavGroups.slice(1)]
    : baseNavGroups;

  return (
    <div className="flex h-screen overflow-hidden bg-gray-50">
      {/* Sidebar */}
      <aside className="w-56 flex-shrink-0 bg-gray-900 flex flex-col overflow-y-auto">
        <div className="px-4 pt-5 pb-3 border-b border-gray-700">
          <div className="text-brand-400 text-xl font-bold">🍽️ Jack's CRM</div>
          <div className="text-gray-400 text-xs mt-0.5">Foodservice Sales Agency</div>

          {/* User switcher */}
          <div className="mt-3 relative">
            <button
              onClick={() => setSwitcherOpen(o => !o)}
              className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg bg-gray-800 hover:bg-gray-700 transition-colors text-left"
            >
              <span className="text-base">{roleIcon(currentUser?.role)}</span>
              <div className="flex-1 min-w-0">
                <div className="text-xs font-semibold text-gray-200 truncate">{currentUser?.name ?? '…'}</div>
                <div className="text-xs text-gray-500">{roleLabel(currentUser?.role)}</div>
              </div>
              <span className="text-gray-500 text-xs">{switcherOpen ? '▲' : '▼'}</span>
            </button>

            {switcherOpen && (
              <div className="absolute top-full left-0 right-0 mt-1 bg-gray-800 border border-gray-600 rounded-lg shadow-xl overflow-hidden z-50">
                <div className="px-3 py-1.5 text-xs font-semibold text-gray-500 uppercase tracking-wide border-b border-gray-700">
                  Switch User
                </div>
                <div className="max-h-64 overflow-y-auto">
                  {users.map(u => (
                    <button
                      key={u.id}
                      onClick={() => { switchUser(u); setSwitcherOpen(false); }}
                      className={`w-full flex items-center gap-2 px-3 py-2 text-left hover:bg-gray-700 transition-colors ${
                        u.id === currentUser?.id ? 'bg-gray-700' : ''
                      }`}
                    >
                      <span className="text-sm">{roleIcon(u.role)}</span>
                      <div>
                        <div className="text-xs font-medium text-gray-200">{u.name}</div>
                        <div className="text-xs text-gray-500">{roleLabel(u.role)}</div>
                      </div>
                      {u.id === currentUser?.id && <span className="ml-auto text-brand-400 text-xs">✓</span>}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
        <nav className="flex-1 px-3 py-3 space-y-4">
          {navGroups.map(({ label, items }) => (
            <div key={label}>
              <p className="px-3 text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">{label}</p>
              <div className="space-y-0.5">
                {items.map(({ to, label: itemLabel, icon, end }) => (
                  <NavLink
                    key={to}
                    to={to}
                    end={end}
                    className={({ isActive }) =>
                      `flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                        isActive
                          ? 'bg-brand-600 text-white'
                          : 'text-gray-300 hover:bg-gray-800 hover:text-white'
                      }`
                    }
                  >
                    <span>{icon}</span>
                    {itemLabel}
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
        </nav>

        <div className="px-4 py-2 text-gray-600 text-xs border-t border-gray-700">
          v2.1.0
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 overflow-auto flex flex-col">
        {/* Top bar — always visible across all pages */}
        <div className="sticky top-0 z-20 bg-white border-b border-gray-100 px-6 py-2.5 flex justify-end shadow-sm">
          <div ref={activityRef} className="relative">
            <button
              onClick={() => setActivityOpen(o => !o)}
              className="inline-flex items-center gap-2 px-4 py-1.5 rounded-lg bg-green-600 hover:bg-green-700 text-white text-sm font-semibold transition-colors shadow-sm"
            >
              <span className="text-base leading-none">+</span> Log Activity <span className="text-xs opacity-80">▾</span>
            </button>
            {activityOpen && (
              <div className="absolute right-0 top-full mt-1 w-56 bg-white border border-gray-200 rounded-xl shadow-lg overflow-hidden z-50">
                {ACTIVITY_TYPES.map(({ to, icon, label }) => (
                  <Link
                    key={to}
                    to={to}
                    onClick={() => setActivityOpen(false)}
                    className="flex items-center gap-3 px-4 py-3 text-sm text-gray-700 hover:bg-green-50 hover:text-green-800 transition-colors border-b border-gray-50 last:border-0"
                  >
                    <span className="text-base">{icon}</span>
                    {label}
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
        <div className="flex-1">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
