'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { deleteEntry, updateTrackablePinnedMeta } from '../lib/api';
import {
  buildStructuredLines,
  computeHeadlineMetric,
  formatChatTimestamp,
} from '../lib/formatEntry';
import { LIMITS } from '../lib/limits';
import type {
  Flag,
  Tag,
  TodayEntry,
  Trackable,
  TrackableEntriesResponse,
} from '../lib/types';

interface Props {
  trackable: Trackable;
  groupPath: string;
  availableFlags: Flag[];
  channelData: TrackableEntriesResponse | null;
  loading: boolean;
  error: string | null;
  searchOpen: boolean;
  onToggleSearch: () => void;
  onBack: () => void;
  onOpenNewEntry: () => void;
  onEditEntry: (entry: TodayEntry) => void;
  onEntryDeleted: () => void;
  onPinnedMetaUpdated: (pinnedMeta: string | null) => void;
}

export function TrackableChatView({
  trackable,
  groupPath,
  availableFlags,
  channelData,
  loading,
  error,
  searchOpen,
  onToggleSearch,
  onBack,
  onOpenNewEntry,
  onEditEntry,
  onEntryDeleted,
  onPinnedMetaUpdated,
}: Props) {
  const [textFilter, setTextFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [flagFilterId, setFlagFilterId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [showFxMenu, setShowFxMenu] = useState(false);
  const [editingPinned, setEditingPinned] = useState(false);
  const [pinnedDraft, setPinnedDraft] = useState(trackable.pinned_meta ?? '');
  const [pinnedDisplay, setPinnedDisplay] = useState<string | null>(trackable.pinned_meta);
  const [savingPinned, setSavingPinned] = useState(false);

  const filterInputRef = useRef<HTMLInputElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const prevCountRef = useRef<number>(0);

  useEffect(() => {
    setTextFilter('');
    setDateFrom('');
    setDateTo('');
    setFlagFilterId(null);
    setShowFxMenu(false);
    setEditingPinned(false);
    setPinnedDisplay(trackable.pinned_meta);
    setPinnedDraft(trackable.pinned_meta ?? '');
    prevCountRef.current = 0;
  }, [trackable.trackable_id, trackable.pinned_meta]);

  useEffect(() => {
    if (flagFilterId && !availableFlags.some((f) => f.flag_id === flagFilterId)) {
      setFlagFilterId(null);
    }
  }, [availableFlags, flagFilterId]);

  useEffect(() => {
    if (searchOpen) {
      filterInputRef.current?.focus();
    }
  }, [searchOpen]);

  const properties = channelData?.properties ?? [];
  const recordGroups = channelData?.record_groups ?? [];
  const tags: Tag[] = channelData?.tags ?? [];
  const entries = channelData?.entries ?? [];
  const totalCount = channelData?.total_count ?? entries.length;

  const hasActiveFilter = Boolean(textFilter.trim() || dateFrom || dateTo || flagFilterId);

  const filteredEntries = useMemo(() => {
    const q = textFilter.trim().toLowerCase();
    const [rangeStart, rangeEnd] =
      dateFrom && dateTo && dateFrom > dateTo ? [dateTo, dateFrom] : [dateFrom, dateTo];

    const matched = entries.filter((entry) => {
      const entryDay = entry.logged_date.slice(0, 10);
      if (rangeStart && entryDay < rangeStart) {
        return false;
      }
      if (rangeEnd && entryDay > rangeEnd) {
        return false;
      }

      if (flagFilterId && !entry.flags.some((f) => f.flag_id === flagFilterId)) {
        return false;
      }

      if (!q) return true;

      if (entry.note?.toLowerCase().includes(q)) return true;
      if (entry.logged_date.toLowerCase().includes(q)) return true;
      if (formatChatTimestamp(entry.logged_at).toLowerCase().includes(q)) return true;
      if (entry.flags.some((f) => f.name.toLowerCase().includes(q))) return true;

      const lines = buildStructuredLines(entry, properties, recordGroups);
      return lines.some(
        (line) =>
          line.label.toLowerCase().includes(q) || line.value.toLowerCase().includes(q)
      );
    });

    // Chronological order (oldest -> newest, Discord chat style with latest at bottom)
    return [...matched].sort(
      (a, b) => new Date(a.logged_at).getTime() - new Date(b.logged_at).getTime()
    );
  }, [entries, dateFrom, dateTo, flagFilterId, textFilter, properties, recordGroups]);

  // Auto-scroll to the latest entry at the bottom when opening a channel or adding a new entry
  useEffect(() => {
    if (hasActiveFilter || filteredEntries.length === 0) return;
    const prev = prevCountRef.current;
    prevCountRef.current = filteredEntries.length;
    if (prev === 0 || filteredEntries.length > prev) {
      bottomRef.current?.scrollIntoView({ behavior: prev === 0 ? 'auto' : 'smooth' });
    }
  }, [filteredEntries.length, hasActiveFilter, trackable.trackable_id]);

  async function handleDelete(entryId: string) {
    setDeletingId(entryId);
    setDeleteError(null);
    try {
      await deleteEntry(entryId);
      onEntryDeleted();
    } catch (e) {
      setDeleteError(e instanceof Error ? e.message : 'Failed to delete entry');
    } finally {
      setDeletingId(null);
    }
  }

  async function handleSavePinned(e?: React.FormEvent) {
    e?.preventDefault();
    if (savingPinned) return;
    const next = pinnedDraft.trim() || null;
    setSavingPinned(true);
    setDeleteError(null);
    try {
      const updated = await updateTrackablePinnedMeta(trackable.trackable_id, next);
      setPinnedDisplay(updated.pinned_meta);
      setPinnedDraft(updated.pinned_meta ?? '');
      setEditingPinned(false);
      onPinnedMetaUpdated(updated.pinned_meta);
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Failed to update pinned note');
    } finally {
      setSavingPinned(false);
    }
  }

  const subtitleParts = [
    groupPath || null,
    tags.length > 0 ? tags.map((t) => `#${t.name}`).join(' ') : null,
    `${totalCount} ${totalCount === 1 ? 'entry' : 'entries'}`,
  ].filter(Boolean);

  return (
    <div className="flex min-h-[calc(100dvh-2rem)] flex-col">
      {/* Pinned Channel Header + Expanded Filter Menu */}
      <div className="sticky top-0 z-30 -mx-5 -mt-2 bg-background/95 px-5 pt-2 pb-3 backdrop-blur-md">
        <header className="flex items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to groups"
            title="Back to groups (⌘\)"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-pearl-aqua-100 bg-white text-pearl-aqua-900 shadow-xs transition hover:bg-pearl-aqua-50"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              className="h-4.5 w-4.5"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="m15 18-6-6 6-6" />
            </svg>
          </button>

          <div className="min-w-0 flex-1">
            <h2 className="truncate text-[18px] font-extrabold leading-tight tracking-tight text-pearl-aqua-900">
              {trackable.name}
            </h2>
            <p className="mt-0.5 truncate text-[11px] font-medium text-pearl-aqua-700/75">
              {subtitleParts.join(' · ')}
            </p>
          </div>

          <button
            type="button"
            onClick={onToggleSearch}
            aria-label="Search entries"
            aria-expanded={searchOpen}
            title="Filter entries (/)"
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full border shadow-xs transition ${
              searchOpen || hasActiveFilter
                ? 'border-pearl-aqua-900 bg-pearl-aqua-900 text-white'
                : 'border-pearl-aqua-100 bg-white text-pearl-aqua-900 hover:bg-pearl-aqua-50'
            }`}
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              className="h-4 w-4"
              stroke="currentColor"
              strokeWidth="2.3"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
          </button>
        </header>

        {/* Internal Search & Filter Bar (text, date range, flags) — stays pinned when expanded */}
        {searchOpen && (
          <div className="mt-3 space-y-2.5 rounded-2xl border border-pearl-aqua-100 bg-white p-3 shadow-[0_6px_20px_rgba(16,35,35,0.06)]">
            <input
              ref={filterInputRef}
              type="search"
              value={textFilter}
              onChange={(e) => setTextFilter(e.target.value)}
              placeholder="Filter text, values, notes..."
              className="w-full rounded-full border border-pearl-aqua-200 bg-pearl-aqua-50/50 px-3.5 py-1.5 text-xs font-semibold text-pearl-aqua-900 placeholder:text-pearl-aqua-600/55 focus:border-pearl-aqua-500 focus:bg-white focus:outline-none"
            />

            {/* Date Range: leave From empty for (-∞, b], leave To empty for [a, ∞), fill both for [a, b] */}
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-1.5">
              <div className="relative flex min-w-0 flex-col gap-0.5">
                <span className="pl-2 text-[10px] font-bold uppercase tracking-wider text-pearl-aqua-700/70">
                  From
                </span>
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  aria-label="Filter from date"
                  className="w-full min-w-0 rounded-full border border-pearl-aqua-200 bg-pearl-aqua-50/50 px-2.5 py-1 text-[11px] font-semibold text-pearl-aqua-900 focus:border-pearl-aqua-500 focus:bg-white focus:outline-none"
                />
              </div>

              <span className="mt-4 text-xs font-bold text-pearl-aqua-500" aria-hidden="true">
                →
              </span>

              <div className="relative flex min-w-0 flex-col gap-0.5">
                <span className="pl-2 text-[10px] font-bold uppercase tracking-wider text-pearl-aqua-700/70">
                  To
                </span>
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  aria-label="Filter to date"
                  className="w-full min-w-0 rounded-full border border-pearl-aqua-200 bg-pearl-aqua-50/50 px-2.5 py-1 text-[11px] font-semibold text-pearl-aqua-900 focus:border-pearl-aqua-500 focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {availableFlags.map((flag) => {
                const isSelected = flagFilterId === flag.flag_id;
                return (
                  <button
                    key={flag.flag_id}
                    type="button"
                    onClick={() => setFlagFilterId(isSelected ? null : flag.flag_id)}
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold transition ${
                      isSelected
                        ? 'bg-floral-white-500 text-pearl-aqua-950'
                        : 'bg-jasmine-100/80 text-jasmine-900 hover:bg-jasmine-200'
                    }`}
                  >
                    {flag.name}
                  </button>
                );
              })}

              {hasActiveFilter && (
                <button
                  type="button"
                  onClick={() => {
                    setTextFilter('');
                    setDateFrom('');
                    setDateTo('');
                    setFlagFilterId(null);
                  }}
                  className="ml-auto text-[11px] font-bold text-powder-blue-600 hover:text-powder-blue-900"
                >
                  Clear ({filteredEntries.length}/{entries.length})
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Editable Pinned Meta Banner */}
      <div className="mb-3">
        {editingPinned ? (
          <form
            onSubmit={handleSavePinned}
            className="flex items-center gap-1.5 rounded-full border border-floral-white-300 bg-floral-white-100 py-1 pr-1.5 pl-3.5"
          >
            <span className="shrink-0 text-xs font-extrabold text-floral-white-900">Pinned ·</span>
            <input
              type="text"
              value={pinnedDraft}
              onChange={(e) => setPinnedDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setEditingPinned(false);
                  setPinnedDraft(pinnedDisplay ?? '');
                }
              }}
              placeholder="Add persistent cue or note..."
              autoFocus
              maxLength={LIMITS.pinnedMeta}
              className="min-w-0 flex-1 bg-transparent text-xs font-medium text-floral-white-950 placeholder:text-floral-white-800/50 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => {
                setEditingPinned(false);
                setPinnedDraft(pinnedDisplay ?? '');
              }}
              className="rounded-full px-2 py-1 text-[11px] font-bold text-floral-white-800 hover:bg-floral-white-200/70"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingPinned}
              className="rounded-full bg-pearl-aqua-900 px-3 py-1 text-[11px] font-bold text-white transition hover:bg-pearl-aqua-800 disabled:opacity-50"
            >
              {savingPinned ? '...' : 'Save'}
            </button>
          </form>
        ) : pinnedDisplay ? (
          <button
            type="button"
            onClick={() => {
              setPinnedDraft(pinnedDisplay);
              setEditingPinned(true);
            }}
            className="group flex w-full items-center justify-between gap-2 rounded-full border border-floral-white-200/90 bg-floral-white-100 px-3.5 py-1.5 text-left text-xs text-floral-white-900 transition hover:border-floral-white-300"
          >
            <div className="flex min-w-0 items-center gap-2">
              <span className="shrink-0 font-extrabold">Pinned</span>
              <span aria-hidden="true">·</span>
              <span className="truncate font-medium">{pinnedDisplay}</span>
            </div>
            <svg
              viewBox="0 0 24 24"
              fill="none"
              className="h-3.5 w-3.5 shrink-0 text-floral-white-800/70 transition group-hover:text-floral-white-950"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M17 3a2.83 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
              <path d="m15 5 4 4" />
            </svg>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              setPinnedDraft('');
              setEditingPinned(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-pearl-aqua-200 bg-white/70 px-3 py-1 text-[11px] font-bold text-pearl-aqua-700 transition hover:border-floral-white-300 hover:bg-floral-white-50 hover:text-floral-white-900"
          >
            <span>+ Pin note</span>
          </button>
        )}
      </div>

      {(error || deleteError) && (
        <div className="mb-3 rounded-2xl border border-floral-white-300 bg-floral-white-100 px-3.5 py-2 text-xs font-semibold text-floral-white-900">
          {error ?? deleteError}
        </div>
      )}

      {/* Chronological Entry Feed (Discord chat stream) */}
      <div className="flex-1 pb-24">
        {loading && !channelData ? (
          <div className="space-y-4 py-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="space-y-2 border-b border-pearl-aqua-100 pb-4">
                <div className="flex justify-between">
                  <div className="h-4 w-36 animate-pulse rounded-full bg-pearl-aqua-100" />
                  <div className="h-3.5 w-20 animate-pulse rounded-full bg-pearl-aqua-100" />
                </div>
                <div className="h-3.5 w-48 animate-pulse rounded-full bg-white" />
                <div className="h-3.5 w-44 animate-pulse rounded-full bg-white" />
              </div>
            ))}
          </div>
        ) : filteredEntries.length === 0 ? (
          <div className="mt-6 rounded-[24px] border border-dashed border-pearl-aqua-200 bg-white/70 p-8 text-center">
            <p className="text-sm font-extrabold text-pearl-aqua-900">
              {hasActiveFilter ? 'No matching entries' : `No entries in ${trackable.name} yet`}
            </p>
            <p className="mt-1 text-xs font-medium text-pearl-aqua-700/80">
              {hasActiveFilter
                ? 'Try adjusting your text, date, or flag filters.'
                : 'Tap the box below to log your first entry.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-pearl-aqua-100/90">
            {filteredEntries.map((entry) => {
              const lines = buildStructuredLines(entry, properties, recordGroups);
              const headline = computeHeadlineMetric(entry, properties);

              return (
                <article key={entry.entry_id} className="group py-3.5 first:pt-1">
                  {/* Timestamp + Headline Metric */}
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="text-[13px] font-extrabold text-pearl-aqua-900">
                      {formatChatTimestamp(entry.logged_at)}
                    </h3>
                    <div className="flex items-center gap-1.5">
                      {headline && (
                        <span className="font-mono text-[11px] font-semibold text-pearl-aqua-700/75">
                          {headline}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => onEditEntry(entry)}
                        aria-label="Edit entry"
                        title="Edit entry"
                        className="flex h-6 w-6 items-center justify-center rounded-full text-pearl-aqua-600 opacity-75 transition hover:bg-pearl-aqua-100 hover:text-pearl-aqua-950 hover:opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
                      >
                        <svg
                          viewBox="0 0 24 24"
                          fill="none"
                          className="h-3.5 w-3.5"
                          stroke="currentColor"
                          strokeWidth="2.2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <path d="M17 3a2.83 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
                          <path d="m15 5 4 4" />
                        </svg>
                      </button>
                      <button
                        type="button"
                        disabled={deletingId === entry.entry_id}
                        onClick={() => handleDelete(entry.entry_id)}
                        aria-label="Delete entry"
                        title="Delete entry"
                        className="flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-bold text-pearl-aqua-500 opacity-75 transition hover:bg-floral-white-100 hover:text-floral-white-900 hover:opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
                      >
                        {deletingId === entry.entry_id ? '...' : '✕'}
                      </button>
                    </div>
                  </div>

                  {/* Structured Rows (left) + Flags (right) */}
                  <div className="mt-1.5 flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-0.5">
                      {lines.map((line, idx) => (
                        <div
                          key={idx}
                          className="grid grid-cols-[minmax(58px,auto)_1fr] items-baseline gap-x-3 text-[12px]"
                        >
                          <span className="font-medium text-pearl-aqua-700/70">{line.label}</span>
                          <span className="font-mono font-semibold text-pearl-aqua-900">
                            {line.value}
                          </span>
                        </div>
                      ))}

                      {entry.note && (
                        <p className="pt-1 text-[12px] font-medium text-pearl-aqua-700/85">
                          {entry.note}
                        </p>
                      )}
                    </div>

                    {entry.flags.length > 0 && (
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        {entry.flags.map((flag, fIdx) => (
                          <span
                            key={flag.flag_id}
                            className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-pearl-aqua-800"
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                fIdx % 2 === 0 ? 'bg-floral-white-500' : 'bg-pearl-aqua-500'
                              }`}
                            />
                            {flag.name}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
            <div ref={bottomRef} />
          </div>
        )}
      </div>

      {/* Bottom Discord-style Composer Bar */}
      <div className="fixed bottom-[calc(1rem+env(safe-area-inset-bottom))] left-1/2 z-40 w-[calc(100%-2rem)] max-w-[408px] -translate-x-1/2">
        {showFxMenu && (
          <div className="mb-2 rounded-2xl border border-pearl-aqua-100 bg-white p-3.5 text-xs shadow-[0_12px_32px_rgba(16,35,35,0.12)]">
            <div className="mb-2 flex items-center justify-between">
              <span className="font-extrabold uppercase tracking-wider text-pearl-aqua-900">
                Web Macros & Shortcuts
              </span>
              <button
                type="button"
                onClick={() => setShowFxMenu(false)}
                className="text-pearl-aqua-600 hover:text-pearl-aqua-900"
              >
                ✕
              </button>
            </div>
            <div className="space-y-1.5 text-pearl-aqua-800">
              <div className="flex items-center justify-between">
                <span>Swipe Directory ↔ Chat</span>
                <kbd className="rounded-md bg-pearl-aqua-50 px-2 py-0.5 font-mono text-[11px] font-bold">
                  ⌘\ or [ / ]
                </kbd>
              </div>
              <div className="flex items-center justify-between">
                <span>Quick search trackables</span>
                <kbd className="rounded-md bg-pearl-aqua-50 px-2 py-0.5 font-mono text-[11px] font-bold">
                  ⌘K
                </kbd>
              </div>
              <div className="flex items-center justify-between">
                <span>New entry in channel</span>
                <kbd className="rounded-md bg-pearl-aqua-50 px-2 py-0.5 font-mono text-[11px] font-bold">
                  N
                </kbd>
              </div>
              <div className="flex items-center justify-between">
                <span>Filter channel entries</span>
                <kbd className="rounded-md bg-pearl-aqua-50 px-2 py-0.5 font-mono text-[11px] font-bold">
                  /
                </kbd>
              </div>
            </div>
          </div>
        )}

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowFxMenu((prev) => !prev)}
            aria-label="Shortcuts and quick actions"
            title="Shortcuts & macros"
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border font-mono text-xs font-extrabold shadow-[0_6px_20px_rgba(16,35,35,0.08)] transition ${
              showFxMenu
                ? 'border-pearl-aqua-900 bg-pearl-aqua-900 text-white'
                : 'border-pearl-aqua-100 bg-white text-pearl-aqua-900 hover:bg-pearl-aqua-50'
            }`}
          >
            fx
          </button>

          <button
            type="button"
            onClick={onOpenNewEntry}
            className="flex-1 truncate rounded-full border border-pearl-aqua-100 bg-white px-4 py-3 text-left text-sm font-medium text-pearl-aqua-700/65 shadow-[0_6px_20px_rgba(16,35,35,0.08)] transition hover:border-pearl-aqua-300 hover:text-pearl-aqua-900"
          >
            Add entry to {trackable.name}
          </button>
        </div>
      </div>
    </div>
  );
}
