import { useState, useEffect } from 'react';
import { api } from '../api';
import Modal from '../components/Modal';

const STATUS_COLORS = {
  draft: 'bg-gray-100 text-gray-600',
  sent: 'bg-green-100 text-green-700',
  scheduled: 'bg-blue-100 text-blue-700',
};

const TYPE_ICONS = {
  email: '📧',
  flyer: '📄',
  newsletter: '📰',
};

export default function Campaigns() {
  const [campaigns, setCampaigns] = useState([]);
  const [manufacturers, setManufacturers] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterMfr, setFilterMfr] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [recipientModalOpen, setRecipientModalOpen] = useState(false);
  const [selectedCampaign, setSelectedCampaign] = useState(null);
  const [selectedAccounts, setSelectedAccounts] = useState([]);

  useEffect(() => {
    load();
    api.getManufacturers().then(setManufacturers);
    api.getAccounts().then(setAccounts);
  }, []);

  async function load() {
    setLoading(true);
    try {
      setCampaigns(await api.getCampaigns());
    } finally {
      setLoading(false);
    }
  }

  const filtered = campaigns.filter(c => {
    if (filterMfr && String(c.manufacturer_id) !== filterMfr) return false;
    if (filterStatus && c.status !== filterStatus) return false;
    return true;
  });

  async function openRecipients(campaign) {
    const full = await api.getCampaign(campaign.id);
    setSelectedCampaign(full);
    setSelectedAccounts([]);
    setRecipientModalOpen(true);
  }

  async function sendToAccounts() {
    if (selectedAccounts.length === 0) return;
    try {
      await api.addCampaignRecipients(selectedCampaign.id, { account_ids: selectedAccounts });
      const updated = await api.getCampaign(selectedCampaign.id);
      setSelectedCampaign(updated);
      setSelectedAccounts([]);
      load();
    } catch (e) {
      alert(e.message);
    }
  }

  const existingRecipientIds = selectedCampaign?.recipients?.map(r => r.account_id) || [];
  const availableAccounts = accounts.filter(a => !existingRecipientIds.includes(a.id));

  return (
    <div className="p-6">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Campaigns</h1>
        <p className="text-sm text-gray-500 mt-1">Email campaigns and marketing outreach</p>
      </div>

      {/* Filters */}
      <div className="flex gap-3 mb-5">
        <select className="input w-52" value={filterMfr} onChange={e => setFilterMfr(e.target.value)}>
          <option value="">All Manufacturers</option>
          {manufacturers.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
        <select className="input w-40" value={filterStatus} onChange={e => setFilterStatus(e.target.value)}>
          <option value="">All Statuses</option>
          <option value="draft">Draft</option>
          <option value="sent">Sent</option>
          <option value="scheduled">Scheduled</option>
        </select>
      </div>

      {loading ? (
        <div className="text-center py-12 text-gray-400">Loading...</div>
      ) : (
        <div className="space-y-3">
          {filtered.map(c => (
            <div key={c.id} className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm hover:shadow-md transition-shadow">
              <div className="flex items-start gap-4">
                <div className="text-3xl">{TYPE_ICONS[c.type] || '📧'}</div>
                <div className="flex-1">
                  <div className="flex items-center gap-3 mb-1">
                    <h3 className="font-semibold text-gray-900">{c.name}</h3>
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium capitalize ${STATUS_COLORS[c.status]}`}>{c.status}</span>
                    <span className="text-xs px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 capitalize">{c.type}</span>
                  </div>
                  {c.subject && <p className="text-sm text-gray-600 mb-1">Subject: <span className="text-gray-800">{c.subject}</span></p>}
                  <div className="flex items-center gap-4 text-sm text-gray-500">
                    {c.manufacturer_name && <span>🏭 {c.manufacturer_name}</span>}
                    <span>👥 {c.recipient_count} recipients</span>
                    {c.sent_date && <span>📅 Sent {c.sent_date}</span>}
                  </div>
                  {c.description && <p className="text-xs text-gray-400 mt-2 line-clamp-1">{c.description}</p>}
                </div>
                <div className="flex gap-2 flex-shrink-0">
                  <button onClick={() => openRecipients(c)} className="text-xs bg-brand-50 text-brand-700 hover:bg-brand-100 px-3 py-1.5 rounded-lg font-medium">Recipients</button>
                </div>
              </div>
            </div>
          ))}
          {filtered.length === 0 && <div className="text-center py-12 text-gray-400">No campaigns found</div>}
        </div>
      )}

      {/* Recipients modal */}
      {selectedCampaign && (
        <Modal open={recipientModalOpen} onClose={() => setRecipientModalOpen(false)} title={`Recipients — ${selectedCampaign.name}`}>
          <div className="mb-4">
            <p className="text-sm text-gray-500 mb-3">{selectedCampaign.recipients?.length || 0} recipients total</p>

            {selectedCampaign.recipients?.length > 0 && (
              <div className="mb-4 max-h-40 overflow-y-auto border border-gray-200 rounded-lg">
                {selectedCampaign.recipients.map(r => (
                  <div key={r.id} className="flex items-center justify-between px-3 py-2 border-b border-gray-100 last:border-0 text-sm">
                    <span className="font-medium text-gray-800">{r.account_name}</span>
                    <span className={`text-xs px-2 py-0.5 rounded-full ${r.status === 'opened' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>{r.status}</span>
                  </div>
                ))}
              </div>
            )}

            <p className="text-sm font-medium text-gray-700 mb-2">Add operators:</p>
            <div className="max-h-48 overflow-y-auto border border-gray-200 rounded-lg">
              {availableAccounts.map(a => (
                <label key={a.id} className="flex items-center gap-2 px-3 py-2 border-b border-gray-100 last:border-0 hover:bg-gray-50 cursor-pointer text-sm">
                  <input
                    type="checkbox"
                    checked={selectedAccounts.includes(a.id)}
                    onChange={e => {
                      if (e.target.checked) setSelectedAccounts(prev => [...prev, a.id]);
                      else setSelectedAccounts(prev => prev.filter(id => id !== a.id));
                    }}
                  />
                  <span className="font-medium">{a.name}</span>
                  <span className="text-gray-400 text-xs">{a.city}</span>
                </label>
              ))}
              {availableAccounts.length === 0 && <p className="text-gray-400 text-sm px-3 py-2">All operators already added</p>}
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button onClick={() => setRecipientModalOpen(false)} className="btn-secondary">Close</button>
            {selectedAccounts.length > 0 && (
              <button onClick={sendToAccounts} className="btn-primary">Add {selectedAccounts.length} Operators</button>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}
