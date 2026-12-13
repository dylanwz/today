import type {
  EntryFlagPayload,
  EntryRowPayload,
  EntryValuePayload,
  Flag,
  LatestEntry,
  Tag,
  TodayData,
  Trackable,
  TrackableSchema,
} from './types';

type ApiEnvelope<T> =
  | { status: 'ok'; data: T }
  | { status: 'error'; message: string; display: boolean };

async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
    cache: 'no-store',
  });

  const json = (await res.json()) as ApiEnvelope<T>;
  if (json.status === 'error') {
    throw new Error(json.message);
  }
  return json.data;
}

export function fetchToday(date?: string) {
  const qs = date ? `?date=${encodeURIComponent(date)}` : '';
  return apiFetch<TodayData>(`/api/today${qs}`);
}

export function fetchTrackableSchema(trackableId: string) {
  return apiFetch<TrackableSchema>(`/api/trackables/${trackableId}/schema`);
}

export function fetchLatestEntry(trackableId: string) {
  return apiFetch<{ trackable_id: string; entry: LatestEntry | null }>(
    `/api/trackables/${trackableId}/latest-entry`
  );
}

export function postEntry(payload: {
  entry_id: string;
  trackable_id: string;
  logged_date: string;
  note?: string | null;
  rows: EntryRowPayload[];
  values: EntryValuePayload[];
  flags?: EntryFlagPayload[];
}) {
  return apiFetch<{ entry_id: string }>('/api/entries', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function deleteEntry(entryId: string) {
  return apiFetch<Record<string, never>>(`/api/entries/${entryId}`, {
    method: 'DELETE',
  });
}

export function updateTrackableEmoji(trackableId: string, emoji: string | null) {
  return apiFetch<Trackable>(`/api/trackables/${trackableId}`, {
    method: 'PATCH',
    body: JSON.stringify({ emoji }),
  });
}

export function fetchTags() {
  return apiFetch<{ tags: Tag[] }>('/api/tags');
}

export function createTag(name: string) {
  return apiFetch<Tag>('/api/tags', {
    method: 'POST',
    body: JSON.stringify({ name }),
  });
}

export function fetchFlags() {
  return apiFetch<{ flags: Flag[] }>('/api/flags');
}

export function createFlag(name: string) {
  return apiFetch<Flag>('/api/flags', {
    method: 'POST',
    body: JSON.stringify({ name }),
  });
}

export function assignEntryFlag(entryId: string, flagId: string, targetDate: string | null = null) {
  return apiFetch<Record<string, never>>(`/api/entries/${entryId}/flags`, {
    method: 'POST',
    body: JSON.stringify({ flag_id: flagId, target_date: targetDate }),
  });
}

export function removeEntryFlag(entryId: string, flagId: string) {
  return apiFetch<Record<string, never>>(`/api/entries/${entryId}/flags/${flagId}`, {
    method: 'DELETE',
  });
}
