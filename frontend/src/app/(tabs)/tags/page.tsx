import { Suspense } from 'react';
import { DashboardSkeleton } from '../../../components/DashboardSkeleton';
import { DateHero } from '../../../components/DateHero';
import { DirectoryView } from '../../../components/DirectoryView';
import {
  deriveTodayMetrics,
  fetchTodayOnServer,
  resolveDateState,
  type RawSearchParams,
} from '../../../lib/todayServer';

async function TagsTabContent({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  const { date, hero } = await resolveDateState(searchParams);
  const { data, error } = await fetchTodayOnServer(date);
  const { groupMap, trackableTagsMap } = deriveTodayMetrics(data);

  return (
    <div className="space-y-5">
      <DateHero weekday={hero.weekday} dateLabel={hero.dateLabel || date} />

      {error && (
        <div className="rounded-2xl border border-floral-white-300 bg-floral-white-100 px-4 py-2.5 text-xs font-semibold text-floral-white-900">
          {error}
        </div>
      )}

      {data && (
        <DirectoryView
          date={date}
          groups={data.groups}
          trackables={data.trackables}
          flags={data.flags}
          groupMap={groupMap}
          trackableTagsMap={trackableTagsMap}
        />
      )}
    </div>
  );
}

export default function TagsPage({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <TagsTabContent searchParams={searchParams} />
    </Suspense>
  );
}
