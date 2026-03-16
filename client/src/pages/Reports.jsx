import { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { api } from '../api';

const PERIODS = [
  { value: '', label: 'All Time' },
  { value: '2026', label: '2026' },
  { value: '2026-01', label: 'Jan 2026' },
  { value: '2026-02', label: 'Feb 2026' },
  { value: '2026-03', label: 'Mar 2026' },
  { value: '2025', label: '2025' },
];

const TYPE_ICONS = { call: '📞', visit: '🤝', email: '📧', demo: '🍽️' };

export default function Reports() {
  const location = useLocation();
  const [manufacturers, setManufacturers] = useState([]);
  const [selectedMfr, setSelectedMfr] = useState('');
  const [period, setPeriod] = useState('2026');
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    api.getManufacturers({ active: 'true' }).then(data => {
      setManufacturers(data);
      // Auto-select from dashboard navigation state, or default to first
      const navId = location.state?.manufacturer_id;
      if (navId) {
        setSelectedMfr(String(navId));
      } else if (data.length > 0) {
        setSelectedMfr(String(data[0].id));
      }
    });
  }, []);

  useEffect(() => {
    if (selectedMfr) loadReport();
  }, [selectedMfr, period]);

  async function loadReport() {
    setLoading(true);
    try {
      const params = {};
      if (period) params.period = period;
      setReport(await api.getManufacturerReport(selectedMfr, params));
    } catch (e) {
      setReport(null);
    } finally {
      setLoading(false);
    }
  }

  function printReport() {
    window.print();
  }

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Client Reports</h1>
          <p className="text-sm text-gray-500 mt-1">Activity reports for each manufacturer client</p>
        </div>
        {report && (
          <button onClick={printReport} className="btn-secondary">🖨️ Print / Export</button>
        )}
      </div>

      {/* Controls */}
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

      {!loading && !report && selectedMfr && (
        <div className="text-center py-12 text-gray-400">No data found for this manufacturer</div>
      )}

      {!loading && !selectedMfr && (
        <div className="text-center py-12 text-gray-400">Select a manufacturer above to generate a report</div>
      )}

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
              <div className="text-right text-sm text-gray-400">
                <p>Generated {new Date().toLocaleDateString()}</p>
              </div>
            </div>
          </div>

          {/* Summary stats */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[
              { label: 'Sales Calls', value: report.summary.total_activities, icon: '🤝', color: 'bg-blue-50 text-blue-700' },
              { label: 'Email Campaigns', value: report.summary.total_campaigns, icon: '📧', color: 'bg-purple-50 text-purple-700', sub: `${report.summary.total_campaign_recipients} recipients` },
              { label: 'Trade Shows', value: report.summary.total_trade_shows, icon: '🎪', color: 'bg-orange-50 text-orange-700', sub: `${report.summary.total_trade_show_attendees} attendees` },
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

          {/* Products in Line */}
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

          {/* Sales Call Activity */}
          {report.activities.length > 0 && (
            <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
              <h3 className="font-semibold text-gray-800 mb-3">Sales Calls & Presentations ({report.activities.length})</h3>
              <div className="space-y-3">
                {report.activities.map(a => (
                  <div key={a.id} className="border border-gray-100 rounded-lg p-3">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="text-base">{TYPE_ICONS[a.type] || '📝'}</span>
                          <span className="font-medium text-gray-800 text-sm">{a.subject}</span>
                        </div>
                        <div className="flex flex-wrap gap-3 text-xs text-gray-500">
                          {a.account_name && <span>🏢 {a.account_name}</span>}
                          {a.contact_name && <span>👤 {a.contact_name}</span>}
                          {a.products_shown && <span className="text-brand-600">📦 {a.products_shown}</span>}
                        </div>
                        {a.outcome && <p className="text-xs text-gray-500 mt-1 italic">{a.outcome}</p>}
                      </div>
                      <span className="text-xs text-gray-400 flex-shrink-0">{a.activity_date}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Campaigns */}
          {report.campaigns.length > 0 && (
            <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
              <h3 className="font-semibold text-gray-800 mb-3">Email Campaigns ({report.campaigns.length})</h3>
              <div className="space-y-2">
                {report.campaigns.map(c => (
                  <div key={c.id} className="flex items-center justify-between border border-gray-100 rounded-lg p-3">
                    <div>
                      <p className="font-medium text-sm text-gray-800">{c.name}</p>
                      {c.subject && <p className="text-xs text-gray-500">Subject: {c.subject}</p>}
                    </div>
                    <div className="text-right text-xs text-gray-500">
                      <p className={`font-medium ${c.status === 'sent' ? 'text-green-600' : 'text-gray-400'}`}>{c.status}</p>
                      <p>{c.recipient_count} recipients</p>
                      {c.sent_date && <p>{c.sent_date}</p>}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Trade Shows */}
          {report.tradeShows.length > 0 && (
            <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
              <h3 className="font-semibold text-gray-800 mb-3">Trade Shows ({report.tradeShows.length})</h3>
              <div className="space-y-2">
                {report.tradeShows.map(ts => (
                  <div key={ts.id} className="flex items-center justify-between border border-gray-100 rounded-lg p-3">
                    <div>
                      <p className="font-medium text-sm text-gray-800">{ts.name}</p>
                      <div className="flex gap-3 text-xs text-gray-500 mt-0.5">
                        {ts.distributor_name && <span>🚚 {ts.distributor_name}</span>}
                        {ts.show_date && <span>📅 {ts.show_date}</span>}
                        {ts.products_shown && <span className="text-brand-600">📦 {ts.products_shown}</span>}
                      </div>
                    </div>
                    <div className="text-right text-xs text-gray-500">
                      <p className="font-medium">{ts.attendee_count} attendees</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Unique Operators Reached */}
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
        </div>
      )}
    </div>
  );
}
