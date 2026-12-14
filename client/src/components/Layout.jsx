import { useState, useRef, useEffect } from 'react';
import { NavLink, Outlet, Link, useLocation } from 'react-router-dom';
import { useUser } from '../context/UserContext';
import { useIsMobile } from '../hooks/useIsMobile';
import DayRecapModal from './DayRecapModal';
import { useRecapInbox } from './RecapInbox';
import { api } from '../api';

const ACTIVITY_TYPES = [
  { to: '/sales-logs/new?type=operator_call',            icon: '🍽️', label: 'Sales Call – Operator' },
  { to: '/sales-logs/new?type=distributor_call',         icon: '🚚', label: 'Sales Call – Distributor' },
  { to: '/sales-logs/new?type=trade_show',               icon: '🎪', label: 'Trade Show' },
];

const baseNavGroups = [
  {
    label: 'Overview',
    items: [
      { to: '/', label: 'Dashboard', icon: '◈', end: true },
      { to: '/recaps', label: 'Recap My Day', icon: '◉' },
      { to: '/leads', label: 'Generate Leads', icon: '✦', repOnly: true },
      { to: '/initiatives', label: 'Initiatives', icon: '◎' },
      { to: '/opportunities', label: 'Pipeline', icon: '◆' },
      { to: '/calendar', label: 'Calendar', icon: '◻' },
    ],
  },
  {
    label: 'Information',
    collapsible: true,
    items: [
      { to: '/accounts', label: 'Operators', icon: '▦' },
      { to: '/contacts', label: 'Contacts', icon: '◉' },
      { to: '/manufacturers', label: 'Manufacturers', icon: '◧' },
      { to: '/products', label: 'Products', icon: '◫' },
      { to: '/distributors', label: 'Distributors', icon: '▣' },
      { to: '/import-accounts', label: 'Import Accounts', icon: '⇪' },
    ],
  },
  {
    label: 'Marketing',
    items: [
      { to: '/campaigns', label: 'Campaigns', icon: '◈' },
      { to: '/trade-shows', label: 'Trade Shows', icon: '◎' },
    ],
  },
  {
    label: 'Reporting',
    items: [
{ to: '/reports', label: 'Client Reports', icon: '◧' },
      { to: '/email-drafts', label: 'Email Drafts', icon: '◉' },
    ],
  },
];

const managerGroup = {
  label: 'Management',
  items: [
    { to: '/manager-dashboard', label: 'Team Dashboard', icon: '◈' },
    { to: '/manager-goals', label: 'Sales Targets', icon: '◎' },
  ],
};

const ceoGroup = {
  label: 'Executive',
  items: [
    { to: '/ceo-dashboard', label: 'Executive Dashboard', icon: '▦' },
    { to: '/business-development', label: 'New Client Pipeline', icon: '◆' },
  ],
};

// Business developer: works the pipeline of manufacturers the agency wants to sign.
const bizDevGroup = {
  label: 'Business Development',
  items: [
    { to: '/', label: 'New Client Pipeline', icon: '◆', end: true },
    { to: '/calendar', label: 'Calendar', icon: '◻' },
  ],
};

const clientManagerGroup = {
  label: 'Client Management',
  items: [
    { to: '/client-manager-dashboard', label: 'KH & T1 Dashboard', icon: '◈' },
    { to: '/client-manager-targets',   label: 'Set Targets',        icon: '◎' },
    { to: '/client-manager-reports',   label: 'Revenue Reports',    icon: '◆' },
  ],
};

// Samples: everyone can see the room and ask for samples; managers get the
// summary; the people who keep the room get the Monday walkthrough.
function samplesGroup(role) {
  const items = [
    { to: '/samples', label: 'Sample Room', icon: '❄', end: true },
    { to: '/samples/orders', label: 'Sample Orders', icon: '✉' },
  ];
  if (['manager', 'ceo', 'office_manager', 'client_manager'].includes(role)) items.push({ to: '/samples/summary', label: 'Samples Summary', icon: '▦' });
  if (['office_manager', 'warehouse_manager', 'manager', 'ceo'].includes(role)) items.push({ to: '/samples/walkthrough', label: 'Monday Walkthrough', icon: '◎' });
  return { label: 'Samples', items };
}

