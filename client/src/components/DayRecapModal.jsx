import { useState, useEffect, useCallback } from 'react';
import { localToday } from '../lib/dates';
import { api } from '../api';
import { useUser } from '../context/UserContext';
import VoiceDictateButton from './VoiceDictateButton';
import Modal from './Modal';
import { announceRecapsChanged } from './RecapInbox';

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

      {!expanded && log.follow_up && (
        <p className="px-4 pb-2 -mt-1 text-xs text-amber-700">↪ {log.follow_up}</p>
      )}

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

          {/* Follow-up */}
          <div>
            <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Next step</label>
            <input
              className="w-full mt-1 text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:border-blue-400 bg-white"
              value={log.follow_up || ''}
              onChange={e => set('follow_up', e.target.value)}
              placeholder="e.g. Drop off samples Thursday"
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
const SOURCE_LABEL = { app: 'typed', voice: 'dictated', email: 'emailed', sms: 'texted' };

/**
 * Recap My Day: the main way activity gets into the CRM.
 *
 * Props:
 *   onClose, onSaved
 *   initialItem  — an inbox item (e.g. a recap that came in by email or text) to review
 *   autoVoice    — start the microphone as soon as the modal opens
 */
export default function DayRecapModal({ onClose, onSaved, initialItem = null, autoVoice = false }) {
  const { currentUser } = useUser();

  const [distributors, setDistributors] = useState([]);

  const [item, setItem] = useState(initialItem);
  const [recap, setRecap] = useState(initialItem?.raw_text || '');
  const [usedVoice, setUsedVoice] = useState(false);
  const [listening, setListening] = useState(false);
  const [step, setStep] = useState(initialItem?.status === 'ready' ? 'review' : 'input');
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [logs, setLogs] = useState(() => (initialItem?.logs || []).map((l, i) => ({ ...l, _key: i })));
  const [error, setError] = useState(initialItem?.status === 'failed' ? (initialItem.error || 'The AI could not read this recap.') : '');

  useEffect(() => {
    api.getDistributors().then(d => setDistributors(Array.isArray(d) ? d : [])).catch(() => {});
  }, []);

  const appendTranscript = useCallback((text) => {
    setUsedVoice(true);
    setRecap(r => (r ? r + ' ' + text : text));
  }, []);

  const showResult = (result) => {
    setItem(result);
    if (result.status === 'failed') {
      setError(result.error || 'The AI could not read this recap. Your text is saved; try again.');
      return;
    }
    if (!result.logs?.length) {
      setError('No calls found in your recap. Try adding who you visited and what you showed.');
      return;
    }
    setLogs(result.logs.map((l, i) => ({ ...l, _key: i })));
    setStep('review');
  };

  const handleParse = async () => {
    if (!recap.trim()) return;
    setParsing(true);
    setError('');
    try {
      // If the text changed since the stored recap (or there is none), store a new one.
      const result = item && item.raw_text === recap.trim()
        ? await api.retryRecap(item.id, { today: localToday() })
        : await api.createRecap({
            user_id: currentUser?.id,
            text: recap,
            source: usedVoice ? 'voice' : 'app',
            today: localToday(),
          });
      if (item && result.id !== item.id && item.status !== 'saved') {
        api.dismissRecap(item.id).catch(() => {}); // replaced by the edited version
      }
      announceRecapsChanged();
      showResult(result);
    } catch (e) {
      setError(e.message || 'AI parsing failed. Please try again.');
    } finally {
      setParsing(false);
    }
  };

  const updateLog = (index, updated) => setLogs(prev => prev.map((l, i) => (i === index ? updated : l)));
  const removeLog = (index) => setLogs(prev => prev.filter((_, i) => i !== index));

  const handleSaveAll = async () => {
    if (!logs.length || !item) return;
    setSaving(true);
    setError('');
    try {
      await api.saveRecap(item.id, {
        user_id: item.user_id || currentUser?.id,
        logs: logs.map(({ _key, ...l }) => l),
      });
      announceRecapsChanged();
      onSaved?.();
      onClose();
    } catch (e) {
      setError(e.message || 'Failed to save. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleDiscard = async () => {
    if (item && item.status !== 'saved') {
      try { await api.dismissRecap(item.id); } catch { /* already gone */ }
    }
    announceRecapsChanged();
    onSaved?.();
    onClose();
  };

  const Spinner = () => (
    <svg className="animate-spin w-4 h-4" fill="none" viewBox="0 0 24 24">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
    </svg>
  );

  return (
    <Modal title="Recap My Day" onClose={onClose} size="lg">
      {item && item.source && item.source !== 'app' && item.source !== 'voice' && (
        <p className="text-xs text-gray-500 mb-3">
          {item.source === 'email' ? '✉️' : '💬'} You {SOURCE_LABEL[item.source]} this
          {item.subject ? <> (“{item.subject}”)</> : null}. Check the calls below, then save.
        </p>
      )}

      {step === 'input' && (
        <div className="space-y-4">
          <p className="text-sm text-gray-600">
            Talk through your day: who you saw, what you showed, what happened and what's next.
            AI turns it into one log per stop for you to check.
          </p>

          <VoiceDictateButton size="lg" autoStart={autoVoice} onTranscript={appendTranscript} onListeningChange={setListening} />

          <div>
            <label className="text-xs font-semibold text-gray-600 uppercase tracking-wider">Your recap</label>
            <textarea
              className="w-full mt-1 border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-blue-400 resize-none"
              rows={7}
              placeholder="e.g. Stopped by Golden Fork, Chef Maria loved the Kraft Heinz pasta sauce and is adding two SKUs at about 3 cases a week each. Metro Hotel F&B director wants to think about the Impossible Burger program, following up Thursday. Met Dave at GFS about the Q2 Tyson push, he'll feature it in the April promo."
              value={recap}
              onChange={e => setRecap(e.target.value)}
            />
          </div>

          {error && <p className="text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2">{error}</p>}

          <div className="flex items-center justify-between gap-3 pt-1">
            {item && item.status !== 'saved' ? (
              <button className="text-sm text-gray-500 hover:text-red-600 transition-colors" onClick={handleDiscard}>
                Discard recap
              </button>
            ) : <span />}
            <div className="flex gap-3">
              <button className="px-4 py-2 text-sm font-medium text-gray-600 hover:text-gray-800 transition-colors" onClick={onClose}>
                {item ? 'Close' : 'Cancel'}
              </button>
              <button
                onClick={handleParse}
                disabled={parsing || listening || !recap.trim()}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-semibold text-white transition-colors disabled:opacity-50"
                style={{ background: parsing || listening || !recap.trim() ? '#9CA3AF' : '#0176D3' }}
              >
                {parsing ? <><Spinner /> Drafting your calls…</> : <>✨ Draft my calls</>}
              </button>
            </div>
          </div>
        </div>
      )}

      {step === 'review' && (
        <div className="space-y-4">
          <p className="text-sm text-gray-500">
            Found <strong>{logs.length} call{logs.length !== 1 ? 's' : ''}</strong>. Fix anything that's off, then save. Tap <em>Details</em> for notes and products.
          </p>

          <div className="space-y-3 max-h-[55vh] overflow-y-auto pr-1">
            {logs.map((log, i) => (
              <LogCard key={log._key ?? i} log={log} index={i} distributors={distributors} onUpdate={updateLog} onRemove={removeLog} />
            ))}
            {logs.length === 0 && <p className="text-sm text-gray-400 text-center py-4">All entries removed.</p>}
          </div>

          {error && <p className="text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2">{error}</p>}

          <div className="flex items-center justify-between gap-3 pt-1">
            <button className="text-sm text-gray-500 hover:text-gray-700 transition-colors" onClick={() => { setStep('input'); setError(''); }}>
              ← Edit recap
            </button>
            <div className="flex gap-3">
              <button className="px-4 py-2 text-sm font-medium text-gray-600 hover:text-gray-800 transition-colors" onClick={onClose}>
                Later
              </button>
              <button
                onClick={handleSaveAll}
                disabled={saving || logs.length === 0}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-semibold text-white transition-colors disabled:opacity-50"
                style={{ background: saving || logs.length === 0 ? '#9CA3AF' : '#059669' }}
              >
                {saving ? <><Spinner /> Saving…</> : `Save ${logs.length} Log${logs.length !== 1 ? 's' : ''}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}
