'use client';

import { useMemo, useState, type RefObject } from 'react';
import type { Group, Tag, TagAssignment, Trackable } from '../lib/types';

interface Props {
  groups: Group[];
  trackables: Trackable[];
  tags: Tag[];
  tagAssignments: TagAssignment[];
  todayCounts: Record<string, number>;
  totalCounts: Record<string, number>;
  activeTrackableId: string | null;
  searchInputRef?: RefObject<HTMLInputElement | null>;
  onSelectTrackable: (trackable: Trackable) => void;
}

interface SubGroupNode {
  group: Group;
  trackables: Trackable[];
}

interface TopGroupNode {
  group: Group;
  directTrackables: Trackable[];
  subGroups: SubGroupNode[];
  totalTrackables: number;
}

export function GroupDirectoryTree({
  groups,
  trackables,
  tags,
  tagAssignments,
  todayCounts,
  totalCounts,
  activeTrackableId,
  searchInputRef,
  onSelectTrackable,
}: Props) {
  const [search, setSearch] = useState('');
  // All groups unfolded by default (empty collapsed map)
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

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

  const tree = useMemo<TopGroupNode[]>(() => {
    const q = search.trim().toLowerCase();
    const groupById = new Map(groups.map((g) => [g.group_id, g]));

    const matchesTrackable = (t: Trackable) => {
      if (!q) return true;
      if (t.name.toLowerCase().includes(q)) return true;
      const tTags = tagNamesByTrackable.get(t.trackable_id) ?? [];
      if (tTags.some((tag) => tag.includes(q))) return true;
      // Match ancestor group names
      let cur = groupById.get(t.group_id);
      while (cur) {
        if (cur.name.toLowerCase().includes(q)) return true;
        cur = cur.parent_id ? groupById.get(cur.parent_id) : undefined;
      }
      return false;
    };

    const filteredTrackables = trackables.filter(matchesTrackable);
    const trackablesByGroup = new Map<string, Trackable[]>();
    for (const t of filteredTrackables) {
      const list = trackablesByGroup.get(t.group_id) ?? [];
      list.push(t);
      trackablesByGroup.set(t.group_id, list);
    }

    const topGroups = groups.filter((g) => !g.parent_id);
    const childGroupsByParent = new Map<string, Group[]>();
    for (const g of groups) {
      if (!g.parent_id) continue;
      const list = childGroupsByParent.get(g.parent_id) ?? [];
      list.push(g);
      childGroupsByParent.set(g.parent_id, list);
    }

    const nodes: TopGroupNode[] = [];
    for (const top of topGroups) {
      const directTrackables = trackablesByGroup.get(top.group_id) ?? [];
      const children = childGroupsByParent.get(top.group_id) ?? [];
      const subGroups: SubGroupNode[] = children
        .map((sub) => ({
          group: sub,
          trackables: trackablesByGroup.get(sub.group_id) ?? [],
        }))
        .filter((s) => s.trackables.length > 0 || !q);

      const total =
        directTrackables.length + subGroups.reduce((sum, s) => sum + s.trackables.length, 0);

      if (q && total === 0) continue;

      nodes.push({
        group: top,
        directTrackables,
        subGroups,
        totalTrackables: total,
      });
    }

    return nodes;
  }, [groups, trackables, search, tagNamesByTrackable]);

  function toggleGroup(groupId: string) {
    setCollapsed((prev) => ({ ...prev, [groupId]: !prev[groupId] }));
  }

  function renderTrackableRow(t: Trackable) {
    const isActive = t.trackable_id === activeTrackableId;
    const todayCount = todayCounts[t.trackable_id] ?? 0;
    const totalCount = totalCounts[t.trackable_id] ?? 0;

    return (
      <button
        key={t.trackable_id}
        type="button"
        onClick={() => onSelectTrackable(t)}
        className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left transition ${
          isActive
            ? 'bg-pearl-aqua-100/80 text-pearl-aqua-950'
            : 'text-pearl-aqua-900 hover:bg-pearl-aqua-50/80'
        }`}
      >
        <span
          className={`truncate text-[14px] leading-snug ${
            isActive
              ? 'font-extrabold text-pearl-aqua-950'
              : todayCount > 0 || totalCount > 0
                ? 'font-bold text-pearl-aqua-900'
                : 'font-medium text-pearl-aqua-800/75'
          }`}
        >
          {t.name}
        </span>

        {todayCount > 0 ? (
          <span className="inline-flex min-w-[24px] shrink-0 items-center justify-center rounded-full bg-floral-white-500 px-2 py-0.5 text-[11px] font-extrabold tabular-nums text-pearl-aqua-950">
            {todayCount}
          </span>
        ) : totalCount > 0 ? (
          <span className="shrink-0 text-[11px] font-semibold tabular-nums text-pearl-aqua-600/60">
            {totalCount}
          </span>
        ) : null}
      </button>
    );
  }

  return (
    <div className="space-y-3.5">
      {/* Search Trackables */}
      <div className="relative flex items-center">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          className="pointer-events-none absolute left-3.5 h-4 w-4 text-pearl-aqua-800"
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
          ref={searchInputRef}
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search trackables"
          aria-label="Search trackables"
          className="w-full rounded-full border border-pearl-aqua-100 bg-white py-2.5 pr-14 pl-10 text-sm font-medium text-pearl-aqua-900 shadow-[0_2px_10px_rgba(16,35,35,0.03)] placeholder:text-pearl-aqua-700/45 focus:border-pearl-aqua-300 focus:outline-none"
        />

        {search ? (
          <button
            type="button"
            onClick={() => setSearch('')}
            aria-label="Clear search"
            className="absolute right-2.5 flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold text-pearl-aqua-700 hover:bg-pearl-aqua-50"
          >
            ✕
          </button>
        ) : (
          <kbd className="pointer-events-none absolute right-3 hidden rounded-md border border-pearl-aqua-100 bg-pearl-aqua-50/80 px-1.5 py-0.5 font-mono text-[10px] font-bold text-pearl-aqua-700/70 sm:inline-block">
            ⌘K
          </kbd>
        )}
      </div>

      {/* Nested Directory Card (all groups unfolded by default) */}
      <div className="overflow-hidden rounded-[24px] border border-pearl-aqua-100/90 bg-white shadow-[0_4px_20px_rgba(16,35,35,0.04)]">
        {tree.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-sm font-bold text-pearl-aqua-900">No trackables match</p>
            <p className="mt-1 text-xs font-medium text-pearl-aqua-700/75">
              Try a different name, group, or tag.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-pearl-aqua-100/80">
            {tree.map((topNode) => {
              const topCollapsed = !search.trim() && Boolean(collapsed[topNode.group.group_id]);

              return (
                <div key={topNode.group.group_id} className="px-3.5 py-2.5">
                  {/* Level-1 Group Header */}
                  <button
                    type="button"
                    onClick={() => toggleGroup(topNode.group.group_id)}
                    aria-expanded={!topCollapsed}
                    className="flex w-full items-center justify-between gap-2 rounded-lg py-1 text-left transition hover:text-pearl-aqua-700"
                  >
                    <div className="flex items-center gap-2">
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        className={`h-3.5 w-3.5 shrink-0 text-pearl-aqua-700 transition-transform duration-150 ${
                          topCollapsed ? '-rotate-90' : ''
                        }`}
                        stroke="currentColor"
                        strokeWidth="2.6"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="m6 9 6 6 6-6" />
                      </svg>
                      <span className="text-[11px] font-extrabold uppercase tracking-[0.09em] text-pearl-aqua-900">
                        {topNode.group.name}
                      </span>
                    </div>

                    <span className="pr-1 text-[11px] font-bold tabular-nums text-pearl-aqua-600/75">
                      {topNode.totalTrackables}
                    </span>
                  </button>

                  {!topCollapsed && (
                    <div className="mt-1 space-y-1 pl-2">
                      {/* Direct trackables under top-level group (e.g. Nutrition -> Meal, Cardio -> Running) */}
                      {topNode.directTrackables.length > 0 && (
                        <div className="space-y-0.5 border-l border-pearl-aqua-100 pl-2.5">
                          {topNode.directTrackables.map((t) => renderTrackableRow(t))}
                        </div>
                      )}

                      {/* Level-2 Subgroups (e.g. Gym -> Push, Pull) */}
                      {topNode.subGroups.map((sub) => {
                        const subCollapsed =
                          !search.trim() && Boolean(collapsed[sub.group.group_id]);

                        return (
                          <div
                            key={sub.group.group_id}
                            className="border-l border-pearl-aqua-100 pl-2.5 pt-0.5"
                          >
                            <button
                              type="button"
                              onClick={() => toggleGroup(sub.group.group_id)}
                              aria-expanded={!subCollapsed}
                              className="flex w-full items-center justify-between gap-2 rounded-lg px-1 py-1.5 text-left transition hover:bg-pearl-aqua-50/70"
                            >
                              <div className="flex items-center gap-1.5">
                                <svg
                                  viewBox="0 0 24 24"
                                  fill="none"
                                  className={`h-3 w-3 shrink-0 text-pearl-aqua-700 transition-transform duration-150 ${
                                    subCollapsed ? '-rotate-90' : ''
                                  }`}
                                  stroke="currentColor"
                                  strokeWidth="2.6"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                >
                                  <path d="m6 9 6 6 6-6" />
                                </svg>
                                <span className="text-[13px] font-bold text-pearl-aqua-900">
                                  {sub.group.name}
                                </span>
                              </div>
                              <span className="pr-1 text-[11px] font-semibold tabular-nums text-pearl-aqua-600/70">
                                {sub.trackables.length}
                              </span>
                            </button>

                            {!subCollapsed && sub.trackables.length > 0 && (
                              <div className="mt-0.5 ml-2 space-y-0.5 border-l border-pearl-aqua-100 pl-2.5 pb-1">
                                {sub.trackables.map((t) => renderTrackableRow(t))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