const roleLabel = (role) => {
  if (role === 'ceo')            return 'CEO';
  if (role === 'office_manager') return 'Office Manager';
  if (role === 'warehouse_manager') return 'Warehouse Manager';
  if (role === 'client_manager') return 'Client Manager';
  if (role === 'business_developer') return 'Business Developer';
  if (role === 'manager')        return 'Manager';
  if (role === 'rep')            return 'Sales Rep';
  return role;
};

const roleInitials = (name) => {
  if (!name) return '?';
  return name.split(' ').map(p => p[0]).join('').slice(0, 2).toUpperCase();
};

const AVATAR_COLORS = [
  '#3B8060', '#059669', '#7C3AED', '#D97706',
  '#B91C1C', '#0891B2', '#BE185D', '#65A30D',
  '#9333EA', '#0369A1', '#B45309', '#166534',
];

function avatarColor(name) {
  if (!name) return AVATAR_COLORS[0];
  const hash = [...name].reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

function UserAvatar({ user, size = 'md' }) {
  const dim = size === 'sm' ? 'w-6 h-6 text-[10px]' : 'w-7 h-7 text-xs';
  return (
    <div
      className={`${dim} rounded-full flex items-center justify-center font-bold text-white flex-shrink-0`}
      style={{ background: avatarColor(user?.name) }}
    >
      {roleInitials(user?.name)}
    </div>
  );
}

const MOBILE_TABS = [
  {
    to: '/',
    end: true,
    icon: (
      <svg viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5">
        <path d="M11 20v-7H4l9-13v7h7L11 20z" />
      </svg>
    ),
    label: 'Log',
  },
  {
    to: '/activities',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="w-5 h-5">
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
      </svg>
    ),
    label: 'Activities',
  },
  {
    to: '/accounts',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="w-5 h-5">
        <path strokeLinecap="round" strokeLinejoin="round" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
      </svg>
    ),
    label: 'Accounts',
  },
  {
    to: '/contacts',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="w-5 h-5">
        <path strokeLinecap="round" strokeLinejoin="round" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
      </svg>
    ),
    label: 'Contacts',
  },
];

