import { useState, useRef, useEffect } from 'react';
import { NavLink, Outlet, Link, Navigate, useLocation } from 'react-router-dom';
import { useUser } from '../context/UserContext';
import { useIsMobile } from '../hooks/useIsMobile';
import GlobalSearch from './GlobalSearch';
import { useRecapInbox } from './RecapInbox';
import { api } from '../api';

const ACTIVITY_TYPES = [
  { to: '/sales-logs/new?type=operator_call',            icon: '🍽️', label: 'Sales Call – Operator' },
  { to: '/sales-logs/new?type=distributor_call',         icon: '🚚', label: 'Sales Call – Distributor' },
  { to: '/sales-logs/new?type=trade_show',               icon: '🎪', label: 'Trade Show' },
];

// ── Sidebar, one list per role ───────────────────────────────────────────────
// Each role sees only the pages it works in. "/" is always that role's home.
const INFO_SALES = {
  label: 'Information',
  collapsible: true,
  items: [
    { to: '/accounts', label: 'Operators' },
    { to: '/contacts', label: 'Contacts' },
    { to: '/manufacturers', label: 'Clients' },
    { to: '/products', label: 'Products' },
    { to: '/distributors', label: 'Distributors' },
  ],
};
const INFO_ADMIN = { ...INFO_SALES, items: [...INFO_SALES.items, { to: '/import-accounts', label: 'Import Accounts' }] };
const MARKETING = {
  label: 'Marketing',
  items: [
    { to: '/newsletters', label: 'Client Newsletters' },
    { to: '/campaigns', label: 'Campaigns' },
    { to: '/trade-shows', label: 'Trade Shows' },
  ],
};
// Every role gets one page for every email in and out: responses, follow-ups,
// drafts and, by role, campaigns, reports and the team's follow-ups.
const COMMUNICATION = { label: 'Communication', items: [{ to: '/hub', label: 'Communication Hub' }] };
const SAMPLE_ROOM   = { to: '/samples', label: 'Sample Room', end: true };
const SAMPLE_ORDERS = { to: '/samples/orders', label: 'Sample Orders' };
const SAMPLE_SUMMARY = { to: '/samples/summary', label: 'Samples Summary' };
const WALKTHROUGH   = { to: '/samples/walkthrough', label: 'Monday Walkthrough' };
const PULL_LIST     = { to: '/samples/pull-list', label: 'Weekly Pull List' };

const NAV_BY_ROLE = {
  rep: [
    { label: 'Overview', items: [
      { to: '/', label: 'My Week', end: true },
      { to: '/initiatives', label: 'Initiatives' },
      { to: '/opportunities', label: 'Pipeline' },
      { to: '/scoreboard', label: 'Scoreboard' },
    ] },
    INFO_SALES,
    COMMUNICATION,
    { label: 'Samples', items: [SAMPLE_ROOM, SAMPLE_ORDERS] },
  ],
  manager: [
    { label: 'Overview', items: [
      { to: '/', label: 'Team Dashboard', end: true },
      { to: '/initiatives', label: 'Initiatives' },
      { to: '/opportunities', label: 'Pipeline' },
      { to: '/calendar', label: 'Calendar' },
      { to: '/targets', label: 'Targets' },
    ] },
    COMMUNICATION,
    INFO_ADMIN, MARKETING,
    { label: 'Samples', items: [SAMPLE_ROOM, PULL_LIST, SAMPLE_ORDERS, SAMPLE_SUMMARY, WALKTHROUGH] },
  ],
  // The CEO works at company level: no pipeline, targets or per-office samples.
  ceo: [
    { label: 'Executive', items: [
      { to: '/', label: 'Executive Dashboard', end: true },
      { to: '/business-development', label: 'New Client Pipeline' },
    ] },
    COMMUNICATION,
    INFO_ADMIN, MARKETING,
    { label: 'Reporting', items: [
      { to: '/client-manager-reports', label: 'Revenue Reports' },
    ] },
  ],
  client_manager: [
    { label: 'Client Management', items: [
      { to: '/', label: 'KH & T1 Dashboard', end: true },
      { to: '/targets', label: 'Targets' },
      { to: '/client-manager-reports', label: 'Activity Reports' },
    ] },
    COMMUNICATION,
    INFO_SALES, MARKETING,
  ],
  office_manager: [
    { label: 'Samples', items: [
      { to: '/', label: 'Sample Room', end: true },
      PULL_LIST, SAMPLE_ORDERS, SAMPLE_SUMMARY, WALKTHROUGH,
    ] },
    COMMUNICATION,
    { label: 'Information', items: [
      { to: '/manufacturers', label: 'Clients' },
      { to: '/products', label: 'Products' },
    ] },
  ],
  warehouse_manager: [
    { label: 'Samples', items: [
      { to: '/', label: 'Monday Walkthrough', end: true },
      PULL_LIST, SAMPLE_ROOM,
    ] },
    COMMUNICATION,
  ],
  marketing: [
    { label: 'Marketing', items: [
      { to: '/', label: 'Client Newsletters', end: true },
      { to: '/campaigns', label: 'Campaigns' },
      { to: '/trade-shows', label: 'Trade Shows' },
    ] },
    COMMUNICATION,
    { label: 'Information', items: [
      { to: '/contacts', label: 'Contacts' },
      { to: '/accounts', label: 'Operators' },
      { to: '/manufacturers', label: 'Clients' },
      { to: '/products', label: 'Products' },
    ] },
  ],
  business_developer: [
    { label: 'Business Development', items: [
      { to: '/', label: 'New Client Pipeline', end: true },
      { to: '/manufacturers', label: 'Current Clients' },
    ] },
    COMMUNICATION,
  ],
};

