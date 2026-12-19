import type {
  EntryFlagPayload,
  EntryRowPayload,
  EntryValuePayload,
  Flag,
  LatestEntry,
  Tag,
  TodayData,
  Trackable,
  TrackableEntriesResponse,
  TrackableSchema,
} from './types';

type ApiEnvelope<T> =
  | { status: 'ok'; data: T }
  | { status: 'error'; message: string; display: boolean };

async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const headers: Record<string, string> = {};
  if (init?.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetch(url, {
    ...init,
    headers: {
      ...headers,
      ...(init?.headers ?? {}),
    },
    cache: 'no-store',
  });

  const json = (await res.json()) as ApiEnvelope<T>;
  if (!res.ok || json.status === 'error') {
    throw new Error(json.status === 'error' ? json.message : `Request failed (${res.status})`);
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

export function fetchTrackableEntries(trackableId: string, limit = 50) {
  return apiFetch<TrackableEntriesResponse>(
    `/api/trackables/${trackableId}/entries?limit=${encodeURIComponent(String(limit))}`
  );
}

export function postEntry(payload: {
  entry_id: string;
  trackable_id: string;
  logged_date: string;
  logged_at?: string;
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

export function updateEntry(
  entryId: string,
  payload: {
    logged_date: string;
    logged_at?: string;
    note?: string | null;
    rows: EntryRowPayload[];
    values: EntryValuePayload[];
    flags?: EntryFlagPayload[];
  }
) {
  return apiFetch<{ entry_id: string }>(`/api/entries/${entryId}`, {
    method: 'PUT',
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

export function updateTrackablePinnedMeta(trackableId: string, pinnedMeta: string | null) {
  return apiFetch<Trackable>(`/api/trackables/${trackableId}`, {
    method: 'PATCH',
    body: JSON.stringify({ pinned_meta: pinnedMeta }),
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

export function deleteFlag(flagId: string) {
  return apiFetch<Record<string, never>>(`/api/flags/${flagId}`, {
    method: 'DELETE',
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
