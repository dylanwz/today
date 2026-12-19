'use client';

import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import type { Flag, Trackable } from '../lib/types';
import { EntryForm } from './EntryForm';

interface Props {
  trackable: Trackable;
  date: string;
  availableFlags: Flag[];
  className?: string;
  ariaLabel?: string;
  children: ReactNode;
}

export function TrackableModalTrigger({
  trackable,
  date,
  availableFlags,
  className,
  ariaLabel,
  children,
}: Props) {
  const [open, setOpen] = useState(false);
  const router = useRouter();

  return (
    <>
      <button
        type="button"
        aria-label={ariaLabel ?? `Log ${trackable.name}`}
        onClick={() => setOpen(true)}
        className={className}
      >
        {children}
      </button>

      {open && (
        <EntryForm
          trackable={trackable}
          date={date}
          availableFlags={availableFlags}
          onFlagCreated={() => router.refresh()}
          onFlagDeleted={() => router.refresh()}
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
