import { useState, useEffect, useRef, useCallback } from 'react';
import { api } from '../api';

// ── Filter Panel ──────────────────────────────────────────────
function FilterPanel({ onSearch, loading }) {
  const [filters, setFilters] = useState({
    segment: '', state: '', city: '', zip: '', cuisine: '',
    min_revenue: '', max_revenue: '',
    menu_keywords: '', purchasing_manufacturer: '',
    sort_by: 'annual_revenue', sort_dir: 'DESC', limit: 50,
  });

  const set = (k, v) => setFilters(f => ({ ...f, [k]: v }));

  const handleSubmit = (e) => {
    e.preventDefault();
    onSearch(filters);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-semibold text-gray-600 mb-1">Segment</label>
          <select value={filters.segment} onChange={e => set('segment', e.target.value)} className="w-full border rounded px-2.5 py-1.5 text-sm" style={{ borderColor: '#DDDBDA' }}>
            <option value="">All segments</option>
            <option value="restaurant">Restaurant</option>
            <option value="school">School / K-12</option>
            <option value="university">University</option>
            <option value="hospital">Hospital / Healthcare</option>
            <option value="hotel">Hotel</option>
            <option value="catering">Catering</option>
            <option value="senior_living">Senior Living</option>
            <option value="corporate">Corporate Dining</option>
            <option value="military">Military</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold text-gray-600 mb-1">State</label>
          <input value={filters.state} onChange={e => set('state', e.target.value)} className="w-full border rounded px-2.5 py-1.5 text-sm" placeholder="e.g. CA, NY" style={{ borderColor: '#DDDBDA' }} />
        </div>
        <div>
          <label className="block text-xs font-semibold text-gray-600 mb-1">City</label>
          <input value={filters.city} onChange={e => set('city', e.target.value)} className="w-full border rounded px-2.5 py-1.5 text-sm" placeholder="e.g. Chicago" style={{ borderColor: '#DDDBDA' }} />
        </div>
        <div>
          <label className="block text-xs font-semibold text-gray-600 mb-1">ZIP Code</label>
          <input value={filters.zip} onChange={e => set('zip', e.target.value)} className="w-full border rounded px-2.5 py-1.5 text-sm" placeholder="e.g. 60601" style={{ borderColor: '#DDDBDA' }} />
        </div>
        <div>
          <label className="block text-xs font-semibold text-gray-600 mb-1">Cuisine / Type</label>
          <input value={filters.cuisine} onChange={e => set('cuisine', e.target.value)} className="w-full border rounded px-2.5 py-1.5 text-sm" placeholder="e.g. Italian, BBQ" style={{ borderColor: '#DDDBDA' }} />
        </div>
        <div>
          <label className="block text-xs font-semibold text-gray-600 mb-1">Menu Keywords</label>
          <input value={filters.menu_keywords} onChange={e => set('menu_keywords', e.target.value)} className="w-full border rounded px-2.5 py-1.5 text-sm" placeholder="e.g. burger, seafood" style={{ borderColor: '#DDDBDA' }} />
        </div>
        <div>
          <label className="block text-xs font-semibold text-gray-600 mb-1">Min Revenue</label>
          <input type="number" value={filters.min_revenue} onChange={e => set('min_revenue', e.target.value)} className="w-full border rounded px-2.5 py-1.5 text-sm" placeholder="e.g. 500000" style={{ borderColor: '#DDDBDA' }} />
        </div>
        <div>
          <label className="block text-xs font-semibold text-gray-600 mb-1">Max Revenue</label>
          <input type="number" value={filters.max_revenue} onChange={e => set('max_revenue', e.target.value)} className="w-full border rounded px-2.5 py-1.5 text-sm" placeholder="e.g. 5000000" style={{ borderColor: '#DDDBDA' }} />
        </div>
        <div className="col-span-2">
          <label className="block text-xs font-semibold text-gray-600 mb-1">Purchasing Manufacturer</label>
          <input value={filters.purchasing_manufacturer} onChange={e => set('purchasing_manufacturer', e.target.value)} className="w-full border rounded px-2.5 py-1.5 text-sm" placeholder="e.g. Kraft Heinz, Tyson" style={{ borderColor: '#DDDBDA' }} />
        </div>
      </div>

      <div className="flex items-center gap-3">
        <div className="flex-1 flex items-center gap-2">
          <label className="text-xs font-semibold text-gray-600">Results:</label>
          <select value={filters.limit} onChange={e => set('limit', Number(e.target.value))} className="border rounded px-2 py-1 text-sm" style={{ borderColor: '#DDDBDA' }}>
            <option value={25}>25</option>
            <option value={50}>50</option>
            <option value={100}>100</option>
            <option value={200}>200</option>
          </select>
        </div>
        <button
          type="submit"
          disabled={loading}
          className="px-5 py-2 rounded text-sm font-semibold text-white disabled:opacity-50"
          style={{ background: '#0176D3' }}
        >
          {loading ? 'Searching...' : 'Search Leads'}
        </button>
      </div>
    </form>
  );
}

