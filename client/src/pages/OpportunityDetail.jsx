import { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { api } from '../api';
import { StageBadge, ActivityTypeBadge } from '../components/StatusBadge';

const STAGES = ['prospecting', 'discovery', 'proposal', 'negotiation', 'closed_won', 'closed_lost'];
const STAGE_LABELS = {
  prospecting: 'Prospecting', discovery: 'Discovery', proposal: 'Proposal',
  negotiation: 'Negotiation', closed_won: 'Closed Won', closed_lost: 'Closed Lost',
};
const STAGE_PROB = { prospecting: 10, discovery: 20, proposal: 50, negotiation: 75, closed_won: 100, closed_lost: 0 };

const fmt = (n) => n != null ? new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(n) : '—';

export default function OpportunityDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [opp, setOpp] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    try {
      const data = await api.getOpportunity(id);
      setOpp(data);
    } catch {
      navigate('/opportunities');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [id]);

  const handleStageChange = async (stage) => {
    await api.updateOpportunity(id, { stage, probability: STAGE_PROB[stage] });
    load();
  };

  const handleDelete = async () => {
    if (!confirm('Delete this opportunity?')) return;
    await api.deleteOpportunity(id);
    navigate('/opportunities');
  };

  if (loading) return <div className="p-8 text-gray-500">Loading...</div>;
  if (!opp) return null;

  const stageIdx = STAGES.indexOf(opp.stage);

  return (
    <div className="p-6">
      <div className="text-sm text-gray-500 mb-4">
        <Link to="/opportunities" className="hover:text-brand-600">Pipeline</Link>
        <span className="mx-2">/</span>
        <span className="text-gray-900 font-medium">{opp.title}</span>
      </div>

      <div className="card p-5 mb-6">
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">{opp.title}</h1>
            <div className="flex items-center gap-3 mt-2">
              <StageBadge stage={opp.stage} />
              <span className="text-gray-500 text-sm">{opp.probability}% probability</span>
            </div>
            <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
              <div><span className="text-gray-500">Account: </span>
                <Link to={`/accounts/${opp.account_id}`} className="text-brand-600 hover:underline">{opp.account_name}</Link>
              </div>
              {opp.contact_name && <div><span className="text-gray-500">Contact: </span>{opp.contact_name}</div>}
              {opp.value != null && <div><span className="text-gray-500">Value: </span><span className="font-semibold">{fmt(opp.value)}</span></div>}
              {opp.expected_close_date && <div><span className="text-gray-500">Close: </span>{opp.expected_close_date}</div>}
            </div>
            {opp.notes && <p className="mt-3 text-sm text-gray-600">{opp.notes}</p>}
          </div>
          <button className="btn-danger text-xs" onClick={handleDelete}>Delete</button>
        </div>
      </div>

      {/* Stage progression */}
      <div className="card p-5 mb-6">
        <h2 className="font-semibold text-gray-900 mb-4">Move Stage</h2>
        <div className="flex gap-2 flex-wrap">
          {STAGES.map((stage, i) => (
            <button
              key={stage}
              onClick={() => handleStageChange(stage)}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium border transition-colors ${
                opp.stage === stage
                  ? 'bg-brand-600 text-white border-brand-600'
                  : 'bg-white text-gray-600 border-gray-300 hover:border-brand-400 hover:text-brand-600'
              }`}
            >
              {STAGE_LABELS[stage]}
            </button>
          ))}
        </div>
      </div>

      {/* Activities */}
      <div className="card p-5">
        <h2 className="font-semibold text-gray-900 mb-4">Activity History</h2>
        {opp.activities?.length === 0 ? (
          <p className="text-gray-500 text-sm">No activities linked to this opportunity.</p>
        ) : (
          <div className="space-y-3">
            {opp.activities.map(a => (
              <div key={a.id} className="flex gap-3 py-2 border-b border-gray-50 last:border-0">
                <div className="w-8 h-8 bg-gray-100 rounded-full flex items-center justify-center text-sm flex-shrink-0">
                  {{'call':'📞','visit':'🚗','email':'✉️','demo':'🎯'}[a.type] || '📌'}
                </div>
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-sm">{a.subject}</span>
                    <ActivityTypeBadge type={a.type} />
                    <span className="text-xs text-gray-400">{a.activity_date}</span>
                  </div>
                  {a.description && <p className="text-sm text-gray-600 mt-1">{a.description}</p>}
                  {a.outcome && <p className="text-sm text-brand-700 font-medium mt-1">Outcome: {a.outcome}</p>}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
