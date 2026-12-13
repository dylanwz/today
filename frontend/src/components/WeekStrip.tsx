import Link from 'next/link';
import type { WeekDayItem } from '../lib/dates';
import { buildRouteHref, type DateQueryState } from '../lib/routes';

interface Props {
  basePath: string;
  days: WeekDayItem[];
  selectedDate: string;
  weekAnchor: string;
  query: DateQueryState;
}

export function WeekStrip({ basePath, days, selectedDate, weekAnchor, query }: Props) {
  if (days.length === 0) return null;

  return (
    <section className="grid grid-cols-7 gap-2" aria-label="Select date">
      {days.map((day) => {
        const isSelected = day.iso === selectedDate;
        return (
          <Link
            key={day.iso}
            href={buildRouteHref(basePath, query, { date: day.iso, week: weekAnchor })}
            scroll={false}
            className={`flex flex-col items-center justify-center rounded-full py-2.5 transition ${
              isSelected
                ? 'bg-pearl-aqua-900 text-white shadow-[0_8px_18px_rgba(16,35,35,0.22)]'
                : 'bg-white/90 text-pearl-aqua-900 hover:bg-white'
            }`}
          >
            <span
              className={`text-[11px] font-semibold ${
                isSelected ? 'text-pearl-aqua-200' : 'text-pearl-aqua-700/70'
              }`}
            >
              {day.weekdayShort}
            </span>
            <span className="mt-0.5 text-[16px] font-extrabold leading-snug tabular-nums">
              {day.dayNum}
            </span>
            <span
              className={`mt-1 h-1.5 w-1.5 rounded-full ${
                isSelected ? 'bg-floral-white-400' : 'bg-pearl-aqua-400'
              }`}
            />
          </Link>
        );
      })}
    </section>
  );
}
