import { connection } from 'next/server';
import { formatHeroDate, getTrailingDays, localTodayIso } from './dates';
import type { DateQueryState } from './routes';
import type { TodayData } from './types';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export type RawSearchParams = Record<string, string | string[] | undefined>;

type ApiEnvelope<T> =
  | { status: 'ok'; data: T }
  | { status: 'error'; message: string; display: boolean };

function firstParam(val: string | string[] | undefined): string | undefined {
  return Array.isArray(val) ? val[0] : val;
}

export async function resolveDateState(searchParams: Promise<RawSearchParams>) {
  await connection();
  const sp = await searchParams;
  const today = localTodayIso();

  const rawDate = firstParam(sp.date);
  const date = rawDate && DATE_RE.test(rawDate) ? rawDate : today;

  const rawWeek = firstParam(sp.week);
  const weekAnchor = rawWeek && DATE_RE.test(rawWeek) ? rawWeek : date === today ? today : date;

  const selectedTagId = firstParam(sp.tag) ?? null;

  const query: DateQueryState = {
    date: date === today ? undefined : date,
    week: weekAnchor === today && date === today ? undefined : weekAnchor,
    tag: selectedTagId,
  };

  return {
    date,
    weekAnchor,
    selectedTagId,
    query,
    weekDays: getTrailingDays(weekAnchor, 7),
    hero: formatHeroDate(date),
  };
}

export async function fetchTodayOnServer(
  date: string
): Promise<{ data: TodayData | null; error: string | null }> {
  const apiOrigin = process.env.API_URL ?? 'http://localhost:3001';
  try {
    const res = await fetch(`${apiOrigin}/api/today?date=${encodeURIComponent(date)}`, {
      cache: 'no-store',
    });
    const json = (await res.json()) as ApiEnvelope<TodayData>;
    if (!res.ok || json.status === 'error') {
      return {
        data: null,
        error: json.status === 'error' ? json.message : 'Failed to load Today',
      };
    }
    return { data: json.data, error: null };
  } catch {
    return { data: null, error: 'Could not reach the API server.' };
  }
}

export function deriveTodayMetrics(data: TodayData | null, selectedTagId: string | null = null) {
  const groupMap = new Map((data?.groups ?? []).map((g) => [g.group_id, g]));
  const propertyMap = new Map((data?.properties ?? []).map((p) => [p.property_id, p]));

  const tagById = new Map((data?.tags ?? []).map((t) => [t.tag_id, t]));
  const trackableTagsMap = new Map<string, Array<{ tag_id: string; name: string }>>();
  for (const ta of data?.tag_assignments ?? []) {
    const tag = tagById.get(ta.tag_id);
    if (!tag) continue;
    const list = trackableTagsMap.get(ta.trackable_id) ?? [];
    list.push(tag);
    trackableTagsMap.set(ta.trackable_id, list);
  }

  const entriesByTrackable = new Map<string, TodayData['entries']>();
  for (const entry of data?.entries ?? []) {
    const list = entriesByTrackable.get(entry.trackable_id) ?? [];
    list.push(entry);
    entriesByTrackable.set(entry.trackable_id, list);
  }

  const allTrackables = data?.trackables ?? [];
  const filteredTrackables = selectedTagId
    ? allTrackables.filter((t) =>
        (trackableTagsMap.get(t.trackable_id) ?? []).some((tag) => tag.tag_id === selectedTagId)
      )
    : allTrackables;

  const loggedTrackableIds = new Set((data?.entries ?? []).map((e) => e.trackable_id));
  const doneTrackablesCount = allTrackables.filter((t) =>
    loggedTrackableIds.has(t.trackable_id)
  ).length;
  const totalTrackables = allTrackables.length;
  const completionPct =
    totalTrackables > 0 ? Math.round((doneTrackablesCount / totalTrackables) * 100) : 0;

  return {
    groupMap,
    propertyMap,
    trackableTagsMap,
    entriesByTrackable,
    filteredTrackables,
    doneTrackablesCount,
    totalTrackables,
    completionPct,
  };
}
