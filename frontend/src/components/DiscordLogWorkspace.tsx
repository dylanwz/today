'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fetchTrackableEntries } from '../lib/api';
import { getGroupPath } from '../lib/groups';
import { buildRouteHref, TABS } from '../lib/routes';
import type {
  Flag,
  Group,
  Tag,
  TagAssignment,
  TodayEntry,
  Trackable,
  TrackableEntriesResponse,
} from '../lib/types';
import { EntryForm } from './EntryForm';
import { GroupDirectoryTree } from './GroupDirectoryTree';
import { TrackableChatView } from './TrackableChatView';

interface Props {
  date: string;
  initialTrackableId: string | null;
  groups: Group[];
  trackables: Trackable[];
  tags: Tag[];
  tagAssignments: TagAssignment[];
  flags: Flag[];
  todayCounts: Record<string, number>;
  totalCounts: Record<string, number>;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

export function DiscordLogWorkspace({
  date,
  initialTrackableId,
  groups,
  trackables,
  tags,
  tagAssignments,
  flags,
  todayCounts,
  totalCounts,
}: Props) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const urlTrackableId = searchParams.get('t');
  const effectiveOpenId = urlTrackableId ?? initialTrackableId;

  const [lastTrackableId, setLastTrackableId] = useState<string | null>(
    effectiveOpenId ?? trackables[0]?.trackable_id ?? null
  );
  const [channelCache, setChannelCache] = useState<Record<string, TrackableEntriesResponse>>({});
  const [channelLoading, setChannelLoading] = useState(false);
  const [channelError, setChannelError] = useState<string | null>(null);
  const [flagsState, setFlagsState] = useState<Flag[]>(flags);
  const [newEntryOpen, setNewEntryOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<TodayEntry | null>(null);
  const [chatSearchOpen, setChatSearchOpen] = useState(false);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    setFlagsState(flags);
  }, [flags]);

  useEffect(() => {
    if (urlTrackableId) {
      setLastTrackableId(urlTrackableId);
    }
  }, [urlTrackableId]);

  const groupMap = useMemo(() => new Map(groups.map((g) => [g.group_id, g])), [groups]);
  const trackableById = useMemo(
    () => new Map(trackables.map((t) => [t.trackable_id, t])),
    [trackables]
  );

  const openTrackable = urlTrackableId ? (trackableById.get(urlTrackableId) ?? null) : null;
  const lastTrackable = lastTrackableId ? (trackableById.get(lastTrackableId) ?? null) : null;
  const isInChat = Boolean(openTrackable);

  const loadChannel = useCallback(async (trackableId: string) => {
    setChannelLoading(true);
    setChannelError(null);
    try {
      const data = await fetchTrackableEntries(trackableId, 60);
      setChannelCache((prev) => ({ ...prev, [trackableId]: data }));
    } catch (e) {
      setChannelError(e instanceof Error ? e.message : 'Failed to load entries');
    } finally {
      setChannelLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!openTrackable) return;
    setChatSearchOpen(false);
    loadChannel(openTrackable.trackable_id);
  }, [openTrackable, loadChannel]);

  const openChat = useCallback(
    (trackableId: string) => {
      setLastTrackableId(trackableId);
      const paramDate = searchParams.get('date') ?? undefined;
      const paramWeek = searchParams.get('week') ?? undefined;
      router.push(buildRouteHref(TABS.logs.href, { date: paramDate, week: paramWeek, t: trackableId }), {
        scroll: false,
      });
    },
    [router, searchParams]
  );

  const closeChat = useCallback(() => {
    setNewEntryOpen(false);
    setEditingEntry(null);
    setChatSearchOpen(false);
    const paramDate = searchParams.get('date') ?? undefined;
    const paramWeek = searchParams.get('week') ?? undefined;
    router.push(buildRouteHref(TABS.logs.href, { date: paramDate, week: paramWeek, t: null }), {
      scroll: false,
    });
  }, [router, searchParams]);

  const isModalOpen = newEntryOpen || Boolean(editingEntry);

  // Web keyboard macros (Discord-like quick navigation)
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (isModalOpen) return;

      // Cmd/Ctrl + K -> jump to directory & focus search
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (isInChat) closeChat();
        setTimeout(() => searchInputRef.current?.focus(), 60);
        return;
      }

      // Cmd/Ctrl + \ -> toggle between Directory <-> active Chat
      if ((e.metaKey || e.ctrlKey) && e.key === '\\') {
        e.preventDefault();
        if (isInChat) {
          closeChat();
        } else if (lastTrackable) {
          openChat(lastTrackable.trackable_id);
        }
        return;
      }

      if (isEditableTarget(e.target)) return;

      // '[' -> Directory, ']' -> active Chat
      if (e.key === '[' && isInChat) {
        e.preventDefault();
        closeChat();
      } else if (e.key === ']' && !isInChat && lastTrackable) {
        e.preventDefault();
        openChat(lastTrackable.trackable_id);
      } else if (e.key.toLowerCase() === 'n' && isInChat) {
        e.preventDefault();
        setEditingEntry(null);
        setNewEntryOpen(true);
      } else if (e.key === '/' && isInChat) {
        e.preventDefault();
        setChatSearchOpen((prev) => !prev);
      }
    }

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isInChat, lastTrackable, isModalOpen, openChat, closeChat]);

  // Touch swipe between Directory <-> Chat (Discord mobile gesture)
  function handleTouchStart(e: React.TouchEvent) {
    if (e.touches.length !== 1 || isModalOpen) return;
    touchStartRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
    };
  }

  function handleTouchEnd(e: React.TouchEvent) {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start || e.changedTouches.length !== 1 || isModalOpen) return;

    const dx = e.changedTouches[0].clientX - start.x;
    const dy = e.changedTouches[0].clientY - start.y;
    if (Math.abs(dx) < 56 || Math.abs(dx) < Math.abs(dy) * 1.35) return;

    if (isInChat && dx > 0) {
      // Swipe right -> back to Directory
      closeChat();
    } else if (!isInChat && dx < 0 && lastTrackable) {
      // Swipe left -> return to last open Chat
      openChat(lastTrackable.trackable_id);
    }
  }

  const openGroupPath = useMemo(() => {
    if (!openTrackable) return '';
    const g = groupMap.get(openTrackable.group_id);
    return g ? getGroupPath(g, groupMap) : '';
  }, [openTrackable, groupMap]);

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className="flex flex-1 flex-col"
    >
      {isInChat && openTrackable ? (
        <TrackableChatView
          trackable={openTrackable}
          groupPath={openGroupPath}
          availableFlags={flagsState}
          channelData={channelCache[openTrackable.trackable_id] ?? null}
          loading={channelLoading}
          error={channelError}
          searchOpen={chatSearchOpen}
          onToggleSearch={() => setChatSearchOpen((prev) => !prev)}
          onBack={closeChat}
          onOpenNewEntry={() => {
            setEditingEntry(null);
            setNewEntryOpen(true);
          }}
          onEditEntry={(entry) => {
            setNewEntryOpen(false);
            setEditingEntry(entry);
          }}
          onEntryDeleted={() => {
            loadChannel(openTrackable.trackable_id);
            router.refresh();
          }}
          onPinnedMetaUpdated={(pinnedMeta) => {
            setChannelCache((prev) => {
              const existing = prev[openTrackable.trackable_id];
              if (!existing) return prev;
              return {
                ...prev,
                [openTrackable.trackable_id]: {
                  ...existing,
                  trackable: { ...existing.trackable, pinned_meta: pinnedMeta },
                },
              };
            });
            router.refresh();
          }}
        />
      ) : (
        <div className="flex flex-1 flex-col justify-between gap-4">
          <GroupDirectoryTree
            groups={groups}
            trackables={trackables}
            tags={tags}
            tagAssignments={tagAssignments}
            todayCounts={todayCounts}
            totalCounts={totalCounts}
            activeTrackableId={lastTrackable?.trackable_id ?? null}
            searchInputRef={searchInputRef}
            onSelectTrackable={(t) => openChat(t.trackable_id)}
          />
        </div>
      )}

      {isModalOpen && openTrackable && (
        <EntryForm
          trackable={openTrackable}
          date={date}
          availableFlags={flagsState}
          initialEntry={editingEntry}
          onFlagCreated={(flag) =>
            setFlagsState((prev) =>
              prev.some((f) => f.flag_id === flag.flag_id) ? prev : [...prev, flag]
            )
          }
          onFlagDeleted={(flagId) => {
            setFlagsState((prev) => prev.filter((f) => f.flag_id !== flagId));
            setChannelCache((prev) => {
              const next: Record<string, TrackableEntriesResponse> = {};
              for (const [id, data] of Object.entries(prev)) {
                next[id] = {
                  ...data,
                  entries: data.entries.map((entry) => ({
                    ...entry,
                    flags: entry.flags.filter((f) => f.flag_id !== flagId),
                  })),
                };
              }
              return next;
            });
            router.refresh();
          }}
          onCancel={() => {
            setNewEntryOpen(false);
            setEditingEntry(null);
          }}
          onSaved={() => {
            setNewEntryOpen(false);
            setEditingEntry(null);
            loadChannel(openTrackable.trackable_id);
            router.refresh();
          }}
        />
      )}
    </div>
  );
}
