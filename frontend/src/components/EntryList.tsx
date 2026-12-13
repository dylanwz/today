import Link from 'next/link';
import { formatEntrySummary } from '../lib/formatEntry';
import { buildRouteHref, TABS, type DateQueryState } from '../lib/routes';
import type { Property, RecordGroup, TodayEntry } from '../lib/types';
import { DeleteEntryButton } from './DeleteEntryButton';

interface Props {
  entries: TodayEntry[];
  properties: Property[];
  recordGroups: RecordGroup[];
  variant: 'compact' | 'detailed';
  date: string;
  query: DateQueryState;
}

function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function EntryList({
  entries,
  properties,
  recordGroups,
  variant,
  date,
  query,
}: Props) {
  if (variant === 'compact') {
    if (entries.length === 0) return null;

    return (
      <section className="space-y-2.5 pt-2">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-extrabold uppercase tracking-wider text-pearl-aqua-700">
            Logged today
          </h3>
          <Link
            href={buildRouteHref(TABS.log.href, { date: query.date, week: query.week })}
            scroll={false}
            className="text-xs font-bold text-powder-blue-600 hover:text-powder-blue-800"
          >
            See all ({entries.length})
          </Link>
        </div>

        <div className="space-y-2.5">
          {entries.map((entry) => {
            const summaryLines = formatEntrySummary(entry, properties, recordGroups);
            return (
              <div
                key={entry.entry_id}
                className="flex items-start justify-between gap-3 rounded-[22px] bg-white p-4 shadow-[0_4px_16px_rgba(16,35,35,0.04)]"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-extrabold text-pearl-aqua-900">
                      {entry.trackable_name}
                    </span>
                    <span className="text-[11px] font-semibold text-pearl-aqua-600">
                      {formatTime(entry.logged_at)}
                    </span>
                    {entry.flags.map((flag) => (
                      <span
                        key={flag.flag_id}
                        className="rounded-full bg-jasmine-100 px-2 py-0.5 text-[10px] font-bold text-jasmine-900"
                      >
                        {flag.name}
                        {flag.target_date ? ' · day' : ''}
                      </span>
                    ))}
                  </div>

                  {entry.note && (
                    <p className="text-xs font-medium text-pearl-aqua-700">{entry.note}</p>
                  )}

                  {summaryLines.length > 0 && (
                    <div className="space-y-0.5 pt-0.5">
                      {summaryLines.map((line, i) => (
                        <div
                          key={i}
                          className="font-mono text-[12px] font-medium text-powder-blue-800"
                        >
                          {line}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <DeleteEntryButton entryId={entry.entry_id} />
              </div>
            );
          })}
        </div>
      </section>
    );
  }

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-[22px] font-extrabold tracking-tight text-pearl-aqua-900">
            Daily log
          </h3>
          <p className="text-xs font-medium text-pearl-aqua-700/80">
            {entries.length} logged on {date}
          </p>
        </div>
      </div>

      {entries.length === 0 ? (
        <div className="rounded-[26px] border-2 border-dashed border-pearl-aqua-200 bg-white/60 p-8 text-center">
          <p className="text-sm font-bold text-pearl-aqua-900">Nothing logged yet</p>
          <p className="mt-1 text-xs font-medium text-pearl-aqua-700">
            Jump back to Today and tap + on any card.
          </p>
          <Link
            href={buildRouteHref(TABS.today.href, { date: query.date, week: query.week })}
            scroll={false}
            className="mt-4 inline-block rounded-full bg-pearl-aqua-900 px-5 py-2 text-xs font-bold text-white"
          >
            Go to Quick log
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {entries.map((entry) => {
            const summaryLines = formatEntrySummary(entry, properties, recordGroups);
            return (
              <div
                key={entry.entry_id}
                className="rounded-[24px] bg-white p-4 shadow-[0_4px_18px_rgba(16,35,35,0.04)]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[15px] font-extrabold text-pearl-aqua-900">
                        {entry.trackable_name}
                      </span>
                      <span className="rounded-full bg-pearl-aqua-50 px-2 py-0.5 text-[11px] font-semibold text-pearl-aqua-700">
                        {formatTime(entry.logged_at)}
                      </span>
                    </div>
                    {entry.flags.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {entry.flags.map((flag) => (
                          <span
                            key={flag.flag_id}
                            className="rounded-full bg-jasmine-100 px-2.5 py-0.5 text-[11px] font-bold text-jasmine-900"
                          >
                            {flag.name}
                            {flag.target_date ? ' (all day)' : ''}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  <DeleteEntryButton
                    entryId={entry.entry_id}
                    className="rounded-full bg-pearl-aqua-50 px-3 py-1 text-xs font-bold text-pearl-aqua-700 transition hover:bg-floral-white-100 hover:text-floral-white-900 disabled:opacity-50"
                  />
                </div>

                {entry.note && (
                  <p className="mt-2 rounded-xl bg-pearl-aqua-50/70 px-3 py-2 text-xs font-medium text-pearl-aqua-800">
                    {entry.note}
                  </p>
                )}

                {summaryLines.length > 0 && (
                  <div className="mt-2.5 space-y-1 rounded-2xl bg-powder-blue-50/70 px-3.5 py-2.5">
                    {summaryLines.map((line, i) => (
                      <div key={i} className="font-mono text-xs font-semibold text-powder-blue-900">
                        {line}
                      </div>
                    ))}
                  </div>
                )}

                <p className="mt-2 font-mono text-[11px] text-pearl-aqua-600">
                  {entry.values.length} property value{entry.values.length === 1 ? '' : 's'}
                </p>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
