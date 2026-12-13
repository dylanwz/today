import { Suspense } from 'react';
import { DashboardSkeleton } from '../../../components/DashboardSkeleton';
import { DateHero } from '../../../components/DateHero';
import { ProgressCard } from '../../../components/ProgressCard';
import { StatsView } from '../../../components/StatsView';
import {
  deriveTodayMetrics,
  fetchTodayOnServer,
  resolveDateState,
  type RawSearchParams,
} from '../../../lib/todayServer';

async function StatsTabContent({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  const { date, hero } = await resolveDateState(searchParams);
  const { data, error } = await fetchTodayOnServer(date);
  const { propertyMap, doneTrackablesCount, totalTrackables, completionPct } =
    deriveTodayMetrics(data);

  return (
    <div className="space-y-5">
      <DateHero weekday={hero.weekday} dateLabel={hero.dateLabel || date} />

      {error && (
        <div className="rounded-2xl border border-floral-white-300 bg-floral-white-100 px-4 py-2.5 text-xs font-semibold text-floral-white-900">
          {error}
        </div>
      )}

      <ProgressCard
        doneCount={doneTrackablesCount}
        totalCount={totalTrackables}
        entryCount={data ? data.rollups.entry_count : null}
        completionPct={completionPct}
        dayFlags={data?.day_flags ?? []}
      />

      <StatsView
        dateLabel={hero.dateLabel || date}
        propertySums={data?.rollups.property_sums ?? {}}
        propertyMap={propertyMap}
      />
    </div>
  );
}

export default function StatsPage({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <StatsTabContent searchParams={searchParams} />
    </Suspense>
  );
}
