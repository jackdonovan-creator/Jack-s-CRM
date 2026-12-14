import { useState, useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api';
import { useUser } from '../context/UserContext';
import VoiceDictateButton from '../components/VoiceDictateButton';

// ── Constants ────────────────────────────────────────────────────────────────
const TYPE_OPTIONS = [
  {
    value: 'operator_call',
    label: 'Sales Call',
    sub: 'Operator',
    icon: '🍽️',
    desc: 'Visit to a restaurant, hotel, school, or other food service operator',
  },
  {
    value: 'distributor_call',
    label: 'Sales Call',
    sub: 'Distributor',
    icon: '🚚',
    desc: 'Meeting with a distributor sales rep, buyer, or category manager',
  },
  {
    value: 'trade_show',
    label: 'Trade Show',
    sub: '',
    icon: '🎪',
    desc: 'Distributor or industry trade show event',
  },
  {
    value: 'distributor_presentation',
    label: 'Distributor Presentation',
    sub: '',
    icon: '📊',
    desc: 'Formal product presentation to a distributor — clients, SKUs, and outcomes',
  },
];

const STAGES = [
  { value: 'planning',   label: 'Planning' },
  { value: 'in_process', label: 'In Process' },
  { value: 'complete',   label: 'Complete' },
];

const RESULT_OPTIONS = [
  { value: 'pending',  label: 'Pending',  cls: 'bg-gray-100 text-gray-600 border-gray-300' },
  { value: 'sale',     label: 'Sale ✓',   cls: 'bg-green-100 text-green-700 border-green-400' },
  { value: 'no_sale',  label: 'No Sale',  cls: 'bg-red-100 text-red-600 border-red-400' },
];

const NO_SALE_REASONS = [
  { value: 'price',       label: 'Price' },
  { value: 'quality',     label: 'Quality' },
  { value: 'distribution', label: 'Distribution' },
  { value: 'no_activity', label: 'No Activity' },
];

function emptyProduct() {
  return { product_name: '', result: 'pending', weekly_volume: '', loss_reason: '' };
}

function emptyClient(n) {
  return { client_number: n, client_name: '', products: [emptyProduct()] };
}

// ── AutocompleteInput ────────────────────────────────────────────────────────
function AutocompleteInput({ value, onChange, options = [], placeholder, className, required }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    function onDown(e) {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    }
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  const filtered = value
    ? options.filter(o => o.toLowerCase().includes(value.toLowerCase())).slice(0, 8)
    : options.slice(0, 8);

  return (
    <div ref={ref} className="relative">
      <input
        type="text"
        value={value}
        onChange={e => { onChange(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        placeholder={placeholder}
        className={className}
        required={required}
        autoComplete="off"
      />
      {open && filtered.length > 0 && (
        <ul className="absolute z-50 left-0 right-0 top-full mt-1 bg-white border border-gray-200 rounded-lg shadow-lg max-h-52 overflow-auto">
          {filtered.map((opt, i) => (
            <li
              key={i}
              onMouseDown={() => { onChange(opt); setOpen(false); }}
              className="px-3 py-2 text-sm text-gray-700 hover:bg-green-50 hover:text-green-800 cursor-pointer border-b border-gray-50 last:border-0"
            >
              {opt}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ── Sub-components ───────────────────────────────────────────────────────────
function SectionHeader({ children }) {
  return (
    <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3 mt-6 first:mt-0">
      {children}
    </h3>
  );
}

function Field({ label, required, children }) {
  return (
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-1">
        {label}{required && <span className="text-red-500 ml-0.5">*</span>}
      </label>
      {children}
    </div>
  );
}

const inputCls = 'w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent';
const selectCls = inputCls;

// ── Product row ──────────────────────────────────────────────────────────────
function ProductRow({ product, onChange, onRemove, canRemove, productSuggestions }) {
  return (
    <div className="flex gap-2 items-center">
      <div className="flex-1 min-w-0">
        <AutocompleteInput
          value={product.product_name}
          onChange={val => onChange('product_name', val)}
          options={productSuggestions}
          placeholder="Product name"
          className="w-full border border-gray-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
        />
      </div>
      <div className="flex gap-1 w-48 flex-shrink-0">
        {RESULT_OPTIONS.map(opt => (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange('result', opt.value)}
            className={`flex-1 text-xs py-1.5 rounded-lg border font-medium transition-colors ${
              product.result === opt.value
                ? opt.cls + ' ring-2 ring-offset-1 ring-green-400'
                : 'bg-white text-gray-500 border-gray-300 hover:bg-gray-50'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>
      {product.result === 'no_sale' && (
        <select
          value={product.loss_reason}
          onChange={e => onChange('loss_reason', e.target.value)}
          className="w-32 border border-red-300 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-red-400 text-gray-700 flex-shrink-0"
        >
          <option value="">Reason…</option>
          {NO_SALE_REASONS.map(r => (
            <option key={r.value} value={r.value}>{r.label}</option>
          ))}
        </select>
      )}
      <input
        type="number"
        min="0"
        step="0.5"
        placeholder="Cases/wk"
        value={product.weekly_volume}
        onChange={e => onChange('weekly_volume', e.target.value)}
        className="w-20 border border-gray-300 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-green-500 text-right"
      />
      <button
        type="button"
        onClick={onRemove}
        className={`text-gray-400 hover:text-red-500 transition-colors px-1 text-lg leading-none ${!canRemove ? 'invisible' : ''}`}
        title="Remove product"
      >
        ×
      </button>
    </div>
  );
}

// ── Client block ─────────────────────────────────────────────────────────────
function ClientBlock({ client, idx, onUpdate, onRemove, canRemove, typeLabel, clientSuggestions, productSuggestions }) {
  const updateProduct = (pi, field, val) => {
    const updated = client.products.map((p, i) => i === pi ? { ...p, [field]: val } : p);
    onUpdate('products', updated);
  };
  const addProduct = () => onUpdate('products', [...client.products, emptyProduct()]);
  const removeProduct = (pi) => onUpdate('products', client.products.filter((_, i) => i !== pi));

  return (
    <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-sm font-semibold text-gray-700">
          {typeLabel} {client.client_number}
        </span>
        {canRemove && (
          <button
            type="button"
            onClick={onRemove}
            className="text-xs text-red-400 hover:text-red-600 transition-colors"
          >
            Remove
          </button>
        )}
      </div>

      <AutocompleteInput
        value={client.client_name}
        onChange={val => onUpdate('client_name', val)}
        options={clientSuggestions}
        placeholder="Manufacturer / client name (e.g. Kraft Heinz)"
        className={inputCls}
      />

      {/* Products */}
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-gray-500 uppercase tracking-wide">Products pitched</span>
          <div className="flex-1 h-px bg-gray-200" />
        </div>

        {/* Column labels */}
        <div className="flex gap-2 text-xs text-gray-400">
          <span className="flex-1">Product name</span>
          <span className="w-48 text-center flex-shrink-0">Result</span>
          <span className="w-20 text-right flex-shrink-0">Cases/wk</span>
          <span className="w-5 flex-shrink-0" />
        </div>

        {client.products.map((p, pi) => (
          <ProductRow
            key={pi}
            product={p}
            onChange={(field, val) => updateProduct(pi, field, val)}
            onRemove={() => removeProduct(pi)}
            canRemove={client.products.length > 1}
            productSuggestions={productSuggestions}
          />
        ))}

        <button
          type="button"
          onClick={addProduct}
          className="text-sm text-green-600 hover:text-green-700 font-medium"
        >
          + Add product
        </button>
      </div>
    </div>
  );
}

// ── VoiceToFormModal ──────────────────────────────────────────────────────────
const SR = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);

const MIC_ERRORS = {
  'not-allowed':         'Microphone permission denied. Click the lock icon in your browser address bar, allow microphone access, then try again.',
  'audio-capture':       'Cannot access your microphone. If using Bluetooth: open System Settings → Sound → Input and make sure your Bluetooth headset is selected as the input device, then reload the page.',
  'no-speech':           'Chrome isn\'t picking up audio from your Bluetooth mic. Since your mic works in other apps, try: chrome://settings/content/microphone → make sure your Bluetooth headset is selected (not "Default"). Then reload this page and try again.',
  'network':             'Speech recognition needs an internet connection. Check your network and try again.',
  'service-not-allowed': 'Speech recognition is blocked. Make sure the app is running on https:// or localhost.',
};

function VoiceToFormModal({ type, distributors, manufacturers, accounts, contacts, products, onFill, onClose }) {
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [interimText, setInterimText] = useState('');
  const [parsing, setParsing] = useState(false);
  const [error, setError] = useState('');
  const recRef = useRef(null);
  const shouldRestartRef = useRef(false);
  const finalTextRef = useRef('');
  const noSpeechCountRef = useRef(0);

  // Single-shot sessions with auto-restart — more reliable with Bluetooth
  // than continuous=true, which holds the audio stream open the whole time.
  const startSession = () => {
    if (!SR) return;
    const rec = new SR();
    rec.lang = 'en-US';
    rec.interimResults = true;
    rec.continuous = false;

    rec.onresult = (e) => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        if (e.results[i].isFinal) {
          const chunk = e.results[i][0].transcript.trim();
          finalTextRef.current = finalTextRef.current ? finalTextRef.current + ' ' + chunk : chunk;
          setTranscript(finalTextRef.current);
          setInterimText('');
        } else {
          interim += e.results[i][0].transcript;
          setInterimText(interim);
        }
      }
    };

    rec.onend = () => {
      recRef.current = null;
      setInterimText('');
      if (shouldRestartRef.current) {
        setTimeout(startSession, 150); // short gap so Bluetooth can breathe
      } else {
        setListening(false);
      }
    };

    rec.onerror = (e) => {
      if (e.error === 'no-speech') {
        // Bluetooth mics often take a couple sessions to activate — retry up to 4x silently
        noSpeechCountRef.current += 1;
        if (noSpeechCountRef.current >= 4) {
          shouldRestartRef.current = false;
          setError(MIC_ERRORS['no-speech']);
          setListening(false);
          setInterimText('');
        }
        // else: onend will fire and restart the session
        return;
      }
      const msg = MIC_ERRORS[e.error];
      if (msg) {
        shouldRestartRef.current = false;
        setError(msg);
        setListening(false);
        setInterimText('');
      }
    };

    recRef.current = rec;
    try {
      rec.start();
    } catch (err) {
      setError('Could not start microphone: ' + err.message);
      setListening(false);
    }
  };

  const startListening = () => {
    setError('');
    finalTextRef.current = transcript;
    shouldRestartRef.current = true;
    noSpeechCountRef.current = 0;
    setListening(true);
    startSession();
  };

  const stopListening = () => {
    shouldRestartRef.current = false;
    recRef.current?.stop();
    recRef.current = null;
    setListening(false);
    setInterimText('');
  };

  const handleFill = async () => {
    if (!transcript.trim()) return;
    setError('');
    setParsing(true);
    try {
      const result = await api.parseSalesLog({
        transcript: transcript.trim(),
        type,
        distributors,
        manufacturers,
        accounts,
        contacts,
        products,
        today: new Date().toISOString().slice(0, 10),
      });
      onFill(result);
    } catch (err) {
      setError(err.message || 'AI parsing failed. Please try again.');
    } finally {
      setParsing(false);
    }
  };

  // Stop mic when modal closes
  const handleClose = () => { stopListening(); onClose(); };

  const typeLabel = { operator_call: 'Sales Call (Operator)', distributor_call: 'Sales Call (Distributor)', trade_show: 'Trade Show', distributor_presentation: 'Distributor Presentation' }[type] || type;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg flex flex-col gap-5 p-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">Fill by Voice</h2>
            <p className="text-sm text-gray-500 mt-0.5">{typeLabel}</p>
          </div>
          <button onClick={handleClose} className="text-gray-400 hover:text-gray-600 text-xl leading-none">×</button>
        </div>

        {/* Hint */}
        <p className="text-sm text-gray-500 -mt-2">
          {type === 'trade_show'
            ? 'Describe the trade show — who hosted it, which manufacturer, products showcased, operators you met, outcomes.'
            : type === 'distributor_presentation'
            ? 'Describe the presentation — which distributor, who you presented to, clients and SKUs covered, outcomes.'
            : 'Describe your visit — who you saw, what you pitched, the result, how many cases per week.'}
        </p>

        {/* Big mic button */}
        <div className="flex flex-col items-center gap-3 py-2">
          <button
            type="button"
            onClick={listening ? stopListening : startListening}
            disabled={!SR || parsing}
            className={`w-20 h-20 rounded-full flex items-center justify-center shadow-lg transition-all ${
              listening
                ? 'bg-red-500 hover:bg-red-600 animate-pulse'
                : 'bg-green-600 hover:bg-green-700'
            } disabled:opacity-40`}
          >
            {listening ? (
              // Stop square
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="white" className="w-8 h-8">
                <rect x="5" y="5" width="10" height="10" rx="1" />
              </svg>
            ) : (
              // Mic
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="white" className="w-8 h-8">
                <path d="M7 4a3 3 0 016 0v6a3 3 0 11-6 0V4z" />
                <path d="M5.5 9.643a.75.75 0 00-1.5 0V10c0 3.06 2.29 5.585 5.25 5.954V17.5h-1.5a.75.75 0 000 1.5h4.5a.75.75 0 000-1.5H10.5v-1.546A6.001 6.001 0 0016 10v-.357a.75.75 0 00-1.5 0V10a4.5 4.5 0 01-9 0v-.357z" />
              </svg>
            )}
          </button>
          <span className="text-xs text-gray-400 text-center max-w-xs">
            {!SR
              ? 'Speech recognition not supported in this browser (try Chrome or Edge)'
              : listening
              ? 'Listening — speak naturally, tap stop when done'
              : 'Tap to speak'}
          </span>
        </div>

        {error && (
          <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-sm text-red-700 -mt-2">
            <span className="font-semibold">Microphone error: </span>{error}
          </div>
        )}

        {/* Live transcript */}
        <div className="relative">
          <textarea
            className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm text-gray-700 bg-gray-50 resize-none focus:outline-none focus:ring-2 focus:ring-green-500"
            rows={5}
            placeholder="Your words will appear here as you speak…"
            value={transcript}
            onChange={e => { setTranscript(e.target.value); finalTextRef.current = e.target.value; }}
          />
          {interimText && (
            <p className="absolute bottom-2 left-3 right-3 text-sm text-gray-400 pointer-events-none truncate">
              {interimText}…
            </p>
          )}
        </div>

        {/* Actions */}
        <div className="flex gap-3">
          <button
            type="button"
            onClick={handleFill}
            disabled={!transcript.trim() || parsing}
            className="flex-1 py-2.5 rounded-xl bg-green-600 hover:bg-green-700 text-white font-semibold text-sm transition-colors disabled:opacity-40 flex items-center justify-center gap-2"
          >
            {parsing ? (
              <>
                <svg className="animate-spin w-4 h-4" viewBox="0 0 24 24" fill="none">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                </svg>
                Filling form…
              </>
            ) : 'Fill Form with AI'}
          </button>
          <button type="button" onClick={handleClose} className="px-5 py-2.5 rounded-xl border border-gray-300 text-gray-600 text-sm hover:bg-gray-50 transition-colors">
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Main component ───────────────────────────────────────────────────────────
export default function NewSalesLog() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { currentUser, users } = useUser();

  const VALID_TYPES = ['operator_call', 'distributor_call', 'trade_show', 'distributor_presentation'];
  const urlType = searchParams.get('type');
  const [type] = useState(VALID_TYPES.includes(urlType) ? urlType : null);
  const [saving, setSaving] = useState(false);
  const [showVoiceModal, setShowVoiceModal] = useState(false);
  const [distributors, setDistributors] = useState([]);
  const [manufacturers, setManufacturers] = useState([]);
  const [accountNames, setAccountNames] = useState([]);
  const [contactNames, setContactNames] = useState([]);
  const [productNames, setProductNames] = useState([]);

  const today = new Date().toISOString().slice(0, 10);

  const [form, setForm] = useState({
    user_id: '',
    stage: 'planning',
    outcome: null,
    activity_date: today,
    operator_name: '',
    distributor_id: '',
    distributor_name: '',
    manufacturer_id: '',
    presented_to: '',
    notes: '',
  });

  // Up to 3 clients (only for call types)
  const [clients, setClients] = useState([emptyClient(1)]);

  useEffect(() => {
    api.getDistributors().then(setDistributors);
    api.getManufacturers().then(setManufacturers);
    api.getAccounts().then(data => setAccountNames(data.map(a => a.name).sort()));
    api.getContacts().then(data =>
      setContactNames(data.map(c => `${c.first_name} ${c.last_name}`).sort())
    );
    api.getProducts().then(data => setProductNames(data.map(p => p.name).sort()));
  }, []);

  useEffect(() => {
    if (currentUser) setForm(f => ({ ...f, user_id: currentUser.id }));
  }, [currentUser]);

  const isCallType = type === 'operator_call' || type === 'distributor_call';
  const isPresentationType = type === 'distributor_presentation';
  const manufacturerNames = manufacturers.map(m => m.name).sort();

  const set = (field, val) => setForm(f => ({ ...f, [field]: val }));

  const updateClient = (idx, field, val) =>
    setClients(cs => cs.map((c, i) => i === idx ? { ...c, [field]: val } : c));

  const addClient = () => {
    if (clients.length < 3) setClients(cs => [...cs, emptyClient(cs.length + 1)]);
  };

  const removeClient = (idx) =>
    setClients(cs =>
      cs.filter((_, i) => i !== idx).map((c, i) => ({ ...c, client_number: i + 1 }))
    );

  const handleVoiceFill = (parsed) => {
    setShowVoiceModal(false);
    // Merge top-level form fields
    setForm(f => ({
      ...f,
      ...(parsed.activity_date && { activity_date: parsed.activity_date }),
      ...(parsed.operator_name !== undefined && { operator_name: parsed.operator_name }),
      ...(parsed.distributor_id !== undefined && { distributor_id: String(parsed.distributor_id || '') }),
      ...(parsed.manufacturer_id !== undefined && { manufacturer_id: String(parsed.manufacturer_id || '') }),
      ...(parsed.stage && { stage: parsed.stage }),
      ...(parsed.outcome !== undefined && { outcome: parsed.outcome }),
      ...(parsed.notes !== undefined && { notes: parsed.notes }),
    }));
    // Merge clients for call types + presentation
    if ((isCallType || isPresentationType) && Array.isArray(parsed.clients) && parsed.clients.length > 0) {
      setClients(parsed.clients.slice(0, 3).map((c, i) => ({
        client_number: i + 1,
        client_name: c.client_name || '',
        products: (c.products || [emptyProduct()]).map(p => ({
          product_name: p.product_name || '',
          result: p.result || 'pending',
          weekly_volume: p.weekly_volume ?? '',
          loss_reason: p.loss_reason || '',
        })),
      })));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!type) return;
    setSaving(true);

    // Auto-compute stage/outcome from product results for call + presentation types
    let computedStage = form.stage;
    let computedOutcome = form.outcome;
    if (isCallType || isPresentationType) {
      const allProducts = clients.flatMap(c => c.products).filter(p => p.product_name.trim());
      if (allProducts.length === 0) {
        computedStage = 'planning';
        computedOutcome = null;
      } else {
        const allDone = allProducts.every(p => p.result === 'sale' || p.result === 'no_sale');
        const anyNonPending = allProducts.some(p => p.result !== 'pending');
        const anySale = allProducts.some(p => p.result === 'sale');
        if (allDone) {
          computedStage = 'complete';
          computedOutcome = anySale ? 'sale' : 'no_sale';
        } else if (anyNonPending) {
          computedStage = 'in_process';
          computedOutcome = null;
        } else {
          computedStage = 'planning';
          computedOutcome = null;
        }
      }
    }

    try {
      await api.createSalesLog({
        ...form,
        stage: computedStage,
        outcome: computedOutcome,
        type,
        clients: isCallType || isPresentationType ? clients : [],
      });
      navigate(-1);
    } catch (err) {
      alert('Could not save: ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  // Client label differs by type
  const clientLabel = type === 'distributor_call' ? 'Contact' : 'Client';

  return (
    <div className="max-w-3xl mx-auto px-6 py-8">
      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <div className="flex items-center gap-4 mb-8">
        <button
          onClick={() => navigate(-1)}
          className="text-gray-400 hover:text-gray-600 transition-colors text-sm"
        >
          ← Back
        </button>
        <div className="flex-1">
          <h1 className="text-2xl font-semibold tracking-tight text-gray-900">
            {TYPE_OPTIONS.find(o => o.value === type)?.icon}{' '}
            {TYPE_OPTIONS.find(o => o.value === type)
              ? `${TYPE_OPTIONS.find(o => o.value === type).label}${TYPE_OPTIONS.find(o => o.value === type).sub ? ` – ${TYPE_OPTIONS.find(o => o.value === type).sub}` : ''}`
              : 'Log Activity'}
          </h1>
          <p className="text-sm text-gray-500">
            {TYPE_OPTIONS.find(o => o.value === type)?.desc ?? 'Record a sales call or trade show event'}
          </p>
        </div>
        {type && SR && (
          <button
            type="button"
            onClick={() => setShowVoiceModal(true)}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-green-50 border border-green-200 text-green-700 hover:bg-green-100 transition-colors text-sm font-medium"
          >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4">
              <path d="M7 4a3 3 0 016 0v6a3 3 0 11-6 0V4z" />
              <path d="M5.5 9.643a.75.75 0 00-1.5 0V10c0 3.06 2.29 5.585 5.25 5.954V17.5h-1.5a.75.75 0 000 1.5h4.5a.75.75 0 000-1.5H10.5v-1.546A6.001 6.001 0 0016 10v-.357a.75.75 0 00-1.5 0V10a4.5 4.5 0 01-9 0v-.357z" />
            </svg>
            Fill by Voice
          </button>
        )}
      </div>

      {!type && (
        <div className="text-red-500 text-sm">No activity type selected. Please use the Log Activity dropdown.</div>
      )}

      {showVoiceModal && (
        <VoiceToFormModal
          type={type}
          distributors={distributors}
          manufacturers={manufacturers}
          accounts={accountNames}
          contacts={contactNames}
          products={productNames}
          onFill={handleVoiceFill}
          onClose={() => setShowVoiceModal(false)}
        />
      )}

      {type && (
        <form onSubmit={handleSubmit} className="space-y-5">

          {/* ── Core info ──────────────────────────────────────────────────── */}
          <SectionHeader>Details</SectionHeader>

          {/* Operator / Distributor name — shown first for call types */}
          {isCallType && (
            <Field label={type === 'operator_call' ? 'Operator name' : 'Distributor contact'} required>
              <AutocompleteInput
                value={form.operator_name}
                onChange={val => set('operator_name', val)}
                options={type === 'operator_call' ? accountNames : contactNames}
                placeholder={type === 'operator_call' ? 'e.g. Golden Fork Restaurant' : 'e.g. Sysco Chicago — Jane Smith'}
                className={inputCls}
                required
              />
            </Field>
          )}

          <div className="grid grid-cols-2 gap-4">
            <Field label="Sales Rep" required>
              <select
                value={form.user_id}
                onChange={e => set('user_id', e.target.value)}
                className={selectCls}
                required
              >
                <option value="">Select rep…</option>
                {users.filter(u => u.role === 'rep').map(u => (
                  <option key={u.id} value={u.id}>{u.name}</option>
                ))}
              </select>
            </Field>

            <Field label="Date" required>
              <input
                type="date"
                value={form.activity_date}
                onChange={e => set('activity_date', e.target.value)}
                className={inputCls}
                required
              />
            </Field>
          </div>

          {/* ── Stage — manual only for trade show; auto-computed for call types ── */}
          {type === 'trade_show' && (
            <Field label="Stage" required>
              <div className="flex gap-2">
                {STAGES.map(s => (
                  <button
                    key={s.value}
                    type="button"
                    onClick={() => {
                      set('stage', s.value);
                      if (s.value !== 'complete') set('outcome', null);
                    }}
                    className={`flex-1 py-2 rounded-lg border text-sm font-medium transition-colors ${
                      form.stage === s.value
                        ? 'bg-gray-900 text-white border-gray-900'
                        : 'bg-white text-gray-600 border-gray-300 hover:bg-gray-50'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </Field>
          )}

          {/* ── Distributor (for all types) ─────────────────────────────────── */}
          <Field label={type === 'trade_show' ? 'Hosting distributor' : 'Distributor'} required={isPresentationType}>
            <select
              value={form.distributor_id}
              onChange={e => set('distributor_id', e.target.value)}
              className={selectCls}
              required={isPresentationType}
            >
              <option value="">Select distributor…</option>
              {distributors.map(d => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
          </Field>

          {/* ── Presented To (distributor presentation only) ─────────────────── */}
          {isPresentationType && (
            <Field label="Presented to (contact at distributor)" required>
              <input
                type="text"
                value={form.presented_to}
                onChange={e => set('presented_to', e.target.value)}
                placeholder="e.g. Jane Smith — Category Manager"
                className={inputCls}
                required
              />
            </Field>
          )}

          {/* ── Manufacturer (trade show + distributor presentation) ────────── */}
          {(type === 'trade_show' || isPresentationType) && (
            <Field label="Manufacturer featured" required>
              <select
                value={form.manufacturer_id}
                onChange={e => set('manufacturer_id', e.target.value)}
                className={selectCls}
                required
              >
                <option value="">Select manufacturer…</option>
                {manufacturers.map(m => (
                  <option key={m.id} value={m.id}>{m.name}</option>
                ))}
              </select>
            </Field>
          )}

          {/* ── Trade show notes ────────────────────────────────────────────── */}
          {type === 'trade_show' && (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-sm font-medium text-gray-700">Description / notes</label>
                <VoiceDictateButton
                  onTranscript={text => set('notes', form.notes ? form.notes + ' ' + text : text)}
                />
              </div>
              <textarea
                rows={5}
                placeholder="Describe the day — operators met, products showcased, outcomes, follow-ups needed…"
                value={form.notes}
                onChange={e => set('notes', e.target.value)}
                className={inputCls + ' resize-none'}
              />
            </div>
          )}

          {/* ── Clients (call types + presentation) ────────────────────────── */}
          {(isCallType || isPresentationType) && (
            <div>
              <SectionHeader>
                {type === 'operator_call' ? 'Clients at this operator' : type === 'distributor_presentation' ? 'Clients & SKUs presented' : 'Operator accounts discussed'}
              </SectionHeader>

              <div className="space-y-4">
                {clients.map((client, idx) => (
                  <ClientBlock
                    key={idx}
                    client={client}
                    idx={idx}
                    typeLabel={clientLabel}
                    onUpdate={(field, val) => updateClient(idx, field, val)}
                    onRemove={() => removeClient(idx)}
                    canRemove={idx > 0}
                    clientSuggestions={type === 'distributor_call' ? accountNames : manufacturerNames}
                    productSuggestions={productNames}
                  />
                ))}
              </div>

              {clients.length < 3 && (
                <button
                  type="button"
                  onClick={addClient}
                  className="mt-3 text-sm text-green-600 hover:text-green-700 font-medium"
                >
                  + Add {clientLabel} {clients.length + 1}
                </button>
              )}
            </div>
          )}

          {/* ── Notes (call types + presentation) ──────────────────────────── */}
          {(isCallType || isPresentationType) && (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-sm font-medium text-gray-700">Additional notes</label>
                <VoiceDictateButton
                  onTranscript={text => set('notes', form.notes ? form.notes + ' ' + text : text)}
                />
              </div>
              <textarea
                rows={3}
                placeholder="Any additional context, follow-ups needed, next steps…"
                value={form.notes}
                onChange={e => set('notes', e.target.value)}
                className={inputCls + ' resize-none'}
              />
            </div>
          )}

          {/* ── Submit ─────────────────────────────────────────────────────── */}
          <div className="flex gap-3 pt-4 border-t border-gray-100">
            <button
              type="submit"
              disabled={saving}
              className="flex-1 py-3 rounded-xl bg-green-600 hover:bg-green-700 text-white font-semibold text-sm transition-colors disabled:opacity-50"
            >
              {saving ? 'Saving…' : 'Save Activity'}
            </button>
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="px-6 py-3 rounded-xl border border-gray-300 text-gray-600 font-medium text-sm hover:bg-gray-50 transition-colors"
            >
              Cancel
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
