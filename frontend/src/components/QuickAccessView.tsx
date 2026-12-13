'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { CARD_THEMES } from '../lib/cardThemes';
import { getGroupPath } from '../lib/groups';
import type { Flag, Group, Trackable } from '../lib/types';
import { EmojiPickerBadge } from './EmojiPickerBadge';
import { TrackableModalTrigger } from './TrackableModalTrigger';

const PAGE_SIZE = 6; // 2 columns x 3 rows per sideways page

const QUICK_ACCESS_BG = [
  'bg-floral-white-100',
  'bg-pearl-aqua-300/90',
  'bg-floral-white-100',
  'bg-jasmine-100',
  'bg-floral-white-100',
  'bg-powder-blue-100',
] as const;

interface Props {
  date: string;
  trackables: Trackable[];
  allTrackables?: Trackable[];
  groups: Group[];
  flags: Flag[];
  loggedTodayIds: string[];
  lastLoggedDates: Record<string, string>;
}

export function QuickAccessView({
  date,
  trackables,
  allTrackables,
  groups,
  flags,
  loggedTodayIds,
  lastLoggedDates,
}: Props) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [activePage, setActivePage] = useState(0);

  const groupMap = useMemo(
    () => new Map(groups.map((g) => [g.group_id, g])),
    [groups]
  );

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

  // Auto-guess priority:
  // 1. Unlogged today first (most likely to be completed next)
  // 2. Among unlogged, recently active habits (most recent prior logged_date) come first
  // 3. Fall back to sort_order and alphabetical name
  const rankedTrackables = useMemo(() => {
    const loggedSet = new Set(loggedTodayIds);

    return [...trackables].sort((a, b) => {
      const aDone = loggedSet.has(a.trackable_id) ? 1 : 0;
      const bDone = loggedSet.has(b.trackable_id) ? 1 : 0;
      if (aDone !== bDone) return aDone - bDone;

      const aLast = lastLoggedDates[a.trackable_id] ?? '';
      const bLast = lastLoggedDates[b.trackable_id] ?? '';
      if (aLast !== bLast) return bLast.localeCompare(aLast);

      const aOrder = a.sort_order ?? Number.MAX_SAFE_INTEGER;
      const bOrder = b.sort_order ?? Number.MAX_SAFE_INTEGER;
      if (aOrder !== bOrder) return aOrder - bOrder;

      return a.name.localeCompare(b.name);
    });
  }, [trackables, loggedTodayIds, lastLoggedDates]);

  const pages = useMemo(() => {
    const chunks: Trackable[][] = [];
    for (let i = 0; i < rankedTrackables.length; i += PAGE_SIZE) {
      chunks.push(rankedTrackables.slice(i, i + PAGE_SIZE));
    }
    return chunks;
  }, [rankedTrackables]);

  useEffect(() => {
    setActivePage(0);
    scrollerRef.current?.scrollTo({ left: 0 });
  }, [rankedTrackables.length]);

  function scrollToPage(pageIdx: number) {
    const el = scrollerRef.current;
    if (!el) return;
    const clamped = Math.max(0, Math.min(pageIdx, pages.length - 1));
    setActivePage(clamped);
    el.scrollTo({
      left: clamped * el.clientWidth,
      behavior: 'smooth',
    });
  }

  function handleScroll() {
    const el = scrollerRef.current;
    if (!el || el.clientWidth === 0) return;
    const next = Math.round(el.scrollLeft / el.clientWidth);
    if (next !== activePage && next >= 0 && next < pages.length) {
      setActivePage(next);
    }
  }

  if (rankedTrackables.length === 0) {
    return (
      <div className="rounded-[24px] bg-white p-8 text-center shadow-[0_4px_18px_rgba(16,35,35,0.04)]">
        <p className="text-sm font-bold text-pearl-aqua-900">No trackables found</p>
        <p className="mt-1 text-xs font-medium text-pearl-aqua-700/80">
          Try clearing your search or filter.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col justify-between gap-4 pt-1">
      {/* Sideways paginated scroll-snap track */}
      <div
        ref={scrollerRef}
        onScroll={handleScroll}
        className="flex snap-x snap-mandatory overflow-x-auto scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {pages.map((pageItems, pageIdx) => (
          <div
            key={pageIdx}
            className="grid w-full shrink-0 snap-start grid-cols-2 gap-3.5"
          >
            {pageItems.map((trackable, cardIdx) => {
              const globalIdx = pageIdx * PAGE_SIZE + cardIdx;
              const bgClass = QUICK_ACCESS_BG[globalIdx % QUICK_ACCESS_BG.length];
              const fallbackEmoji = CARD_THEMES[globalIdx % CARD_THEMES.length].defaultEmoji;
              const group = groupMap.get(trackable.group_id);
              const groupPath = group ? getGroupPath(group, groupMap) : '';

              return (
                <TrackableModalTrigger
                  key={trackable.trackable_id}
                  as="div"
                  trackable={trackable}
                  date={date}
                  availableFlags={flags}
                  groupLabel={groupPath || undefined}
                  groupTrackables={siblingsByGroup.get(trackable.group_id)}
                  loggedTodayIds={loggedTodayIds}
                  accentBgClass={bgClass}
                  fallbackEmoji={fallbackEmoji}
                  className={`group flex min-h-[clamp(116px,16dvh,144px)] w-full cursor-pointer flex-col justify-between rounded-[26px] p-4 text-left transition duration-150 hover:brightness-[0.98] active:scale-[0.98] ${bgClass}`}
                >
                  {/* Top layer: emoji + group */}
                  <div className="flex w-full items-center justify-between gap-2">
                    <EmojiPickerBadge
                      trackableId={trackable.trackable_id}
                      trackableName={trackable.name}
                      emoji={trackable.emoji}
                      fallbackEmoji={fallbackEmoji}
                    />

                    {groupPath ? (
                      <span className="max-w-[104px] truncate rounded-full bg-white px-2.5 py-1 text-[11px] font-bold text-pearl-aqua-900 shadow-[0_1px_4px_rgba(16,35,35,0.06)]">
                        {groupPath}
                      </span>
                    ) : null}
                  </div>

                  {/* Bottom layer: trackable name (top-aligned across rows) */}
                  <h4 className="mt-3 line-clamp-2 min-h-[2.6em] w-full text-[15px] font-extrabold leading-snug tracking-tight text-pearl-aqua-900">
                    {trackable.name}
                  </h4>
                </TrackableModalTrigger>
              );
            })}
          </div>
        ))}
      </div>

      {/* Pagination dots & arrows when multiple pages exist */}
      {pages.length > 1 && (
        <div className="flex items-center justify-center gap-3 pb-1">
          <button
            type="button"
            disabled={activePage === 0}
            onClick={() => scrollToPage(activePage - 1)}
            aria-label="Previous page"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-pearl-aqua-100 bg-white text-sm font-bold text-pearl-aqua-900 shadow-xs transition hover:bg-pearl-aqua-100 disabled:opacity-40"
          >
            ‹
          </button>

          <div className="flex items-center gap-2" role="tablist" aria-label="Quick Access pages">
            {pages.map((_, idx) => (
              <button
                key={idx}
                type="button"
                role="tab"
                aria-selected={idx === activePage}
                aria-label={`Page ${idx + 1}`}
                onClick={() => scrollToPage(idx)}
                className={`h-2 rounded-full transition-all ${
                  idx === activePage
                    ? 'w-6 bg-pearl-aqua-900'
                    : 'w-2 bg-pearl-aqua-300 hover:bg-pearl-aqua-500'
                }`}
              />
            ))}
          </div>

          <button
            type="button"
            disabled={activePage === pages.length - 1}
            onClick={() => scrollToPage(activePage + 1)}
            aria-label="Next page"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-pearl-aqua-100 bg-white text-sm font-bold text-pearl-aqua-900 shadow-xs transition hover:bg-pearl-aqua-100 disabled:opacity-40"
          >
            ›
          </button>
        </div>
      )}
    </div>
  );
}
