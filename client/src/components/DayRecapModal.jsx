import { useState, useEffect } from 'react';
import { api } from '../api';
import { useUser } from '../context/UserContext';
import VoiceDictateButton from './VoiceDictateButton';
import Modal from './Modal';

const TYPE_META = {
  operator_call:    { icon: '🍽️', label: 'Operator Call' },
  distributor_call: { icon: '🚚', label: 'Distributor Call' },
  trade_show:       { icon: '🎪', label: 'Trade Show' },
};

const RESULT_LABEL = { pending: 'Pending', sale: 'Sale ✓', no_sale: 'No Sale' };
const RESULT_COLOR = {
  pending:  'bg-gray-100 text-gray-600',
  sale:     'bg-green-100 text-green-700',
  no_sale:  'bg-red-100 text-red-600',
};

// ── Inline editable log card ────────────────────────────────────────────────
function LogCard({ log, index, distributors, onUpdate, onRemove }) {
  const [expanded, setExpanded] = useState(false);
  const meta = TYPE_META[log.type] || { icon: '📋', label: log.type };

  const set = (field, value) => onUpdate(index, { ...log, [field]: value });

  return (
    <div className="border border-gray-200 rounded-xl bg-white shadow-sm overflow-hidden">
      {/* Card header */}
      <div className="flex items-start gap-3 px-4 py-3">
        <span className="text-2xl mt-0.5 flex-shrink-0">{meta.icon}</span>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-blue-50 text-blue-700">
              {meta.label}
            </span>
            <input
              className="text-sm font-semibold text-[#032D60] bg-transparent border-0 border-b border-dashed border-gray-300 focus:border-blue-400 focus:outline-none flex-1 min-w-[120px]"
              value={log.operator_name || ''}
              onChange={e => set('operator_name', e.target.value)}
              placeholder="Operator / Location name"
            />
          </div>
          <div className="flex items-center gap-3 mt-1.5 flex-wrap">
            <input
              type="date"
              className="text-xs text-gray-500 bg-transparent border-0 border-b border-dashed border-gray-200 focus:border-blue-400 focus:outline-none"
              value={log.activity_date || ''}
              onChange={e => set('activity_date', e.target.value)}
            />
            {log.type === 'operator_call' || log.type === 'distributor_call' ? (
              <select
                className="text-xs text-gray-500 bg-transparent border-0 border-b border-dashed border-gray-200 focus:border-blue-400 focus:outline-none"
                value={log.distributor_id || ''}
                onChange={e => set('distributor_id', e.target.value || null)}
              >
                <option value="">No distributor</option>
                {distributors.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            ) : null}
          </div>
        </div>
        <div className="flex items-center gap-1 flex-shrink-0">
          <button
            onClick={() => setExpanded(x => !x)}
            className="text-xs text-gray-400 hover:text-gray-600 px-2 py-1 rounded transition-colors"
          >
            {expanded ? 'Less ▲' : 'Details ▼'}
          </button>
          <button
            onClick={() => onRemove(index)}
            className="text-xs text-red-400 hover:text-red-600 px-2 py-1 rounded transition-colors"
          >
            ✕
          </button>
        </div>
      </div>

      {/* Products summary (always visible) */}
      {!expanded && log.clients?.some(c => c.products?.length > 0) && (
        <div className="px-4 pb-3">
          <div className="flex flex-wrap gap-1.5">
            {log.clients.flatMap(c => c.products || []).map((p, i) => (
              <span key={i} className={`text-xs px-2 py-0.5 rounded-full font-medium ${RESULT_COLOR[p.result] || RESULT_COLOR.pending}`}>
                {p.product_name}{p.weekly_volume ? ` · ${p.weekly_volume} cs` : ''}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Expanded detail editor */}
      {expanded && (
        <div className="border-t border-gray-100 px-4 py-3 space-y-3 bg-gray-50">
          {/* Notes */}
          <div>
            <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Notes</label>
            <textarea
              className="w-full mt-1 text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:border-blue-400 bg-white resize-none"
              rows={3}
              value={log.notes || ''}
              onChange={e => set('notes', e.target.value)}
              placeholder="What happened, outcomes, follow-ups…"
            />
          </div>

          {/* Clients + products */}
          {log.clients?.length > 0 && (
            <div>
              <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Products Presented</label>
              <div className="mt-1 space-y-2">
                {log.clients.map((client, ci) => (
                  <div key={ci} className="rounded-lg border border-gray-200 bg-white px-3 py-2">
                    <p className="text-xs font-semibold text-[#032D60] mb-1">{client.client_name}</p>
                    {client.products?.map((p, pi) => (
                      <div key={pi} className="flex items-center gap-2 py-1 border-t border-gray-100 first:border-0">
                        <span className="text-xs text-gray-700 flex-1">{p.product_name}</span>
                        <select
                          className="text-xs border border-gray-200 rounded px-1 py-0.5 bg-white"
                          value={p.result || 'pending'}
                          onChange={e => {
                            const updated = log.clients.map((c, cIdx) =>
                              cIdx !== ci ? c : {
                                ...c,
                                products: c.products.map((pr, pIdx) =>
                                  pIdx !== pi ? pr : { ...pr, result: e.target.value }
                                ),
                              }
                            );
                            set('clients', updated);
                          }}
                        >
                          <option value="pending">Pending</option>
                          <option value="sale">Sale ✓</option>
                          <option value="no_sale">No Sale</option>
                        </select>
                        <input
                          type="number"
                          min="0"
                          className="text-xs border border-gray-200 rounded px-1 py-0.5 w-16 bg-white"
                          value={p.weekly_volume || ''}
                          placeholder="cs/wk"
                          onChange={e => {
                            const updated = log.clients.map((c, cIdx) =>
                              cIdx !== ci ? c : {
                                ...c,
                                products: c.products.map((pr, pIdx) =>
                                  pIdx !== pi ? pr : { ...pr, weekly_volume: e.target.value }
                                ),
                              }
                            );
                            set('clients', updated);
                          }}
                        />
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Main modal ───────────────────────────────────────────────────────────────
export default function DayRecapModal({ onClose, onSaved }) {
  const { currentUser } = useUser();

  // Reference data
  const [accounts, setAccounts] = useState([]);
  const [distributors, setDistributors] = useState([]);
  const [manufacturers, setManufacturers] = useState([]);
  const [products, setProducts] = useState([]);

  // UI state
  const [recap, setRecap] = useState('');
  const [step, setStep] = useState('input'); // 'input' | 'review'
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [logs, setLogs] = useState([]);
  const [error, setError] = useState('');

  // Load reference data once
  useEffect(() => {
    Promise.all([
      api.getAccounts(),
      api.getDistributors(),
      api.getManufacturers(),
      api.getProducts(),
    ]).then(([accts, dists, mfrs, prods]) => {
      setAccounts(Array.isArray(accts) ? accts : []);
      setDistributors(Array.isArray(dists) ? dists : []);
      setManufacturers(Array.isArray(mfrs) ? mfrs : []);
      setProducts(Array.isArray(prods) ? prods : []);
    }).catch(() => {});
  }, []);

  const handleParse = async () => {
    if (!recap.trim()) return;
    setParsing(true);
    setError('');
    try {
      const today = new Date().toISOString().slice(0, 10);
      const result = await api.parseSalesDayRecap({
        recap,
        accounts: accounts.map(a => ({ id: a.id, name: a.name })),
        distributors: distributors.map(d => ({ id: d.id, name: d.name })),
        manufacturers: manufacturers.map(m => ({ id: m.id, name: m.name })),
        products: products.map(p => ({ name: p.name })),
        today,
      });

      if (!result.logs?.length) {
        setError('No calls found in your recap. Try adding more detail about who you visited.');
        return;
      }

      setLogs(result.logs.map((l, i) => ({ ...l, _key: i })));
      setStep('review');
    } catch (e) {
      setError(e.message || 'AI parsing failed. Please try again.');
    } finally {
      setParsing(false);
    }
  };

  const updateLog = (index, updated) => {
    setLogs(prev => prev.map((l, i) => i === index ? updated : l));
  };

  const removeLog = (index) => {
    setLogs(prev => prev.filter((_, i) => i !== index));
  };

  const handleSaveAll = async () => {
    if (!logs.length) return;
    setSaving(true);
    setError('');
    try {
      await Promise.all(logs.map(log =>
        api.createSalesLog({
          user_id: currentUser?.id,
          type: log.type,
          operator_name: log.operator_name || '',
          activity_date: log.activity_date,
          distributor_id: log.distributor_id || null,
          manufacturer_id: log.manufacturer_id || null,
          stage: log.stage || 'complete',
          notes: log.notes || '',
          clients: (log.clients || []).map((c, i) => ({
            client_number: i + 1,
            client_name: c.client_name,
            products: (c.products || []).map(p => ({
              product_name: p.product_name,
              result: p.result || 'pending',
              weekly_volume: p.weekly_volume !== '' && p.weekly_volume != null ? Number(p.weekly_volume) : '',
              loss_reason: '',
            })),
          })),
        })
      ));
      onSaved?.();
      onClose();
    } catch (e) {
      setError(e.message || 'Failed to save. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title="Recap My Day"
      onClose={onClose}
      size="lg"
    >
      {step === 'input' && (
        <div className="space-y-4">
          <p className="text-sm text-gray-500">
            Tell me about every call you made today — who you visited, what you showed, what happened.
            Speak naturally or type it out. AI will create individual log entries for each stop.
          </p>

          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-semibold text-gray-600 uppercase tracking-wider">Your recap</label>
              <VoiceDictateButton onTranscript={text => setRecap(r => r ? r + ' ' + text : text)} />
            </div>
            <textarea
              className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-blue-400 resize-none"
              rows={8}
              placeholder="e.g. This morning I stopped by Golden Fork Restaurant on Michigan Ave, talked to Chef Maria about the new Kraft Heinz pasta sauce line — she loved it, agreed to add two SKUs at about 3 cases a week each. Then I swung by Metro Hotel and spoke with their F&B director about the Impossible Burger program, no decision yet, following up Thursday. After lunch I met with my Gordon Food Service rep Dave and went over the Q2 push for Tyson, he committed to featuring it in their April promo..."
              value={recap}
              onChange={e => setRecap(e.target.value)}
              autoFocus
            />
          </div>

          {error && (
            <p className="text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2">{error}</p>
          )}

          <div className="flex justify-end gap-3 pt-1">
            <button
              className="px-4 py-2 text-sm font-medium text-gray-600 hover:text-gray-800 transition-colors"
              onClick={onClose}
            >
              Cancel
            </button>
            <button
              onClick={handleParse}
              disabled={parsing || !recap.trim()}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-semibold text-white transition-colors disabled:opacity-50"
              style={{ background: parsing || !recap.trim() ? '#9CA3AF' : '#0176D3' }}
            >
              {parsing ? (
                <>
                  <svg className="animate-spin w-4 h-4" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                  Parsing…
                </>
              ) : (
                <>✨ Parse with AI</>
              )}
            </button>
          </div>
        </div>
      )}

      {step === 'review' && (
        <div className="space-y-4">
          <p className="text-sm text-gray-500">
            Found <strong>{logs.length} call{logs.length !== 1 ? 's' : ''}</strong>. Review and edit before saving — tap <em>Details</em> to expand any entry.
          </p>

          <div className="space-y-3 max-h-[55vh] overflow-y-auto pr-1">
            {logs.map((log, i) => (
              <LogCard
                key={log._key ?? i}
                log={log}
                index={i}
                distributors={distributors}
                onUpdate={updateLog}
                onRemove={removeLog}
              />
            ))}
            {logs.length === 0 && (
              <p className="text-sm text-gray-400 text-center py-4">All entries removed.</p>
            )}
          </div>

          {error && (
            <p className="text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2">{error}</p>
          )}

          <div className="flex items-center justify-between gap-3 pt-1">
            <button
              className="text-sm text-gray-500 hover:text-gray-700 transition-colors"
              onClick={() => { setStep('input'); setError(''); }}
            >
              ← Edit recap
            </button>
            <div className="flex gap-3">
              <button
                className="px-4 py-2 text-sm font-medium text-gray-600 hover:text-gray-800 transition-colors"
                onClick={onClose}
              >
                Cancel
              </button>
              <button
                onClick={handleSaveAll}
                disabled={saving || logs.length === 0}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-semibold text-white transition-colors disabled:opacity-50"
                style={{ background: saving || logs.length === 0 ? '#9CA3AF' : '#059669' }}
              >
                {saving ? (
                  <>
                    <svg className="animate-spin w-4 h-4" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                    Saving…
                  </>
                ) : (
                  `Save ${logs.length} Log${logs.length !== 1 ? 's' : ''}`
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}