// People who sell (log calls and recap their day).
export const SELLING_ROLES = ['rep', 'manager'];

const roleLabel = (role) => {
  if (role === 'ceo')            return 'CEO';
  if (role === 'office_manager') return 'Office Manager';
  if (role === 'warehouse_manager') return 'Warehouse Manager';
  if (role === 'client_manager') return 'Client Manager';
  if (role === 'business_developer') return 'Business Developer';
  if (role === 'marketing')      return 'Marketing';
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

// ── Phone bottom tabs, one set per role ──────────────────────────────────────
const strokeIcon = (d) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="w-5 h-5">
    <path strokeLinecap="round" strokeLinejoin="round" d={d} />
  </svg>
);
const ICONS = {
  log: (
    <svg viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5"><path d="M11 20v-7H4l9-13v7h7L11 20z" /></svg>
  ),
  activities: strokeIcon('M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2'),
  accounts: strokeIcon('M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4'),
  contacts: strokeIcon('M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z'),
  dashboard: strokeIcon('M4 19V9m5 10V5m5 14v-7m5 7V3'),
  pipeline: strokeIcon('M3 4h18l-7 8v6l-4 2v-8L3 4z'),
  targets: strokeIcon('M12 21a9 9 0 100-18 9 9 0 000 18zm0-4a5 5 0 100-10 5 5 0 000 10zm0-4a1 1 0 100-2 1 1 0 000 2z'),
  reports: strokeIcon('M9 17v-6m3 6V7m3 10v-3M5 21h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v14a2 2 0 002 2z'),
  samples: strokeIcon('M12 3v18m-7.8-4.5L19.8 7.5M4.2 7.5l15.6 9'),
  orders: strokeIcon('M3 8l9 6 9-6M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z'),
  walkthrough: strokeIcon('M15 10l4.55-2.28A1 1 0 0121 8.62v6.76a1 1 0 01-1.45.9L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z'),
  hub: strokeIcon('M8 10h8M8 14h5M21 12a8 8 0 01-11.6 7.1L4 20l1-4.2A8 8 0 1121 12z'),
  pull: strokeIcon('M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4'),
  calendar: strokeIcon('M8 7V3m8 4V3M5 11h14M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z'),
  manufacturers: strokeIcon('M3 21h18M5 21V10l5 3V10l5 3V6l4 2v13'),
};

