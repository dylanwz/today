import type { EntryFlag } from '../lib/types';

interface Props {
  doneCount: number;
  totalCount: number;
  entryCount: number | null;
  completionPct: number;
  dayFlags: EntryFlag[];
}

export function ProgressCard({
  doneCount,
  totalCount,
  entryCount,
  completionPct,
  dayFlags,
}: Props) {
  return (
    <section className="rounded-[24px] bg-white px-5 py-4 shadow-[0_6px_24px_rgba(16,35,35,0.05)]">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[15px] font-extrabold text-pearl-aqua-900">
            {doneCount} of {totalCount} done today
          </p>
          <p className="mt-0.5 text-xs font-medium text-pearl-aqua-700/80">
            {entryCount !== null
              ? `${entryCount} ${entryCount === 1 ? 'entry' : 'entries'} logged`
              : 'Loading your day...'}
          </p>
        </div>
        <span className="text-[20px] font-extrabold tabular-nums text-royal-gold-600">
          {completionPct}%
        </span>
      </div>

      <div className="mt-3.5 h-2.5 w-full overflow-hidden rounded-full bg-pearl-aqua-100">
        <div
          className="h-full rounded-full bg-floral-white-500 transition-all duration-300"
          style={{ width: `${completionPct > 0 ? Math.max(completionPct, 8) : 0}%` }}
        />
      </div>

      {dayFlags.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-pearl-aqua-50 pt-2.5">
          <span className="text-[10px] font-bold uppercase tracking-wider text-pearl-aqua-700/70">
            Day flags
          </span>
          {dayFlags.map((flag) => (
            <span
              key={`${flag.flag_id}-${flag.entry_id}`}
              className="rounded-full bg-jasmine-100 px-2.5 py-0.5 text-[11px] font-semibold text-jasmine-900"
            >
              {flag.name}
            </span>
          ))}
        </div>
      )}
    </section>
  );
}
