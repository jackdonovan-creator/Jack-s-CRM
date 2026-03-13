import { useState, useEffect } from 'react';
import { api } from '../api';
import Modal from '../components/Modal';

const GOAL_TYPES = [
  { value: 'sales_calls', label: 'Sales Calls', icon: '🤝' },
  { value: 'emails_sent', label: 'Emails Sent', icon: '📧' },
  { value: 'trade_shows', label: 'Trade Shows', icon: '🎪' },
  { value: 'new_accounts', label: 'New Accounts', icon: '🏢' },
  { value: 'revenue', label: 'Revenue ($)', icon: '💰' },
];

function pct(actual, target) {
  if (!target) return 0;
  return Math.min(100, Math.round((actual / target) * 100));
}

function fmt(type, value) {
  if (type === 'revenue') return `$${Number(value || 0).toLocaleString()}`;
  return Math.round(value || 0).toString();
}

function ProgressBar({ value }) {
  const color = value >= 100 ? 'bg-green-500' : value >= 75 ? 'bg-brand-500' : value >= 40 ? 'bg-yellow-400' : 'bg-red-400';
  return (
    <div className="w-full bg-gray-100 rounded-full h-2.5 overflow-hidden">
      <div className={`h-full rounded-full transition-all ${color}`} style={{ width: `${value}%` }} />
    </div>
  );
}