const SELLER_TABS = [
  { to: '/', end: true, icon: 'log', label: 'Log' },
  { to: '/activities', icon: 'activities', label: 'Activities' },
  { to: '/accounts', icon: 'accounts', label: 'Accounts' },
  { to: '/contacts', icon: 'contacts', label: 'Contacts' },
];
const HUB_TAB = { to: '/hub', icon: 'hub', label: 'Hub' };
const MOBILE_TABS_BY_ROLE = {
  rep: [...SELLER_TABS, HUB_TAB],
  manager: [...SELLER_TABS, HUB_TAB],
  ceo: [
    { to: '/', end: true, icon: 'dashboard', label: 'Dashboard' },
    { to: '/business-development', icon: 'pipeline', label: 'New clients' },
    { to: '/client-manager-reports', icon: 'reports', label: 'Revenue' },
    HUB_TAB,
  ],
  client_manager: [
    { to: '/', end: true, icon: 'dashboard', label: 'Dashboard' },
    { to: '/targets', icon: 'targets', label: 'Targets' },
    { to: '/client-manager-reports', icon: 'reports', label: 'Activity' },
    HUB_TAB,
  ],
  office_manager: [
    { to: '/', end: true, icon: 'samples', label: 'Sample room' },
    { to: '/samples/pull-list', icon: 'pull', label: 'Pull list' },
    { to: '/samples/orders', icon: 'orders', label: 'Orders' },
    { to: '/samples/walkthrough', icon: 'walkthrough', label: 'Walkthrough' },
    HUB_TAB,
  ],
  warehouse_manager: [
    { to: '/', end: true, icon: 'walkthrough', label: 'Walkthrough' },
    { to: '/samples', icon: 'samples', label: 'Sample room' },
    HUB_TAB,
  ],
  marketing: [
    { to: '/', end: true, icon: 'orders', label: 'Newsletters' },
    { to: '/contacts', icon: 'contacts', label: 'Contacts' },
    { to: '/campaigns', icon: 'orders', label: 'Campaigns' },
    HUB_TAB,
  ],
  business_developer: [
    { to: '/', end: true, icon: 'pipeline', label: 'Pipeline' },
    { to: '/manufacturers', icon: 'manufacturers', label: 'Clients' },
    HUB_TAB,
  ],
};

// ── Which pages each role may open ───────────────────────────────────────────
// A role can open the pages in its own menu and phone tabs, the detail pages
// those lead to, and a few pages reached from buttons rather than the menu.
// Anything else (an old bookmark, a typed address) goes to the role's home.
const SELLER_EXTRAS = ['/sales-logs/new', '/recaps', '/activities', '/leads', '/calendar', '/scoreboard'];
const EXTRA_PAGES_BY_ROLE = {
  rep:     [...SELLER_EXTRAS, '/reports'],   // the scoreboard's Client Reports button
  // Client Reports and Email Drafts now live in the hub; old links still open.
  manager: [...SELLER_EXTRAS, '/reports', '/email-drafts'],
  // The executive dashboard links to the team dashboard and client initiatives;
  // search can open a deal.
  ceo: ['/team', '/operator-targets', '/opportunities/'],
  client_manager: ['/opportunities/', '/reports', '/email-drafts'],
  marketing: ['/opportunities/', '/distributors', '/newsletters'],
  warehouse_manager: ['/products'],
};

const pathOf = (to) => to.split('?')[0];

function allowedPages(role) {
  const navPaths = (NAV_BY_ROLE[role] || NAV_BY_ROLE.rep).flatMap(g => g.items.map(i => pathOf(i.to)));
  const tabPaths = (MOBILE_TABS_BY_ROLE[role] || SELLER_TABS).map(t => pathOf(t.to));
  const pages = new Set([...navPaths, ...tabPaths, ...(EXTRA_PAGES_BY_ROLE[role] || [])]);
  // Initiatives, Targets and the scoreboard link into a client's initiatives; Pipeline into distributor initiatives.
  if (pages.has('/initiatives') || pages.has('/targets') || pages.has('/scoreboard')) pages.add('/operator-targets');
  if (pages.has('/opportunities')) pages.add('/distributor-initiatives');
  return pages;
}

export function canOpen(role, pathname) {
  const path = pathname.replace(/\/+$/, '') || '/';
  if (!role || path === '/') return true;
  const pages = allowedPages(role);
  if (pages.has(path)) return true;
  // Detail pages: /accounts/12 is open to anyone who has /accounts, and so on.
  const detail = path.match(/^(\/.+)\/\d+$/);
  return Boolean(detail) && (pages.has(detail[1]) || pages.has(detail[1] + '/'));
}

