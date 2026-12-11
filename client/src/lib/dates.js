/** Today's date as YYYY-MM-DD in the rep's own time zone (toISOString() would give UTC). */
export function localToday() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
