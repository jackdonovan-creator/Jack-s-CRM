// Shared bits for the sample room pages.

export const LOCATIONS = [
  { key: 'freezer', label: 'Freezer', icon: '❄️' },
  { key: 'fridge', label: 'Fridge', icon: '🧊' },
  { key: 'warehouse', label: 'Warehouse', icon: '📦' },
];
export const locationLabel = (key) => LOCATIONS.find(l => l.key === key) || { label: key, icon: '' };

// Roles that look after the registry and can send orders (mirrors the server).
export const REGISTRY_ROLES = ['office_manager', 'warehouse_manager', 'manager', 'ceo'];
export const APPROVER_ROLES = ['office_manager', 'manager', 'ceo'];

export function stockStatus(item) {
  if (!item.par_qty) return { key: 'extra', label: 'Not in baseline', cls: 'bg-gray-100 text-gray-600' };
  if (item.qty_on_hand === 0) return { key: 'out', label: 'Out', cls: 'bg-red-100 text-red-700' };
  if (item.qty_on_hand < item.par_qty) return { key: 'low', label: 'Below baseline', cls: 'bg-amber-100 text-amber-800' };
  return { key: 'ok', label: 'Stocked', cls: 'bg-green-100 text-green-700' };
}

export const ORDER_STATUS = {
  requested: { label: 'Waiting for office manager', cls: 'bg-amber-100 text-amber-800' },
  merged: { label: 'Sent in combined order', cls: 'bg-blue-100 text-blue-700' },
  ordered: { label: 'On order', cls: 'bg-blue-100 text-blue-700' },
  received: { label: 'Received', cls: 'bg-green-100 text-green-700' },
  cancelled: { label: 'Cancelled', cls: 'bg-gray-100 text-gray-500' },
};

export function Pill({ cls, children }) {
  return <span className={`badge ${cls}`}>{children}</span>;
}

export function Stat({ label, value, sub, tone }) {
  const color = { red: '#BA0517', amber: '#A96404', green: '#2E844A', blue: '#3B8060' }[tone] || '#161918';
  return (
    <div className="card px-4 py-3">
      <div className="text-xs font-semibold uppercase tracking-wide text-gray-500">{label}</div>
      <div className="text-2xl font-bold mt-0.5" style={{ color }}>{value}</div>
      {sub && <div className="text-xs text-gray-500 mt-0.5">{sub}</div>}
    </div>
  );
}

// SQLite datetimes are UTC without a zone marker.
export function when(dt) {
  if (!dt) return '';
  const d = new Date(dt.replace(' ', 'T') + 'Z');
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + ', ' +
    d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

export function plural(n, unit = 'case') {
  return `${n} ${unit}${n === 1 ? '' : 's'}`;
}
