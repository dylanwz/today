'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  createFlag,
  deleteFlag,
  fetchLatestEntry,
  fetchTrackableSchema,
  postEntry,
  updateEntry,
} from '../lib/api';
import { localTodayIso } from '../lib/dates';
import { LIMITS } from '../lib/limits';
import type {
  EntryFlagPayload,
  EntryRowPayload,
  EntryValuePayload,
  Flag,
  Property,
  RecordGroup,
  TodayEntry,
  Trackable,
} from '../lib/types';

interface Props {
  trackable: Trackable;
  date: string;
  availableFlags: Flag[];
  initialEntry?: TodayEntry | null;
  onFlagCreated?: (flag: Flag) => void;
  onFlagDeleted?: (flagId: string) => void;
  onSaved: () => void;
  onCancel: () => void;
}

type ValueMap = Record<string, string | boolean>;
type TopRowsMap = Record<string, string[]>;
type ChildRowsMap = Record<string, string[]>;

function valKey(rowId: string | null, propertyId: string) {
  return `${rowId ?? 'root'}:${propertyId}`;
}

function childRowsKey(parentRowId: string, childRecordGroupId: string) {
  return `${parentRowId}:${childRecordGroupId}`;
}

function formatGroupLabel(name: string) {
  return name
    .split('_')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function compactGridColsClass(count: number) {
  if (count <= 1) return 'grid-cols-1';
  if (count === 2 || count === 4) return 'grid-cols-2';
  return 'grid-cols-3';
}

function currentLocalTimeHHMM(fromIso?: string) {
  const dt = fromIso ? new Date(fromIso) : new Date();
  const target = Number.isNaN(dt.getTime()) ? new Date() : dt;
  const h = String(target.getHours()).padStart(2, '0');
  const m = String(target.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

function formatDisplayDate(iso: string) {
  if (iso === localTodayIso()) return 'Today';
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, (m ?? 1) - 1, d ?? 1);
  return dt.toLocaleDateString('en-US', { day: 'numeric', month: 'short' });
}

function formatDisplayTime(hhmm: string) {
  const [hRaw, mRaw] = hhmm.split(':').map(Number);
  const h = hRaw ?? 0;
  const m = String(mRaw ?? 0).padStart(2, '0');
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${m} ${period}`;
}

export function EntryForm({
  trackable,
  date,
  availableFlags,
  initialEntry = null,
  onFlagCreated,
  onFlagDeleted,
  onSaved,
  onCancel,
}: Props) {
  const isEditing = Boolean(initialEntry);
  const [entryDate, setEntryDate] = useState(
    initialEntry ? initialEntry.logged_date.slice(0, 10) : date || localTodayIso()
  );
  const [entryTime, setEntryTime] = useState(() =>
    currentLocalTimeHHMM(initialEntry?.logged_at)
  );
  const [dateTimeEdited, setDateTimeEdited] = useState(false);
  const [recordGroups, setRecordGroups] = useState<RecordGroup[]>([]);
  const [properties, setProperties] = useState<Property[]>([]);
  const [topRows, setTopRows] = useState<TopRowsMap>({});
  const [childRows, setChildRows] = useState<ChildRowsMap>({});
  const [values, setValues] = useState<ValueMap>({});
  const [flagsList, setFlagsList] = useState<Flag[]>(availableFlags);
  const [selectedFlagIds, setSelectedFlagIds] = useState<string[]>([]);
  const [flagScope, setFlagScope] = useState<'entry' | 'day'>('entry');
  const [addingFlag, setAddingFlag] = useState(false);
  const [newFlagName, setNewFlagName] = useState('');
  const [creatingFlag, setCreatingFlag] = useState(false);
  const [confirmDeleteFlagId, setConfirmDeleteFlagId] = useState<string | null>(null);
  const [deletingFlagId, setDeletingFlagId] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!confirmDeleteFlagId && !addingFlag) return;
    function handleOutside(e: PointerEvent) {
      const target = e.target as HTMLElement | null;
      if (
        confirmDeleteFlagId &&
        !target?.closest(`[data-flag-delete-id="${confirmDeleteFlagId}"]`)
      ) {
        setConfirmDeleteFlagId(null);
      }
      if (addingFlag && !target?.closest('[data-flag-add-control="true"]')) {
        setAddingFlag(false);
        setNewFlagName('');
      }
    }
    document.addEventListener('pointerdown', handleOutside);
    return () => document.removeEventListener('pointerdown', handleOutside);
  }, [confirmDeleteFlagId, addingFlag]);

  useEffect(() => {
    setFlagsList(availableFlags);
  }, [availableFlags]);

  const topLevelProperties = useMemo(
    () => properties.filter((p) => p.record_group_id === null),
    [properties]
  );

  const topLevelGroups = useMemo(
    () => recordGroups.filter((rg) => rg.parent_record_group_id === null),
    [recordGroups]
  );

  const childGroupsByParent = useMemo(() => {
    const map = new Map<string, RecordGroup[]>();
    for (const rg of recordGroups) {
      if (!rg.parent_record_group_id) continue;
      const list = map.get(rg.parent_record_group_id) ?? [];
      list.push(rg);
      map.set(rg.parent_record_group_id, list);
    }
    return map;
  }, [recordGroups]);

  useEffect(() => {
    function onEsc(e: KeyboardEvent) {
      if (e.key !== 'Escape') return;
      if (confirmDeleteFlagId) {
        setConfirmDeleteFlagId(null);
      } else if (addingFlag) {
        setAddingFlag(false);
        setNewFlagName('');
      } else {
        onCancel();
      }
    }
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [onCancel, confirmDeleteFlagId, addingFlag]);

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);
      setError(null);
      if (initialEntry) {
        setEntryDate(initialEntry.logged_date.slice(0, 10));
        setEntryTime(currentLocalTimeHHMM(initialEntry.logged_at));
        setDateTimeEdited(false);
        setSelectedFlagIds(initialEntry.flags.map((f) => f.flag_id));
        setFlagScope(initialEntry.flags.some((f) => Boolean(f.target_date)) ? 'day' : 'entry');
        setNote(initialEntry.note ?? '');
      } else {
        setSelectedFlagIds([]);
        setFlagScope('entry');
        setNote('');
      }
      try {
        const schemaRes = await fetchTrackableSchema(trackable.trackable_id);
        const sourceEntry = initialEntry
          ? initialEntry
          : (await fetchLatestEntry(trackable.trackable_id)).entry;
        if (!active) return;

        const rgs = schemaRes.record_groups;
        const props = schemaRes.properties;
        setRecordGroups(rgs);
        setProperties(props);

        const level1Groups = rgs.filter((rg) => rg.parent_record_group_id === null);
        const childMap = new Map<string, RecordGroup[]>();
        for (const rg of rgs) {
          if (!rg.parent_record_group_id) continue;
          const list = childMap.get(rg.parent_record_group_id) ?? [];
          list.push(rg);
          childMap.set(rg.parent_record_group_id, list);
        }

        const initialTopRows: TopRowsMap = {};
        const initialChildRows: ChildRowsMap = {};
        const initialValues: ValueMap = {};
        const rowIdMap = new Map<string, string>();

        if (sourceEntry) {
          const parentEntryRows = sourceEntry.rows
            .filter((r) => !r.parent_row_id)
            .sort((a, b) => a.position - b.position);
          const childEntryRows = sourceEntry.rows
            .filter((r) => Boolean(r.parent_row_id))
            .sort((a, b) => a.position - b.position);

          for (const row of parentEntryRows) {
            const freshRowId = crypto.randomUUID();
            rowIdMap.set(row.row_id, freshRowId);
            initialTopRows[row.record_group_id] = [
              ...(initialTopRows[row.record_group_id] ?? []),
              freshRowId,
            ];
          }

          for (const row of childEntryRows) {
            if (!row.parent_row_id) continue;
            const freshParentId = rowIdMap.get(row.parent_row_id);
            if (!freshParentId) continue;
            const freshChildId = crypto.randomUUID();
            rowIdMap.set(row.row_id, freshChildId);
            const key = childRowsKey(freshParentId, row.record_group_id);
            initialChildRows[key] = [...(initialChildRows[key] ?? []), freshChildId];
          }

          for (const v of sourceEntry.values) {
            const mappedRowId = v.row_id ? (rowIdMap.get(v.row_id) ?? null) : null;
            const raw =
              v.num_val !== null && v.num_val !== undefined
                ? String(v.num_val)
                : v.bool_val !== null && v.bool_val !== undefined
                  ? v.bool_val
                  : (v.text_val ?? '');
            initialValues[valKey(mappedRowId, v.property_id)] = raw;
          }
        }

        for (const rg of level1Groups) {
          if (!initialTopRows[rg.record_group_id] || initialTopRows[rg.record_group_id].length === 0) {
            initialTopRows[rg.record_group_id] = [crypto.randomUUID()];
          }

          const children = childMap.get(rg.record_group_id) ?? [];
          for (const parentRowId of initialTopRows[rg.record_group_id]) {
            for (const childRg of children) {
              const key = childRowsKey(parentRowId, childRg.record_group_id);
              if (!initialChildRows[key] || initialChildRows[key].length === 0) {
                initialChildRows[key] = [crypto.randomUUID()];
              }
            }
          }
        }

        setTopRows(initialTopRows);
        setChildRows(initialChildRows);
        setValues(initialValues);
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : 'Failed to load form');
      } finally {
        if (active) setLoading(false);
      }
    }

    load();
    return () => {
      active = false;
    };
  }, [trackable.trackable_id, initialEntry]);

  function copyRowValues(fromRowId: string, toRowId: string, target: ValueMap) {
    for (const [k, v] of Object.entries(values)) {
      if (k.startsWith(`${fromRowId}:`)) {
        const propertyId = k.slice(fromRowId.length + 1);
        target[valKey(toRowId, propertyId)] = v;
      }
    }
  }

  function addTopRow(recordGroupId: string) {
    const existing = topRows[recordGroupId] ?? [];
    const lastParentId = existing[existing.length - 1] ?? null;
    const newParentId = crypto.randomUUID();
    const children = childGroupsByParent.get(recordGroupId) ?? [];

    const nextValues = { ...values };
    const nextChildRows = { ...childRows };

    if (lastParentId) {
      copyRowValues(lastParentId, newParentId, nextValues);
    }

    for (const childRg of children) {
      const newChildId = crypto.randomUUID();
      nextChildRows[childRowsKey(newParentId, childRg.record_group_id)] = [newChildId];

      if (lastParentId) {
        const prevChildren = childRows[childRowsKey(lastParentId, childRg.record_group_id)] ?? [];
        const sourceChildId = prevChildren[0];
        if (sourceChildId) {
          copyRowValues(sourceChildId, newChildId, nextValues);
        }
      }
    }

    setValues(nextValues);
    setChildRows(nextChildRows);
    setTopRows((prev) => ({
      ...prev,
      [recordGroupId]: [...(prev[recordGroupId] ?? []), newParentId],
    }));
  }

  function removeTopRow(recordGroupId: string, parentRowId: string) {
    setTopRows((prev) => ({
      ...prev,
      [recordGroupId]: (prev[recordGroupId] ?? []).filter((id) => id !== parentRowId),
    }));
  }

  function addChildRow(parentRowId: string, childRecordGroupId: string) {
    const key = childRowsKey(parentRowId, childRecordGroupId);
    const existing = childRows[key] ?? [];
    const lastChildId = existing[existing.length - 1] ?? null;
    const newChildId = crypto.randomUUID();

    if (lastChildId) {
      const nextValues = { ...values };
      copyRowValues(lastChildId, newChildId, nextValues);
      setValues(nextValues);
    }

    setChildRows((prev) => ({
      ...prev,
      [key]: [...(prev[key] ?? []), newChildId],
    }));
  }

  function removeChildRow(parentRowId: string, childRecordGroupId: string, childRowId: string) {
    const key = childRowsKey(parentRowId, childRecordGroupId);
    setChildRows((prev) => ({
      ...prev,
      [key]: (prev[key] ?? []).filter((id) => id !== childRowId),
    }));
  }

  function toggleFlag(flagId: string) {
    setConfirmDeleteFlagId(null);
    setSelectedFlagIds((prev) =>
      prev.includes(flagId) ? prev.filter((id) => id !== flagId) : [...prev, flagId]
    );
  }

  async function handleDeleteFlagClick(flag: Flag) {
    if (deletingFlagId) return;

    if (confirmDeleteFlagId !== flag.flag_id) {
      setConfirmDeleteFlagId(flag.flag_id);
      setError(null);
      return;
    }

    setDeletingFlagId(flag.flag_id);
    setError(null);
    try {
      await deleteFlag(flag.flag_id);
      setFlagsList((prev) => prev.filter((f) => f.flag_id !== flag.flag_id));
      setSelectedFlagIds((prev) => prev.filter((id) => id !== flag.flag_id));
      setConfirmDeleteFlagId(null);
      onFlagDeleted?.(flag.flag_id);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to delete flag');
    } finally {
      setDeletingFlagId(null);
    }
  }

  async function handleCreateFlag() {
    const trimmed = newFlagName.trim();
    if (!trimmed || creatingFlag) return;
    setCreatingFlag(true);
    try {
      const created = await createFlag(trimmed);
      setFlagsList((prev) =>
        prev.some((f) => f.flag_id === created.flag_id) ? prev : [...prev, created]
      );
      setSelectedFlagIds((prev) =>
        prev.includes(created.flag_id) ? prev : [...prev, created.flag_id]
      );
      setNewFlagName('');
      setAddingFlag(false);
      onFlagCreated?.(created);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to create flag');
    } finally {
      setCreatingFlag(false);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const inputs = Array.from(
      formRef.current?.querySelectorAll<HTMLInputElement>('input[data-entry-input="true"]') ?? []
    );
    const idx = inputs.indexOf(e.currentTarget);
    if (idx >= 0 && idx < inputs.length - 1) {
      inputs[idx + 1].focus();
      inputs[idx + 1].select();
    }
  }

  function pushPropertyValue(
    payloadValues: EntryValuePayload[],
    prop: Property,
    rowId: string | null
  ) {
    const raw = values[valKey(rowId, prop.property_id)];
    if (raw === undefined || raw === '') return;

    if (prop.data_type === 'number') {
      const num = Number(raw);
      if (!Number.isNaN(num)) {
        payloadValues.push({
          value_id: crypto.randomUUID(),
          property_id: prop.property_id,
          row_id: rowId,
          num_val: num,
          bool_val: null,
          text_val: null,
        });
      }
    } else if (prop.data_type === 'boolean') {
      payloadValues.push({
        value_id: crypto.randomUUID(),
        property_id: prop.property_id,
        row_id: rowId,
        num_val: null,
        bool_val: Boolean(raw),
        text_val: null,
      });
    } else {
      payloadValues.push({
        value_id: crypto.randomUUID(),
        property_id: prop.property_id,
        row_id: rowId,
        num_val: null,
        bool_val: null,
        text_val: String(raw),
      });
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);

    try {
      const entryId = crypto.randomUUID();
      const rows: EntryRowPayload[] = [];
      const payloadValues: EntryValuePayload[] = [];

      for (const prop of topLevelProperties) {
        pushPropertyValue(payloadValues, prop, null);
      }

      for (const rg of topLevelGroups) {
        const rgProps = properties.filter((p) => p.record_group_id === rg.record_group_id);
        const childRgs = childGroupsByParent.get(rg.record_group_id) ?? [];
        const parentRowIds = topRows[rg.record_group_id] ?? [];

        parentRowIds.forEach((parentRowId, position) => {
          rows.push({
            row_id: parentRowId,
            record_group_id: rg.record_group_id,
            parent_row_id: null,
            position,
          });
          for (const prop of rgProps) {
            pushPropertyValue(payloadValues, prop, parentRowId);
          }

          for (const childRg of childRgs) {
            const childProps = properties.filter(
              (p) => p.record_group_id === childRg.record_group_id
            );
            const cRowIds = childRows[childRowsKey(parentRowId, childRg.record_group_id)] ?? [];
            cRowIds.forEach((childRowId, childPos) => {
              rows.push({
                row_id: childRowId,
                record_group_id: childRg.record_group_id,
                parent_row_id: parentRowId,
                position: childPos,
              });
              for (const prop of childProps) {
                pushPropertyValue(payloadValues, prop, childRowId);
              }
            });
          }
        });
      }

      const flags: EntryFlagPayload[] = selectedFlagIds.map((flagId) => ({
        flag_id: flagId,
        target_date: flagScope === 'day' ? entryDate : null,
      }));

      let loggedAt: string | undefined;
      if (dateTimeEdited) {
        const now = new Date();
        const ss = String(now.getSeconds()).padStart(2, '0');
        const ms = String(now.getMilliseconds()).padStart(3, '0');
        const combinedDate = new Date(`${entryDate}T${entryTime || '00:00'}:${ss}.${ms}`);
        loggedAt = Number.isNaN(combinedDate.getTime()) ? undefined : combinedDate.toISOString();
      } else if (initialEntry) {
        // Preserve original timestamp when editing without changing date/time
        loggedAt = initialEntry.logged_at;
      } else if (entryDate !== localTodayIso()) {
        // Viewing a non-today date without editing time: anchor to that date with current clock time
        const now = new Date();
        const hh = String(now.getHours()).padStart(2, '0');
        const mm = String(now.getMinutes()).padStart(2, '0');
        const ss = String(now.getSeconds()).padStart(2, '0');
        const ms = String(now.getMilliseconds()).padStart(3, '0');
        const combinedDate = new Date(`${entryDate}T${hh}:${mm}:${ss}.${ms}`);
        loggedAt = Number.isNaN(combinedDate.getTime()) ? undefined : combinedDate.toISOString();
      }
      // Otherwise leave loggedAt undefined so Postgres uses exact now() with microsecond precision

      if (initialEntry) {
        await updateEntry(initialEntry.entry_id, {
          logged_date: entryDate,
          logged_at: loggedAt,
          note: note.trim() || null,
          rows,
          values: payloadValues,
          flags,
        });
      } else {
        await postEntry({
          entry_id: entryId,
          trackable_id: trackable.trackable_id,
          logged_date: entryDate,
          logged_at: loggedAt,
          note: note.trim() || null,
          rows,
          values: payloadValues,
          flags,
        });
      }

      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save entry');
    } finally {
      setSaving(false);
    }
  }

  function renderPillInput(prop: Property, rowId: string | null, showLabel = false) {
    const key = valKey(rowId, prop.property_id);
    const val = values[key];

    if (prop.data_type === 'boolean') {
      return (
        <label
          key={key}
          className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-pearl-aqua-200 bg-pearl-aqua-50/50 px-3 py-1.5 text-xs font-bold text-pearl-aqua-900"
        >
          <input
            type="checkbox"
            checked={Boolean(val)}
            onChange={(e) => setValues((prev) => ({ ...prev, [key]: e.target.checked }))}
            className="h-3.5 w-3.5 rounded accent-pearl-aqua-600"
          />
          {prop.label}
        </label>
      );
    }

    const inputEl = (
      <input
        data-entry-input="true"
        type={prop.data_type === 'number' ? 'number' : 'text'}
        step="any"
        inputMode={prop.data_type === 'number' ? 'decimal' : 'text'}
        placeholder={prop.data_type === 'number' ? '0' : prop.label}
        maxLength={prop.data_type === 'text' ? LIMITS.textValue : undefined}
        aria-label={prop.unit ? `${prop.label} (${prop.unit})` : prop.label}
        value={typeof val === 'string' ? val : ''}
        onKeyDown={handleKeyDown}
        onChange={(e) => setValues((prev) => ({ ...prev, [key]: e.target.value }))}
        className="w-full min-w-0 rounded-full border border-pearl-aqua-200/90 bg-pearl-aqua-50/40 px-3.5 py-1.5 text-sm font-semibold text-pearl-aqua-900 placeholder:text-pearl-aqua-600/45 focus:border-pearl-aqua-500 focus:bg-white focus:outline-none"
      />
    );

    if (!showLabel) {
      return (
        <div key={key} className="min-w-0 flex-1">
          {inputEl}
        </div>
      );
    }

    return (
      <label key={key} className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="truncate pl-1 text-[11px] font-bold text-pearl-aqua-700/80">
          {prop.label}
          {prop.unit ? ` (${prop.unit})` : ''}
        </span>
        {inputEl}
      </label>
    );
  }

  function renderAdaptiveRowFields(rowProps: Property[], rowId: string) {
    const textProps = rowProps.filter((p) => p.data_type === 'text');
    const otherProps = rowProps.filter((p) => p.data_type !== 'text');

    return (
      <div className="min-w-0 flex-1 space-y-2.5">
        {textProps.map((prop) => renderPillInput(prop, rowId, true))}
        {otherProps.length > 0 && (
          <div className={`grid gap-2 ${compactGridColsClass(otherProps.length)}`}>
            {otherProps.map((prop) => renderPillInput(prop, rowId, true))}
          </div>
        )}
      </div>
    );
  }

  if (!mounted) return null;

  const modalContent = (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-pearl-aqua-950/45 p-2.5 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={(e) => {
        e.stopPropagation();
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <form
        ref={formRef}
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="flex h-[82vh] max-h-[680px] min-h-[460px] w-full max-w-[430px] flex-col overflow-hidden rounded-[30px] bg-white px-5 pt-3 pb-4 shadow-[0_24px_64px_rgba(16,35,35,0.22)]"
      >
        {/* Top Grab Handle */}
        <div className="mx-auto mb-2.5 h-1.5 w-11 shrink-0 rounded-full bg-pearl-aqua-200/80" />

        {/* Sticky Modal Header */}
        <div className="mb-3 flex shrink-0 items-start justify-between gap-3">
          <div>
            <h2 className="text-[20px] font-extrabold leading-tight tracking-tight text-pearl-aqua-900">
              {isEditing ? 'Edit entry' : 'New entry'}
            </h2>
            <span className="mt-1.5 inline-flex items-center gap-1.5 rounded-full bg-pearl-aqua-100/85 px-3 py-0.5 text-xs font-bold text-pearl-aqua-900">
              {trackable.name}
            </span>
          </div>

          <button
            type="button"
            onClick={onCancel}
            aria-label="Close form"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-pearl-aqua-50 text-pearl-aqua-900 transition hover:bg-pearl-aqua-100"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              className="h-4.5 w-4.5"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
            >
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-0.5">
          {/* Date & Time Row */}
          <div className="grid grid-cols-2 gap-2.5">
            <label className="relative flex cursor-pointer items-center justify-between rounded-full border border-pearl-aqua-200/90 bg-white px-3.5 py-2 text-xs font-bold text-pearl-aqua-900 transition hover:border-pearl-aqua-400">
              <span>{formatDisplayDate(entryDate)}</span>
              <svg
                viewBox="0 0 24 24"
                fill="none"
                className="h-3.5 w-3.5 text-pearl-aqua-700"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="m6 9 6 6 6-6" />
              </svg>
              <input
                type="date"
                value={entryDate}
                onChange={(e) => {
                  if (e.target.value) {
                    setEntryDate(e.target.value);
                    setDateTimeEdited(true);
                  }
                }}
                aria-label="Entry date"
                className="absolute inset-0 cursor-pointer opacity-0"
              />
            </label>

            <label className="relative flex cursor-pointer items-center justify-between rounded-full border border-pearl-aqua-200/90 bg-white px-3.5 py-2 text-xs font-bold text-pearl-aqua-900 transition hover:border-pearl-aqua-400">
              <span>{formatDisplayTime(entryTime)}</span>
              <svg
                viewBox="0 0 24 24"
                fill="none"
                className="h-3.5 w-3.5 text-pearl-aqua-700"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="m6 9 6 6 6-6" />
              </svg>
              <input
                type="time"
                value={entryTime}
                onChange={(e) => {
                  if (e.target.value) {
                    setEntryTime(e.target.value);
                    setDateTimeEdited(true);
                  }
                }}
                aria-label="Entry time"
                className="absolute inset-0 cursor-pointer opacity-0"
              />
            </label>
          </div>

          {loading ? (
            <div className="py-10 text-center text-sm font-medium text-pearl-aqua-700">
              Loading fields...
            </div>
          ) : (
            <>
              {/* Top-level regular properties */}
              {topLevelProperties.length > 0 && (
                <div className="space-y-1.5">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-royal-gold-700">
                    Details
                  </span>
                  <div className="flex flex-wrap gap-2.5">
                    {topLevelProperties.map((prop) => renderPillInput(prop, null, true))}
                  </div>
                </div>
              )}

              {/* Repeatable Record Groups */}
              {topLevelGroups.map((rg) => {
                const rgProps = properties.filter((p) => p.record_group_id === rg.record_group_id);
                const childRgs = childGroupsByParent.get(rg.record_group_id) ?? [];
                const parentRowIds = topRows[rg.record_group_id] ?? [];
                const singular = formatGroupLabel(rg.name);
                const lastParentId = parentRowIds[parentRowIds.length - 1] ?? null;

                const singleChildRg =
                  childRgs.length === 1 && rgProps.length === 0 ? childRgs[0] : null;
                const tableProps = singleChildRg
                  ? properties.filter((p) => p.record_group_id === singleChildRg.record_group_id)
                  : rgProps;

                const useCompactTable =
                  tableProps.length <= 3 && !tableProps.some((p) => p.data_type === 'text');

                return (
                  <div key={rg.record_group_id} className="space-y-2.5">
                    <div className="flex items-center gap-1.5 text-[11px]">
                      <span className="font-extrabold uppercase tracking-wider text-royal-gold-700">
                        {singular}
                      </span>
                      <span className="font-semibold text-pearl-aqua-700/60">· repeatable</span>
                    </div>

                    {childRgs.length === 0 || singleChildRg ? (
                      useCompactTable ? (
                        <div className="space-y-2">
                          <div className="flex items-center gap-2 text-[11px] font-bold text-pearl-aqua-700/75">
                            <span className="w-6 shrink-0" />
                            <div className="flex min-w-0 flex-1 items-center gap-2">
                              {tableProps.map((prop) => (
                                <span
                                  key={prop.property_id}
                                  className="min-w-0 flex-1 truncate pl-1"
                                >
                                  {prop.label}
                                  {prop.unit ? ` (${prop.unit})` : ''}
                                </span>
                              ))}
                            </div>
                            <span className="w-7 shrink-0" />
                          </div>

                          {parentRowIds.map((parentRowId, idx) => {
                            if (!singleChildRg) {
                              return (
                                <div key={parentRowId} className="flex items-center gap-2">
                                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-pearl-aqua-100/80 text-[11px] font-extrabold text-pearl-aqua-900 tabular-nums">
                                    {idx + 1}
                                  </span>
                                  <div className="flex min-w-0 flex-1 items-center gap-2">
                                    {tableProps.map((prop) => renderPillInput(prop, parentRowId))}
                                  </div>
                                  <div className="flex w-7 shrink-0 justify-end">
                                    {parentRowIds.length > 1 && (
                                      <button
                                        type="button"
                                        onClick={() => removeTopRow(rg.record_group_id, parentRowId)}
                                        aria-label={`Remove ${singular} ${idx + 1}`}
                                        className="flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold text-pearl-aqua-600 hover:bg-pearl-aqua-50 hover:text-pearl-aqua-950"
                                      >
                                        ✕
                                      </button>
                                    )}
                                  </div>
                                </div>
                              );
                            }

                            const cRowIds =
                              childRows[childRowsKey(parentRowId, singleChildRg.record_group_id)] ??
                              [];

                            return (
                              <div key={parentRowId} className="space-y-1.5">
                                {cRowIds.map((childRowId, childIdx) => (
                                  <div
                                    key={childRowId}
                                    className={`flex items-center gap-2 ${
                                      childIdx > 0 ? 'pl-3' : ''
                                    }`}
                                  >
                                    {childIdx === 0 ? (
                                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-pearl-aqua-100/80 text-[11px] font-extrabold text-pearl-aqua-900 tabular-nums">
                                        {idx + 1}
                                      </span>
                                    ) : (
                                      <span className="w-5 shrink-0 text-center font-mono text-xs font-bold text-pearl-aqua-500">
                                        ↳
                                      </span>
                                    )}

                                    <div className="flex min-w-0 flex-1 items-center gap-2">
                                      {tableProps.map((prop) => renderPillInput(prop, childRowId))}
                                    </div>

                                    <div className="flex w-7 shrink-0 justify-end">
                                      {childIdx === 0 ? (
                                        parentRowIds.length > 1 && (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              removeTopRow(rg.record_group_id, parentRowId)
                                            }
                                            aria-label={`Remove ${singular} ${idx + 1}`}
                                            className="flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold text-pearl-aqua-600 hover:bg-pearl-aqua-50 hover:text-pearl-aqua-950"
                                          >
                                            ✕
                                          </button>
                                        )
                                      ) : (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            removeChildRow(
                                              parentRowId,
                                              singleChildRg.record_group_id,
                                              childRowId
                                            )
                                          }
                                          aria-label={`Remove ${formatGroupLabel(singleChildRg.name)} ${childIdx + 1}`}
                                          className="flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold text-pearl-aqua-600 hover:bg-pearl-aqua-50 hover:text-pearl-aqua-950"
                                        >
                                          ✕
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="space-y-2.5">
                          {parentRowIds.map((parentRowId, idx) => (
                            <div
                              key={parentRowId}
                              className="rounded-2xl border border-pearl-aqua-100 bg-pearl-aqua-50/40 p-3"
                            >
                              <div className="mb-2 flex items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-pearl-aqua-900">
                                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white text-[11px] font-extrabold text-pearl-aqua-800 tabular-nums">
                                    {idx + 1}
                                  </span>
                                  {singular} {idx + 1}
                                </span>
                                {parentRowIds.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() => removeTopRow(rg.record_group_id, parentRowId)}
                                    className="flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold text-pearl-aqua-600 hover:bg-white"
                                  >
                                    ✕
                                  </button>
                                )}
                              </div>
                              {!singleChildRg
                                ? renderAdaptiveRowFields(tableProps, parentRowId)
                                : (
                                    childRows[
                                      childRowsKey(parentRowId, singleChildRg.record_group_id)
                                    ] ?? []
                                  ).map((cId) => (
                                    <div key={cId} className="pt-2 first:pt-0">
                                      {renderAdaptiveRowFields(tableProps, cId)}
                                    </div>
                                  ))}
                            </div>
                          ))}
                        </div>
                      )
                    ) : (
                      <div className="space-y-2.5">
                        {parentRowIds.map((parentRowId, idx) => (
                          <div
                            key={parentRowId}
                            className="space-y-2 rounded-2xl border border-pearl-aqua-100 bg-pearl-aqua-50/40 p-3"
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-extrabold text-pearl-aqua-900">
                                {singular} {idx + 1}
                              </span>
                              {parentRowIds.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => removeTopRow(rg.record_group_id, parentRowId)}
                                  className="text-xs font-bold text-pearl-aqua-600"
                                >
                                  ✕
                                </button>
                              )}
                            </div>
                            {rgProps.length > 0 && renderAdaptiveRowFields(rgProps, parentRowId)}
                            {childRgs.map((childRg) => {
                              const cProps = properties.filter(
                                (p) => p.record_group_id === childRg.record_group_id
                              );
                              const cIds =
                                childRows[childRowsKey(parentRowId, childRg.record_group_id)] ?? [];
                              return (
                                <div key={childRg.record_group_id} className="space-y-2 pl-2">
                                  {cIds.map((cId) => (
                                    <div key={cId}>{renderAdaptiveRowFields(cProps, cId)}</div>
                                  ))}
                                </div>
                              );
                            })}
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Bottom Action Pills: + Add set & + Add drop */}
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={() => addTopRow(rg.record_group_id)}
                        className="rounded-full bg-pearl-aqua-900 px-3.5 py-1.5 text-xs font-bold text-white transition hover:bg-pearl-aqua-800"
                      >
                        + Add {singular.toLowerCase()}
                      </button>

                      {lastParentId &&
                        childRgs.map((childRg) => (
                          <button
                            key={childRg.record_group_id}
                            type="button"
                            onClick={() => addChildRow(lastParentId, childRg.record_group_id)}
                            className="rounded-full bg-pearl-aqua-100/90 px-3.5 py-1.5 text-xs font-bold text-pearl-aqua-900 transition hover:bg-pearl-aqua-200/80"
                          >
                            ↳ Add {formatGroupLabel(childRg.name).toLowerCase()}
                          </button>
                        ))}
                    </div>
                  </div>
                );
              })}

              {/* Note Textarea */}
              <div className="relative">
                <textarea
                  rows={2}
                  maxLength={LIMITS.entryNote}
                  placeholder="Note (optional)"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className="w-full resize-none rounded-2xl border border-pearl-aqua-200/90 bg-pearl-aqua-50/35 px-3.5 py-2.5 text-sm font-medium text-pearl-aqua-900 placeholder:text-pearl-aqua-600/55 focus:border-pearl-aqua-500 focus:bg-white focus:outline-none"
                />
                {note.length >= LIMITS.entryNote - 40 && (
                  <span className="pointer-events-none absolute right-3 bottom-2 font-mono text-[10px] font-bold text-pearl-aqua-600">
                    {note.length}/{LIMITS.entryNote}
                  </span>
                )}
              </div>

              {/* FLAGS Section with This entry | Whole day scope toggle + inline + flag */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-royal-gold-700">
                    Flags
                  </span>

                  <div className="inline-flex rounded-full border border-pearl-aqua-100 bg-pearl-aqua-50/80 p-0.5 text-[11px] font-bold">
                    <button
                      type="button"
                      onClick={() => setFlagScope('entry')}
                      className={`rounded-full px-2.5 py-0.5 transition ${
                        flagScope === 'entry'
                          ? 'bg-pearl-aqua-900 text-white'
                          : 'text-pearl-aqua-700 hover:text-pearl-aqua-900'
                      }`}
                    >
                      This entry
                    </button>
                    <button
                      type="button"
                      onClick={() => setFlagScope('day')}
                      className={`rounded-full px-2.5 py-0.5 transition ${
                        flagScope === 'day'
                          ? 'bg-pearl-aqua-900 text-white'
                          : 'text-pearl-aqua-700 hover:text-pearl-aqua-900'
                      }`}
                    >
                      Whole day
                    </button>
                  </div>
                </div>

                {flagsList.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {flagsList.map((flag) => {
                      const isSelected = selectedFlagIds.includes(flag.flag_id);
                      const isArmed = confirmDeleteFlagId === flag.flag_id;
                      const isDeleting = deletingFlagId === flag.flag_id;
                      return (
                        <div
                          key={flag.flag_id}
                          className={`inline-flex items-center rounded-full text-xs font-bold transition ${
                            isArmed
                              ? 'bg-rose-50 text-rose-800 ring-1 ring-rose-300'
                              : isSelected
                                ? 'bg-floral-white-500 text-pearl-aqua-950 shadow-xs'
                                : 'bg-jasmine-100 text-jasmine-900 hover:bg-jasmine-200'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => toggleFlag(flag.flag_id)}
                            className="py-1 pr-1.5 pl-3 text-left"
                          >
                            {flag.name}
                          </button>
                          <button
                            type="button"
                            data-flag-delete-id={flag.flag_id}
                            disabled={isDeleting}
                            onClick={() => handleDeleteFlagClick(flag)}
                            aria-label={
                              isArmed
                                ? `Confirm permanent delete of ${flag.name}`
                                : `Delete flag ${flag.name}`
                            }
                            title={
                              isArmed
                                ? 'Click again to permanently delete'
                                : 'Click twice to permanently delete flag'
                            }
                            className={`mr-1 inline-flex items-center justify-center rounded-full text-[10px] font-extrabold transition ${
                              isArmed
                                ? 'bg-rose-600 px-2 py-0.5 text-white hover:bg-rose-700'
                                : isSelected
                                  ? 'h-4.5 w-4.5 text-pearl-aqua-950/60 hover:bg-floral-white-600/30 hover:text-pearl-aqua-950'
                                  : 'h-4.5 w-4.5 text-jasmine-800/55 hover:bg-jasmine-300/60 hover:text-jasmine-950'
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
                            e.stopPropagation();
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
                        setConfirmDeleteFlagId(null);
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
                <p className="rounded-2xl bg-floral-white-100 px-3.5 py-2 text-xs font-semibold text-floral-white-900">
                  {error}
                </p>
              )}
            </>
          )}
        </div>

        {/* Sticky Footer */}
        <div className="mt-3.5 flex shrink-0 items-center gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="w-[36%] rounded-full border border-pearl-aqua-200 bg-white py-3 text-sm font-extrabold text-pearl-aqua-900 transition hover:bg-pearl-aqua-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="flex-1 rounded-full bg-pearl-aqua-900 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-pearl-aqua-800 disabled:opacity-50"
          >
            {saving ? 'Saving...' : isEditing ? 'Save changes' : 'Add entry'}
          </button>
        </div>
      </form>
    </div>
  );

  return createPortal(modalContent, document.body);
}