export default function Layout() {
  const { currentUser, users, switchUser } = useUser();
  const location = useLocation();
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [activityOpen, setActivityOpen] = useState(false);
  const { items: recapInbox } = useRecapInbox(location.pathname);
  const [collapsedGroups, setCollapsedGroups] = useState({});
  const activityRef = useRef(null);
  const switcherRef = useRef(null);
  const isMobile = useIsMobile();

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

  const role = currentUser?.role;
  const isSeller = SELLING_ROLES.includes(role);
  const visibleNavGroups = NAV_BY_ROLE[role] || NAV_BY_ROLE.rep;
  const mobileTabs = MOBILE_TABS_BY_ROLE[role] || SELLER_TABS;

  // Sample requests waiting for the office manager, shown next to Sample Orders.
  const canApproveSamples = ['office_manager', 'manager'].includes(currentUser?.role);
  const [samplesPending, setSamplesPending] = useState(0);
  useEffect(() => {
    if (!canApproveSamples) { setSamplesPending(0); return; }
    api.getSampleOrders({ status: 'requested' }).then(o => setSamplesPending(o.length)).catch(() => {});
  }, [location.pathname, canApproveSamples]);

  // Responses, recaps and follow-ups waiting in the Communication Hub.
  const [hubNew, setHubNew] = useState(0);
  useEffect(() => {
    if (!currentUser?.id) { setHubNew(0); return; }
    api.getCommsSummary(currentUser.id)
      .then(s => setHubNew(s.responses_new + s.recaps_to_review + (s.followups_due || 0) + (s.newsletter_gaps || 0)))
      .catch(() => {});
  }, [location.pathname, role, currentUser?.id]);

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
          {canOpen(role, location.pathname) ? <Outlet /> : <Navigate to="/" replace />}
        </main>

        {/* Mobile bottom tab bar */}
        <nav className="flex-shrink-0 bg-white/95 backdrop-blur border-t border-gray-200 flex items-stretch px-2" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
          {mobileTabs.map(({ to, end, icon, label }) => {
            const isActive = end ? location.pathname === to : location.pathname.startsWith(to);
            return (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={`flex-1 flex flex-col items-center justify-center pt-2 pb-1.5 gap-1 text-[11px] font-semibold transition-colors ${isActive ? 'text-brand-700' : 'text-gray-500'}`}
              >
                <span className={`relative flex items-center justify-center w-14 h-8 rounded-full transition-colors ${isActive ? 'bg-brand-100 text-brand-700' : 'text-gray-500'}`}>
                  {ICONS[icon]}
                  {to === '/hub' && hubNew > 0 && (
                    <span className="absolute top-0 right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-red-600 text-white text-[10px] leading-4 text-center">{hubNew}</span>
                  )}
                </span>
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
                        {to === '/hub' && hubNew > 0 && (
                          <span className="ml-auto text-[10px] font-semibold rounded-full px-1.5 py-0.5 bg-red-600 text-white"
                            title={`${hubNew} responses and follow-ups waiting`}>
                            {hubNew}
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
          <GlobalSearch className="w-80" />

          {/* Right: Recap My Day and single-call forms, for people who sell */}
          {isSeller && (
          <div className="flex items-center gap-2" ref={activityRef}>
            <Link
              to="/recaps"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold text-white transition-colors bg-brand-600 hover:bg-brand-700 shadow-sm"
              title={recapInbox.length > 0 ? `${recapInbox.length} recap${recapInbox.length === 1 ? '' : 's'} waiting for review` : undefined}
            >
              <span>🎙️</span>
              Recap My Day
              {recapInbox.length > 0 && (
                <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-white text-brand-800 text-[10px] font-bold">{recapInbox.length}</span>
              )}
            </Link>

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
          )}
        </header>

        <div className="flex-1">
          {canOpen(role, location.pathname) ? <Outlet /> : <Navigate to="/" replace />}
        </div>
      </main>

    </div>
  );
}
