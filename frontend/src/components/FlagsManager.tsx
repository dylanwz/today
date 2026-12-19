'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { createFlag, deleteFlag } from '../lib/api';
import { LIMITS } from '../lib/limits';
import type { Flag } from '../lib/types';

interface Props {
  initialFlags: Flag[];
}

export function FlagsManager({ initialFlags }: Props) {
  const router = useRouter();
  const [flags, setFlags] = useState<Flag[]>(initialFlags);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [addingFlag, setAddingFlag] = useState(false);
  const [newFlagName, setNewFlagName] = useState('');
  const [creatingFlag, setCreatingFlag] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setFlags(initialFlags);
  }, [initialFlags]);

  useEffect(() => {
    if (!confirmDeleteId && !addingFlag) return;
    function handleOutside(e: PointerEvent) {
      const target = e.target as HTMLElement | null;
      if (confirmDeleteId && !target?.closest(`[data-flag-delete-id="${confirmDeleteId}"]`)) {
        setConfirmDeleteId(null);
      }
      if (addingFlag && !target?.closest('[data-flag-add-control="true"]')) {
        setAddingFlag(false);
        setNewFlagName('');
      }
    }
    document.addEventListener('pointerdown', handleOutside);
    return () => document.removeEventListener('pointerdown', handleOutside);
  }, [confirmDeleteId, addingFlag]);

  async function handleDeleteClick(flag: Flag) {
    if (deletingId) return;

    if (confirmDeleteId !== flag.flag_id) {
      setConfirmDeleteId(flag.flag_id);
      setError(null);
      return;
    }

    setDeletingId(flag.flag_id);
    setError(null);
    try {
      await deleteFlag(flag.flag_id);
      setFlags((prev) => prev.filter((f) => f.flag_id !== flag.flag_id));
      setConfirmDeleteId(null);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to delete flag');
    } finally {
      setDeletingId(null);
    }
  }

  async function handleCreateFlag() {
    const trimmed = newFlagName.trim();
    if (!trimmed || creatingFlag) return;
    setCreatingFlag(true);
    setError(null);
    try {
      const created = await createFlag(trimmed);
      setFlags((prev) =>
        prev.some((f) => f.flag_id === created.flag_id) ? prev : [...prev, created]
      );
      setNewFlagName('');
      setAddingFlag(false);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to create flag');
    } finally {
      setCreatingFlag(false);
    }
  }

  return (
    <div className="rounded-[24px] bg-white p-4 shadow-[0_4px_16px_rgba(16,35,35,0.04)]">
      <p className="text-xs font-bold uppercase tracking-wider text-royal-gold-700">
        Available Flags
      </p>

      <div className="mt-2.5 space-y-2">
        {flags.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {flags.map((flag) => {
              const isArmed = confirmDeleteId === flag.flag_id;
              const isDeleting = deletingId === flag.flag_id;

              return (
                <div
                  key={flag.flag_id}
                  className={`inline-flex items-center gap-1 rounded-full py-1 pr-1.5 pl-3 text-xs font-bold transition ${
                    isArmed
                      ? 'bg-rose-50 text-rose-800 ring-1 ring-rose-300'
                      : 'bg-jasmine-100 text-jasmine-900'
                  }`}
                >
                  <span>{flag.name}</span>
                  <button
                    type="button"
                    data-flag-delete-id={flag.flag_id}
                    disabled={isDeleting}
                    onClick={() => handleDeleteClick(flag)}
                    aria-label={
                      isArmed
                        ? `Confirm permanent delete of ${flag.name}`
                        : `Delete flag ${flag.name}`
                    }
                    title={
                      isArmed ? 'Click again to permanently delete' : 'Click twice to delete flag'
                    }
                    className={`inline-flex items-center justify-center rounded-full text-[10px] font-extrabold transition ${
                      isArmed
                        ? 'bg-rose-600 px-2 py-0.5 text-white hover:bg-rose-700'
                        : 'h-4.5 w-4.5 text-jasmine-800/65 hover:bg-jasmine-200 hover:text-jasmine-950'
                    }`}
                  >
                    {isDeleting ? '...' : isArmed ? 'Delete?' : '✕'}
                  </button>
                </div>
              );
            })}
          </div>
        )}

        <div data-flag-add-control="true">
          {addingFlag ? (
            <div className="inline-flex items-center gap-1">
              <input
                type="text"
                value={newFlagName}
                onChange={(e) => setNewFlagName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleCreateFlag();
                  } else if (e.key === 'Escape') {
                    setAddingFlag(false);
                    setNewFlagName('');
                  }
                }}
                placeholder="flag name"
                maxLength={LIMITS.tagOrFlagName}
                autoFocus
                className="w-28 rounded-full border border-pearl-aqua-300 bg-white px-2.5 py-1 text-xs font-semibold text-pearl-aqua-900 focus:outline-none"
              />
              <button
                type="button"
                disabled={creatingFlag}
                onClick={handleCreateFlag}
                className="rounded-full bg-pearl-aqua-900 px-2.5 py-1 text-[11px] font-bold text-white"
              >
                Add
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                setConfirmDeleteId(null);
                setAddingFlag(true);
              }}
              className="rounded-full bg-pearl-aqua-100/80 px-3 py-1 text-xs font-bold text-pearl-aqua-800 transition hover:bg-pearl-aqua-200/80"
            >
              + flag
            </button>
          )}
        </div>
      </div>

      {error && (
        <p className="mt-2 rounded-xl bg-floral-white-100 px-3 py-1.5 text-xs font-semibold text-floral-white-900">
          {error}
        </p>
      )}
    </div>
  );
}
