import { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { api } from '../api';
import { ActivityTypeBadge } from '../components/StatusBadge';
import CalendarView from '../components/CalendarView';

export default function ContactDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [contact, setContact] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('overview');

  const load = async () => {
    try {
      const data = await api.getContact(id);
      setContact(data);
    } catch {
      navigate('/contacts');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [id]);

  if (loading) return <div className="p-8 text-gray-500">Loading...</div>;
  if (!contact) return null;

  const calendarEvents = (contact.activities || []).map(a => ({
    date: a.activity_date,
    type: a.type,
    label: a.subject,
    sublabel: a.duration_minutes ? `${a.duration_minutes} min` : undefined,
    id: `act-${a.id}`,
  }));

  const tabs = ['overview', 'activities'];

  return (
    <div className="p-6">
      {/* Breadcrumb */}
      <div className="text-sm text-gray-500 mb-4">
        <Link to="/contacts" className="hover:text-brand-600">Contacts</Link>
        <span className="mx-2">/</span>
        <span className="text-gray-900 font-medium">{contact.first_name} {contact.last_name}</span>
      </div>

      {/* Header card */}
      <div className="card p-5 mb-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-full bg-brand-100 flex items-center justify-center text-brand-700 font-bold text-xl flex-shrink-0">
              {contact.first_name?.[0]}{contact.last_name?.[0]}
            </div>
            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-gray-900">
                {contact.first_name} {contact.last_name}
                {contact.is_primary ? (
                  <span className="ml-2 text-xs bg-brand-100 text-brand-700 px-2 py-0.5 rounded font-normal">Primary</span>
                ) : null}
              </h1>
              {contact.title && <p className="text-gray-500 mt-0.5">{contact.title}</p>}
              {contact.account_name && (
                <Link to={`/accounts/${contact.account_id}`} className="text-sm text-brand-600 hover:underline mt-0.5 block">
                  {contact.account_name}
                </Link>
              )}
            </div>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 gap-4 text-sm pt-4 border-t border-gray-100">
          {contact.phone && (
            <div><span className="text-gray-500">Phone: </span>{contact.phone}</div>
          )}
          {contact.mobile && (
            <div><span className="text-gray-500">Mobile: </span>{contact.mobile}</div>
          )}
          {contact.email && (
            <div>
              <span className="text-gray-500">Email: </span>
              <a href={`mailto:${contact.email}`} className="text-brand-600">{contact.email}</a>
            </div>
          )}
        </div>

        {contact.notes && (
          <div className="mt-3 pt-3 border-t border-gray-100 text-sm text-gray-600">{contact.notes}</div>
        )}
      </div>

      {/* Quick stats */}
      <div className="grid grid-cols-2 gap-4 mb-6">
        <div className="card p-4 text-center">
          <div className="text-2xl font-bold text-gray-900">{contact.activities?.length ?? 0}</div>
          <div className="text-xs text-gray-500 mt-0.5">Activities</div>
        </div>
        <div className="card p-4 text-center">
          <div className="text-2xl font-bold text-gray-900">
            {contact.activities?.length > 0
              ? contact.activities[0].activity_date
              : '—'}
          </div>
          <div className="text-xs text-gray-500 mt-0.5">Last Activity</div>
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b border-gray-200 mb-5">
        <div className="flex gap-1">
          {tabs.map(t => (
            <button
              key={t}
              onClick={() => setActiveTab(t)}
              className={`px-4 py-2.5 text-sm font-medium capitalize border-b-2 transition-colors ${
                activeTab === t
                  ? 'border-brand-500 text-brand-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {/* Overview Tab */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="card p-5">
              <h3 className="font-semibold text-gray-900 mb-3">Contact Info</h3>
              <div className="space-y-2 text-sm">
                {contact.title && <div><span className="text-gray-500">Title: </span>{contact.title}</div>}
                {contact.phone && <div><span className="text-gray-500">Phone: </span>{contact.phone}</div>}
                {contact.mobile && <div><span className="text-gray-500">Mobile: </span>{contact.mobile}</div>}
                {contact.email && (
                  <div>
                    <span className="text-gray-500">Email: </span>
                    <a href={`mailto:${contact.email}`} className="text-brand-600">{contact.email}</a>
                  </div>
                )}
                {contact.account_name && (
                  <div>
                    <span className="text-gray-500">Account: </span>
                    <Link to={`/accounts/${contact.account_id}`} className="text-brand-600 hover:underline">
                      {contact.account_name}
                    </Link>
                  </div>
                )}
              </div>
            </div>
            <div className="card p-5">
              <h3 className="font-semibold text-gray-900 mb-3">Recent Activity</h3>
              {contact.activities?.length === 0 ? (
                <p className="text-gray-500 text-sm">No activities yet.</p>
              ) : (
                <div className="space-y-2">
                  {contact.activities.slice(0, 4).map(a => (
                    <div key={a.id} className="flex gap-2 text-sm">
                      <span>{{'call':'📞','visit':'🚗','email':'✉️','demo':'🎯'}[a.type] || '📌'}</span>
                      <div>
                        <span className="font-medium">{a.subject}</span>
                        <span className="text-gray-400 ml-2">{a.activity_date}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
          <div className="card p-5">
            <CalendarView events={calendarEvents} />
          </div>
        </div>
      )}

      {/* Activities Tab */}
      {activeTab === 'activities' && (
        <div className="space-y-3">
          {contact.activities?.length === 0 ? (
            <div className="card p-8 text-center text-gray-500">No activities yet.</div>
          ) : contact.activities.map(a => (
            <div key={a.id} className="card p-4">
              <div className="flex gap-3">
                <div className="w-9 h-9 bg-gray-100 rounded-full flex items-center justify-center text-lg flex-shrink-0">
                  {{'call':'📞','visit':'🚗','email':'✉️','demo':'🎯'}[a.type] || '📌'}
                </div>
                <div>
                  <div className="font-medium text-gray-900">{a.subject}</div>
                  <div className="text-xs text-gray-500 mt-0.5">
                    <ActivityTypeBadge type={a.type} />
                    <span className="ml-2">{a.activity_date}</span>
                    {a.duration_minutes && <span className="ml-2">· {a.duration_minutes}min</span>}
                  </div>
                  {a.description && <p className="text-sm text-gray-600 mt-2">{a.description}</p>}
                  {a.outcome && <p className="text-sm text-brand-700 mt-1 font-medium">Outcome: {a.outcome}</p>}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

    </div>
  );
}
