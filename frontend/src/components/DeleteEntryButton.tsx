'use client';

import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { deleteEntry } from '../lib/api';

interface Props {
  entryId: string;
  className?: string;
}

export function DeleteEntryButton({ entryId, className }: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function handleDelete() {
    startTransition(async () => {
      await deleteEntry(entryId);
      router.refresh();
    });
  }

  return (
    <button
      type="button"
      disabled={isPending}
      onClick={handleDelete}
      className={
        className ??
        'shrink-0 rounded-full bg-pearl-aqua-50 px-2.5 py-1 text-[11px] font-bold text-pearl-aqua-700 transition hover:bg-floral-white-100 hover:text-floral-white-900 disabled:opacity-50'
      }
    >
      {isPending ? '...' : 'Delete'}
    </button>
  );
}
