import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../api';
import { useUser } from '../context/UserContext';
import Modal from '../components/Modal';

// Who can change the areas we represent a manufacturer in.
const AREA_EDIT_ROLES = ['ceo', 'business_developer', 'client_manager', 'manager'];

/** "3 of 10 areas", shown above each manufacturer's name. */
function AreaCoverage({ mfr, divisions, canEdit, onEdit }) {
  const ids = String(mfr.area_ids || '').split(',').map(Number).filter(Boolean);
  const names = divisions.filter(d => ids.includes(d.id)).map(d => d.name.replace(/ Division$/, ''));
  const full = mfr.area_total > 0 && mfr.area_count >= mfr.area_total;
  const label = (
    <>
      <span className={full ? 'text-brand-700' : 'text-gray-900'}>{mfr.area_count}</span>
      <span className="text-gray-400"> of {mfr.area_total} areas</span>
    </>
  );
  const cls = 'font-mono text-[11px] uppercase tracking-[0.08em] mb-1 inline-flex items-center gap-1';
  return canEdit ? (
    <button type="button" onClick={onEdit} title={names.length ? names.join(', ') : 'Not represented in any area yet'} className={`${cls} hover:underline`}>
      {label}<span className="text-brand-600 normal-case tracking-normal font-sans">· edit</span>
    </button>
  ) : (
    <div className={cls} title={names.join(', ')}>{label}</div>
  );
}

function AreasModal({ mfr, divisions, onClose, onSaved }) {
  const [picked, setPicked] = useState(() => new Set(String(mfr.area_ids || '').split(',').map(Number).filter(Boolean)));
  const [busy, setBusy] = useState(false);
  const toggle = (id) => setPicked(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n; });
  async function save() {
    setBusy(true);
    try { await api.setManufacturerAreas(mfr.id, [...picked]); onSaved(); } finally { setBusy(false); }
  }
  return (
    <Modal title={`Areas we represent ${mfr.name} in`} onClose={onClose} size="sm">
      <div className="space-y-1 max-h-80 overflow-y-auto">
        {divisions.map(d => (
          <label key={d.id} className="flex items-center gap-2 px-2 py-1.5 rounded hover:bg-gray-50 text-sm text-gray-800">
            <input type="checkbox" checked={picked.has(d.id)} onChange={() => toggle(d.id)} />
            {d.name.replace(/ Division$/, '')}
            <span className="text-xs text-gray-400">{d.city}</span>
          </label>
        ))}
      </div>
      <div className="flex items-center justify-between mt-4">
        <span className="text-sm text-gray-500">{picked.size} of {divisions.length} areas</span>
        <div className="flex gap-2">
          <button className="btn-secondary" onClick={onClose}>Cancel</button>
          <button className="btn-primary" onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
        </div>
      </div>
    </Modal>
  );
}

export default function Manufacturers() {
  const [manufacturers, setManufacturers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchParams] = useSearchParams();
  const [search, setSearch] = useState(() => searchParams.get('q') || '');
  const { currentUser } = useUser();
  const canEditAreas = AREA_EDIT_ROLES.includes(currentUser?.role);
  const [divisions, setDivisions] = useState([]);
  const [editing, setEditing] = useState(null);

  useEffect(() => {
    load();
    api.getDivisions().then(setDivisions).catch(() => setDivisions([]));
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

      {editing && (
        <AreasModal mfr={editing} divisions={divisions}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); load(); }} />
      )}

      {loading ? (
        <div className="text-center py-12 text-gray-400">Loading...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map(mfr => (
            <div key={mfr.id} className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm hover:shadow-md transition-shadow">
              <div className="flex items-start justify-between mb-3">
                <div>
                  <AreaCoverage mfr={mfr} divisions={divisions} canEdit={canEditAreas} onEdit={() => setEditing(mfr)} />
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
