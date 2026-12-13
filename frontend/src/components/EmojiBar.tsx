'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  EMOJI_CATEGORIES,
  filterEmojiCategories,
  looksLikeEmoji,
  pickRandomEmoji,
} from '../lib/emojis';

const RECENT_STORAGE_KEY = 'today:recent-emojis';
const MAX_RECENTS = 8;

function loadRecentEmojis(): string[] {
  try {
    const raw = window.localStorage.getItem(RECENT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function saveRecentEmoji(emoji: string): string[] {
  const prev = loadRecentEmojis();
  const next = [emoji, ...prev.filter((e) => e !== emoji)].slice(0, MAX_RECENTS);
  try {
    window.localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors (private mode / quota)
  }
  return next;
}

export interface EmojiBarProps {
  /** Currently selected emoji (null/undefined if unset). */
  value?: string | null;
  /** Called when the user picks an emoji or clicks Remove (null). */
  onSelect: (emoji: string | null) => void;
  /** Optional label shown next to the header tab (e.g. trackable name). */
  contextLabel?: string;
  /** Disables buttons while an async save is in flight. */
  disabled?: boolean;
  /** Optional extra classes on the outer panel. */
  className?: string;
}

export function EmojiBar({
  value,
  onSelect,
  contextLabel,
  disabled = false,
  className = '',
}: EmojiBarProps) {
  const [query, setQuery] = useState('');
  const [recents, setRecents] = useState<string[]>([]);
  const [activeCategory, setActiveCategory] = useState<string>(EMOJI_CATEGORIES[0].id);

  const searchRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const sectionRefs = useRef<Record<string, HTMLDivElement | null>>({});

  useEffect(() => {
    const loaded = loadRecentEmojis();
    setRecents(loaded);
    if (loaded.length > 0) {
      setActiveCategory('recent');
    }
    searchRef.current?.focus();
  }, []);

  const filteredCategories = useMemo(() => filterEmojiCategories(query), [query]);
  const showRecents = query.trim().length === 0 && recents.length > 0;
  const customEmojiReady = looksLikeEmoji(query);

  function handlePick(emoji: string) {
    if (disabled) return;
    setRecents(saveRecentEmoji(emoji));
    onSelect(emoji);
  }

  function handleRandom() {
    if (disabled) return;
    handlePick(pickRandomEmoji(value));
  }

  function jumpToCategory(categoryId: string) {
    setQuery('');
    setActiveCategory(categoryId);
    const el = sectionRefs.current[categoryId];
    if (el && scrollRef.current) {
      scrollRef.current.scrollTo({
        top: el.offsetTop - scrollRef.current.offsetTop,
        behavior: 'smooth',
      });
    }
  }

  return (
    <div
      className={`flex w-[328px] max-w-[calc(100vw-1.5rem)] flex-col overflow-hidden rounded-[22px] border border-pearl-aqua-100 bg-white shadow-[0_18px_50px_rgba(16,35,35,0.16)] ${className}`}
    >
      {/* Top Notion-style Header Bar */}
      <div className="flex items-center justify-between border-b border-pearl-aqua-100/80 px-3 pt-2.5 pb-2">
        {contextLabel && (
          <span className="truncate text-[11px] font-medium text-pearl-aqua-700/70">
            {contextLabel}
          </span>
        )}

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            disabled={disabled}
            onClick={handleRandom}
            title="Random emoji"
            aria-label="Pick random emoji"
            className="flex h-7 w-7 items-center justify-center rounded-lg text-pearl-aqua-700 transition hover:bg-pearl-aqua-50 hover:text-pearl-aqua-900 disabled:opacity-50"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              className="h-3.5 w-3.5"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M16 3h5v5" />
              <path d="M4 20 21 3" />
              <path d="M21 16v5h-5" />
              <path d="M15 15l6 6" />
              <path d="M4 4l5 5" />
            </svg>
          </button>
        </div>
      </div>

      {/* Search / Direct Emoji Paste Input */}
      <div className="px-3 pt-2.5 pb-1.5">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (customEmojiReady) {
              handlePick(query.trim());
            } else if (filteredCategories[0]?.items[0]) {
              handlePick(filteredCategories[0].items[0].emoji);
            }
          }}
          className="relative flex items-center"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-pearl-aqua-600"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <input
            ref={searchRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter or paste emoji..."
            className="w-full rounded-xl border border-pearl-aqua-200/80 bg-pearl-aqua-50/60 py-1.5 pr-8 pl-8 text-xs font-semibold text-pearl-aqua-900 placeholder:text-pearl-aqua-600/65 focus:border-pearl-aqua-500 focus:bg-white focus:outline-none"
          />
          {query && (
            <button
              type="button"
              aria-label="Clear filter"
              onClick={() => setQuery('')}
              className="absolute right-2 flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold text-pearl-aqua-600 hover:bg-pearl-aqua-100 hover:text-pearl-aqua-900"
            >
              ✕
            </button>
          )}
        </form>

        {customEmojiReady && (
          <button
            type="button"
            disabled={disabled}
            onClick={() => handlePick(query.trim())}
            className="mt-2 flex w-full items-center justify-between rounded-xl bg-jasmine-100 px-3 py-1.5 text-xs font-bold text-jasmine-900 transition hover:bg-jasmine-200"
          >
            <span>Use custom emoji</span>
            <span className="text-base leading-none">{query.trim()}</span>
          </button>
        )}
      </div>

      {/* Scrollable Categorized Grid */}
      <div ref={scrollRef} className="h-[244px] overflow-y-auto px-3 pb-2">
        {showRecents && (
          <div
            ref={(el) => {
              sectionRefs.current.recent = el;
            }}
            className="mb-1.5"
          >
            <div className="sticky top-0 z-10 bg-white/95 py-1.5 text-[11px] font-bold tracking-wide text-pearl-aqua-700/75 backdrop-blur-xs">
              Recent
            </div>
            <div className="grid grid-cols-8 gap-0.5">
              {recents.map((emoji) => {
                const isSelected = value === emoji;
                return (
                  <button
                    key={`recent-${emoji}`}
                    type="button"
                    disabled={disabled}
                    onClick={() => handlePick(emoji)}
                    className={`flex h-9 w-full items-center justify-center rounded-xl text-[20px] leading-none transition active:scale-90 ${
                      isSelected
                        ? 'bg-jasmine-100 ring-1 ring-pearl-aqua-900/25'
                        : 'hover:bg-pearl-aqua-50'
                    }`}
                  >
                    {emoji}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {filteredCategories.length === 0 ? (
          <div className="flex h-36 flex-col items-center justify-center px-4 text-center">
            <p className="text-xs font-bold text-pearl-aqua-900">No matches</p>
            <p className="mt-1 text-[11px] font-medium text-pearl-aqua-700/75">
              Paste any emoji into the box above and press Enter.
            </p>
          </div>
        ) : (
          filteredCategories.map((category) => (
            <div
              key={category.id}
              ref={(el) => {
                sectionRefs.current[category.id] = el;
              }}
              className="mb-1.5"
            >
              <div className="sticky top-0 z-10 bg-white/95 py-1.5 text-[11px] font-bold tracking-wide text-pearl-aqua-700/75 backdrop-blur-xs">
                {category.label}
              </div>
              <div className="grid grid-cols-8 gap-0.5">
                {category.items.map((item) => {
                  const isSelected = value === item.emoji;
                  return (
                    <button
                      key={`${category.id}-${item.emoji}`}
                      type="button"
                      disabled={disabled}
                      title={item.keywords.split(' ')[0]}
                      onClick={() => handlePick(item.emoji)}
                      className={`flex h-9 w-full items-center justify-center rounded-xl text-[20px] leading-none transition active:scale-90 ${
                        isSelected
                          ? 'bg-jasmine-100 ring-1 ring-pearl-aqua-900/25'
                          : 'hover:bg-pearl-aqua-50'
                      }`}
                    >
                      {item.emoji}
                    </button>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Bottom Notion-style Category Jump Bar */}
      <div className="flex items-center justify-around border-t border-pearl-aqua-100/80 bg-pearl-aqua-50/50 px-2 py-1.5">
        {recents.length > 0 && (
          <button
            type="button"
            onClick={() => jumpToCategory('recent')}
            title="Recent"
            aria-label="Jump to Recent"
            className={`flex h-7 w-8 items-center justify-center rounded-lg text-sm transition ${
              activeCategory === 'recent' && !query
                ? 'bg-white shadow-xs ring-1 ring-pearl-aqua-200/80'
                : 'opacity-65 hover:bg-white/70 hover:opacity-100'
            }`}
          >
            🕒
          </button>
        )}
        {EMOJI_CATEGORIES.map((category) => (
          <button
            key={category.id}
            type="button"
            onClick={() => jumpToCategory(category.id)}
            title={category.label}
            aria-label={`Jump to ${category.label}`}
            className={`flex h-7 w-8 items-center justify-center rounded-lg text-sm transition ${
              activeCategory === category.id && !query
                ? 'bg-white shadow-xs ring-1 ring-pearl-aqua-200/80'
                : 'opacity-65 hover:bg-white/70 hover:opacity-100'
            }`}
          >
            {category.icon}
          </button>
        ))}
      </div>
    </div>
  );
}
