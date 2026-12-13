'use client';

import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import type { Flag, Trackable } from '../lib/types';
import { EntryForm } from './EntryForm';

interface Props {
  trackable: Trackable;
  date: string;
  availableFlags: Flag[];
  groupLabel?: string;
  groupTrackables?: Trackable[];
  loggedTodayIds?: string[];
  accentBgClass: string;
  fallbackEmoji?: string;
  as?: 'button' | 'div';
  className?: string;
  ariaLabel?: string;
  children: ReactNode;
}

export function TrackableModalTrigger({
  trackable,
  date,
  availableFlags,
  groupLabel,
  groupTrackables,
  loggedTodayIds,
  accentBgClass,
  fallbackEmoji = '✨',
  as = 'button',
  className,
  ariaLabel,
  children,
}: Props) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const label = ariaLabel ?? `Log ${trackable.name}`;

  return (
    <>
      {as === 'div' ? (
        <div
          role="button"
          tabIndex={0}
          aria-label={label}
          onClick={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setOpen(true);
            }
          }}
          className={className}
        >
          {children}
        </div>
      ) : (
        <button type="button" aria-label={label} onClick={() => setOpen(true)} className={className}>
          {children}
        </button>
      )}

      {open && (
        <EntryForm
          trackable={trackable}
          date={date}
          availableFlags={availableFlags}
          groupLabel={groupLabel}
          groupTrackables={groupTrackables}
          loggedTodayIds={loggedTodayIds}
          accentBgClass={accentBgClass}
          emoji={trackable.emoji ?? fallbackEmoji}
          onCancel={() => setOpen(false)}
          onSaved={() => {
            setOpen(false);
            router.refresh();
          }}
        />
      )}
    </>
  );
}
