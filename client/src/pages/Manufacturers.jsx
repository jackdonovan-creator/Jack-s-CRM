import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../api';

export default function Manufacturers() {
  const [manufacturers, setManufacturers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchParams] = useSearchParams();
  const [search, setSearch] = useState(() => searchParams.get('q') || '');

  useEffect(() => {
    load();
  }, []);

  async function load() {
    setLoading(true);
    try {
      const data = await api.getManufacturers();
      setManufacturers(data);
    } finally {
      setLoading(false);
    }
  }

  const filtered = manufacturers.filter(m =>
    !search || m.name.toLowerCase().includes(search.toLowerCase()) ||
    (m.contact_name || '').toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="p-6">
      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight text-gray-900">Manufacturers</h1>
        <p className="text-sm text-gray-500 mt-1">The product lines we represent</p>
      </div>

      <div className="mb-4">
        <input
          className="input w-64"
          placeholder="Search manufacturers..."
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
      </div>

      {loading ? (
        <div className="text-center py-12 text-gray-400">Loading...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map(mfr => (
            <div key={mfr.id} className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm hover:shadow-md transition-shadow">
              <div className="flex items-start justify-between mb-3">
                <div>
                  <h3 className="font-semibold text-gray-900">{mfr.name}</h3>
                  {mfr.contact_name && (
                    <p className="text-sm text-gray-500">{mfr.contact_name}</p>
                  )}
                </div>
                <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${mfr.active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                  {mfr.active ? 'Active' : 'Inactive'}
                </span>
              </div>

              <div className="space-y-1 text-sm text-gray-600 mb-3">
                {mfr.contact_email && <p>📧 {mfr.contact_email}</p>}
                {mfr.contact_phone && <p>📞 {mfr.contact_phone}</p>}
                {mfr.website && (
                  <p>🌐 <a href={mfr.website} target="_blank" rel="noreferrer" className="text-brand-600 hover:underline">{mfr.website.replace(/^https?:\/\//, '')}</a></p>
                )}
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-gray-100">
                <span className="text-sm font-medium text-brand-600">{mfr.product_count} products</span>
              </div>

              {mfr.notes && (
                <p className="mt-3 text-xs text-gray-400 line-clamp-2">{mfr.notes}</p>
              )}
            </div>
          ))}

          {filtered.length === 0 && (
            <div className="col-span-3 text-center py-12 text-gray-400">
              No manufacturers found
            </div>
          )}
        </div>
      )}
    </div>
  );
}
