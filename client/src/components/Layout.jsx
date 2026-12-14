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
  if (role === 'manager')        return 'Manager';
  if (role === 'rep')            return 'Sales Rep';
  return role;
};

const roleInitials = (name) => {
  if (!name) return '?';
  return name.split(' ').map(p => p[0]).join('').slice(0, 2).toUpperCase();
};

const AVATAR_COLORS = [
  '#0176D3', '#059669', '#7C3AED', '#D97706',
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
  const samples = samplesGroup(currentUser?.role);
  const withSamples = (groups) => [...groups.slice(0, -1), samples, groups[groups.length - 1]];
  const navGroups = isOfficeStaff
    ? [samples, baseNavGroups[1]]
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
      <div className="flex flex-col h-screen bg-[#F3F2F2]" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
        {/* Mobile top bar */}
        <header className="flex-shrink-0 flex items-center justify-between px-4 py-3 bg-[#032D60]" style={{ paddingTop: 'max(12px, env(safe-area-inset-top))' }}>
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded flex items-center justify-center text-sm" style={{ background: '#0176D3' }}>
              🍽️
            </div>
            <span className="text-white text-sm font-bold">Jack's CRM</span>
          </div>
          {/* User switcher */}
          <div className="relative" ref={switcherRef}>
            <button
              onClick={() => setSwitcherOpen(o => !o)}
              className="flex items-center gap-2 px-2 py-1 rounded-full hover:bg-white/10 transition-colors"
            >
              <UserAvatar user={currentUser} size="sm" />
              <span className="text-xs text-blue-200 max-w-[80px] truncate">{currentUser?.name?.split(' ')[0]}</span>
            </button>
            {switcherOpen && (
              <div className="absolute right-0 top-full mt-1 w-52 rounded shadow-2xl overflow-hidden z-50 border border-white/10" style={{ background: '#022049' }}>
                <div className="px-3 py-2 text-xs font-semibold uppercase tracking-wider border-b border-white/10" style={{ color: '#5BA3D9' }}>
                  Switch User
                </div>
                <div className="max-h-64 overflow-y-auto">
                  {users.map(u => (
                    <button
                      key={u.id}
                      onClick={() => { switchUser(u); setSwitcherOpen(false); }}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 text-left transition-colors hover:bg-white/10 ${u.id === currentUser?.id ? 'bg-white/10' : ''}`}
                    >
                      <UserAvatar user={u} size="sm" />
                      <div className="flex-1 min-w-0">
                        <div className="text-xs font-medium text-white truncate">{u.name}</div>
                        <div className="text-xs opacity-60" style={{ color: '#9DC8F0' }}>{roleLabel(u.role)}</div>
                      </div>
                      {u.id === currentUser?.id && (
                        <svg className="w-3.5 h-3.5 flex-shrink-0" style={{ color: '#1589EE' }} fill="currentColor" viewBox="0 0 20 20">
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
        <nav className="flex-shrink-0 bg-white border-t flex items-stretch" style={{ borderColor: '#DDDBDA', paddingBottom: 'env(safe-area-inset-bottom)' }}>
          {MOBILE_TABS.map(({ to, end, icon, label }) => {
            const isActive = end ? location.pathname === to : location.pathname.startsWith(to);
            return (
              <NavLink
                key={to}
                to={to}
                end={end}
                className="flex-1 flex flex-col items-center justify-center py-2 gap-0.5 text-[10px] font-semibold transition-colors"
                style={{ color: isActive ? '#0176D3' : '#706E6B' }}
              >
                <span style={{ color: isActive ? '#0176D3' : '#706E6B' }}>{icon}</span>
                {label}
              </NavLink>
            );
          })}
        </nav>
      </div>
    );
  }

  return (
    <div className="flex h-screen overflow-hidden bg-[#F3F2F2]">
      {/* Salesforce-style sidebar — dark navy */}
      <aside className="w-60 flex-shrink-0 flex flex-col overflow-hidden" style={{ background: '#032D60' }}>

        {/* App header */}
        <div className="px-4 py-4 border-b border-white/10">
          <div className="flex items-center gap-2.5 mb-3">
            {/* App launcher icon */}
            <div className="w-8 h-8 rounded flex items-center justify-center text-base" style={{ background: '#0176D3' }}>
              🍽️
            </div>
            <div>
              <div className="text-white text-sm font-bold leading-tight">Jack's CRM</div>
              <div className="text-blue-300 text-xs leading-tight opacity-80">Foodservice Sales</div>
            </div>
          </div>

          {/* User switcher */}
          <div className="relative" ref={switcherRef}>
            <button
              onClick={() => setSwitcherOpen(o => !o)}
              className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded text-left transition-colors hover:bg-white/10"
            >
              <UserAvatar user={currentUser} size="md" />
              <div className="flex-1 min-w-0">
                <div className="text-xs font-semibold text-white truncate">{currentUser?.name ?? '…'}</div>
                <div className="text-xs text-blue-300 opacity-80">{roleLabel(currentUser?.role)}</div>
              </div>
              <svg className="w-3 h-3 text-blue-300 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z" clipRule="evenodd" />
              </svg>
            </button>

            {switcherOpen && (
              <div className="absolute top-full left-0 right-0 mt-1 rounded shadow-2xl overflow-hidden z-50 border border-white/10" style={{ background: '#022049' }}>
                <div className="px-3 py-2 text-xs font-semibold uppercase tracking-wider border-b border-white/10" style={{ color: '#5BA3D9' }}>
                  Switch User
                </div>
                <div className="max-h-64 overflow-y-auto">
                  {users.map(u => (
                    <button
                      key={u.id}
                      onClick={() => { switchUser(u); setSwitcherOpen(false); }}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 text-left transition-colors hover:bg-white/10 ${
                        u.id === currentUser?.id ? 'bg-white/10' : ''
                      }`}
                    >
                      <UserAvatar user={u} size="sm" />
                      <div className="flex-1 min-w-0">
                        <div className="text-xs font-medium text-white truncate">{u.name}</div>
                        <div className="text-xs opacity-60" style={{ color: '#9DC8F0' }}>{roleLabel(u.role)}</div>
                      </div>
                      {u.id === currentUser?.id && (
                        <svg className="w-3.5 h-3.5 flex-shrink-0" style={{ color: '#1589EE' }} fill="currentColor" viewBox="0 0 20 20">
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
        <nav className="flex-1 overflow-y-auto py-2">
          {visibleNavGroups.map(({ label, items, collapsible }) => {
            const isCollapsed = collapsible && collapsedGroups[label];
            return (
            <div key={label} className="mb-1">
              {collapsible ? (
                <button
                  onClick={() => setCollapsedGroups(prev => ({ ...prev, [label]: !prev[label] }))}
                  className="w-full flex items-center justify-between px-4 pt-3 pb-1 text-xs font-semibold uppercase tracking-wider hover:opacity-80 transition-opacity"
                  style={{ color: '#5BA3D9' }}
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
                <p className="px-4 pt-3 pb-1 text-xs font-semibold uppercase tracking-wider" style={{ color: '#5BA3D9' }}>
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
                      `flex items-center gap-2.5 pl-4 pr-3 py-2 text-sm font-medium transition-all relative ${
                        isActive
                          ? 'text-white bg-white/15 border-r-2'
                          : 'text-blue-200 hover:bg-white/10 hover:text-white'
                      }`
                    }
                    style={({ isActive }) => isActive ? { borderRightColor: '#1589EE' } : {}}
                  >
                    {({ isActive }) => (
                      <>
                        <span
                          className="w-1.5 h-1.5 rounded-full flex-shrink-0"
                          style={{ background: isActive ? '#1589EE' : 'rgba(155,195,230,0.4)' }}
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

        <div className="px-4 py-2.5 border-t border-white/10 text-xs" style={{ color: '#5BA3D9' }}>
          v2.1.0
        </div>
      </aside>

      {/* Main content area */}
      <main className="flex-1 overflow-auto flex flex-col min-w-0">
        {/* Salesforce-style top bar */}
        <header className="sticky top-0 z-20 bg-white border-b flex items-center justify-between px-6 py-0" style={{ borderColor: '#DDDBDA', minHeight: '52px' }}>
          {/* Left: global search placeholder */}
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 bg-[#F3F2F2] border rounded px-3 py-1.5 w-64" style={{ borderColor: '#DDDBDA' }}>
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
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold border transition-colors hover:bg-[#EFF5FB]"
                style={{ color: '#032D60', borderColor: '#DDDBDA' }}
                title="Recaps waiting for review"
              >
                <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px]">{recapInbox.length}</span>
                to review
              </Link>
            )}

            {/* Recap My Day: the main way to log activity */}
            <button
              onClick={() => setRecapOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-1.5 rounded text-sm font-semibold text-white transition-colors shadow-sm"
              style={{ background: '#0176D3' }}
              onMouseOver={e => e.currentTarget.style.background = '#0B5CAB'}
              onMouseOut={e => e.currentTarget.style.background = '#0176D3'}
            >
              <span>🎙️</span>
              Recap My Day
            </button>

            {/* Single-call forms: the fallback */}
            <div className="relative">
              <button
                onClick={() => setActivityOpen(o => !o)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-sm font-medium border transition-colors hover:bg-[#F3F2F2]"
                style={{ color: '#3E3E3C', borderColor: '#DDDBDA' }}
              >
                Log one call
                <svg className="w-3 h-3 opacity-70" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z" clipRule="evenodd" />
                </svg>
              </button>
              {activityOpen && (
                <div className="absolute right-0 top-full mt-1 w-60 bg-white rounded shadow-xl overflow-hidden z-50 border" style={{ borderColor: '#DDDBDA' }}>
                  {ACTIVITY_TYPES.map(({ to, icon, label }) => (
                    <Link
                      key={to}
                      to={to}
                      onClick={() => setActivityOpen(false)}
                      className="flex items-center gap-3 px-4 py-2.5 text-sm transition-colors border-b last:border-0"
                      style={{ color: '#3E3E3C', borderColor: '#F3F2F2' }}
                      onMouseOver={e => e.currentTarget.style.background = '#EFF5FB'}
                      onMouseOut={e => e.currentTarget.style.background = ''}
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
