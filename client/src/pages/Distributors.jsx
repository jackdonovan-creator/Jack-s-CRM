import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../api';

export default function Distributors() {
  const [distributors, setDistributors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchParams] = useSearchParams();
  const [search, setSearch] = useState(() => searchParams.get('q') || '');

  useEffect(() => { load(); }, []);

  async function load() {
    setLoading(true);
    try {
      setDistributors(await api.getDistributors());
    } finally {
      setLoading(false);
    }
  }

  const filtered = distributors.filter(d =>
    !search || d.name.toLowerCase().includes(search.toLowerCase()) ||
    (d.territory || '').toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="p-6">
      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight text-gray-900">Distributors</h1>
        <p className="text-sm text-gray-500 mt-1">Sysco, US Foods, and other delivery partners</p>
      </div>

      <div className="mb-4">
        <input className="input w-64" placeholder="Search distributors..." value={search} onChange={e => setSearch(e.target.value)} />
      </div>

      {loading ? (
        <div className="text-center py-12 text-gray-400">Loading...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map(dist => (
            <div key={dist.id} className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm hover:shadow-md transition-shadow">
              <div className="flex items-start justify-between mb-3">
                <div>
                  <h3 className="font-semibold text-gray-900 text-lg">{dist.name}</h3>
                  {dist.territory && <p className="text-sm text-gray-500">{dist.territory}</p>}
                </div>
                <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${dist.active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                  {dist.active ? 'Active' : 'Inactive'}
                </span>
              </div>

              <div className="space-y-1 text-sm text-gray-600 mb-3">
                {dist.contact_name && <p>👤 {dist.contact_name}</p>}
                {dist.contact_email && <p>📧 {dist.contact_email}</p>}
                {dist.contact_phone && <p>📞 {dist.contact_phone}</p>}
                {(dist.city || dist.state) && <p>📍 {[dist.city, dist.state].filter(Boolean).join(', ')}</p>}
              </div>

              <div className="flex items-center gap-4 pt-3 border-t border-gray-100">
                <span className="text-sm text-gray-600"><span className="font-semibold text-gray-900">{dist.account_count}</span> operators</span>
                <span className="text-sm text-gray-600"><span className="font-semibold text-gray-900">{dist.trade_show_count}</span> trade shows</span>
              </div>

              {dist.notes && (
                <p className="mt-3 text-xs text-gray-400 line-clamp-2">{dist.notes}</p>
              )}
            </div>
          ))}

          {filtered.length === 0 && (
            <div className="col-span-2 text-center py-12 text-gray-400">No distributors found</div>
          )}
        </div>
      )}
    </div>
  );
}
