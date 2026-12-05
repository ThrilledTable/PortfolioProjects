/**
 * Calendar-day helpers. Everything here works in LOCAL time on purpose: a day
 * of eating is the day you were living, not a UTC window, so a late dinner
 * must not land on tomorrow for anyone east of Greenwich.
 */
export function toDayKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function todayKey(): string {
  return toDayKey(new Date());
}

export function shiftDay(key: string, days: number): string {
  const [y, m, d] = key.split('-').map(Number);
  // Constructing from parts keeps this in local time; `new Date("2026-01-01")`
  // would be parsed as UTC and could shift the day.
  const date = new Date(y, m - 1, d);
  date.setDate(date.getDate() + days);
  return toDayKey(date);
}

export function describeDay(key: string): string {
  const today = todayKey();
  if (key === today) return 'Today';
  if (key === shiftDay(today, -1)) return 'Yesterday';
  if (key === shiftDay(today, 1)) return 'Tomorrow';
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}
