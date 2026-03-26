import { useState } from 'react';

const TYPE_COLORS = {
  call:        { dot: 'bg-blue-500',   badge: 'bg-blue-100 text-blue-800',   icon: '📞' },
  visit:       { dot: 'bg-green-500',  badge: 'bg-green-100 text-green-800', icon: '🚗' },
  email:       { dot: 'bg-purple-500', badge: 'bg-purple-100 text-purple-800', icon: '✉️' },
  demo:        { dot: 'bg-orange-500', badge: 'bg-orange-100 text-orange-800', icon: '🎯' },
  other:       { dot: 'bg-gray-400',   badge: 'bg-gray-100 text-gray-700',   icon: '📌' },
  opportunity: { dot: 'bg-yellow-500', badge: 'bg-yellow-100 text-yellow-800', icon: '💼' },
  trade_show:  { dot: 'bg-pink-500',   badge: 'bg-pink-100 text-pink-800',   icon: '🎪' },
};

function getDaysInMonth(year, month) {
  return new Date(year, month + 1, 0).getDate();
}

function getFirstDayOfWeek(year, month) {
  return new Date(year, month, 1).getDay();
}

const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
const DAYS = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];

/**
 * CalendarView - A reusable monthly calendar.
 *
 * Props:
 *   events: Array<{
 *     date: string,       // 'YYYY-MM-DD'
 *     type: string,       // 'call' | 'visit' | 'email' | 'demo' | 'other' | 'opportunity' | 'trade_show'
 *     label: string,      // display text
 *     id: number|string,  // optional, for key purposes
 *   }>
 */
export default function CalendarView({ events = [] }) {
  const today = new Date();
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth());
  const [selectedDay, setSelectedDay] = useState(null);

  const daysInMonth = getDaysInMonth(year, month);
  const firstDow = getFirstDayOfWeek(year, month);

  // Index events by date string 'YYYY-MM-DD'
  const eventsByDate = {};
  for (const ev of events) {
    if (!ev.date) continue;
    const key = ev.date.slice(0, 10);
    if (!eventsByDate[key]) eventsByDate[key] = [];
    eventsByDate[key].push(ev);
  }

  const prevMonth = () => {
    if (month === 0) { setYear(y => y - 1); setMonth(11); }
    else setMonth(m => m - 1);
    setSelectedDay(null);
  };

  const nextMonth = () => {
    if (month === 11) { setYear(y => y + 1); setMonth(0); }
    else setMonth(m => m + 1);
    setSelectedDay(null);
  };

  const goToday = () => {
    setYear(today.getFullYear());
    setMonth(today.getMonth());
    setSelectedDay(today.getDate());
  };

  // Build grid cells: leading blanks + days
  const cells = [];
  for (let i = 0; i < firstDow; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  const isToday = (d) =>
    d === today.getDate() && month === today.getMonth() && year === today.getFullYear();

  const dateKey = (d) => `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

  const selectedEvents = selectedDay ? (eventsByDate[dateKey(selectedDay)] || []) : [];

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <button
            onClick={prevMonth}
            className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-600 transition-colors"
            aria-label="Previous month"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
          </button>
          <h3 className="text-base font-semibold text-gray-900 min-w-[140px] text-center">
            {MONTHS[month]} {year}
          </h3>
          <button
            onClick={nextMonth}
            className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-600 transition-colors"
            aria-label="Next month"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
            </svg>
          </button>
        </div>
        <button
          onClick={goToday}
          className="text-xs px-3 py-1.5 rounded-lg border border-gray-200 hover:bg-gray-50 text-gray-600 transition-colors"
        >
          Today
        </button>
      </div>

      {/* Grid */}
      <div className="border border-gray-200 rounded-xl overflow-hidden">
        {/* Day headers */}
        <div className="grid grid-cols-7 bg-gray-50 border-b border-gray-200">
          {DAYS.map(d => (
            <div key={d} className="py-2 text-center text-xs font-medium text-gray-500">{d}</div>
          ))}
        </div>

        {/* Day cells */}
        <div className="grid grid-cols-7">
          {cells.map((day, idx) => {
            if (day === null) {
              return <div key={`blank-${idx}`} className="min-h-[72px] bg-gray-50 border-b border-r border-gray-100" />;
            }
            const key = dateKey(day);
            const dayEvents = eventsByDate[key] || [];
            const isSelected = selectedDay === day;
            const isTod = isToday(day);

            return (
              <div
                key={key}
                onClick={() => setSelectedDay(isSelected ? null : day)}
                className={`min-h-[72px] p-1.5 border-b border-r border-gray-100 cursor-pointer transition-colors ${
                  isSelected ? 'bg-brand-50' : 'hover:bg-gray-50'
                }`}
              >
                <div className={`w-6 h-6 flex items-center justify-center rounded-full text-xs font-medium mb-1 ${
                  isTod ? 'bg-brand-600 text-white' : 'text-gray-700'
                }`}>
                  {day}
                </div>
                {/* Event dots - show up to 3 then "+N more" */}
                <div className="space-y-0.5">
                  {dayEvents.slice(0, 3).map((ev, i) => {
                    const colors = TYPE_COLORS[ev.type] || TYPE_COLORS.other;
                    return (
                      <div key={i} className="flex items-center gap-1 overflow-hidden">
                        <div className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${colors.dot}`} />
                        <span className="text-[10px] text-gray-600 truncate leading-tight">{ev.label}</span>
                      </div>
                    );
                  })}
                  {dayEvents.length > 3 && (
                    <div className="text-[10px] text-gray-400">+{dayEvents.length - 3} more</div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Day detail panel */}
      {selectedDay && (
        <div className="card p-4">
          <div className="flex items-center justify-between mb-3">
            <h4 className="font-semibold text-gray-900 text-sm">
              {MONTHS[month]} {selectedDay}, {year}
            </h4>
            <button onClick={() => setSelectedDay(null)} className="text-gray-400 hover:text-gray-600 text-xs">✕</button>
          </div>
          {selectedEvents.length === 0 ? (
            <p className="text-sm text-gray-500">No events on this day.</p>
          ) : (
            <div className="space-y-2">
              {selectedEvents.map((ev, i) => {
                const colors = TYPE_COLORS[ev.type] || TYPE_COLORS.other;
                return (
                  <div key={i} className={`flex items-start gap-2.5 p-2.5 rounded-lg ${colors.badge}`}>
                    <span className="text-base leading-none mt-0.5">{colors.icon}</span>
                    <div className="min-w-0">
                      <div className="text-sm font-medium">{ev.label}</div>
                      {ev.sublabel && <div className="text-xs opacity-75 mt-0.5">{ev.sublabel}</div>}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Legend */}
      <div className="flex flex-wrap gap-3 text-xs text-gray-500">
        {Object.entries(TYPE_COLORS).map(([type, colors]) => (
          <div key={type} className="flex items-center gap-1">
            <div className={`w-2 h-2 rounded-full ${colors.dot}`} />
            <span className="capitalize">{type.replace('_', ' ')}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