export default function Layout() {
  const { currentUser, users, switchUser } = useUser();
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [activityOpen, setActivityOpen] = useState(false);
  const [recapOpen, setRecapOpen] = useState(false);
  const [inboxKey, setInboxKey] = useState(0);
  const { items: recapInbox } = useRecapInbox(inboxKey);
  const [collapsedGroups, setCollapsedGroups] = useState({});
  const activityRef = useRef(null);
  const switcherRef = useRef(null);
  const isMobile = useIsMobile();
  const location = useLocation();

  useEffect(() => {
    function close(e) {
      if (activityRef.current && !activityRef.current.contains(e.target)) setActivityOpen(false);
      if (switcherRef.current && !switcherRef.current.contains(e.target)) setSwitcherOpen(false);
    }
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  // Count of weekly recaps waiting for approval, shown next to Email Drafts.
  const [recapsPending, setRecapsPending] = useState(0);
  useEffect(() => {
    api.getRecapStatus().then(s => setRecapsPending(s.pending)).catch(() => {});
  }, [location.pathname]);

  const isManager       = currentUser?.role === 'manager';
  const isCeo           = currentUser?.role === 'ceo';
  const isClientManager = currentUser?.role === 'client_manager';
  const isOfficeStaff   = ['office_manager', 'warehouse_manager'].includes(currentUser?.role);
  const isBizDev        = currentUser?.role === 'business_developer';
  const samples = samplesGroup(currentUser?.role);
  const withSamples = (groups) => [...groups.slice(0, -1), samples, groups[groups.length - 1]];
  const navGroups = isOfficeStaff
    ? [samples, baseNavGroups[1]]
    : isBizDev
    ? [bizDevGroup, baseNavGroups[1]]
    : isCeo
    ? withSamples([ceoGroup, ...baseNavGroups.slice(1)])
    : isClientManager
    ? withSamples([clientManagerGroup, ...baseNavGroups.slice(1)])
    : isManager
    ? withSamples([baseNavGroups[0], managerGroup, ...baseNavGroups.slice(1)])
    : withSamples(baseNavGroups);
  // Generate Leads is for sales reps only.
  const visibleNavGroups = navGroups.map(g => ({
    ...g, items: g.items.filter(i => !i.repOnly || currentUser?.role === 'rep'),
  }));

  // Sample requests waiting for the office manager, shown next to Sample Orders.
  const canApproveSamples = ['office_manager', 'manager', 'ceo'].includes(currentUser?.role);
  const [samplesPending, setSamplesPending] = useState(0);
  useEffect(() => {
    if (!canApproveSamples) { setSamplesPending(0); return; }
    api.getSampleOrders({ status: 'requested' }).then(o => setSamplesPending(o.length)).catch(() => {});
  }, [location.pathname, canApproveSamples]);

  if (isMobile) {
    return (
      <div className="flex flex-col h-screen bg-canvas" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
        {/* Mobile top bar */}
        <header className="flex-shrink-0 flex items-center justify-between px-4 py-2.5 bg-white border-b border-gray-200" style={{ paddingTop: 'max(12px, env(safe-area-inset-top))' }}>
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg flex items-center justify-center text-sm bg-gray-900 shadow-sm">
              🍽️
            </div>
            <span className="font-display text-gray-900 text-lg font-bold tracking-tight">Jack's CRM</span>
          </div>
          {/* User switcher */}
          <div className="relative" ref={switcherRef}>
            <button
              onClick={() => setSwitcherOpen(o => !o)}
              className="flex items-center gap-2 px-2 py-1 rounded-full hover:bg-gray-100 transition-colors"
            >
              <UserAvatar user={currentUser} size="sm" />
              <span className="text-xs font-medium text-gray-700 max-w-[80px] truncate">{currentUser?.name?.split(' ')[0]}</span>
            </button>
            {switcherOpen && (
              <div className="absolute right-0 top-full mt-1 w-52 rounded-xl shadow-2xl overflow-hidden z-50 ring-1 ring-black/5 bg-white">
                <div className="px-3 py-2 font-mono text-[10px] font-medium uppercase tracking-[0.1em] border-b border-gray-100 text-brand-600">
                  Switch User
                </div>
                <div className="max-h-64 overflow-y-auto">
                  {users.map(u => (
                    <button
                      key={u.id}
                      onClick={() => { switchUser(u); setSwitcherOpen(false); }}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 text-left transition-colors hover:bg-gray-50 ${u.id === currentUser?.id ? 'bg-brand-50' : ''}`}
                    >
                      <UserAvatar user={u} size="sm" />
                      <div className="flex-1 min-w-0">
                        <div className="text-xs font-medium text-gray-900 truncate">{u.name}</div>
                        <div className="text-xs text-gray-500">{roleLabel(u.role)}</div>
                      </div>
                      {u.id === currentUser?.id && (
                        <svg className="w-3.5 h-3.5 flex-shrink-0" style={{ color: '#3B8060' }} fill="currentColor" viewBox="0 0 20 20">
                          <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                        </svg>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </header>

        {/* Page content */}
        <main className="flex-1 overflow-auto">
          <Outlet />
        </main>

        {/* Mobile bottom tab bar */}
        <nav className="flex-shrink-0 bg-white/95 backdrop-blur border-t border-gray-200 flex items-stretch px-2" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
          {MOBILE_TABS.map(({ to, end, icon, label }) => {
            const isActive = end ? location.pathname === to : location.pathname.startsWith(to);
            return (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={`flex-1 flex flex-col items-center justify-center pt-2 pb-1.5 gap-1 text-[11px] font-semibold transition-colors ${isActive ? 'text-brand-700' : 'text-gray-500'}`}
              >
                <span className={`flex items-center justify-center w-14 h-8 rounded-full transition-colors ${isActive ? 'bg-brand-100 text-brand-700' : 'text-gray-500'}`}>{icon}</span>
                {label}
              </NavLink>
            );
          })}
        </nav>
      </div>
    );
  }

  return (
    <div className="flex h-screen overflow-hidden bg-canvas">
      {/* Salesforce-style sidebar — dark navy */}
      <aside className="w-64 flex-shrink-0 flex flex-col overflow-hidden bg-white border-r border-gray-200">

        {/* App header */}
        <div className="px-3 pt-5 pb-3">
          <div className="flex items-center gap-3 px-2 mb-4">
            {/* App launcher icon */}
            <div className="w-9 h-9 rounded-xl flex items-center justify-center text-base bg-gray-900 shadow-sm">
              🍽️
            </div>
            <div>
              <div className="font-display text-gray-900 text-lg font-bold tracking-tight leading-tight">Jack's CRM</div>
              <div className="font-mono text-[10px] uppercase tracking-[0.1em] text-gray-500 leading-tight mt-0.5">Foodservice Sales</div>
            </div>
          </div>

          {/* User switcher */}
          <div className="relative" ref={switcherRef}>
            <button
              onClick={() => setSwitcherOpen(o => !o)}
              className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left transition-colors bg-gray-50 ring-1 ring-gray-200 hover:bg-gray-100"
            >
              <UserAvatar user={currentUser} size="md" />
              <div className="flex-1 min-w-0">
                <div className="text-xs font-semibold text-gray-900 truncate">{currentUser?.name ?? '…'}</div>
                <div className="text-xs text-gray-500">{roleLabel(currentUser?.role)}</div>
              </div>
              <svg className="w-3 h-3 text-gray-400 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z" clipRule="evenodd" />
              </svg>
            </button>

            {switcherOpen && (
              <div className="absolute top-full left-0 right-0 mt-1 rounded-xl shadow-2xl overflow-hidden z-50 ring-1 ring-black/5 bg-white">
                <div className="px-3 py-2 font-mono text-[10px] font-medium uppercase tracking-[0.1em] border-b border-gray-100 text-brand-600">
                  Switch User
                </div>
                <div className="max-h-64 overflow-y-auto">
                  {users.map(u => (
                    <button
                      key={u.id}
                      onClick={() => { switchUser(u); setSwitcherOpen(false); }}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 text-left transition-colors hover:bg-gray-50 ${
                        u.id === currentUser?.id ? 'bg-brand-50' : ''
                      }`}
                    >
                      <UserAvatar user={u} size="sm" />
                      <div className="flex-1 min-w-0">
                        <div className="text-xs font-medium text-gray-900 truncate">{u.name}</div>
                        <div className="text-xs text-gray-500">{roleLabel(u.role)}</div>
                      </div>
                      {u.id === currentUser?.id && (
                        <svg className="w-3.5 h-3.5 flex-shrink-0" style={{ color: '#3B8060' }} fill="currentColor" viewBox="0 0 20 20">
                          <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                        </svg>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Navigation */}
        <nav className="flex-1 overflow-y-auto pb-3">
          {visibleNavGroups.map(({ label, items, collapsible }) => {
            const isCollapsed = collapsible && collapsedGroups[label];
            return (
            <div key={label} className="mb-0.5">
              {collapsible ? (
                <button
                  onClick={() => setCollapsedGroups(prev => ({ ...prev, [label]: !prev[label] }))}
                  className="w-full flex items-center justify-between px-5 pt-4 pb-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.1em] text-gray-400 hover:text-gray-600 transition-colors"
                >
                  <span>{label}</span>
                  <svg
                    className="w-3 h-3 flex-shrink-0 transition-transform duration-200"
                    style={{ transform: isCollapsed ? 'rotate(-90deg)' : 'rotate(0deg)' }}
                    fill="currentColor" viewBox="0 0 20 20"
                  >
                    <path fillRule="evenodd" d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z" clipRule="evenodd" />
                  </svg>
                </button>
              ) : (
                <p className="px-5 pt-4 pb-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.1em] text-gray-400">
                  {label}
                </p>
              )}
              {!isCollapsed && <div>
                {items.map(({ to, label: itemLabel, end }) => (
                  <NavLink
                    key={to}
                    to={to}
                    end={end}
                    className={({ isActive }) =>
                      `mx-3 flex items-center gap-2.5 px-3 py-[7px] rounded-lg text-sm font-medium transition-colors relative ${
                        isActive
                          ? 'text-brand-800 bg-brand-50 ring-1 ring-brand-200'
                          : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <span
                          className={`w-1.5 h-1.5 rounded-full flex-shrink-0 transition-colors ${isActive ? 'bg-brand-500' : 'bg-gray-300'}`}
                        />
                        {itemLabel}
                        {to === '/samples/orders' && samplesPending > 0 && (
                          <span className="ml-auto text-[10px] font-semibold rounded-full px-1.5 py-0.5 bg-amber-400 text-gray-900"
                            title={`${samplesPending} sample request${samplesPending === 1 ? '' : 's'} waiting`}>
                            {samplesPending}
                          </span>
                        )}
                        {to === '/email-drafts' && recapsPending > 0 && (
                          <span className="ml-auto text-[10px] font-semibold rounded-full px-1.5 py-0.5 bg-amber-400 text-gray-900"
                            title={`${recapsPending} waiting for approval`}>
                            {recapsPending}
                          </span>
                        )}
                      </>
                    )}
                  </NavLink>
                ))}
              </div>}
            </div>
            );
          })}
        </nav>

        <div className="px-5 py-3 border-t border-gray-100 font-mono text-[10px] tracking-wider text-gray-400">
          v2.1.0
        </div>
      </aside>

      {/* Main content area */}
      <main className="flex-1 overflow-auto flex flex-col min-w-0">
        {/* Salesforce-style top bar */}
        <header className="sticky top-0 z-20 bg-white/90 backdrop-blur-md border-b border-gray-200 flex items-center justify-between px-6 py-0" style={{ minHeight: '60px' }}>
          {/* Left: global search placeholder */}
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 w-80">
              <svg className="w-4 h-4 text-gray-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
              <span className="text-sm text-gray-400">Search...</span>
            </div>
          </div>

          {/* Right: actions */}
          <div className="flex items-center gap-2" ref={activityRef}>
            {recapInbox.length > 0 && (
              <Link
                to="/recaps"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-gray-200 bg-white text-gray-800 transition-colors hover:bg-brand-50"
                title="Recaps waiting for review"
              >
                <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px]">{recapInbox.length}</span>
                to review
              </Link>
            )}

            {/* Recap My Day: the main way to log activity */}
            <button
              onClick={() => setRecapOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold text-white transition-colors bg-brand-600 hover:bg-brand-700 shadow-sm"
            >
              <span>🎙️</span>
              Recap My Day
            </button>

            {/* Single-call forms: the fallback */}
            <div className="relative">
              <button
                onClick={() => setActivityOpen(o => !o)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium border border-gray-200 bg-white text-gray-700 shadow-sm transition-colors hover:bg-gray-50"
              >
                Log one call
                <svg className="w-3 h-3 opacity-70" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z" clipRule="evenodd" />
                </svg>
              </button>
              {activityOpen && (
                <div className="absolute right-0 top-full mt-2 w-64 bg-white rounded-xl shadow-lg overflow-hidden z-50 ring-1 ring-black/5 p-1">
                  {ACTIVITY_TYPES.map(({ to, icon, label }) => (
                    <Link
                      key={to}
                      to={to}
                      onClick={() => setActivityOpen(false)}
                      className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-gray-700 transition-colors hover:bg-brand-50 hover:text-brand-800"
                    >
                      <span className="text-base">{icon}</span>
                      {label}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>
        </header>

        <div className="flex-1">
          <Outlet />
        </div>
      </main>

      {recapOpen && (
        <DayRecapModal
          onClose={() => { setRecapOpen(false); setInboxKey(k => k + 1); }}
          onSaved={() => setInboxKey(k => k + 1)}
        />
      )}
    </div>
  );
}
