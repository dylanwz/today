'use client';

import { useMemo, useState } from 'react';
import { getGroupPath } from '../lib/groups';
import type { Flag, Group, Tag, TagAssignment, Trackable } from '../lib/types';
import { GroupsTreeView } from './GroupsTreeView';
import { QuickAccessView } from './QuickAccessView';

type HomeViewMode = 'quick' | 'groups';

interface Props {
  date: string;
  groups: Group[];
  trackables: Trackable[];
  tags: Tag[];
  tagAssignments: TagAssignment[];
  flags: Flag[];
  loggedTodayIds: string[];
  lastLoggedDates: Record<string, string>;
}

export function HomeWorkspace({
  date,
  groups,
  trackables,
  tags,
  tagAssignments,
  flags,
  loggedTodayIds,
  lastLoggedDates,
}: Props) {
  const [view, setView] = useState<HomeViewMode>('quick');
  const [search, setSearch] = useState('');
  const [onlyUnlogged, setOnlyUnlogged] = useState(false);

  const groupMap = useMemo(
    () => new Map(groups.map((g) => [g.group_id, g])),
    [groups]
  );

  const tagNamesByTrackable = useMemo(() => {
    const tagById = new Map(tags.map((t) => [t.tag_id, t.name.toLowerCase()]));
    const map = new Map<string, string[]>();
    for (const ta of tagAssignments) {
      const name = tagById.get(ta.tag_id);
      if (!name) continue;
      const list = map.get(ta.trackable_id) ?? [];
      list.push(name);
      map.set(ta.trackable_id, list);
    }
    return map;
  }, [tags, tagAssignments]);

  const loggedSet = useMemo(() => new Set(loggedTodayIds), [loggedTodayIds]);

  const visibleTrackables = useMemo(() => {
    const q = search.trim().toLowerCase();

    return trackables.filter((t) => {
      if (onlyUnlogged && loggedSet.has(t.trackable_id)) return false;
      if (!q) return true;

      if (t.name.toLowerCase().includes(q)) return true;

      const group = groupMap.get(t.group_id);
      if (group && getGroupPath(group, groupMap).toLowerCase().includes(q)) return true;

      const tTags = tagNamesByTrackable.get(t.trackable_id) ?? [];
      return tTags.some((tagName) => tagName.includes(q));
    });
  }, [trackables, onlyUnlogged, loggedSet, search, groupMap, tagNamesByTrackable]);

  return (
    <div className="flex flex-1 flex-col gap-4">
      {/* Search Bar */}
      <div className="relative flex items-center">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          className="pointer-events-none absolute left-3.5 h-4 w-4 text-pearl-aqua-900"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>

        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search trackables or groups..."
          aria-label="Search trackables or groups"
          className="w-full rounded-2xl border border-pearl-aqua-100/80 bg-white py-2.5 pr-9 pl-10 text-sm font-medium text-pearl-aqua-900 shadow-[0_2px_10px_rgba(16,35,35,0.04)] placeholder:text-pearl-aqua-700/45 focus:border-pearl-aqua-300 focus:outline-none"
        />

        {search && (
          <button
            type="button"
            onClick={() => setSearch('')}
            aria-label="Clear search"
            className="absolute right-2.5 flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold text-pearl-aqua-700 hover:bg-pearl-aqua-50 hover:text-pearl-aqua-900"
          >
            ✕
          </button>
        )}
      </div>

      {/* Mode Switcher: Quick Access | Groups + Star Button */}
      <div className="flex items-end justify-between gap-4 pt-1">
        <div className="flex-1">
          <div className="flex items-center gap-6" role="tablist" aria-label="Home view">
            <button
              type="button"
              role="tab"
              aria-selected={view === 'quick'}
              onClick={() => setView('quick')}
              className={`text-[19px] font-extrabold leading-tight tracking-tight transition ${
                view === 'quick'
                  ? 'text-pearl-aqua-900'
                  : 'text-powder-blue-300 hover:text-powder-blue-500'
              }`}
            >
              Quick Access
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={view === 'groups'}
              onClick={() => setView('groups')}
              className={`text-[19px] font-extrabold leading-tight tracking-tight transition ${
                view === 'groups'
                  ? 'text-pearl-aqua-900'
                  : 'text-powder-blue-300 hover:text-powder-blue-500'
              }`}
            >
              Groups
            </button>
          </div>

          <div className="mt-2 h-[3px] w-full rounded-full bg-pearl-aqua-900" />
        </div>

        <button
          type="button"
          onClick={() => setOnlyUnlogged((prev) => !prev)}
          aria-pressed={onlyUnlogged}
          title={onlyUnlogged ? 'Showing unlogged today only' : 'Filter to unlogged today'}
          aria-label="Toggle unlogged today filter"
          className={`mb-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition ${
            onlyUnlogged
              ? 'bg-floral-white-100 ring-2 ring-floral-white-400'
              : 'hover:bg-floral-white-50'
          }`}
        >
          <svg
            viewBox="0 0 24 24"
            className={`h-6 w-6 transition ${
              onlyUnlogged
                ? 'scale-110 fill-floral-white-500 text-floral-white-500'
                : 'fill-floral-white-400 text-floral-white-400'
            }`}
          >
            <path d="M12 2.4c.5 0 .96.28 1.18.73l2.24 4.54 5.01.73c.5.07.91.42 1.07.9.15.48.02 1-.34 1.35l-3.63 3.54.86 4.99c.08.5-.12 1-.53 1.3-.41.3-.95.33-1.4.1L12 18.24l-4.48 2.36c-.45.23-.99.2-1.4-.1-.41-.3-.61-.8-.53-1.3l.86-4.99-3.63-3.54a1.31 1.31 0 0 1-.34-1.35c.16-.48.57-.83 1.07-.9l5.01-.73 2.24-4.54c.22-.45.68-.73 1.18-.73Z" />
          </svg>
        </button>
      </div>

      {/* Active Home View */}
      {view === 'quick' ? (
        <QuickAccessView
          date={date}
          trackables={visibleTrackables}
          allTrackables={trackables}
          groups={groups}
          flags={flags}
          loggedTodayIds={loggedTodayIds}
          lastLoggedDates={lastLoggedDates}
        />
      ) : (
        <GroupsTreeView
          date={date}
          groups={groups}
          trackables={visibleTrackables}
          allTrackables={trackables}
          flags={flags}
          loggedTodayIds={loggedTodayIds}
        />
      )}
    </div>
  );
}
