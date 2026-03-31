import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useUser } from '../context/UserContext';

const STAGE_OPTIONS = [
  { value: 'planning',   label: 'Planning',    cls: 'bg-gray-100 text-gray-600' },
  { value: 'in_process', label: 'In Process',  cls: 'bg-yellow-100 text-yellow-700' },
  { value: 'won',        label: 'Won',         cls: 'bg-green-100 text-green-700' },
  { value: 'lost',       label: 'Lost',        cls: 'bg-red-100 text-red-500' },
];
const LOSS_REASONS = [
  { value: 'price',        label: 'Price' },
  { value: 'quality',      label: 'Quality' },
  { value: 'distribution', label: 'Distribution' },
  { value: 'no_activity',  label: 'No Activity' },
];

const TYPE_CONFIG = {
  call:         { bg: 'bg-blue-500',   light: 'bg-blue-100 text-blue-800 border-blue-200',     dot: 'bg-blue-500',   icon: '📞', label: 'Call' },
  visit:        { bg: 'bg-green-500',  light: 'bg-green-100 text-green-800 border-green-200',   dot: 'bg-green-500',  icon: '🚗', label: 'Visit' },
  email:        { bg: 'bg-purple-500', light: 'bg-purple-100 text-purple-800 border-purple-200', dot: 'bg-purple-500', icon: '✉️', label: 'Email' },
  demo:         { bg: 'bg-orange-500', light: 'bg-orange-100 text-orange-800 border-orange-200', dot: 'bg-orange-500', icon: '🎯', label: 'Demo' },
  trade_show:   { bg: 'bg-pink-500',   light: 'bg-pink-100 text-pink-800 border-pink-200',       dot: 'bg-pink-500',   icon: '🎪', label: 'Trade Show' },
  opportunity:  { bg: 'bg-yellow-500', light: 'bg-yellow-100 text-yellow-800 border-yellow-200', dot: 'bg-yellow-500', icon: '💼', label: 'Opportunity' },
  planned_call: { bg: 'bg-teal-500',   light: 'bg-teal-50 text-teal-800 border-teal-300 border-dashed', dot: 'bg-teal-400', icon: '📅', label: 'Scheduled' },
  other:        { bg: 'bg-gray-400',   light: 'bg-gray-100 text-gray-700 border-gray-200',       dot: 'bg-gray-400',   icon: '📌', label: 'Other' },
};

const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
const DAYS_SHORT = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const DAYS_FULL  = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];

function getDaysInMonth(year, month) {
  return new Date(year, month + 1, 0).getDate();
}
function getFirstDow(year, month) {
  return new Date(year, month, 1).getDay();
}
function toKey(year, month, day) {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}
function parseKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return { year: y, month: m - 1, day: d };
}

// Get Monday-based week start for a given date
function weekStart(date) {
  const d = new Date(date);
  const dow = d.getDay(); // 0=Sun
  d.setDate(d.getDate() - dow); // go back to Sunday
  return d;
}

function addDays(date, n) {
  const d = new Date(date);
  d.setDate(d.getDate() + n);
  return d;
}

function formatDateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function isSameDay(a, b) {
  return a.getFullYear() === b.getFullYear() &&
         a.getMonth() === b.getMonth() &&
         a.getDate() === b.getDate();
}