export default function Goals() {
  const [goals, setGoals] = useState([]);
  const [manufacturers, setManufacturers] = useState([]);
  const [actuals, setActuals] = useState({});
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState(new Date().getFullYear().toString());
  const [filterMfr, setFilterMfr] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({});
  const [error, setError] = useState('');

  useEffect(() => {
    load();
    api.getManufacturers().then(setManufacturers);
  }, []);

  useEffect(() => {
    loadActuals();
  }, [period, filterMfr]);

  async function load() {
    setLoading(true);
    try {
      const params = {};
      if (period) params.period = period;
      const data = await api.getGoals(params);
      setGoals(data);
    } finally {
      setLoading(false);
    }
  }

  async function loadActuals() {
    const params = { period };
    if (filterMfr) params.manufacturer_id = filterMfr;
    const data = await api.getActuals(params);
    setActuals(data);
  }

  useEffect(() => {
    load();
  }, [period]);

  const filteredGoals = goals.filter(g => {
    if (filterMfr === 'overall') return !g.manufacturer_id;
    if (filterMfr) return String(g.manufacturer_id) === filterMfr;
    return true;
  });

  // Group by goal_type for summary view
  const overallGoals = goals.filter(g => !g.manufacturer_id);

  function openNew() {
    setEditing(null);
    setForm({ manufacturer_id: '', goal_type: 'sales_calls', period, target_value: '', notes: '' });
    setError('');
    setModalOpen(true);
  }

  function openEdit(g) {
    setEditing(g);
    setForm({ ...g, manufacturer_id: g.manufacturer_id || '' });
    setError('');
    setModalOpen(true);
  }

  async function save() {
    if (!form.goal_type || !form.period || !form.target_value) {
      setError('Goal type, period, and target are required');
      return;
    }
    try {
      const data = { ...form, manufacturer_id: form.manufacturer_id || null, target_value: parseFloat(form.target_value) };
      if (editing) {
        await api.updateGoal(editing.id, data);
      } else {
        await api.createGoal(data);
      }
      setModalOpen(false);
      load();
    } catch (e) {
      setError(e.message);
    }
  }

  async function del(g) {
    if (!confirm('Delete this goal?')) return;
    await api.deleteGoal(g.id);
    load();
  }

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Goals & Actuals</h1>
          <p className="text-sm text-gray-500 mt-1">Track activity targets vs real performance</p>
        </div>
        <button onClick={openNew} className="btn-primary">+ Add Goal</button>
      </div>

      {/* Period and filter controls */}
      <div className="flex gap-3 mb-6">
        <select className="input w-32" value={period} onChange={e => setPeriod(e.target.value)}>
          <option value="2026">2026</option>
          <option value="2026-Q1">2026 Q1</option>
          <option value="2026-Q2">2026 Q2</option>
          <option value="2026-Q3">2026 Q3</option>
          <option value="2026-Q4">2026 Q4</option>
          <option value="2025">2025</option>
        </select>
        <select className="input w-52" value={filterMfr} onChange={e => setFilterMfr(e.target.value)}>
          <option value="">All</option>
          <option value="overall">Overall (No Manufacturer)</option>
          {manufacturers.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
      </div>

      {/* Actuals summary cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mb-8">
        {GOAL_TYPES.map(({ value, label, icon }) => {
          const actualVal = actuals[value] || 0;
          const goal = overallGoals.find(g => g.goal_type === value);
          const p = goal ? pct(actualVal, goal.target_value) : null;
          return (
            <div key={value} className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm">
              <div className="flex items-center justify-between mb-2">
                <span className="text-lg">{icon}</span>
                {p !== null && (
                  <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${p >= 100 ? 'bg-green-100 text-green-700' : p >= 60 ? 'bg-yellow-100 text-yellow-700' : 'bg-red-100 text-red-600'}`}>{p}%</span>
                )}
              </div>
              <p className="text-2xl font-bold text-gray-900">{fmt(value, actualVal)}</p>
              <p className="text-xs text-gray-500 mt-0.5">{label}</p>
              {goal && (
                <>
                  <p className="text-xs text-gray-400 mt-1">Goal: {fmt(value, goal.target_value)}</p>
                  <ProgressBar value={p} />
                </>
              )}
            </div>
          );
        })}
      </div>

      {/* Goals list */}
      <h2 className="font-semibold text-gray-800 mb-3">Goal Tracker</h2>
      {loading ? (
        <div className="text-center py-8 text-gray-400">Loading...</div>
      ) : (
        <div className="space-y-2">
          {filteredGoals.map(g => {
            const p = pct(g.actual_value, g.target_value);
            const gt = GOAL_TYPES.find(t => t.value === g.goal_type);
            return (
              <div key={g.id} className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm">
                <div className="flex items-center gap-4">
                  <span className="text-xl w-8 text-center">{gt?.icon}</span>
                  <div className="flex-1">
                    <div className="flex items-center justify-between mb-1">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-gray-800">{gt?.label}</span>
                        {g.manufacturer_name ? (
                          <span className="text-xs bg-blue-50 text-blue-700 px-2 py-0.5 rounded-full">{g.manufacturer_name}</span>
                        ) : (
                          <span className="text-xs bg-gray-100 text-gray-500 px-2 py-0.5 rounded-full">Overall</span>
                        )}
                        <span className="text-xs text-gray-400">{g.period}</span>
                      </div>
                      <div className="flex items-center gap-2 text-sm">
                        <span className="text-gray-600">{fmt(g.goal_type, g.actual_value)} <span className="text-gray-400">/ {fmt(g.goal_type, g.target_value)}</span></span>
                        <span className={`font-semibold ${p >= 100 ? 'text-green-600' : p >= 60 ? 'text-yellow-600' : 'text-red-500'}`}>{p}%</span>
                      </div>
                    </div>
                    <ProgressBar value={p} />
                    {g.notes && <p className="text-xs text-gray-400 mt-1">{g.notes}</p>}
                  </div>
                  <div className="flex gap-1 flex-shrink-0">
                    <button onClick={() => openEdit(g)} className="text-xs text-gray-400 hover:text-gray-700 px-2 py-1 rounded hover:bg-gray-100">Edit</button>
                    <button onClick={() => del(g)} className="text-xs text-red-400 hover:text-red-600 px-2 py-1 rounded hover:bg-red-50">Del</button>
                  </div>
                </div>
              </div>
            );
          })}
          {filteredGoals.length === 0 && (
            <div className="text-center py-8 text-gray-400">No goals for this period. Add your first goal!</div>
          )}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit Goal' : 'New Goal'}>
        {error && <p className="text-red-500 text-sm mb-3">{error}</p>}
        <div className="space-y-3">
          <div>
            <label className="label">Goal Type *</label>
            <select className="input" value={form.goal_type || ''} onChange={e => setForm(f => ({ ...f, goal_type: e.target.value }))}>
              {GOAL_TYPES.map(t => <option key={t.value} value={t.value}>{t.icon} {t.label}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Period *</label>
              <input className="input" placeholder="e.g. 2026 or 2026-Q1" value={form.period || ''} onChange={e => setForm(f => ({ ...f, period: e.target.value }))} />
            </div>
            <div>
              <label className="label">Target *</label>
              <input className="input" type="number" value={form.target_value || ''} onChange={e => setForm(f => ({ ...f, target_value: e.target.value }))} />
            </div>
          </div>
          <div>
            <label className="label">Manufacturer <span className="text-gray-400">(optional)</span></label>
            <select className="input" value={form.manufacturer_id || ''} onChange={e => setForm(f => ({ ...f, manufacturer_id: e.target.value }))}>
              <option value="">Overall (not manufacturer-specific)</option>
              {manufacturers.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Notes</label>
            <textarea className="input" rows={2} value={form.notes || ''} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} />
          </div>
        </div>
        <div className="flex justify-end gap-2 mt-4">
          <button onClick={() => setModalOpen(false)} className="btn-secondary">Cancel</button>
          <button onClick={save} className="btn-primary">Save</button>
        </div>
      </Modal>
    </div>
  );
}
