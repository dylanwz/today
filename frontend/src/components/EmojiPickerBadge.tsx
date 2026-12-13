'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { updateTrackableEmoji } from '../lib/api';
import { EmojiBar } from './EmojiBar';

interface Props {
  trackableId: string;
  trackableName: string;
  emoji: string | null;
  fallbackEmoji: string;
}

const PANEL_WIDTH = 328;
const PANEL_HEIGHT = 382;
const VIEWPORT_MARGIN = 12;

export function EmojiPickerBadge({
  trackableId,
  trackableName,
  emoji,
  fallbackEmoji,
}: Props) {
  const router = useRouter();
  const buttonRef = useRef<HTMLButtonElement>(null);

  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(null);
  const [currentEmoji, setCurrentEmoji] = useState(emoji ?? fallbackEmoji);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setCurrentEmoji(emoji ?? fallbackEmoji);
  }, [emoji, fallbackEmoji]);

  useEffect(() => {
    if (!open) return;

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    }

    function updatePosition() {
      const rect = buttonRef.current?.getBoundingClientRect();
      if (!rect) return;

      const width = Math.min(PANEL_WIDTH, window.innerWidth - VIEWPORT_MARGIN * 2);
      const left = Math.min(
        Math.max(rect.left, VIEWPORT_MARGIN),
        window.innerWidth - width - VIEWPORT_MARGIN
      );

      let top = rect.bottom + 8;
      if (top + PANEL_HEIGHT > window.innerHeight - VIEWPORT_MARGIN) {
        const above = rect.top - PANEL_HEIGHT - 8;
        top =
          above >= VIEWPORT_MARGIN
            ? above
            : Math.max(VIEWPORT_MARGIN, (window.innerHeight - PANEL_HEIGHT) / 2);
      }

      setCoords({ top, left });
    }

    updatePosition();
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [open]);

  async function handleSelect(nextEmoji: string | null) {
    setCurrentEmoji(nextEmoji ?? fallbackEmoji);
    setSaving(true);
    try {
      await updateTrackableEmoji(trackableId, nextEmoji);
      setOpen(false);
      router.refresh();
    } catch (err) {
      console.error('Failed to persist emoji:', err);
      setCurrentEmoji(emoji ?? fallbackEmoji);
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-label={`Change emoji for ${trackableName}`}
        aria-expanded={open}
        title="Customize emoji"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.stopPropagation();
          }
        }}
        className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white text-xl leading-none shadow-[0_2px_8px_rgba(16,35,35,0.05)] transition hover:scale-105 active:scale-95"
      >
        <span role="img" aria-hidden="true">
          {currentEmoji}
        </span>
      </button>

      {open &&
        coords &&
        createPortal(
          <div
            className="fixed inset-0 z-50 bg-pearl-aqua-950/15"
            onClick={(e) => {
              e.stopPropagation();
              setOpen(false);
            }}
          >
            <div
              style={{ top: coords.top, left: coords.left }}
              className="fixed z-50"
              onClick={(e) => e.stopPropagation()}
            >
              <EmojiBar
                value={emoji}
                contextLabel={trackableName}
                disabled={saving}
                onSelect={handleSelect}
              />
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
