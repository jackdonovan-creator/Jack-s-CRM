import { useState, useEffect } from 'react';
import { api } from '../api';
import Modal from '../components/Modal';
import EmptyState from '../components/EmptyState';

const CATEGORIES = ['Poultry', 'Beef', 'Pork', 'Seafood', 'Produce', 'Dairy', 'Canned Goods', 'Dry Goods', 'Oils & Fats', 'Soups & Bases', 'Frozen', 'Beverages', 'Supplies', 'Other'];
const UNITS = ['case', 'bag', 'box', 'jug', 'lb', 'each', 'pallet', 'drum'];

function ProductForm({ initial = {}, manufacturers = [], onSubmit, onCancel }) {
  const [form, setForm] = useState({
    name: '', category: 'Poultry', sku: '', description: '', unit: 'case',
    list_price: '', cost: '', active: true, manufacturer_id: '',
    ...initial,
    manufacturer_id: initial.manufacturer_id || '',
  });
  const set = k => e => setForm(f => ({ ...f, [k]: e.target.value }));
  return (
    <form onSubmit={e => {
      e.preventDefault();
      onSubmit({
        ...form,
        list_price: form.list_price ? parseFloat(form.list_price) : null,
        cost: form.cost ? parseFloat(form.cost) : null,
        manufacturer_id: form.manufacturer_id || null,
      });
    }} className="space-y-4">
      <div className="grid grid-cols-2 gap-4">
        <div className="col-span-2">
          <label className="label">Product Name *</label>
          <input className="input" value={form.name} onChange={set('name')} required />
        </div>
        <div>
          <label className="label">Manufacturer</label>
          <select className="input" value={form.manufacturer_id} onChange={set('manufacturer_id')}>
            <option value="">— No manufacturer —</option>
            {manufacturers.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
        </div>
        <div>
          <label className="label">Category *</label>
          <select className="input" value={form.category} onChange={set('category')}>
            {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <div>
          <label className="label">SKU</label>
          <input className="input" value={form.sku || ''} onChange={set('sku')} />
        </div>
        <div>
          <label className="label">Unit</label>
          <select className="input" value={form.unit} onChange={set('unit')}>
            {UNITS.map(u => <option key={u} value={u}>{u}</option>)}
          </select>
        </div>
        <div className="col-span-2">
          <label className="label">Description</label>
          <textarea className="input" rows={2} value={form.description || ''} onChange={set('description')} />
        </div>
        <div>
          <label className="label">List Price ($)</label>
          <input className="input" type="number" min="0" step="0.01" value={form.list_price || ''} onChange={set('list_price')} />
        </div>
        <div>
          <label className="label">Cost ($)</label>
          <input className="input" type="number" min="0" step="0.01" value={form.cost || ''} onChange={set('cost')} />
        </div>
        <div className="flex items-center gap-2">
          <input type="checkbox" id="active" checked={!!form.active}
            onChange={e => setForm(f => ({ ...f, active: e.target.checked }))} className="rounded" />
          <label htmlFor="active" className="text-sm text-gray-700">Active</label>
        </div>
      </div>
      <div className="flex justify-end gap-3">
        <button type="button" className="btn-secondary" onClick={onCancel}>Cancel</button>
        <button type="submit" className="btn-primary">Save Product</button>
      </div>
    </form>
  );
}

export default function Products() {
  const [products, setProducts] = useState([]);
  const [manufacturers, setManufacturers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterCategory, setFilterCategory] = useState('');
  const [filterMfr, setFilterMfr] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);

  useEffect(() => { api.getManufacturers().then(setManufacturers); }, []);

  const load = async () => {
    setLoading(true);
    const params = { active: 'true' };
    if (search) params.search = search;
    if (filterCategory) params.category = filterCategory;
    if (filterMfr) params.manufacturer_id = filterMfr;
    const data = await api.getProducts(params);
    setProducts(data);
    setLoading(false);
  };

  useEffect(() => { load(); }, [search, filterCategory, filterMfr]);

  const handleCreate = async (data) => {
    await api.createProduct(data);
    setShowForm(false);
    load();
  };

  const handleUpdate = async (data) => {
    await api.updateProduct(editing.id, data);
    setEditing(null);
    load();
  };

  const handleDelete = async (id) => {
    if (!confirm('Delete this product?')) return;
    await api.deleteProduct(id);
    load();
  };

  const fmt = (n) => n != null ? `$${Number(n).toFixed(2)}` : '—';
  const margin = (p) => {
    if (!p.list_price || !p.cost) return '—';
    return `${Math.round(((p.list_price - p.cost) / p.list_price) * 100)}%`;
  };

  // Group by manufacturer
  const byCategory = {};
  products.forEach(p => {
    const key = p.manufacturer_name || 'Unassigned';
    if (!byCategory[key]) byCategory[key] = [];
    byCategory[key].push(p);
  });

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Products</h1>
          <p className="text-gray-500 text-sm">{products.length} active products</p>
        </div>
        <button className="btn-primary" onClick={() => setShowForm(true)}>+ New Product</button>
      </div>

      <div className="flex flex-wrap gap-3 mb-5">
        <input className="input max-w-xs" placeholder="Search products..." value={search} onChange={e => setSearch(e.target.value)} />
        <select className="input w-48" value={filterMfr} onChange={e => setFilterMfr(e.target.value)}>
          <option value="">All Manufacturers</option>
          {manufacturers.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
        <select className="input w-auto" value={filterCategory} onChange={e => setFilterCategory(e.target.value)}>
          <option value="">All Categories</option>
          {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>

      {loading ? (
        <div className="p-8 text-center text-gray-500">Loading...</div>
      ) : products.length === 0 ? (
        <EmptyState icon="📦" title="No products found"
          action={<button className="btn-primary" onClick={() => setShowForm(true)}>+ New Product</button>} />
      ) : (
        <div className="space-y-4">
          {Object.entries(byCategory).sort(([a], [b]) => a.localeCompare(b)).map(([mfrName, prods]) => (
            <div key={mfrName} className="card overflow-hidden">
              <div className="bg-gray-50 px-4 py-2 border-b border-gray-200">
                <h3 className="font-semibold text-gray-700 text-sm">🏭 {mfrName} <span className="font-normal text-gray-400">({prods.length} products)</span></h3>
              </div>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-100">
                    <th className="text-left px-4 py-2.5 font-medium text-gray-500 text-xs">Product</th>
                    <th className="text-left px-4 py-2.5 font-medium text-gray-500 text-xs">Category</th>
                    <th className="text-left px-4 py-2.5 font-medium text-gray-500 text-xs">SKU</th>
                    <th className="text-left px-4 py-2.5 font-medium text-gray-500 text-xs">Unit</th>
                    <th className="text-left px-4 py-2.5 font-medium text-gray-500 text-xs">List Price</th>
                    <th className="text-left px-4 py-2.5 font-medium text-gray-500 text-xs">Margin</th>
                    <th className="px-4 py-2.5"></th>
                  </tr>
                </thead>
                <tbody>
                  {prods.map(p => (
                    <tr key={p.id} className="table-row">
                      <td className="px-4 py-3">
                        <div className="font-medium text-gray-900">{p.name}</div>
                        {p.description && <div className="text-xs text-gray-400 truncate max-w-xs">{p.description}</div>}
                      </td>
                      <td className="px-4 py-3 text-gray-500 text-xs">{p.category}</td>
                      <td className="px-4 py-3 text-gray-500 font-mono text-xs">{p.sku || '—'}</td>
                      <td className="px-4 py-3 text-gray-600">{p.unit}</td>
                      <td className="px-4 py-3 font-medium">{fmt(p.list_price)}</td>
                      <td className="px-4 py-3">
                        <span className={`font-medium ${!p.list_price ? 'text-gray-400' : 'text-green-600'}`}>{margin(p)}</span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex gap-2 justify-end">
                          <button className="text-gray-400 hover:text-brand-600 text-xs" onClick={() => setEditing(p)}>Edit</button>
                          <button className="text-gray-400 hover:text-red-600 text-xs" onClick={() => handleDelete(p.id)}>Delete</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </div>
      )}

      {showForm && (
        <Modal title="New Product" onClose={() => setShowForm(false)}>
          <ProductForm manufacturers={manufacturers} onSubmit={handleCreate} onCancel={() => setShowForm(false)} />
        </Modal>
      )}
      {editing && (
        <Modal title="Edit Product" onClose={() => setEditing(null)}>
          <ProductForm initial={editing} manufacturers={manufacturers} onSubmit={handleUpdate} onCancel={() => setEditing(null)} />
        </Modal>
      )}
    </div>
  );
}
