import { useUser } from '../context/UserContext';
import TodayPanel, { useToday } from '../components/TodayPanel';

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

// Rep home screen: answers "what should I do today?". The goal-vs-actual
// scoreboard lives at /scoreboard; Recap My Day lives in the top bar.
export default function Today() {
  const { currentUser } = useUser();
  const { data, loading, error } = useToday();
  const firstName = currentUser?.name?.split(' ')[0] ?? '';
  const dateLabel = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });

  return (
    <div className="p-6 space-y-5 max-w-7xl">
      <div>
        <p className="font-mono text-[10px] font-medium uppercase tracking-[0.1em] text-gray-500">{dateLabel}</p>
        <h1 className="font-display text-2xl font-bold text-gray-900 mt-0.5">
          {greeting()}{firstName ? `, ${firstName}` : ''}. Here's your day.
        </h1>
      </div>

      <TodayPanel data={data} loading={loading} error={error} />
    </div>
  );
}