// ── Results Table ─────────────────────────────────────────────
function ResultsTable({ data }) {
  if (!data || data.records.length === 0) return null;

  // Show first 8 columns max for readability
  const displayCols = data.columns.slice(0, 8);

  return (
    <div className="overflow-x-auto border rounded-lg" style={{ borderColor: '#DDDBDA' }}>
      <table className="w-full text-sm">
        <thead>
          <tr className="bg-gray-50 border-b" style={{ borderColor: '#DDDBDA' }}>
            {displayCols.map(col => (
              <th key={col} className="text-left px-3 py-2 font-semibold text-gray-600 text-xs uppercase tracking-wider whitespace-nowrap">
                {col.replace(/_/g, ' ')}
              </th>
            ))}
            {data.columns.length > 8 && (
              <th className="text-left px-3 py-2 font-semibold text-gray-400 text-xs">
                +{data.columns.length - 8} more
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {data.records.map((row, i) => (
            <tr key={i} className="border-b hover:bg-blue-50/30 transition-colors" style={{ borderColor: '#F3F2F2' }}>
              {displayCols.map(col => (
                <td key={col} className="px-3 py-2 text-gray-700 whitespace-nowrap max-w-[200px] truncate">
                  {row[col] != null ? String(row[col]) : '—'}
                </td>
              ))}
              {data.columns.length > 8 && <td />}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="px-3 py-2 text-xs text-gray-500 bg-gray-50 border-t" style={{ borderColor: '#DDDBDA' }}>
        Showing {data.records.length} of {data.row_count} results
      </div>
    </div>
  );
}

// ── Chat Agent ────────────────────────────────────────────────
function ChatAgent({ onDataReceived }) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const send = async () => {
    if (!input.trim() || loading) return;
    const userMsg = { role: 'user', content: input.trim() };
    const updatedMessages = [...messages, userMsg];
    setMessages(updatedMessages);
    setInput('');
    setLoading(true);

    try {
      const res = await api.leadTargetingAgent({
        message: userMsg.content,
        history: updatedMessages.slice(-10), // Keep last 10 messages for context
      });
      setMessages(prev => [...prev, { role: 'assistant', content: res.message }]);
      if (res.data) onDataReceived(res.data);
    } catch (e) {
      setMessages(prev => [...prev, { role: 'assistant', content: `Error: ${e.message}` }]);
    } finally {
      setLoading(false);
    }
  };

  const suggestions = [
    'Find 50 high-revenue Italian restaurants in New York',
    'Which schools in Texas have the largest purchasing volume?',
    'Show me operators that buy Kraft Heinz products but not Tyson',
    'Find restaurants with seafood on the menu in Florida',
  ];

  return (
    <div className="flex flex-col h-full">
      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {messages.length === 0 && (
          <div className="text-center py-8">
            <div className="text-3xl mb-3">
              <svg viewBox="0 0 24 24" className="w-10 h-10 mx-auto" fill="none" stroke="#0176D3" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M15.042 21.672L13.684 16.6m0 0l-2.51 2.225.569-9.47 5.227 7.917-3.286-.672zM12 2.25V4.5m5.834.166l-1.591 1.591M20.25 10.5H18M7.757 14.743l-1.59 1.59M6 10.5H3.75m4.007-4.243l-1.59-1.59" />
              </svg>
            </div>
            <h3 className="text-lg font-semibold mb-1" style={{ color: '#032D60' }}>Lead Targeting Agent</h3>
            <p className="text-sm text-gray-500 mb-4">
              Ask me to find leads from 1.2M+ operators. I can search by segment, location, menu items, and purchasing data.
            </p>
            <div className="flex flex-wrap gap-2 justify-center">
              {suggestions.map((s, i) => (
                <button
                  key={i}
                  onClick={() => setInput(s)}
                  className="text-xs px-3 py-1.5 rounded-full border hover:bg-blue-50 transition-colors"
                  style={{ borderColor: '#DDDBDA', color: '#0176D3' }}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m, i) => (
          <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div
              className={`max-w-[85%] rounded-lg px-4 py-2.5 text-sm whitespace-pre-wrap ${
                m.role === 'user'
                  ? 'text-white'
                  : 'bg-white border text-gray-700'
              }`}
              style={m.role === 'user' ? { background: '#0176D3' } : { borderColor: '#DDDBDA' }}
            >
              {m.content}
            </div>
          </div>
        ))}

        {loading && (
          <div className="flex justify-start">
            <div className="bg-white border rounded-lg px-4 py-2.5 text-sm text-gray-400" style={{ borderColor: '#DDDBDA' }}>
              Searching operators...
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <div className="border-t p-3" style={{ borderColor: '#DDDBDA' }}>
        <div className="flex gap-2">
          <input
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && !e.shiftKey && send()}
            placeholder="e.g. Find 50 schools in Ohio buying proteins..."
            className="flex-1 border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300"
            style={{ borderColor: '#DDDBDA' }}
            disabled={loading}
          />
          <button
            onClick={send}
            disabled={loading || !input.trim()}
            className="px-4 py-2 rounded-lg text-sm font-semibold text-white disabled:opacity-50"
            style={{ background: '#0176D3' }}
          >
            <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
              <path d="M10.894 2.553a1 1 0 00-1.788 0l-7 14a1 1 0 001.169 1.409l5-1.429A1 1 0 009 15.571V11a1 1 0 112 0v4.571a1 1 0 00.725.962l5 1.428a1 1 0 001.17-1.408l-7-14z" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Main Page ─────────────────────────────────────────────────
export default function LeadTargeting() {
  const [config, setConfig] = useState(null);
  const [loading, setLoading] = useState(true);
  const [searchLoading, setSearchLoading] = useState(false);
  const [activeTab, setActiveTab] = useState('agent'); // 'agent' | 'filters'
  const [results, setResults] = useState(null);

  useEffect(() => {
    api.getLeadTargetingConfig()
      .then(c => setConfig(c))
      .catch(() => setConfig({ configured: false }))
      .finally(() => setLoading(false));
  }, []);

  const handleSearch = async (filters) => {
    setSearchLoading(true);
    try {
      const data = await api.leadTargetingSearch(filters);
      setResults(data);
    } catch (e) {
      alert(e.message);
    } finally {
      setSearchLoading(false);
    }
  };

  if (loading) {
    return <div className="p-6 flex items-center justify-center h-64 text-gray-500">Loading...</div>;
  }

  if (!config?.configured) {
    return (
      <div className="p-6 max-w-2xl mx-auto mt-12">
        <div className="bg-white rounded-lg shadow-sm border p-8 text-center" style={{ borderColor: '#DDDBDA' }}>
          <div className="w-16 h-16 mx-auto mb-4 rounded-full flex items-center justify-center" style={{ background: '#EFF5FB' }}>
            <svg viewBox="0 0 24 24" className="w-8 h-8" fill="none" stroke="#0176D3" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M15.042 21.672L13.684 16.6m0 0l-2.51 2.225.569-9.47 5.227 7.917-3.286-.672zM12 2.25V4.5m5.834.166l-1.591 1.591M20.25 10.5H18M7.757 14.743l-1.59 1.59M6 10.5H3.75m4.007-4.243l-1.59-1.59" />
            </svg>
          </div>
          <h2 className="text-xl font-bold mb-2" style={{ color: '#032D60' }}>Connect to Metabase</h2>
          <p className="text-gray-600 mb-6">
            Connect your Metabase data warehouse to enable AI-powered lead targeting across 1.2M+ operators.
          </p>
          <div className="bg-gray-50 rounded-lg p-4 text-left text-sm font-mono mb-6">
            <div className="mb-1"><span className="text-blue-600">METABASE_URL</span>=<span className="text-gray-500">https://your-metabase.com</span></div>
            <div className="mb-1"><span className="text-blue-600">METABASE_API_KEY</span>=<span className="text-gray-500">your-api-key</span></div>
            <div><span className="text-blue-600">METABASE_DATABASE_ID</span>=<span className="text-gray-500">1</span></div>
          </div>
          <div className="text-sm text-gray-500 space-y-2 text-left">
            <p><strong>Step 1:</strong> In Metabase, go to Admin &gt; Settings &gt; Authentication &gt; API Keys and create a new key.</p>
            <p><strong>Step 2:</strong> Find your database ID in Admin &gt; Databases (the number in the URL).</p>
            <p><strong>Step 3:</strong> Set the environment variables above and restart the server.</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="px-6 py-4 bg-white border-b flex items-center justify-between" style={{ borderColor: '#DDDBDA' }}>
        <div>
          <h1 className="text-xl font-bold" style={{ color: '#032D60' }}>Lead Targeting</h1>
          <p className="text-sm text-gray-500 mt-0.5">AI-powered lead discovery from 1.2M+ operators</p>
        </div>
        <div className="flex rounded-lg border overflow-hidden" style={{ borderColor: '#DDDBDA' }}>
          <button
            onClick={() => setActiveTab('agent')}
            className={`px-4 py-1.5 text-sm font-medium transition-colors ${
              activeTab === 'agent' ? 'text-white' : 'text-gray-600 hover:bg-gray-50'
            }`}
            style={activeTab === 'agent' ? { background: '#0176D3' } : {}}
          >
            AI Agent
          </button>
          <button
            onClick={() => setActiveTab('filters')}
            className={`px-4 py-1.5 text-sm font-medium transition-colors border-l ${
              activeTab === 'filters' ? 'text-white' : 'text-gray-600 hover:bg-gray-50'
            }`}
            style={activeTab === 'filters' ? { background: '#0176D3', borderColor: '#0176D3' } : { borderColor: '#DDDBDA' }}
          >
            Filters
          </button>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 flex min-h-0">
        {activeTab === 'agent' ? (
          <div className="flex-1 flex min-h-0">
            {/* Chat panel */}
            <div className="flex-1 flex flex-col min-h-0 border-r" style={{ borderColor: '#DDDBDA' }}>
              <ChatAgent onDataReceived={setResults} />
            </div>
            {/* Results panel */}
            {results && (
              <div className="w-1/2 overflow-auto p-4 bg-gray-50">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-semibold" style={{ color: '#032D60' }}>
                    Results ({results.row_count} found)
                  </h3>
                  <button onClick={() => setResults(null)} className="text-xs text-gray-400 hover:text-gray-600">
                    Clear
                  </button>
                </div>
                <ResultsTable data={results} />
              </div>
            )}
          </div>
        ) : (
          <div className="flex-1 overflow-auto p-6">
            <div className="max-w-4xl mx-auto space-y-6">
              <div className="bg-white rounded-lg border p-5" style={{ borderColor: '#DDDBDA' }}>
                <h2 className="text-base font-semibold mb-4" style={{ color: '#032D60' }}>Search Filters</h2>
                <FilterPanel onSearch={handleSearch} loading={searchLoading} />
              </div>
              {results && <ResultsTable data={results} />}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