export default function CalendarPage() {
  const today = new Date();
  const { currentUser } = useUser();
  const [view, setView] = useState('month'); // 'month' | 'week'
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth());
  const [weekAnchor, setWeekAnchor] = useState(weekStart(today)); // Sunday of current week
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedEvent, setSelectedEvent] = useState(null);

  useEffect(() => {
    const params = currentUser?.id ? { user_id: currentUser.id } : {};
    api.getActivities(params).then(data => {
      setEvents(Array.isArray(data) ? data : (data?.activities ?? []));
    }).finally(() => setLoading(false));
  }, [currentUser?.id]);

  // Index events by date key
  const byDate = {};
  for (const ev of events) {
    const key = (ev.activity_date || '').slice(0, 10);
    if (!key) continue;
    if (!byDate[key]) byDate[key] = [];
    byDate[key].push(ev);
  }

  // ── Navigation ──────────────────────────────────────────────────────────────
  function prevPeriod() {
    if (view === 'month') {
      if (month === 0) { setYear(y => y - 1); setMonth(11); }
      else setMonth(m => m - 1);
    } else {
      setWeekAnchor(d => addDays(d, -7));
    }
  }
  function nextPeriod() {
    if (view === 'month') {
      if (month === 11) { setYear(y => y + 1); setMonth(0); }
      else setMonth(m => m + 1);
    } else {
      setWeekAnchor(d => addDays(d, 7));
    }
  }
  function goToday() {
    setYear(today.getFullYear());
    setMonth(today.getMonth());
    setWeekAnchor(weekStart(today));
  }

  function switchView(v) {
    setView(v);
    if (v === 'week') setWeekAnchor(weekStart(today));
  }

  // ── Title ───────────────────────────────────────────────────────────────────
  let title;
  if (view === 'month') {
    title = `${MONTHS[month]} ${year}`;
  } else {
    const end = addDays(weekAnchor, 6);
    if (weekAnchor.getMonth() === end.getMonth()) {
      title = `${MONTHS[weekAnchor.getMonth()]} ${weekAnchor.getDate()}–${end.getDate()}, ${weekAnchor.getFullYear()}`;
    } else {
      title = `${MONTHS[weekAnchor.getMonth()]} ${weekAnchor.getDate()} – ${MONTHS[end.getMonth()]} ${end.getDate()}, ${end.getFullYear()}`;
    }
  }

  // ── Event pill ──────────────────────────────────────────────────────────────
  function EventPill({ ev, compact = false }) {
    const cfg = TYPE_CONFIG[ev.type] || TYPE_CONFIG.other;
    return (
      <button
        onClick={e => { e.stopPropagation(); setSelectedEvent(ev); }}
        className={`w-full text-left text-xs rounded px-1.5 py-0.5 border font-medium truncate transition-opacity hover:opacity-80 ${cfg.light}`}
        title={ev.subject}
      >
        {!compact && <span className="mr-1">{cfg.icon}</span>}
        {ev.subject}
      </button>
    );
  }

  // ── Month View ───────────────────────────────────────────────────────────────
  function MonthView() {
    const daysInMonth = getDaysInMonth(year, month);
    const firstDow = getFirstDow(year, month);
    // Pad with prev-month days
    const cells = [];
    const prevMonthDays = getDaysInMonth(year, month === 0 ? 11 : month - 1);
    for (let i = 0; i < firstDow; i++) {
      cells.push({ day: prevMonthDays - firstDow + 1 + i, current: false });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({ day: d, current: true });
    }
    // Fill remaining cells to complete grid rows
    const remaining = (7 - (cells.length % 7)) % 7;
    for (let i = 1; i <= remaining; i++) {
      cells.push({ day: i, current: false });
    }

    return (
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Day headers */}
        <div className="grid grid-cols-7 border-b border-gray-200 bg-gray-50 flex-shrink-0">
          {DAYS_SHORT.map(d => (
            <div key={d} className="py-2.5 text-center text-xs font-semibold text-gray-500 uppercase tracking-wide">{d}</div>
          ))}
        </div>

        {/* Grid */}
        <div className="flex-1 grid grid-cols-7" style={{ gridTemplateRows: `repeat(${cells.length / 7}, 1fr)` }}>
          {cells.map((cell, idx) => {
            const key = cell.current
              ? toKey(year, month, cell.day)
              : null;
            const dayEvents = key ? (byDate[key] || []) : [];
            const isToday = cell.current &&
              cell.day === today.getDate() &&
              month === today.getMonth() &&
              year === today.getFullYear();
            const isSun = idx % 7 === 0;
            const isSat = idx % 7 === 6;

            return (
              <div
                key={idx}
                className={`border-b border-r border-gray-100 p-1 flex flex-col min-h-[100px] ${
                  !cell.current ? 'bg-gray-50' : ''
                } ${isSun || isSat ? 'bg-gray-50/60' : ''}`}
              >
                {/* Day number */}
                <div className="flex items-center justify-between mb-1">
                  <span className={`w-7 h-7 flex items-center justify-center text-sm font-medium rounded-full ${
                    isToday
                      ? 'bg-[#0176D3] text-white'
                      : cell.current
                        ? 'text-gray-800'
                        : 'text-gray-400'
                  }`}>
                    {cell.day}
                  </span>
                </div>

                {/* Events */}
                <div className="space-y-0.5 flex-1 overflow-hidden">
                  {dayEvents.slice(0, 3).map((ev, i) => (
                    <EventPill key={i} ev={ev} />
                  ))}
                  {dayEvents.length > 3 && (
                    <button
                      className="text-[10px] text-[#0176D3] font-medium hover:underline w-full text-left pl-1"
                      onClick={() => setSelectedEvent({ _group: true, events: dayEvents, key })}
                    >
                      +{dayEvents.length - 3} more
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // ── Week View ────────────────────────────────────────────────────────────────
  function WeekView() {
    const days = Array.from({ length: 7 }, (_, i) => addDays(weekAnchor, i));

    return (
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Day headers */}
        <div className="grid grid-cols-7 border-b border-gray-200 bg-gray-50 flex-shrink-0">
          {days.map((d, i) => {
            const isToday = isSameDay(d, today);
            return (
              <div key={i} className="py-3 text-center border-r border-gray-100 last:border-0">
                <div className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
                  {DAYS_SHORT[d.getDay()]}
                </div>
                <div className={`mx-auto mt-1 w-9 h-9 flex items-center justify-center rounded-full text-lg font-bold ${
                  isToday ? 'bg-[#0176D3] text-white' : 'text-gray-800'
                }`}>
                  {d.getDate()}
                </div>
              </div>
            );
          })}
        </div>

        {/* Event columns */}
        <div className="flex-1 grid grid-cols-7 overflow-y-auto">
          {days.map((d, i) => {
            const key = formatDateKey(d);
            const dayEvents = byDate[key] || [];
            const isToday = isSameDay(d, today);
            const isSun = d.getDay() === 0;
            const isSat = d.getDay() === 6;

            return (
              <div
                key={i}
                className={`border-r border-gray-100 last:border-0 p-2 space-y-1.5 min-h-[400px] ${
                  isToday ? 'bg-blue-50/40' : (isSun || isSat) ? 'bg-gray-50/60' : ''
                }`}
              >
                {dayEvents.length === 0 ? (
                  <div className="text-xs text-gray-300 text-center pt-4">—</div>
                ) : (
                  dayEvents.map((ev, j) => {
                    const cfg = TYPE_CONFIG[ev.type] || TYPE_CONFIG.other;
                    return (
                      <button
                        key={j}
                        onClick={() => setSelectedEvent(ev)}
                        className={`w-full text-left rounded-lg px-2 py-2 border text-xs font-medium transition-opacity hover:opacity-80 ${cfg.light}`}
                      >
                        <div className="flex items-center gap-1 mb-0.5">
                          <span>{cfg.icon}</span>
                          <span className="truncate font-semibold">{ev.subject}</span>
                        </div>
                        {ev.account_name && (
                          <div className="text-[10px] opacity-70 truncate">{ev.account_name}</div>
                        )}
                        {ev.contact_name && (
                          <div className="text-[10px] opacity-70 truncate">{ev.contact_name}</div>
                        )}
                        {ev.duration_minutes && (
                          <div className="text-[10px] opacity-60 mt-0.5">{ev.duration_minutes} min</div>
                        )}
                      </button>
                    );
                  })
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // ── Pipeline section for event modal ─────────────────────────────────────────
  function PipelineSection({ accountId }) {
    const [opps, setOpps] = useState([]);
    const [products, setProducts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [addingProduct, setAddingProduct] = useState(null); // opp id
    const [newProductId, setNewProductId] = useState('');
    const [lossPrompt, setLossPrompt] = useState(null); // { oppId, prodId }

    const load = useCallback(() => {
      Promise.all([
        api.getOpportunities({ account_id: accountId }),
        api.getProducts(),
      ]).then(([oppList, prodList]) => {
        // Fetch product details for each opportunity
        const activeOpps = oppList.filter(o => o.stage !== 'lost');
        Promise.all(activeOpps.map(o => api.getOpportunity(o.id)))
          .then(detailed => {
            setOpps(detailed);
            setProducts(prodList);
          })
          .finally(() => setLoading(false));
      }).catch(() => setLoading(false));
    }, [accountId]);

    useEffect(() => { load(); }, [load]);

    const handleStageChange = async (oppId, prodRowId, newStage) => {
      if (newStage === 'lost') {
        setLossPrompt({ oppId, prodRowId });
        return;
      }
      await api.updateOpportunityProduct(oppId, prodRowId, { stage: newStage });
      load();
    };

    const handleLossReason = async (reason) => {
      if (!lossPrompt || !reason) { setLossPrompt(null); return; }
      await api.updateOpportunityProduct(lossPrompt.oppId, lossPrompt.prodRowId, { stage: 'lost', loss_reason: reason });
      setLossPrompt(null);
      load();
    };

    const handleAddProduct = async (oppId) => {
      if (!newProductId) return;
      await api.addOpportunityProduct(oppId, { product_id: parseInt(newProductId), quantity: 1 });
      setNewProductId('');
      setAddingProduct(null);
      load();
    };

    const handleDeleteProduct = async (oppId, prodRowId) => {
      await api.deleteOpportunityProduct(oppId, prodRowId);
      load();
    };

    if (loading) return <div className="text-xs text-gray-400 py-2">Loading pipeline...</div>;
    if (opps.length === 0) return null;

    return (
      <div className="border-t border-gray-100 pt-3 mt-1">
        <div className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">Pipeline</div>
        {opps.map(opp => (
          <div key={opp.id} className="mb-3">
            <div className="flex items-center gap-2 mb-1.5">
              <span className="text-xs font-semibold text-gray-700 truncate">{opp.title}</span>
              <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${
                STAGE_OPTIONS.find(s => s.value === opp.stage)?.cls || 'bg-gray-100 text-gray-600'
              }`}>
                {STAGE_OPTIONS.find(s => s.value === opp.stage)?.label || opp.stage}
              </span>
            </div>
            <div className="space-y-1.5">
              {(opp.products || []).map(p => (
                <div key={p.id} className="flex items-center gap-2 pl-2 group">
                  <span className="text-xs text-gray-700 flex-1 truncate" title={p.product_name}>
                    {p.sku ? `${p.sku} ·` : ''} {p.product_name}
                  </span>
                  <span className="text-[10px] text-gray-400 w-8 text-right">{p.quantity || ''}</span>
                  <select
                    value={p.stage || 'planning'}
                    onChange={e => handleStageChange(opp.id, p.id, e.target.value)}
                    className={`text-[10px] font-medium px-1.5 py-0.5 rounded-full border-0 cursor-pointer focus:outline-none focus:ring-1 focus:ring-brand-400 ${
                      STAGE_OPTIONS.find(s => s.value === p.stage)?.cls || 'bg-gray-100 text-gray-600'
                    }`}
                  >
                    {STAGE_OPTIONS.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
                  </select>
                  {p.stage === 'lost' && p.loss_reason && (
                    <span className="text-[9px] text-red-400 capitalize">{p.loss_reason.replace('_', ' ')}</span>
                  )}
                  <button
                    onClick={() => handleDeleteProduct(opp.id, p.id)}
                    className="text-gray-300 hover:text-red-400 text-xs opacity-0 group-hover:opacity-100 transition-opacity"
                  >x</button>
                </div>
              ))}
            </div>

            {/* Loss reason prompt */}
            {lossPrompt && lossPrompt.oppId === opp.id && (
              <div className="mt-1.5 pl-2 flex items-center gap-2">
                <select
                  autoFocus
                  value=""
                  onChange={e => handleLossReason(e.target.value)}
                  onBlur={() => { setLossPrompt(null); load(); }}
                  className="text-xs border border-red-200 rounded-lg px-2 py-1 bg-white shadow-sm focus:outline-none focus:ring-1 focus:ring-red-300"
                >
                  <option value="">Why lost?</option>
                  {LOSS_REASONS.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
                </select>
              </div>
            )}

            {/* Add product */}
            {addingProduct === opp.id ? (
              <div className="mt-1.5 pl-2 flex items-center gap-2">
                <select
                  autoFocus
                  value={newProductId}
                  onChange={e => setNewProductId(e.target.value)}
                  className="flex-1 text-xs border border-gray-200 rounded-lg px-2 py-1 bg-white focus:outline-none focus:ring-1 focus:ring-brand-400"
                >
                  <option value="">Select product...</option>
                  {products
                    .filter(pr => !(opp.products || []).some(op => op.product_id === pr.id))
                    .map(pr => (
                      <option key={pr.id} value={pr.id}>{pr.sku ? `${pr.sku} · ` : ''}{pr.name}</option>
                    ))}
                </select>
                <button onClick={() => handleAddProduct(opp.id)}
                  className="text-xs bg-brand-600 text-white px-2 py-1 rounded-lg hover:bg-brand-700 font-medium">Add</button>
                <button onClick={() => { setAddingProduct(null); setNewProductId(''); }}
                  className="text-xs text-gray-400 hover:text-gray-600">Cancel</button>
              </div>
            ) : (
              <button
                onClick={() => setAddingProduct(opp.id)}
                className="mt-1.5 pl-2 text-[11px] text-brand-500 hover:text-brand-700 font-medium"
              >+ Add Product</button>
            )}
          </div>
        ))}
      </div>
    );
  }

  // ── Event Detail Modal ───────────────────────────────────────────────────────
  function EventModal() {
    if (!selectedEvent) return null;
    const cfg = TYPE_CONFIG[selectedEvent.type] || TYPE_CONFIG.other;

    // Group popup ("+N more")
    if (selectedEvent._group) {
      const { events: evs, key } = selectedEvent;
      const { year: ky, month: km, day: kd } = parseKey(key);
      return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={() => setSelectedEvent(null)}>
          <div className="absolute inset-0 bg-black/30" />
          <div className="relative bg-white rounded-xl shadow-2xl w-full max-w-sm p-5" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold text-gray-900">{MONTHS[km]} {kd}, {ky}</h3>
              <button onClick={() => setSelectedEvent(null)} className="text-gray-400 hover:text-gray-600">✕</button>
            </div>
            <div className="space-y-2">
              {evs.map((ev, i) => {
                const c = TYPE_CONFIG[ev.type] || TYPE_CONFIG.other;
                return (
                  <button key={i} onClick={() => setSelectedEvent(ev)} className={`w-full text-left rounded-lg px-3 py-2.5 border text-sm font-medium ${c.light}`}>
                    <span className="mr-2">{c.icon}</span>{ev.subject}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      );
    }

    const isPlanned = selectedEvent.type === 'planned_call';

    // Build address string
    const addrParts = isPlanned && selectedEvent.call_type === 'operator_call'
      ? [selectedEvent.account_address, selectedEvent.account_city, selectedEvent.account_state].filter(Boolean)
      : isPlanned && selectedEvent.call_type === 'distributor_call'
        ? [selectedEvent.dist_address, selectedEvent.dist_city, selectedEvent.dist_state].filter(Boolean)
        : [];
    const addressStr = addrParts.join(', ');

    // Contact info
    const contactName  = isPlanned
      ? (selectedEvent.call_type === 'operator_call' ? selectedEvent.contact_name : selectedEvent.dist_contact_name)
      : selectedEvent.contact_name;
    const contactTitle = isPlanned
      ? (selectedEvent.call_type === 'operator_call' ? selectedEvent.contact_title : selectedEvent.dist_contact_title)
      : null;
    const contactPhone = isPlanned
      ? (selectedEvent.call_type === 'operator_call'
          ? (selectedEvent.contact_mobile || selectedEvent.contact_phone)
          : selectedEvent.dist_contact_phone)
      : null;
    const contactEmail = isPlanned
      ? (selectedEvent.call_type === 'operator_call' ? selectedEvent.contact_email : selectedEvent.dist_contact_email)
      : null;

    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={() => setSelectedEvent(null)}>
        <div className="absolute inset-0 bg-black/30" />
        <div className="relative bg-white rounded-xl shadow-2xl w-full max-w-md overflow-hidden max-h-[90vh] flex flex-col" onClick={e => e.stopPropagation()}>
          {/* Color header */}
          <div className={`${cfg.bg} px-5 py-4 flex items-start justify-between flex-shrink-0`}>
            <div>
              <div className="text-white/80 text-xs font-semibold uppercase tracking-wider mb-1">{cfg.label}</div>
              <h3 className="text-white text-lg font-bold leading-tight">{selectedEvent.subject}</h3>
            </div>
            <button onClick={() => setSelectedEvent(null)} className="text-white/70 hover:text-white ml-4 mt-0.5 text-xl leading-none">✕</button>
          </div>

          <div className="px-5 py-4 space-y-3 text-sm overflow-y-auto">
            {/* Date */}
            <div className="flex items-center gap-3">
              <span className="text-gray-400 w-24 flex-shrink-0">Date</span>
              <span className="font-medium text-gray-800">{selectedEvent.activity_date}</span>
            </div>

            {/* Account / Distributor */}
            {selectedEvent.account_name && (
              <div className="flex items-start gap-3">
                <span className="text-gray-400 w-24 flex-shrink-0">{selectedEvent.call_type === 'distributor_call' ? 'Distributor' : 'Account'}</span>
                {selectedEvent.account_id ? (
                  <Link
                    to={`/accounts/${selectedEvent.account_id}`}
                    className="font-medium text-[#0176D3] hover:underline"
                    onClick={() => setSelectedEvent(null)}
                  >
                    {selectedEvent.account_name}
                  </Link>
                ) : (
                  <span className="font-medium text-gray-800">{selectedEvent.account_name}</span>
                )}
              </div>
            )}

            {/* Address */}
            {addressStr && (
              <div className="flex items-start gap-3">
                <span className="text-gray-400 w-24 flex-shrink-0">Address</span>
                <span className="text-gray-700">{addressStr}</span>
              </div>
            )}

            {/* Phone */}
            {isPlanned && selectedEvent.account_phone && selectedEvent.call_type === 'operator_call' && (
              <div className="flex items-center gap-3">
                <span className="text-gray-400 w-24 flex-shrink-0">Phone</span>
                <span className="text-gray-700">{selectedEvent.account_phone}</span>
              </div>
            )}

            {/* Contact */}
            {contactName && (
              <div className="flex items-start gap-3">
                <span className="text-gray-400 w-24 flex-shrink-0">Contact</span>
                <div>
                  <div className="font-medium text-gray-800">{contactName}</div>
                  {contactTitle && <div className="text-xs text-gray-500 mt-0.5">{contactTitle}</div>}
                  {contactPhone && <div className="text-xs text-gray-500 mt-0.5">{contactPhone}</div>}
                  {contactEmail && <div className="text-xs text-gray-500 mt-0.5">{contactEmail}</div>}
                </div>
              </div>
            )}

            {/* Manufacturer / Notes */}
            {selectedEvent.manufacturer_name || selectedEvent.description ? (
              <div className="flex items-center gap-3">
                <span className="text-gray-400 w-24 flex-shrink-0">Manufacturer</span>
                <span className="font-medium text-gray-800">{selectedEvent.manufacturer_name || selectedEvent.description}</span>
              </div>
            ) : null}

            {/* Products */}
            {selectedEvent.products_shown?.length > 0 && (
              <div className="flex items-start gap-3">
                <span className="text-gray-400 w-24 flex-shrink-0 pt-0.5">Products</span>
                <div className="flex flex-wrap gap-1.5">
                  {selectedEvent.products_shown.map((p, i) => (
                    <span
                      key={i}
                      className="inline-block bg-gray-100 text-gray-700 text-xs rounded-full px-2.5 py-0.5 border border-gray-200"
                      title={p.category}
                    >
                      {p.product_name}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Standard activity fields (non-planned) */}
            {!isPlanned && selectedEvent.duration_minutes && (
              <div className="flex items-center gap-3">
                <span className="text-gray-400 w-24 flex-shrink-0">Duration</span>
                <span className="font-medium text-gray-800">{selectedEvent.duration_minutes} min</span>
              </div>
            )}
            {!isPlanned && selectedEvent.outcome && (
              <div className="flex items-start gap-3">
                <span className="text-gray-400 w-24 flex-shrink-0">Outcome</span>
                <span className="font-medium text-gray-800">{selectedEvent.outcome}</span>
              </div>
            )}
            {!isPlanned && selectedEvent.description && (
              <div className="flex items-start gap-3">
                <span className="text-gray-400 w-24 flex-shrink-0">Notes</span>
                <span className="text-gray-700">{selectedEvent.description}</span>
              </div>
            )}

            {/* Pipeline section — editable opportunity products */}
            {selectedEvent.account_id && (
              <PipelineSection accountId={selectedEvent.account_id} />
            )}
          </div>
        </div>
      </div>
    );
  }

  if (loading) return <div className="p-8 text-gray-400 text-sm">Loading calendar…</div>;

  return (
    <div className="flex flex-col h-full overflow-hidden bg-white">
      {/* Toolbar */}
      <div className="flex items-center justify-between px-5 py-3 border-b border-gray-200 flex-shrink-0">
        {/* Left: nav */}
        <div className="flex items-center gap-2">
          <button
            onClick={goToday}
            className="px-3 py-1.5 text-sm font-medium rounded-lg border border-gray-300 hover:bg-gray-50 transition-colors text-gray-700"
          >
            Today
          </button>
          <div className="flex items-center gap-1">
            <button
              onClick={prevPeriod}
              className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-600 transition-colors"
              aria-label="Previous"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
            </button>
            <button
              onClick={nextPeriod}
              className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-600 transition-colors"
              aria-label="Next"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
              </svg>
            </button>
          </div>
          <h2 className="text-lg font-semibold text-gray-900 min-w-[220px]">{title}</h2>
        </div>

        {/* Right: view toggle + log activity */}
        <div className="flex items-center gap-3">
          {/* View toggle */}
          <div className="flex items-center rounded-lg border border-gray-200 overflow-hidden text-sm">
            {['month', 'week'].map(v => (
              <button
                key={v}
                onClick={() => switchView(v)}
                className={`px-4 py-1.5 font-medium transition-colors capitalize ${
                  view === v
                    ? 'bg-[#0176D3] text-white'
                    : 'text-gray-600 hover:bg-gray-50'
                }`}
              >
                {v}
              </button>
            ))}
          </div>

          <Link
            to="/sales-logs/new"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-semibold text-white transition-colors shadow-sm"
            style={{ background: '#0176D3' }}
            onMouseOver={e => e.currentTarget.style.background = '#0B5CAB'}
            onMouseOut={e => e.currentTarget.style.background = '#0176D3'}
          >
            <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M10 3a1 1 0 011 1v5h5a1 1 0 110 2h-5v5a1 1 0 11-2 0v-5H4a1 1 0 110-2h5V4a1 1 0 011-1z" clipRule="evenodd" />
            </svg>
            Log Activity
          </Link>
        </div>
      </div>

      {/* Legend */}
      <div className="flex items-center gap-4 px-5 py-2 border-b border-gray-100 flex-shrink-0 bg-gray-50/50 overflow-x-auto">
        {Object.entries(TYPE_CONFIG).filter(([k]) => k !== 'other' && k !== 'planned_call').map(([type, cfg]) => (
          <div key={type} className="flex items-center gap-1.5 text-xs text-gray-600 whitespace-nowrap">
            <div className={`w-2.5 h-2.5 rounded-full ${cfg.dot}`} />
            {cfg.label}
          </div>
        ))}
        <div className="flex items-center gap-1.5 text-xs text-gray-600 whitespace-nowrap">
          <div className="w-2.5 h-2.5 rounded-full border-2 border-dashed border-teal-400" />
          Scheduled
        </div>
      </div>

      {/* Calendar body */}
      {view === 'month' ? <MonthView /> : <WeekView />}

      {/* Event detail modal */}
      <EventModal />
    </div>
  );
}
