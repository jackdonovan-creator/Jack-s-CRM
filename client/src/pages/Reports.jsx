import { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { api } from '../api';
import { useUser } from '../context/UserContext';

const PERIODS = [
  { value: '', label: 'All Time' },
  { value: '2026', label: '2026' },
  { value: '2026-01', label: 'Jan 2026' },
  { value: '2026-02', label: 'Feb 2026' },
  { value: '2026-03', label: 'Mar 2026' },
  { value: '2025', label: '2025' },
];

const STAGES = [
  { value: 'planning',   label: 'Planning',     bg: 'bg-gray-100',   text: 'text-gray-700',  activeBg: 'bg-gray-500',   activeText: 'text-white' },
  { value: 'in_process', label: 'In Progress',  bg: 'bg-blue-50',    text: 'text-blue-700',  activeBg: 'bg-blue-600',   activeText: 'text-white' },
  { value: 'won',        label: 'Won',          bg: 'bg-green-50',   text: 'text-green-700', activeBg: 'bg-green-600',  activeText: 'text-white' },
  { value: 'lost',       label: 'Lost',         bg: 'bg-red-50',     text: 'text-red-600',   activeBg: 'bg-red-500',    activeText: 'text-white' },
];

const STAGE_MAP = Object.fromEntries(STAGES.map(s => [s.value, s]));

const CAMPAIGN_STATUSES = ['draft', 'scheduled', 'sent'];

// `embedded`: shown inside a rep's Communication Hub, where reps build reports for their clients too.
export default function Reports({ embedded = false }) {
  const location = useLocation();
  const { currentUser } = useUser();
  const isManager = currentUser?.role === 'manager' || currentUser?.role === 'ceo';
  const canBuildDeck = isManager || embedded;
  const [manufacturers, setManufacturers] = useState([]);
  const [selectedMfr, setSelectedMfr] = useState('');
  const [period, setPeriod] = useState('2026');
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);
  const [generatingReport, setGeneratingReport] = useState(false);
  const [reportError, setReportError] = useState('');

  // Simple inline edit state for campaigns & trade shows
  const [editKey, setEditKey] = useState(null);
  const [editForm, setEditForm] = useState({});
  const [saving, setSaving] = useState(false);

  // Rich inline edit state for opportunities
  const [expandedOppId, setExpandedOppId] = useState(null);
  const [oppDetail, setOppDetail] = useState(null);
  const [oppDetailLoading, setOppDetailLoading] = useState(false);
  const [oppEditForm, setOppEditForm] = useState({});
  const [addProdForm, setAddProdForm] = useState({ product_id: '', quantity: 1 });
  const [addingProd, setAddingProd] = useState(false);

  useEffect(() => {
    api.getManufacturers({ active: 'true' }).then(data => {
      setManufacturers(data);
      const navId = location.state?.manufacturer_id;
      if (navId) setSelectedMfr(String(navId));
      else if (data.length > 0) setSelectedMfr(String(data[0].id));
    });
  }, []);

  useEffect(() => { if (selectedMfr) loadReport(); }, [selectedMfr, period]);

  async function handleGenerateReport() {
    if (!selectedMfr) return;
    setGeneratingReport(true);
    setReportError('');
    try {
      const blob = await api.generateManufacturerReport(selectedMfr, period || undefined, '');
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const mfrName = manufacturers.find(m => String(m.id) === selectedMfr)?.name || 'Report';
      a.href = url;
      a.download = `${mfrName.replace(/[^a-z0-9]/gi, '_')}_Client_Report_${new Date().toISOString().slice(0, 10)}.pptx`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setReportError(e.message);
    } finally {
      setGeneratingReport(false);
    }
  }

  async function loadReport() {
    setLoading(true);
    setEditKey(null);
    setExpandedOppId(null);
    try {
      const params = {};
      if (period) params.period = period;
      setReport(await api.getManufacturerReport(selectedMfr, params));
    } catch { setReport(null); }
    finally { setLoading(false); }
  }

  // ── Campaign / Trade Show simple edit ─────────────────────────────────────
  function startEdit(key, defaults) { setEditKey(key); setEditForm(defaults); }
  function cancelEdit() { setEditKey(null); setEditForm({}); }

  async function saveCampaign(id) {
    setSaving(true);
    try { await api.updateCampaign(id, editForm); await loadReport(); }
    catch (e) { alert(e.message); } finally { setSaving(false); }
  }

  async function saveTradeShow(id) {
    setSaving(true);
    try { await api.updateTradeShow(id, editForm); await loadReport(); }
    catch (e) { alert(e.message); } finally { setSaving(false); }
  }

  // ── Opportunity rich edit ──────────────────────────────────────────────────
  async function openOpp(o) {
    if (expandedOppId === o.id) { setExpandedOppId(null); setOppDetail(null); return; }
    setExpandedOppId(o.id);
    // Stage is derived from products — not included in the editable form
    setOppEditForm({ title: o.title, annual_cases: o.annual_cases || '', expected_close_date: o.expected_close_date || '', notes: o.notes || '', account_id: o.account_id, contact_id: o.contact_id });
    setAddProdForm({ product_id: '', quantity: 1 });
    setOppDetailLoading(true);
    try { setOppDetail(await api.getOpportunity(o.id)); }
    catch { setOppDetail(null); } finally { setOppDetailLoading(false); }
  }

  async function refreshOppDetail() {
    if (!expandedOppId) return;
    try { setOppDetail(await api.getOpportunity(expandedOppId)); }
    catch { /* ignore */ }
  }

  async function saveOpp() {
    setSaving(true);
    try { await api.updateOpportunity(expandedOppId, oppEditForm); await loadReport(); setExpandedOppId(null); }
    catch (e) { alert(e.message); } finally { setSaving(false); }
  }

  async function setProductStage(productRowId, newStage) {
    try {
      const result = await api.updateOpportunityProduct(expandedOppId, productRowId, { stage: newStage });
      // Refresh product list in panel without closing it
      const detail = await api.getOpportunity(expandedOppId);
      setOppDetail(detail);
      // Update derived stage badge on the summary row without reloading everything
      if (result.derivedStage) {
        setReport(r => ({
          ...r,
          opportunities: r.opportunities.map(o =>
            o.id === expandedOppId ? { ...o, stage: result.derivedStage } : o
          ),
        }));
      }
    } catch (e) { alert(e.message); }
  }

  async function removeProduct(productRowId) {
    try { await api.deleteOpportunityProduct(expandedOppId, productRowId); await refreshOppDetail(); }
    catch (e) { alert(e.message); }
  }

  async function addProduct() {
    if (!addProdForm.product_id) return;
    const product = report.products.find(p => String(p.id) === String(addProdForm.product_id));
    setAddingProd(true);
    try {
      await api.addOpportunityProduct(expandedOppId, {
        product_id: addProdForm.product_id,
        quantity: addProdForm.quantity || 1,
        unit_price: product?.list_price || 0,
      });
      setAddProdForm({ product_id: '', quantity: 1 });
      await refreshOppDetail();
    } catch (e) { alert(e.message); } finally { setAddingProd(false); }
  }

  const ef = (key, form, setForm) => ({
    value: form[key] ?? '',
    onChange: e => setForm(f => ({ ...f, [key]: e.target.value })),
  });

  function fld(label, children) {
    return (
      <div className="flex flex-col gap-0.5">
        <label className="text-xs font-medium text-gray-500">{label}</label>
        {children}
      </div>
    );
  }

  return (
    <div className={embedded ? '' : 'p-6'}>
      <div className={`flex items-center justify-between ${embedded ? 'mb-4' : 'mb-6'}`}>
        <div>
          {!embedded && <h1 className="text-2xl font-semibold tracking-tight text-gray-900">Client Reports</h1>}
          <p className={`text-sm text-gray-500 ${embedded ? '' : 'mt-1'}`}>Pipeline, campaign & trade show summary by manufacturer</p>
        </div>
        <div className="flex items-center gap-2">
          {report && canBuildDeck && (
            <button
              onClick={handleGenerateReport}
              disabled={generatingReport}
              className="btn-primary disabled:opacity-60"
              title="Generate PowerPoint client report using Claude AI"
            >
              {generatingReport ? '⏳ Generating…' : '📊 Claude Report'}
            </button>
          )}
          {report && (
            <button onClick={() => window.print()} className="btn-secondary">🖨️ Print / Export</button>
          )}
        </div>
        {reportError && <p className="text-sm text-red-500 mt-1">{reportError}</p>}
      </div>

      <div className="flex gap-3 mb-6">
        <select className="input w-64" value={selectedMfr} onChange={e => setSelectedMfr(e.target.value)}>
          <option value="">— Select manufacturer —</option>
          {manufacturers.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
        <select className="input w-40" value={period} onChange={e => setPeriod(e.target.value)}>
          {PERIODS.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
        </select>
      </div>

      {loading && <div className="text-center py-12 text-gray-400">Loading report...</div>}
      {!loading && !report && selectedMfr && <div className="text-center py-12 text-gray-400">No data found for this manufacturer</div>}
      {!loading && !selectedMfr && <div className="text-center py-12 text-gray-400">Select a manufacturer above to generate a report</div>}

      {!loading && report && (
        <div className="space-y-6" id="report-content">

          {/* Report header */}
          <div className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-xl font-bold text-gray-900">{report.manufacturer.name}</h2>
                <p className="text-gray-500 text-sm mt-1">Activity Report — {PERIODS.find(p => p.value === report.period)?.label || 'All Time'}</p>
                {report.manufacturer.contact_name && <p className="text-sm text-gray-500 mt-1">Contact: {report.manufacturer.contact_name} · {report.manufacturer.contact_email}</p>}
              </div>
              <p className="text-sm text-gray-400">Generated {new Date().toLocaleDateString()}</p>
            </div>
          </div>

          {/* Summary stats */}
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            {[
              { label: 'Opportunities', value: report.opportunities?.length ?? 0, icon: '📈', color: 'bg-blue-50 text-blue-700',
                sub: (() => { const won = report.opportunities?.filter(o => o.stage === 'won').length ?? 0; return won ? `${won} won` : null; })() },
              { label: 'Email Campaigns', value: report.summary.total_campaigns, icon: '📧', color: 'bg-purple-50 text-purple-700', sub: `${report.summary.total_campaign_recipients} recipients` },
              { label: 'Trade Shows', value: report.summary.total_trade_shows, icon: '🎪', color: 'bg-orange-50 text-orange-700', sub: `${report.summary.total_trade_show_attendees} attendees` },
              { label: 'Distributor Presentations', value: report.summary.total_distributor_presentations ?? 0, icon: '📊', color: 'bg-indigo-50 text-indigo-700' },
              { label: 'Operators Reached', value: report.summary.unique_operators_reached, icon: '🏢', color: 'bg-green-50 text-green-700' },
            ].map(({ label, value, icon, color, sub }) => (
              <div key={label} className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm">
                <div className={`inline-flex items-center justify-center w-10 h-10 rounded-full text-xl mb-2 ${color}`}>{icon}</div>
                <p className="text-3xl font-bold text-gray-900">{value}</p>
                <p className="text-sm text-gray-500">{label}</p>
                {sub && <p className="text-xs text-gray-400">{sub}</p>}
              </div>
            ))}
          </div>

          {/* Product Line */}
          {report.products.length > 0 && (
            <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
              <h3 className="font-semibold text-gray-800 mb-3">Product Line ({report.products.length} items)</h3>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                {report.products.map(p => (
                  <div key={p.id} className="flex items-center gap-2 text-sm">
                    <span className="w-2 h-2 rounded-full bg-brand-400 flex-shrink-0" />
                    <span className="text-gray-700">{p.name}</span>
                    <span className="text-gray-400 text-xs">({p.category})</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ── Pipeline Opportunities ────────────────────────────────────── */}
          {report.opportunities && report.opportunities.length > 0 && (
            <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
              <h3 className="font-semibold text-gray-800 mb-3">Pipeline Opportunities ({report.opportunities.length})</h3>
              <div className="space-y-2">
                {report.opportunities.map(o => {
                  const stage = STAGE_MAP[o.stage] || STAGE_MAP.planning;
                  const isOpen = expandedOppId === o.id;

                  return (
                    <div key={o.id} className={`rounded-lg border transition-colors ${isOpen ? 'border-brand-200 bg-brand-50/30' : 'border-gray-100 hover:border-gray-200'}`}>
                      {/* Summary row — always visible */}
                      <button
                        onClick={() => openOpp(o)}
                        className="w-full text-left p-3 flex items-start gap-3"
                      >
                        <span className={`flex-shrink-0 mt-0.5 text-xs px-2 py-0.5 rounded-full font-medium ${stage.bg} ${stage.text}`}>
                          {stage.label}
                        </span>
                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-gray-800 text-sm">{o.title}</p>
                          <div className="flex flex-wrap gap-3 text-xs text-gray-500 mt-0.5">
                            {o.account_name && <span>🏢 {o.account_name}</span>}
                            {o.products && <span className="text-brand-600">📦 {o.products}</span>}
                            {o.annual_cases && <span>📊 {Number(o.annual_cases).toLocaleString()} cs/yr</span>}
                            {o.expected_close_date && <span>📅 {o.expected_close_date}</span>}
                          </div>
                        </div>
                        <span className="text-gray-400 text-xs flex-shrink-0 mt-1">{isOpen ? '▲' : '▼'}</span>
                      </button>

                      {/* Expanded edit panel */}
                      {isOpen && (
                        <div className="border-t border-brand-100 p-4 space-y-4">
                          {oppDetailLoading ? (
                            <p className="text-sm text-gray-400 text-center py-2">Loading…</p>
                          ) : (
                            <>
                              {/* Core fields */}
                              <div className="grid grid-cols-2 gap-3">
                                {fld('Title', <input type="text" className="input text-sm py-1" {...ef('title', oppEditForm, setOppEditForm)} />)}
                                {fld('Est. Cases / Year', <input type="number" className="input text-sm py-1" {...ef('annual_cases', oppEditForm, setOppEditForm)} />)}
                                {fld('Expected Close Date', <input type="date" className="input text-sm py-1" {...ef('expected_close_date', oppEditForm, setOppEditForm)} />)}
                                {fld('Notes', <input type="text" className="input text-sm py-1" {...ef('notes', oppEditForm, setOppEditForm)} />)}
                              </div>

                              {/* Products with per-product stage gates */}
                              <div>
                                <div className="flex items-center justify-between mb-1.5">
                                  <p className="text-xs font-medium text-gray-500">Products — Stage Gates</p>
                                  <p className="text-xs text-gray-400 italic">Overall stage is derived automatically</p>
                                </div>
                                {oppDetail?.products?.length > 0 ? (
                                  <div className="border border-gray-200 rounded-lg divide-y divide-gray-100 mb-2">
                                    {oppDetail.products.map(pr => {
                                      return (
                                        <div key={pr.id} className="px-3 py-2 text-sm">
                                          <div className="flex items-center justify-between mb-1.5">
                                            <div>
                                              <span className="font-medium text-gray-800">{pr.product_name}</span>
                                              <span className="text-gray-400 text-xs ml-2">{pr.category}</span>
                                              <span className="text-gray-400 text-xs ml-2">· qty {pr.quantity}</span>
                                            </div>
                                            <button onClick={() => removeProduct(pr.id)} className="text-xs text-red-400 hover:text-red-600">Remove</button>
                                          </div>
                                          {/* Per-product stage pills */}
                                          <div className="flex gap-1 flex-wrap">
                                            {STAGES.map(s => (
                                              <button
                                                key={s.value}
                                                onClick={() => setProductStage(pr.id, s.value)}
                                                className={`text-xs px-2 py-0.5 rounded-full font-medium transition-colors ${pr.stage === s.value ? `${s.activeBg} ${s.activeText}` : `${s.bg} ${s.text} hover:opacity-80`}`}
                                              >
                                                {s.label}
                                              </button>
                                            ))}
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </div>
                                ) : (
                                  <p className="text-xs text-gray-400 mb-2">No products added yet</p>
                                )}

                                {/* Add product row */}
                                {report.products.length > 0 && (
                                  <div className="flex gap-2 items-center">
                                    <select
                                      className="input text-sm py-1 flex-1"
                                      value={addProdForm.product_id}
                                      onChange={e => setAddProdForm(f => ({ ...f, product_id: e.target.value }))}
                                    >
                                      <option value="">+ Add product…</option>
                                      {report.products
                                        .filter(p => !oppDetail?.products?.find(pr => pr.product_id === p.id))
                                        .map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                                    </select>
                                    <input
                                      type="number"
                                      min="1"
                                      placeholder="Qty"
                                      className="input text-sm py-1 w-16"
                                      value={addProdForm.quantity}
                                      onChange={e => setAddProdForm(f => ({ ...f, quantity: e.target.value }))}
                                    />
                                    <button
                                      onClick={addProduct}
                                      disabled={!addProdForm.product_id || addingProd}
                                      className="btn-primary text-sm py-1 px-3 disabled:opacity-50"
                                    >Add</button>
                                  </div>
                                )}
                              </div>

                              {/* Save / Cancel */}
                              <div className="flex justify-end gap-2 pt-1 border-t border-brand-100">
                                <button onClick={() => { setExpandedOppId(null); setOppDetail(null); }} className="btn-secondary text-sm py-1 px-3">Cancel</button>
                                <button onClick={saveOpp} disabled={saving} className="btn-primary text-sm py-1 px-3 disabled:opacity-50">{saving ? 'Saving…' : 'Save'}</button>
                              </div>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ── Email Campaigns ───────────────────────────────────────────── */}
          {report.campaigns.length > 0 && (
            <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
              <h3 className="font-semibold text-gray-800 mb-3">Email Campaigns ({report.campaigns.length})</h3>
              <div className="space-y-2">
                {report.campaigns.map(c => {
                  const key = `campaign-${c.id}`;
                  return editKey === key ? (
                    <div key={c.id} className="border border-brand-200 bg-brand-50/40 rounded-lg p-3 space-y-2">
                      <div className="grid grid-cols-2 gap-2">
                        {fld('Status', (
                          <select className="input text-sm py-1" {...ef('status', editForm, setEditForm)}>
                            {CAMPAIGN_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
                          </select>
                        ))}
                        {fld('Sent Date', <input type="date" className="input text-sm py-1" {...ef('sent_date', editForm, setEditForm)} />)}
                      </div>
                      {fld('Name', <input type="text" className="input text-sm py-1" {...ef('name', editForm, setEditForm)} />)}
                      {fld('Subject Line', <input type="text" className="input text-sm py-1" {...ef('subject', editForm, setEditForm)} />)}
                      <div className="flex justify-end gap-2 pt-1">
                        <button onClick={cancelEdit} className="text-xs px-3 py-1 rounded border border-gray-300 bg-white text-gray-600 hover:bg-gray-50">Cancel</button>
                        <button onClick={() => saveCampaign(c.id)} disabled={saving} className="text-xs px-3 py-1 rounded bg-brand-600 text-white hover:bg-brand-700 disabled:opacity-50">{saving ? 'Saving…' : 'Save'}</button>
                      </div>
                    </div>
                  ) : (
                    <div key={c.id} className="flex items-center justify-between border border-gray-100 rounded-lg p-3 group">
                      <div>
                        <p className="font-medium text-sm text-gray-800">{c.name}</p>
                        {c.subject && <p className="text-xs text-gray-500">Subject: {c.subject}</p>}
                      </div>
                      <div className="flex items-center gap-3">
                        <div className="text-right text-xs text-gray-500">
                          <p className={`font-medium ${c.status === 'sent' ? 'text-green-600' : 'text-gray-400'}`}>{c.status}</p>
                          <p>{c.recipient_count} recipients</p>
                          {c.sent_date && <p>{c.sent_date}</p>}
                        </div>
                        <button onClick={() => startEdit(key, { name: c.name, subject: c.subject || '', status: c.status, sent_date: c.sent_date || '' })} className="text-xs text-gray-300 hover:text-brand-500 opacity-0 group-hover:opacity-100 transition-opacity" title="Edit">✏️</button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ── Operators Reached ─────────────────────────────────────────── */}
          {report.uniqueOperators.length > 0 && (
            <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
              <h3 className="font-semibold text-gray-800 mb-3">Operators Reached ({report.uniqueOperators.length})</h3>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                {report.uniqueOperators.map(op => (
                  <div key={op.id} className="flex items-center gap-2 text-sm">
                    <span className="w-2 h-2 rounded-full bg-green-400 flex-shrink-0" />
                    <span className="text-gray-700">{op.name}</span>
                    <span className="text-gray-400 text-xs capitalize">({op.type})</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ── Distributor Presentations ─────────────────────────────────── */}
          {report.distributorPresentations && report.distributorPresentations.length > 0 && (
            <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
              <h3 className="font-semibold text-gray-800 mb-3">Distributor Presentations ({report.distributorPresentations.length})</h3>
              <div className="space-y-3">
                {report.distributorPresentations.map(dp => (
                  <div key={dp.id} className="border border-gray-100 rounded-lg p-3">
                    <div className="flex items-start gap-3">
                      <div className="flex-shrink-0 text-xs text-gray-400 w-24 pt-0.5">{dp.activity_date || '—'}</div>
                      <div className="flex-1">
                        <div className="flex flex-wrap gap-3 text-sm text-gray-700 mb-1">
                          {dp.distributor_ref_name && <span className="font-medium">🚚 {dp.distributor_ref_name}</span>}
                          {dp.presented_to && <span className="text-gray-600">👤 {dp.presented_to}</span>}
                          {dp.rep_name && <span className="text-gray-500 text-xs">Rep: {dp.rep_name}</span>}
                        </div>
                        {dp.clients && dp.clients.length > 0 && (
                          <div className="mt-1.5 space-y-1">
                            {dp.clients.map(c => (
                              <div key={c.id} className="text-xs text-gray-600">
                                <span className="font-medium text-gray-700">{c.client_name}</span>
                                {c.products && c.products.length > 0 && (
                                  <span className="text-gray-400 ml-1">
                                    — {c.products.map(p => p.product_name).join(', ')}
                                  </span>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                        {dp.notes && <p className="text-xs text-gray-400 mt-1 italic">{dp.notes}</p>}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ── Trade Shows ───────────────────────────────────────────────── */}
          {report.tradeShows.length > 0 && (
            <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
              <h3 className="font-semibold text-gray-800 mb-3">Trade Shows ({report.tradeShows.length})</h3>
              <div className="space-y-2">
                {report.tradeShows.map(ts => {
                  const key = `ts-${ts.id}`;
                  return editKey === key ? (
                    <div key={ts.id} className="border border-brand-200 bg-brand-50/40 rounded-lg p-3 space-y-2">
                      <div className="grid grid-cols-2 gap-2">
                        {fld('Date', <input type="date" className="input text-sm py-1" {...ef('show_date', editForm, setEditForm)} />)}
                        {fld('Location / Venue', <input type="text" className="input text-sm py-1" {...ef('location', editForm, setEditForm)} />)}
                      </div>
                      {fld('Show Name', <input type="text" className="input text-sm py-1" {...ef('name', editForm, setEditForm)} />)}
                      {fld('Description', <textarea className="input text-sm py-1" rows={2} {...ef('description', editForm, setEditForm)} />)}
                      {fld('Notes / Outcomes', <textarea className="input text-sm py-1" rows={2} {...ef('notes', editForm, setEditForm)} />)}
                      <div className="flex justify-end gap-2 pt-1">
                        <button onClick={cancelEdit} className="text-xs px-3 py-1 rounded border border-gray-300 bg-white text-gray-600 hover:bg-gray-50">Cancel</button>
                        <button onClick={() => saveTradeShow(ts.id)} disabled={saving} className="text-xs px-3 py-1 rounded bg-brand-600 text-white hover:bg-brand-700 disabled:opacity-50">{saving ? 'Saving…' : 'Save'}</button>
                      </div>
                    </div>
                  ) : (
                    <div key={ts.id} className="border border-gray-100 rounded-lg p-3 group">
                      <div className="flex items-start gap-3">
                        <div className="flex-shrink-0 text-xs text-gray-400 w-24 pt-0.5">{ts.show_date || '—'}</div>
                        <div className="flex-1">
                          <p className="font-medium text-sm text-gray-800">{ts.name}</p>
                          <div className="flex flex-wrap gap-3 text-xs text-gray-500 mt-0.5">
                            {ts.distributor_name && <span>🚚 {ts.distributor_name}</span>}
                            {ts.location && <span>📍 {ts.location}</span>}
                            <span>👥 {ts.attendee_count} attendees</span>
                            {ts.products_shown && <span className="text-brand-600">📦 {ts.products_shown}</span>}
                          </div>
                        </div>
                        <button onClick={() => startEdit(key, { name: ts.name, show_date: ts.show_date || '', location: ts.location || '', description: ts.description || '', notes: ts.notes || '', distributor_id: ts.distributor_id || '' })} className="text-xs text-gray-300 hover:text-brand-500 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0" title="Edit">✏️</button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

        </div>
      )}
    </div>
  );
}
