import { Suspense } from 'react';
import { DashboardSkeleton } from '../../components/DashboardSkeleton';
import { DiscordLogWorkspace } from '../../components/DiscordLogWorkspace';
import {
  fetchTodayOnServer,
  resolveDateState,
  type RawSearchParams,
} from '../../lib/todayServer';

async function LogsTabContent({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  const sp = await searchParams;
  const rawTrackable = Array.isArray(sp.t) ? sp.t[0] : sp.t;
  const { date } = await resolveDateState(searchParams);
  const { data, error } = await fetchTodayOnServer(date);

  const todayCounts: Record<string, number> = {};
  for (const entry of data?.entries ?? []) {
    todayCounts[entry.trackable_id] = (todayCounts[entry.trackable_id] ?? 0) + 1;
  }

  return (
    <div className="flex flex-1 flex-col gap-3">
      {error && (
        <div className="rounded-2xl border border-floral-white-300 bg-floral-white-100 px-4 py-2.5 text-xs font-semibold text-floral-white-900">
          {error}
        </div>
      )}

      <DiscordLogWorkspace
        date={date}
        initialTrackableId={rawTrackable ?? null}
        groups={data?.groups ?? []}
        trackables={data?.trackables ?? []}
        tags={data?.tags ?? []}
        tagAssignments={data?.tag_assignments ?? []}
        flags={data?.flags ?? []}
        todayCounts={todayCounts}
        totalCounts={data?.total_entry_counts ?? {}}
      />
    </div>
  );
}

export default function LogsPage({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <LogsTabContent searchParams={searchParams} />
    </Suspense>
  );
}
