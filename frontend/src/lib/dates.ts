export interface WeekDayItem {
  iso: string;
  weekdayShort: string;
  dayNum: number;
}

export function localTodayIso(now = new Date()): string {
  const offset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
}

export function parseIsoDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}

export function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getTrailingDays(endIso: string, count = 7): WeekDayItem[] {
  const end = parseIsoDate(endIso);
  const days: WeekDayItem[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const dt = new Date(end);
    dt.setDate(end.getDate() - i);
    days.push({
      iso: toIsoDate(dt),
      weekdayShort: dt.toLocaleDateString('en-US', { weekday: 'narrow' }),
      dayNum: dt.getDate(),
    });
  }
  return days;
}

export function formatHeroDate(iso: string): { weekday: string; dateLabel: string } {
  if (!iso) return { weekday: '', dateLabel: '' };
  const dt = parseIsoDate(iso);
  return {
    weekday: dt.toLocaleDateString('en-US', { weekday: 'long' }).toUpperCase(),
    dateLabel: `${dt.getDate()} ${dt.toLocaleDateString('en-US', { month: 'long' })}`,
  };
}
