const ACCOUNT_STATUS = {
  lead: 'bg-purple-100 text-purple-700',
  prospect: 'bg-blue-100 text-blue-700',
  customer: 'bg-green-100 text-green-700',
  inactive: 'bg-gray-100 text-gray-600',
};

const STAGE_COLORS = {
  prospecting: 'bg-gray-100 text-gray-600',
  discovery: 'bg-blue-100 text-blue-700',
  proposal: 'bg-yellow-100 text-yellow-700',
  negotiation: 'bg-orange-100 text-orange-700',
  closed_won: 'bg-green-100 text-green-700',
  closed_lost: 'bg-red-100 text-red-700',
};

const ACTIVITY_TYPE = {
  call: 'bg-blue-100 text-blue-700',
  visit: 'bg-green-100 text-green-700',
  email: 'bg-purple-100 text-purple-700',
  demo: 'bg-orange-100 text-orange-700',
  other: 'bg-gray-100 text-gray-600',
};

const STAGE_LABELS = {
  prospecting: 'Prospecting',
  discovery: 'Discovery',
  proposal: 'Proposal',
  negotiation: 'Negotiation',
  closed_won: 'Closed Won',
  closed_lost: 'Closed Lost',
};

export function AccountStatusBadge({ status }) {
  return (
    <span className={`badge capitalize ${ACCOUNT_STATUS[status] || 'bg-gray-100 text-gray-600'}`}>
      {status}
    </span>
  );
}

export function StageBadge({ stage }) {
  return (
    <span className={`badge ${STAGE_COLORS[stage] || 'bg-gray-100 text-gray-600'}`}>
      {STAGE_LABELS[stage] || stage}
    </span>
  );
}

export function ActivityTypeBadge({ type }) {
  const icons = { call: '📞', visit: '🚗', email: '✉️', demo: '🎯', other: '📌' };
  return (
    <span className={`badge capitalize ${ACTIVITY_TYPE[type] || 'bg-gray-100 text-gray-600'}`}>
      {icons[type] || '📌'} {type}
    </span>
  );
}

export function AccountTypeBadge({ type }) {
  const colors = {
    restaurant: 'bg-orange-100 text-orange-700',
    hotel: 'bg-blue-100 text-blue-700',
    school: 'bg-green-100 text-green-700',
    healthcare: 'bg-red-100 text-red-700',
    catering: 'bg-purple-100 text-purple-700',
    other: 'bg-gray-100 text-gray-600',
  };
  return (
    <span className={`badge capitalize ${colors[type] || 'bg-gray-100 text-gray-600'}`}>
      {type}
    </span>
  );
}
