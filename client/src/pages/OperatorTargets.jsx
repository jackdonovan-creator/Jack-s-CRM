import { useState, useEffect } from 'react';
import { useParams, useSearchParams, Link } from 'react-router-dom';
import { api } from '../api';
import { useUser } from '../context/UserContext';

const YEARS = [2025, 2026, 2027];
const QUARTERS = [
  { value: '1', label: 'Q1 (Jan–Mar)' },
  { value: '2', label: 'Q2 (Apr–Jun)' },
  { value: '3', label: 'Q3 (Jul–Sep)' },
  { value: '4', label: 'Q4 (Oct–Dec)' },
];

const currentQuarterDefault = () => String(Math.ceil((new Date().getMonth() + 1) / 3));

export default function OperatorTargets() {
  const { manufacturerId } = useParams();
  const [searchParams] = useSearchParams();
  const { currentUser, users } = useUser();

  const [year, setYear] = useState(searchParams.get('year') || String(new Date().getFullYear()));
  const [quarter, setQuarter] = useState(searchParams.get('quarter') || currentQuarterDefault());
  const [selectedUserId, setSelectedUserId] = useState(
    currentUser?.role === 'manager'
      ? (searchParams.get('user_id') || '')
      : null
  );

  const [manufacturer, setManufacturer] = useState(null);
  const [accounts, setAccounts] = useState([]);
  const [products, setProducts] = useState([]);
  const [targets, setTargets] = useState([]);
  const [loading, setLoading] = useState(true);

  // Form state
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({ account_id: '', product_ids: [], potential_volume: '', due_date: '', notes: '' });
  const [formUserId, setFormUserId] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const isManager = currentUser?.role === 'manager';
  const reps = users.filter(u => u.role === 'rep');

  // Load manufacturer + accounts + products (manufacturer-specific)
  useEffect(() => {
    Promise.all([
      api.getManufacturer(manufacturerId),
      api.getAccounts(),
      api.getProducts({ manufacturer_id: manufacturerId }),
    ]).then(([mfr, accts, prods]) => {
      setManufacturer(mfr);
      setAccounts(accts);
      setProducts(prods);
    });
  }, [manufacturerId]);

  // Load targets whenever filters change
  useEffect(() => {
    if (!currentUser) return;
    setLoading(true);
    const params = { manufacturer_id: manufacturerId, year, quarter };
    // Rep sees only their own; manager can filter by rep or see all
    if (!isManager) params.user_id = currentUser.id;
    else if (selectedUserId) params.user_id = selectedUserId;

    api.getOperatorTargets(params)
      .then(setTargets)
      .finally(() => setLoading(false));
  }, [manufacturerId, year, quarter, selectedUserId, currentUser]);

  // Default form user to current user (rep) or first rep (manager)
  useEffect(() => {
    if (!currentUser) return;
    if (!isManager) setFormUserId(String(currentUser.id));
    else if (reps.length > 0 && !formUserId) setFormUserId(String(reps[0].id));
  }, [currentUser, reps]);

  function resetForm() {
    setForm({ account_id: '', product_ids: [], potential_volume: '', due_date: '', notes: '' });
    setEditingId(null);
    setShowForm(false);
    setError('');
  }

  function startEdit(target) {
    setForm({
      account_id: String(target.account_id),
      product_ids: target.products.map(p => p.product_id),
      potential_volume: target.potential_volume || '',
      due_date: target.due_date || '',
      notes: target.notes || '',
    });
    setFormUserId(String(target.user_id));
    setEditingId(target.id);
    setShowForm(true);
    setError('');
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!form.account_id) { setError('Please select an account.'); return; }
    if (!formUserId) { setError('Please select a rep.'); return; }
    setSaving(true);
    setError('');
    try {
      if (editingId) {
        await api.updateOperatorTarget(editingId, {
          account_id: parseInt(form.account_id),
          potential_volume: form.potential_volume ? parseInt(form.potential_volume) : null,
          due_date: form.due_date || null,
          notes: form.notes || null,
          product_ids: form.product_ids,
        });
      } else {
        await api.createOperatorTarget({
          user_id: parseInt(formUserId),
          manufacturer_id: parseInt(manufacturerId),
          year: parseInt(year),
          quarter: parseInt(quarter),
          account_id: parseInt(form.account_id),
          potential_volume: form.potential_volume ? parseInt(form.potential_volume) : null,
          due_date: form.due_date || null,
          notes: form.notes || null,
          created_by: currentUser.id,
          product_ids: form.product_ids,
        });
      }
      resetForm();
      // Refresh targets
      const params = { manufacturer_id: manufacturerId, year, quarter };
      if (!isManager) params.user_id = currentUser.id;
      else if (selectedUserId) params.user_id = selectedUserId;
      const refreshed = await api.getOperatorTargets(params);
      setTargets(refreshed);
    } catch (err) {
      setError(err.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id) {
    if (!confirm('Delete this operator target? The linked pipeline opportunity (if still in planning) will also be removed.')) return;
    await api.deleteOperatorTarget(id);
    setTargets(prev => prev.filter(t => t.id !== id));
  }

  function toggleProduct(productId) {
    setForm(prev => ({
      ...prev,
      product_ids: prev.product_ids.includes(productId)
        ? prev.product_ids.filter(id => id !== productId)
        : [...prev.product_ids, productId],
    }));
  }

  const periodLabel = `${year} ${QUARTERS.find(q => q.value === quarter)?.label || ''}`;
  const filteredTargets = isManager && !selectedUserId
    ? targets
    : targets;

  return (
    <div className="p-6 space-y-6 max-w-5xl mx-auto">
      {/* ── Header ───────────────────────────────────────────────────────── */}
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Link to={isManager ? '/manager-dashboard' : '/'} className="text-sm text-brand-600 hover:underline">
              ← Dashboard
            </Link>
          </div>
          <h1 className="text-2xl font-bold text-gray-900">
            {manufacturer ? manufacturer.name : '…'} — Operator Targets
          </h1>
          <p className="text-gray-500 text-sm">
            Specific operator call assignments · {periodLabel}
          </p>
        </div>

        {/* Period selectors */}
        <div className="flex items-center gap-2 flex-wrap">
          <select
            value={year}
            onChange={e => setYear(e.target.value)}
            className="text-sm border border-gray-300 rounded-lg px-3 py-1.5 bg-white text-gray-700 focus:outline-none focus:ring-2 focus:ring-brand-500"
          >
            {YEARS.map(y => <option key={y} value={String(y)}>{y}</option>)}
          </select>
          <select
            value={quarter}
            onChange={e => setQuarter(e.target.value)}
            className="text-sm border border-gray-300 rounded-lg px-3 py-1.5 bg-white text-gray-700 focus:outline-none focus:ring-2 focus:ring-brand-500"
          >
            {QUARTERS.map(q => <option key={q.value} value={q.value}>{q.label}</option>)}
          </select>
          {isManager && (
            <select
              value={selectedUserId}
              onChange={e => setSelectedUserId(e.target.value)}
              className="text-sm border border-gray-300 rounded-lg px-3 py-1.5 bg-white text-gray-700 focus:outline-none focus:ring-2 focus:ring-brand-500"
            >
              <option value="">All Reps</option>
              {reps.map(u => <option key={u.id} value={String(u.id)}>{u.name}</option>)}
            </select>
          )}
        </div>
      </div>

      {/* ── Target list ──────────────────────────────────────────────────── */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
          <h2 className="font-semibold text-gray-900">
            Assigned Targets
            {filteredTargets.length > 0 && (
              <span className="ml-2 text-sm font-normal text-gray-400">({filteredTargets.length})</span>
            )}
          </h2>
          {!showForm && (
            <button
              onClick={() => { setEditingId(null); setShowForm(true); setError(''); }}
              className="text-sm bg-brand-600 text-white px-3 py-1.5 rounded-lg hover:bg-brand-700 font-medium"
            >
              + Add Target
            </button>
          )}
        </div>

        {/* Add / Edit form */}
        {showForm && (
          <div className="px-5 py-4 bg-blue-50 border-b border-blue-100">
            <h3 className="font-medium text-gray-800 mb-3">{editingId ? 'Edit Target' : 'New Operator Target'}</h3>
            <form onSubmit={handleSubmit} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Rep selector (manager only) */}
                {isManager && (
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">Assign to Rep</label>
                    <select
                      value={formUserId}
                      onChange={e => setFormUserId(e.target.value)}
                      className="w-full text-sm border border-gray-300 rounded-lg px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-brand-500"
                    >
                      <option value="">— select rep —</option>
                      {reps.map(u => <option key={u.id} value={String(u.id)}>{u.name}</option>)}
                    </select>
                  </div>
                )}

                {/* Account */}
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Operator (Account) *</label>
                  <select
                    value={form.account_id}
                    onChange={e => setForm(prev => ({ ...prev, account_id: e.target.value }))}
                    className="w-full text-sm border border-gray-300 rounded-lg px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-brand-500"
                    required
                  >
                    <option value="">— select account —</option>
                    {accounts.map(a => (
                      <option key={a.id} value={String(a.id)}>{a.name}{a.city ? ` (${a.city})` : ''}</option>
                    ))}
                  </select>
                </div>

                {/* Potential volume */}
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Potential Volume (cases)</label>
                  <input
                    type="number"
                    min="0"
                    value={form.potential_volume}
                    onChange={e => setForm(prev => ({ ...prev, potential_volume: e.target.value }))}
                    placeholder="e.g. 50"
                    className="w-full text-sm border border-gray-300 rounded-lg px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-brand-500"
                  />
                </div>

                {/* Due date */}
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Due Date</label>
                  <input
                    type="date"
                    value={form.due_date}
                    onChange={e => setForm(prev => ({ ...prev, due_date: e.target.value }))}
                    className="w-full text-sm border border-gray-300 rounded-lg px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-brand-500"
                  />
                </div>
              </div>

              {/* Products (multi-select checkboxes) */}
              {products.length > 0 && (
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Products to Pitch</label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 max-h-40 overflow-y-auto bg-white border border-gray-200 rounded-lg p-2">
                    {products.map(p => (
                      <label key={p.id} className="flex items-center gap-1.5 text-sm cursor-pointer hover:bg-gray-50 px-1 py-0.5 rounded">
                        <input
                          type="checkbox"
                          checked={form.product_ids.includes(p.id)}
                          onChange={() => toggleProduct(p.id)}
                          className="rounded text-brand-600 focus:ring-brand-500"
                        />
                        <span className="text-gray-700 truncate">{p.name}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {/* Notes */}
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Notes</label>
                <textarea
                  value={form.notes}
                  onChange={e => setForm(prev => ({ ...prev, notes: e.target.value }))}
                  rows={2}
                  placeholder="Any additional context..."
                  className="w-full text-sm border border-gray-300 rounded-lg px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-brand-500 resize-none"
                />
              </div>

              {error && <p className="text-sm text-red-600">{error}</p>}

              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="text-sm bg-brand-600 text-white px-4 py-2 rounded-lg hover:bg-brand-700 font-medium disabled:opacity-60"
                >
                  {saving ? 'Saving…' : editingId ? 'Save Changes' : 'Create Target'}
                </button>
                <button
                  type="button"
                  onClick={resetForm}
                  className="text-sm text-gray-600 hover:text-gray-800 px-3 py-2"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Target rows */}
        {loading ? (
          <div className="px-5 py-8 text-center text-gray-400 text-sm">Loading…</div>
        ) : filteredTargets.length === 0 ? (
          <div className="px-5 py-10 text-center text-gray-400">
            <p className="font-medium">No operator targets assigned</p>
            <p className="text-sm mt-1">
              {isManager
                ? 'Click "Add Target" to assign a specific operator call to a rep.'
                : 'No targets have been assigned for this manufacturer this quarter.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-gray-100">
            {filteredTargets.map(target => (
              <div key={target.id} className="px-5 py-4 flex items-start justify-between gap-4 hover:bg-gray-50/50">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-gray-900">{target.account_name}</span>
                    {isManager && (
                      <span className="text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full">
                        {target.rep_name}
                      </span>
                    )}
                    {target.opportunity_id && (
                      <Link
                        to={`/opportunities/${target.opportunity_id}`}
                        className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full hover:bg-green-200"
                        title="View pipeline opportunity"
                      >
                        Pipeline →
                      </Link>
                    )}
                  </div>

                  <div className="flex items-center gap-4 mt-1 flex-wrap text-sm text-gray-500">
                    {target.potential_volume && (
                      <span>📦 {Number(target.potential_volume).toLocaleString()} cases</span>
                    )}
                    {target.due_date && (
                      <span>📅 {new Date(target.due_date + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</span>
                    )}
                  </div>

                  {target.products.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      {target.products.map(p => (
                        <span key={p.product_id} className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full">
                          {p.product_name}
                        </span>
                      ))}
                    </div>
                  )}

                  {target.notes && (
                    <p className="text-xs text-gray-400 mt-1 italic">{target.notes}</p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => startEdit(target)}
                    className="text-xs text-brand-600 hover:text-brand-800 font-medium"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => handleDelete(target.id)}
                    className="text-xs text-red-500 hover:text-red-700 font-medium"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
