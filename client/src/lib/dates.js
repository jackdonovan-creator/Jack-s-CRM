const pad = (n) => String(n).padStart(2, '0');

/** A Date as YYYY-MM-DD in the user's own time zone (toISOString() would give UTC,
 *  which is already tomorrow after 6pm in Chicago). */
export function localISO(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Today's date as YYYY-MM-DD in the rep's own time zone. */
export function localToday() {
  return localISO(new Date());
}

/** Read a date-only string like "2026-12-15" as that calendar day in local time.
 *  new Date("2026-12-15") means UTC midnight, which shows as Dec 14 in the US. */
export function parseLocalDate(s) {
  if (typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s)) return new Date(s + 'T00:00:00');
  return new Date(s);
}
