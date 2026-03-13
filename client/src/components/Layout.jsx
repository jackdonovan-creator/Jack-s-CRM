import { NavLink, Outlet } from 'react-router-dom';

const navGroups = [
  {
    label: 'Overview',
    items: [
      { to: '/', label: 'Dashboard', icon: '📊', end: true },
    ],
  },
  {
    label: 'Operations',
    items: [
      { to: '/accounts', label: 'Operators', icon: '🏢' },
      { to: '/contacts', label: 'Contacts', icon: '👤' },
      { to: '/opportunities', label: 'Pipeline', icon: '📈' },
      { to: '/activities', label: 'Activities', icon: '📝' },
    ],
  },
  {
    label: 'Our Lines',
    items: [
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
      { to: '/goals', label: 'Goals & Actuals', icon: '🎯' },
      { to: '/reports', label: 'Client Reports', icon: '📋' },
    ],
  },
];

export default function Layout() {
  return (
    <div className="flex h-screen overflow-hidden bg-gray-50">
      {/* Sidebar */}
      <aside className="w-56 flex-shrink-0 bg-gray-900 flex flex-col overflow-y-auto">
        <div className="px-4 py-5 border-b border-gray-700">
          <div className="text-brand-400 text-xl font-bold">🍽️ Jack's CRM</div>
          <div className="text-gray-400 text-xs mt-0.5">Foodservice Sales Agency</div>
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
        <div className="px-4 py-3 border-t border-gray-700 text-gray-500 text-xs">
          v2.0.0
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 overflow-auto">
        <Outlet />
      </main>
    </div>
  );
}
