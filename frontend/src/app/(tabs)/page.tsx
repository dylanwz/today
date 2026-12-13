import { Suspense } from 'react';
import { DashboardSkeleton } from '../../components/DashboardSkeleton';
import { DateHero } from '../../components/DateHero';
import { HomeWorkspace } from '../../components/HomeWorkspace';
import {
  fetchTodayOnServer,
  resolveDateState,
  type RawSearchParams,
} from '../../lib/todayServer';

async function TodayTabContent({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  const { date, hero } = await resolveDateState(searchParams);
  const { data, error } = await fetchTodayOnServer(date);

  const loggedTodayIds = Array.from(new Set((data?.entries ?? []).map((e) => e.trackable_id)));

  return (
    <div className="flex flex-1 flex-col gap-5">
      <DateHero weekday={hero.weekday} dateLabel={hero.dateLabel || date} />

      {error && (
        <div className="rounded-2xl border border-floral-white-300 bg-floral-white-100 px-4 py-2.5 text-xs font-semibold text-floral-white-900">
          {error}
        </div>
      )}

      <HomeWorkspace
        date={date}
        groups={data?.groups ?? []}
        trackables={data?.trackables ?? []}
        tags={data?.tags ?? []}
        tagAssignments={data?.tag_assignments ?? []}
        flags={data?.flags ?? []}
        loggedTodayIds={loggedTodayIds}
        lastLoggedDates={data?.last_logged_dates ?? {}}
      />
    </div>
  );
}

export default function TodayPage({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <TodayTabContent searchParams={searchParams} />
    </Suspense>
  );
}
