import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useUser } from '../context/UserContext';
import DayRecapModal from '../components/DayRecapModal';
import RecapInbox, { useRecapInbox } from '../components/RecapInbox';
import RecapChannels from '../components/RecapChannels';

/** Recap My Day home: start a recap, review what came in by email/text, see what was logged. */
export default function Recaps() {
  const { currentUser } = useUser();
  const [refreshKey, setRefreshKey] = useState(0);
  const { items, loading } = useRecapInbox(refreshKey);
  const [modal, setModal] = useState(null); // { item, autoVoice }
  const [recent, setRecent] = useState([]);

  useEffect(() => {
    if (!currentUser?.id) return;
    api.getRecaps({ user_id: currentUser.id, status: 'saved', limit: 10 })
      .then(d => setRecent(Array.isArray(d) ? d : []))
      .catch(() => {});
  }, [currentUser?.id, refreshKey]);

  const refresh = () => setRefreshKey(k => k + 1);

  return (
    <div className="p-4 md:p-6 max-w-3xl mx-auto space-y-6">
      {modal && (
        <DayRecapModal
          initialItem={modal.item}
          autoVoice={modal.autoVoice}
          onClose={() => { setModal(null); refresh(); }}
          onSaved={refresh}
        />
      )}

      <div className="bg-[#032D60] text-white rounded-2xl p-5 md:p-6">
        <h1 className="text-xl font-bold">Recap My Day</h1>
        <p className="text-sm text-blue-200 mt-1">
          Tell the CRM about every call at once. AI writes the logs; you check them and save.
        </p>
        <div className="flex flex-wrap gap-3 mt-4">
          <button
            onClick={() => setModal({ item: null, autoVoice: true })}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-white text-[#032D60] text-sm font-bold"
          >
            🎙️ Talk through my day
          </button>
          <button
            onClick={() => setModal({ item: null, autoVoice: false })}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-white/30 text-white text-sm font-semibold"
          >
            ⌨️ Type it instead
          </button>
        </div>
      </div>

      <section>
        <h2 className="text-sm font-bold text-[#032D60] uppercase tracking-wider mb-2">
          Waiting for review {items.length > 0 && <span className="ml-1 text-xs bg-red-600 text-white rounded-full px-2 py-0.5">{items.length}</span>}
        </h2>
        <RecapInbox items={items} loading={loading} onReview={item => setModal({ item, autoVoice: false })} />
      </section>

      <RecapChannels />

      {recent.length > 0 && (
        <section>
          <h2 className="text-sm font-bold text-[#032D60] uppercase tracking-wider mb-2">Recently logged from recaps</h2>
          <div className="bg-white rounded-xl border divide-y" style={{ borderColor: '#DDDBDA' }}>
            {recent.map(r => (
              <div key={r.id} className="px-4 py-2.5 text-sm flex items-center justify-between gap-3">
                <span className="truncate text-gray-700">{r.logs.map(l => l.operator_name).filter(Boolean).join(', ') || r.raw_text.slice(0, 60)}</span>
                <span className="text-xs text-gray-400 flex-shrink-0">{r.logs.length} log{r.logs.length === 1 ? '' : 's'}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      <p className="text-xs text-gray-500 text-center">
        Need to log one call in detail?{' '}
        <Link className="text-[#0176D3] font-semibold" to="/sales-logs/new?type=operator_call">Operator call</Link>{' · '}
        <Link className="text-[#0176D3] font-semibold" to="/sales-logs/new?type=distributor_call">Distributor call</Link>{' · '}
        <Link className="text-[#0176D3] font-semibold" to="/sales-logs/new?type=trade_show">Trade show</Link>
      </p>
    </div>
  );
}
