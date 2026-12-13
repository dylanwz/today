import { Suspense } from 'react';
import { DashboardSkeleton } from '../../../components/DashboardSkeleton';
import { DateHero } from '../../../components/DateHero';
import { EntryList } from '../../../components/EntryList';
import { WeekStrip } from '../../../components/WeekStrip';
import { TABS } from '../../../lib/routes';
import {
  fetchTodayOnServer,
  resolveDateState,
  type RawSearchParams,
} from '../../../lib/todayServer';

async function LogTabContent({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  const { date, weekAnchor, query, weekDays, hero } = await resolveDateState(searchParams);
  const { data, error } = await fetchTodayOnServer(date);

  return (
    <div className="space-y-5">
      <DateHero weekday={hero.weekday} dateLabel={hero.dateLabel || date} />

      {error && (
        <div className="rounded-2xl border border-floral-white-300 bg-floral-white-100 px-4 py-2.5 text-xs font-semibold text-floral-white-900">
          {error}
        </div>
      )}

      <WeekStrip
        basePath={TABS.log.href}
        days={weekDays}
        selectedDate={date}
        weekAnchor={weekAnchor}
        query={{ date: query.date, week: query.week }}
      />

      <EntryList
        variant="detailed"
        date={date}
        query={query}
        entries={data?.entries ?? []}
        properties={data?.properties ?? []}
        recordGroups={data?.record_groups ?? []}
      />
    </div>
  );
}

export default function LogPage({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <LogTabContent searchParams={searchParams} />
    </Suspense>
  );
}
