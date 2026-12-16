import { useSearchParams } from 'react-router-dom';
import { useUser } from '../context/UserContext';
import ClientManagerTargets from './ClientManagerTargets';
import ManagerGoals from './ManagerGoals';
import InitiativePlanning from './InitiativePlanning';

const TABS = [
  { key: 'manufacturers', label: '1 · Client targets', hint: 'Client manager sets calls and cases per division' },
  { key: 'initiatives',   label: '2 · Initiatives',    hint: 'Client manager plans shared initiatives for top clients' },
  { key: 'reps',          label: '3 · Rep targets',    hint: 'Division manager splits targets and assigns initiatives to reps' },
];

/** One place for every call and case target: set per division, then split per rep. */
export default function Targets() {
  const { currentUser } = useUser();
  const [params, setParams] = useSearchParams();
  const fallback = currentUser?.role === 'manager' ? 'reps' : 'manufacturers';
  const tab = TABS.some(t => t.key === params.get('tab')) ? params.get('tab') : fallback;

  return (
    <div className="p-6 space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-gray-900">Targets</h1>
        <p className="text-sm text-gray-500">Plan the quarter in one pass: client targets per division, then initiatives for top clients, then each division manager splits targets and initiatives among reps.</p>
      </div>
      <div className="flex gap-1 border-b border-gray-200">
        {TABS.map(t => (
          <button
            key={t.key}
            onClick={() => setParams({ tab: t.key }, { replace: true })}
            title={t.hint}
            className={`px-4 py-2 -mb-px text-sm font-medium border-b-2 transition-colors ${
              tab === t.key ? 'border-brand-600 text-brand-800' : 'border-transparent text-gray-500 hover:text-gray-800'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tab === 'manufacturers' ? <ClientManagerTargets /> : tab === 'initiatives' ? <InitiativePlanning /> : <ManagerGoals />}
    </div>
  );
}
