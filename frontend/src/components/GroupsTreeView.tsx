'use client';

import { useMemo, useState } from 'react';
import { CARD_THEMES } from '../lib/cardThemes';
import { getGroupPath } from '../lib/groups';
import type { Flag, Group, Trackable } from '../lib/types';
import { TrackableModalTrigger } from './TrackableModalTrigger';

interface Props {
  date: string;
  groups: Group[];
  trackables: Trackable[];
  allTrackables?: Trackable[];
  flags: Flag[];
  loggedTodayIds: string[];
}

export function GroupsTreeView({
  date,
  groups,
  trackables,
  allTrackables,
  flags,
  loggedTodayIds,
}: Props) {
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  const groupMap = useMemo(
    () => new Map(groups.map((g) => [g.group_id, g])),
    [groups]
  );

  const loggedSet = useMemo(() => new Set(loggedTodayIds), [loggedTodayIds]);

  const siblingsByGroup = useMemo(() => {
    const source = allTrackables ?? trackables;
    const map = new Map<string, Trackable[]>();
    for (const t of source) {
      const list = map.get(t.group_id) ?? [];
      list.push(t);
      map.set(t.group_id, list);
    }
    return map;
  }, [allTrackables, trackables]);

  const sections = useMemo(() => {
    return groups
      .map((group) => ({
        group,
        path: getGroupPath(group, groupMap),
        items: trackables.filter((t) => t.group_id === group.group_id),
      }))
      .filter((s) => s.items.length > 0);
  }, [groups, groupMap, trackables]);

  function toggleGroup(groupId: string) {
    setCollapsed((prev) => ({ ...prev, [groupId]: !prev[groupId] }));
  }

  if (sections.length === 0) {
    return (
      <div className="rounded-[28px] bg-pearl-aqua-300/85 p-8 text-center">
        <p className="text-sm font-extrabold text-pearl-aqua-900">No groups match</p>
        <p className="mt-1 text-xs font-medium text-pearl-aqua-900/75">
          Try clearing your search or filter.
        </p>
      </div>
    );
  }

  return (
    <div className="h-[clamp(340px,54dvh,540px)] space-y-3 overflow-y-auto rounded-[28px] bg-pearl-aqua-300/90 p-3.5 shadow-[0_6px_24px_rgba(16,35,35,0.06)]">
      {sections.map((section, sectionIdx) => {
        const isCollapsed = Boolean(collapsed[section.group.group_id]);

        return (
          <div key={section.group.group_id}>
            {/* Group Folder Header Pill */}
            <button
              type="button"
              onClick={() => toggleGroup(section.group.group_id)}
              aria-expanded={!isCollapsed}
              className="flex w-full items-center justify-between gap-2 rounded-full bg-white px-3.5 py-2.5 text-left shadow-[0_2px_8px_rgba(16,35,35,0.05)] transition hover:bg-pearl-aqua-50"
            >
              <div className="flex min-w-0 items-center gap-2">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  className={`h-3.5 w-3.5 shrink-0 text-pearl-aqua-900 transition-transform duration-150 ${
                    isCollapsed ? '-rotate-90' : ''
                  }`}
                  stroke="currentColor"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="m6 9 6 6 6-6" />
                </svg>

                <svg
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  className="h-4.5 w-4.5 shrink-0 text-pearl-aqua-900"
                  aria-hidden="true"
                >
                  <path d="M3 6.5A2.5 2.5 0 0 1 5.5 4h3.9c.7 0 1.37.3 1.84.82l.92 1.02c.24.26.58.41.93.41h5.41A2.5 2.5 0 0 1 21 8.75v8.75A2.5 2.5 0 0 1 18.5 20h-13A2.5 2.5 0 0 1 3 17.5v-11Z" />
                </svg>

                <span className="truncate text-[15px] font-extrabold tracking-tight text-pearl-aqua-900">
                  {section.path}
                </span>
              </div>

              <span className="shrink-0 rounded-full bg-pearl-aqua-400/85 px-3 py-0.5 text-xs font-extrabold tabular-nums text-pearl-aqua-900">
                {section.items.length}
              </span>
            </button>

            {/* Tree Branch Rows */}
            {!isCollapsed && (
              <div className="space-y-2 pt-2 pl-7">
                {section.items.map((trackable, itemIdx) => {
                  const isLast = itemIdx === section.items.length - 1;
                  const isDone = loggedSet.has(trackable.trackable_id);
                  const theme = CARD_THEMES[(sectionIdx + itemIdx) % CARD_THEMES.length];

                  return (
                    <div key={trackable.trackable_id} className="relative flex items-center">
                      {/* Vertical tree trunk segment */}
                      <span
                        aria-hidden="true"
                        className={`pointer-events-none absolute -left-3.5 -top-2 w-[1.5px] bg-pearl-aqua-900/70 ${
                          isLast ? 'h-[calc(50%+8px)]' : 'bottom-[-8px]'
                        }`}
                      />
                      {/* Horizontal branch connector */}
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute -left-3.5 top-1/2 h-[1.5px] w-3.5 bg-pearl-aqua-900/70"
                      />

                      <TrackableModalTrigger
                        as="div"
                        trackable={trackable}
                        date={date}
                        availableFlags={flags}
                        groupLabel={section.path}
                        groupTrackables={siblingsByGroup.get(section.group.group_id)}
                        loggedTodayIds={loggedTodayIds}
                        accentBgClass={theme.bg}
                        fallbackEmoji={theme.defaultEmoji}
                        className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-full bg-white/75 py-1.5 pr-1.5 pl-3 text-left transition hover:bg-white active:scale-[0.99]"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-white/90 text-xs leading-none"
                            role="img"
                            aria-hidden="true"
                          >
                            {trackable.emoji ?? theme.defaultEmoji}
                          </span>
                          <span className="truncate text-[13px] font-bold text-pearl-aqua-900">
                            {trackable.name}
                          </span>
                        </div>

                        <span
                          aria-hidden="true"
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white shadow-[0_1px_4px_rgba(16,35,35,0.06)]"
                        >
                          {isDone && (
                            <svg
                              viewBox="0 0 24 24"
                              fill="none"
                              className="h-3.5 w-3.5 text-pearl-aqua-600"
                              stroke="currentColor"
                              strokeWidth="3"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <path d="M5 13l4 4L19 7" />
                            </svg>
                          )}
                        </span>
                      </TrackableModalTrigger>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
