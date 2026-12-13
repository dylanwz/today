'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { fetchLatestEntry, fetchTrackableSchema, postEntry } from '../lib/api';
import type {
  EntryFlagPayload,
  EntryRowPayload,
  EntryValuePayload,
  Flag,
  Property,
  RecordGroup,
  Tag,
  Trackable,
} from '../lib/types';

interface Props {
  trackable: Trackable;
  date: string;
  availableFlags: Flag[];
  groupLabel?: string;
  groupTrackables?: Trackable[];
  loggedTodayIds?: string[];
  accentBgClass?: string;
  emoji?: string;
  onSaved: () => void;
  onCancel: () => void;
}

type ValueMap = Record<string, string | boolean>;
type TopRowsMap = Record<string, string[]>;
type ChildRowsMap = Record<string, string[]>;
type SelectedFlagsMap = Record<string, { fullDay: boolean }>;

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

function pluralizeLabel(label: string) {
  return label.endsWith('s') ? label : `${label}s`;
}

function compactGridColsClass(count: number) {
  if (count <= 1) return 'grid-cols-1';
  if (count === 2 || count === 4) return 'grid-cols-2';
  return 'grid-cols-3';
}

export function EntryForm({
  trackable: initialTrackable,
  date,
  availableFlags,
  groupLabel,
  groupTrackables = [],
  loggedTodayIds = [],
  accentBgClass = 'bg-floral-white-100',
  emoji,
  onSaved,
  onCancel,
}: Props) {
  const [activeTrackable, setActiveTrackable] = useState<Trackable>(initialTrackable);
  const [recordGroups, setRecordGroups] = useState<RecordGroup[]>([]);
  const [properties, setProperties] = useState<Property[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [topRows, setTopRows] = useState<TopRowsMap>({});
  const [childRows, setChildRows] = useState<ChildRowsMap>({});
  const [values, setValues] = useState<ValueMap>({});
  const [selectedFlags, setSelectedFlags] = useState<SelectedFlagsMap>({});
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
    setActiveTrackable(initialTrackable);
  }, [initialTrackable]);

  const loggedSet = useMemo(() => new Set(loggedTodayIds), [loggedTodayIds]);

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

  const showGroupNav = Boolean(groupLabel && groupTrackables.length > 1);

  useEffect(() => {
    function onEsc(e: KeyboardEvent) {
      if (e.key === 'Escape') onCancel();
    }
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [onCancel]);

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);
      setError(null);
      setSelectedFlags({});
      setNote('');
      try {
        const [schemaRes, latestRes] = await Promise.all([
          fetchTrackableSchema(activeTrackable.trackable_id),
          fetchLatestEntry(activeTrackable.trackable_id),
        ]);
        if (!active) return;

        const rgs = schemaRes.record_groups;
        const props = schemaRes.properties;
        setRecordGroups(rgs);
        setProperties(props);
        setTags(schemaRes.tags);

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

        if (latestRes.entry) {
          const parentEntryRows = latestRes.entry.rows
            .filter((r) => !r.parent_row_id)
            .sort((a, b) => a.position - b.position);
          const childEntryRows = latestRes.entry.rows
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

          for (const v of latestRes.entry.values) {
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
  }, [activeTrackable.trackable_id]);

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
    setSelectedFlags((prev) => {
      if (prev[flagId]) {
        const next = { ...prev };
        delete next[flagId];
        return next;
      }
      return { ...prev, [flagId]: { fullDay: false } };
    });
  }

  function toggleFlagFullDay(flagId: string) {
    setSelectedFlags((prev) => {
      const current = prev[flagId];
      if (!current) return prev;
      return { ...prev, [flagId]: { fullDay: !current.fullDay } };
    });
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

      const flags: EntryFlagPayload[] = Object.entries(selectedFlags).map(([flagId, cfg]) => ({
        flag_id: flagId,
        target_date: cfg.fullDay ? date : null,
      }));

      await postEntry({
        entry_id: entryId,
        trackable_id: activeTrackable.trackable_id,
        logged_date: date,
        note: note.trim() || null,
        rows,
        values: payloadValues,
        flags,
      });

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

  const headerEmoji =
    activeTrackable.trackable_id === initialTrackable.trackable_id
      ? (emoji ?? activeTrackable.emoji ?? '✨')
      : (activeTrackable.emoji ?? '✨');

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
        className="flex h-[84vh] max-h-[700px] min-h-[480px] w-full max-w-[430px] flex-col overflow-hidden rounded-[32px] bg-white px-5 pt-3 pb-4 shadow-[0_24px_64px_rgba(16,35,35,0.22)]"
      >
        {/* Top Grab Handle */}
        <div className="mx-auto mb-3 h-1.5 w-12 shrink-0 rounded-full bg-pearl-aqua-200/80" />

        {/* Sticky Modal Header */}
        <div className="mb-3.5 flex shrink-0 items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-xl leading-none ${accentBgClass}`}
            >
              <span role="img" aria-hidden="true">
                {headerEmoji}
              </span>
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-[18px] font-extrabold leading-tight tracking-tight text-pearl-aqua-900">
                {activeTrackable.name}
              </h2>
              <p className="mt-0.5 truncate text-[11px] font-medium text-pearl-aqua-700/75">
                Pre-filled from last log · Enter jumps next
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onCancel}
            aria-label="Close form"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-pearl-aqua-100/80 text-pearl-aqua-900 transition hover:bg-pearl-aqua-200/80"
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

        {/* Optional Sibling Group Navigator (hidden when <= 1 trackable in group) */}
        {showGroupNav && (
          <div className="mb-3.5 max-h-[168px] shrink-0 overflow-y-auto rounded-[24px] bg-pearl-aqua-300/90 p-3">
            <div className="flex items-center justify-between gap-2 rounded-full bg-white px-3.5 py-2 shadow-[0_2px_6px_rgba(16,35,35,0.05)]">
              <div className="flex min-w-0 items-center gap-2">
                <svg
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  className="h-4.5 w-4.5 shrink-0 text-pearl-aqua-900"
                  aria-hidden="true"
                >
                  <path d="M3 6.5A2.5 2.5 0 0 1 5.5 4h3.9c.7 0 1.37.3 1.84.82l.92 1.02c.24.26.58.41.93.41h5.41A2.5 2.5 0 0 1 21 8.75v8.75A2.5 2.5 0 0 1 18.5 20h-13A2.5 2.5 0 0 1 3 17.5v-11Z" />
                </svg>
                <span className="truncate text-[14px] font-extrabold text-pearl-aqua-900">
                  {groupLabel}
                </span>
              </div>
              <span className="shrink-0 rounded-full bg-pearl-aqua-400/85 px-2.5 py-0.5 text-[11px] font-extrabold tabular-nums text-pearl-aqua-900">
                {groupTrackables.length}
              </span>
            </div>

            <div className="mt-2 space-y-1.5 pl-4">
              {groupTrackables.map((sibling) => {
                const isSelected = sibling.trackable_id === activeTrackable.trackable_id;
                const isDone = loggedSet.has(sibling.trackable_id);

                return (
                  <div key={sibling.trackable_id} className="relative flex items-center">
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute -left-3 top-1/2 h-[1.5px] w-3 bg-pearl-aqua-900/75"
                    />
                    <button
                      type="button"
                      onClick={() => setActiveTrackable(sibling)}
                      className={`flex w-full items-center justify-between gap-2 rounded-full py-1.5 pr-1.5 pl-3 text-left transition ${
                        isSelected
                          ? 'bg-pearl-aqua-900 text-white shadow-xs'
                          : 'bg-white/80 text-pearl-aqua-900 hover:bg-white'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-xs leading-none ${
                            isSelected ? 'bg-white/15' : 'bg-white'
                          }`}
                          role="img"
                          aria-hidden="true"
                        >
                          {sibling.emoji ?? '✨'}
                        </span>
                        <span className="truncate text-[13px] font-bold">{sibling.name}</span>
                      </div>

                      <span
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
                          isSelected ? 'bg-pearl-aqua-300' : 'bg-white'
                        }`}
                      >
                        {isDone && (
                          <svg
                            viewBox="0 0 24 24"
                            fill="none"
                            className={`h-3 w-3 ${
                              isSelected ? 'text-pearl-aqua-950' : 'text-pearl-aqua-600'
                            }`}
                            stroke="currentColor"
                            strokeWidth="3"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <path d="M5 13l4 4L19 7" />
                          </svg>
                        )}
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Fixed-height Scrollable Form Container */}
        <div className="min-h-0 flex-1 overflow-y-auto rounded-[24px] border border-pearl-aqua-200/80 bg-pearl-aqua-50/55 p-3.5">
          {loading ? (
            <div className="flex h-full items-center justify-center py-10 text-sm font-medium text-pearl-aqua-700">
              Loading fields...
            </div>
          ) : (
            <div className="space-y-4">
              {/* Top-level regular properties (e.g. Avg HR on Running) */}
              {topLevelProperties.length > 0 && (
                <div className="space-y-2">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-pearl-aqua-900">
                    Details
                  </span>
                  <div className="flex flex-wrap gap-2.5 rounded-[20px] bg-white p-3 shadow-[0_2px_8px_rgba(16,35,35,0.03)]">
                    {topLevelProperties.map((prop) => renderPillInput(prop, null, true))}
                  </div>
                </div>
              )}

              {/* Level-1 repeatable groups (+ optional nested level-2 child rows) */}
              {topLevelGroups.map((rg) => {
                const rgProps = properties.filter((p) => p.record_group_id === rg.record_group_id);
                const childRgs = childGroupsByParent.get(rg.record_group_id) ?? [];
                const parentRowIds = topRows[rg.record_group_id] ?? [];
                const singular = formatGroupLabel(rg.name);
                const plural = pluralizeLabel(singular);

                const singleChildRg =
                  childRgs.length === 1 && rgProps.length === 0 ? childRgs[0] : null;
                const tableProps = singleChildRg
                  ? properties.filter((p) => p.record_group_id === singleChildRg.record_group_id)
                  : rgProps;

                // Use compact 1-line table for <=3 non-text fields (e.g. Weight + Reps, Distance + Pace);
                // use adaptive stacked rows whenever text fields or 4+ properties are present (e.g. Food + Macros)
                const useCompactTable =
                  tableProps.length <= 3 && !tableProps.some((p) => p.data_type === 'text');

                return (
                  <div key={rg.record_group_id} className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-extrabold uppercase tracking-wider text-pearl-aqua-900">
                        {plural}
                      </span>
                      <span className="rounded-full bg-pearl-aqua-100/80 px-2 py-0.5 text-[10px] font-bold tabular-nums text-pearl-aqua-800">
                        {parentRowIds.length}
                      </span>
                    </div>

                    {childRgs.length === 0 || singleChildRg ? (
                      useCompactTable ? (
                        <div className="rounded-[20px] bg-white p-3 shadow-[0_2px_8px_rgba(16,35,35,0.03)]">
                          {/* Column header row */}
                          <div className="mb-2 flex items-center gap-2 text-[11px] font-bold text-pearl-aqua-700/75">
                            <span className="w-5 shrink-0 text-center">#</span>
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
                            <span className="w-11 shrink-0" aria-hidden="true" />
                          </div>

                          {/* Rows */}
                          <div className="space-y-2">
                            {parentRowIds.map((parentRowId, idx) => {
                              if (!singleChildRg) {
                                return (
                                  <div key={parentRowId} className="flex items-center gap-2">
                                    <span className="w-5 shrink-0 text-center text-xs font-extrabold text-pearl-aqua-900 tabular-nums">
                                      {idx + 1}
                                    </span>
                                    <div className="flex min-w-0 flex-1 items-center gap-2">
                                      {tableProps.map((prop) => renderPillInput(prop, parentRowId))}
                                    </div>
                                    <div className="flex w-11 shrink-0 items-center justify-end">
                                      {parentRowIds.length > 1 && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            removeTopRow(rg.record_group_id, parentRowId)
                                          }
                                          aria-label={`Remove ${singular} ${idx + 1}`}
                                          className="flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold text-pearl-aqua-600 transition hover:bg-pearl-aqua-50 hover:text-floral-white-800"
                                        >
                                          ✕
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                );
                              }

                              const cRowIds =
                                childRows[
                                  childRowsKey(parentRowId, singleChildRg.record_group_id)
                                ] ?? [];

                              return (
                                <div key={parentRowId} className="space-y-1.5">
                                  {cRowIds.map((childRowId, childIdx) => (
                                    <div key={childRowId} className="flex items-center gap-2">
                                      <span
                                        className={`w-5 shrink-0 text-center text-xs tabular-nums ${
                                          childIdx === 0
                                            ? 'font-extrabold text-pearl-aqua-900'
                                            : 'font-bold text-pearl-aqua-500'
                                        }`}
                                      >
                                        {childIdx === 0 ? idx + 1 : '↳'}
                                      </span>

                                      <div className="flex min-w-0 flex-1 items-center gap-2">
                                        {tableProps.map((prop) =>
                                          renderPillInput(prop, childRowId)
                                        )}
                                      </div>

                                      <div className="flex w-11 shrink-0 items-center justify-end gap-0.5">
                                        {childIdx === 0 ? (
                                          <>
                                            <button
                                              type="button"
                                              onClick={() =>
                                                addChildRow(
                                                  parentRowId,
                                                  singleChildRg.record_group_id
                                                )
                                              }
                                              title={`Add ${formatGroupLabel(singleChildRg.name)}`}
                                              aria-label={`Add ${formatGroupLabel(singleChildRg.name)} to ${singular} ${idx + 1}`}
                                              className="flex h-6 w-6 items-center justify-center rounded-full bg-pearl-aqua-50 text-xs font-extrabold text-pearl-aqua-800 transition hover:bg-jasmine-200 hover:text-pearl-aqua-950"
                                            >
                                              +
                                            </button>
                                            {parentRowIds.length > 1 && (
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  removeTopRow(rg.record_group_id, parentRowId)
                                                }
                                                aria-label={`Remove ${singular} ${idx + 1}`}
                                                className="flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold text-pearl-aqua-500 transition hover:bg-pearl-aqua-50 hover:text-floral-white-800"
                                              >
                                                ✕
                                              </button>
                                            )}
                                          </>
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
                                            className="flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-bold text-pearl-aqua-500 transition hover:bg-pearl-aqua-50 hover:text-floral-white-800"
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
                        </div>
                      ) : (
                        /* Adaptive stacked cards: full-width text fields + balanced grid for numeric/boolean fields */
                        <div className="space-y-2.5">
                          {parentRowIds.map((parentRowId, idx) => {
                            if (!singleChildRg) {
                              return (
                                <div
                                  key={parentRowId}
                                  className="rounded-[20px] bg-white p-3.5 shadow-[0_2px_8px_rgba(16,35,35,0.03)]"
                                >
                                  <div className="mb-2 flex items-center justify-between gap-2">
                                    <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-pearl-aqua-900">
                                      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-pearl-aqua-50 text-[11px] font-extrabold text-pearl-aqua-800 tabular-nums">
                                        {idx + 1}
                                      </span>
                                      {singular} {idx + 1}
                                    </span>
                                    {parentRowIds.length > 1 && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          removeTopRow(rg.record_group_id, parentRowId)
                                        }
                                        aria-label={`Remove ${singular} ${idx + 1}`}
                                        className="flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold text-pearl-aqua-600 transition hover:bg-pearl-aqua-50 hover:text-floral-white-800"
                                      >
                                        ✕
                                      </button>
                                    )}
                                  </div>
                                  {renderAdaptiveRowFields(tableProps, parentRowId)}
                                </div>
                              );
                            }

                            const cRowIds =
                              childRows[
                                childRowsKey(parentRowId, singleChildRg.record_group_id)
                              ] ?? [];

                            return (
                              <div
                                key={parentRowId}
                                className="space-y-2.5 rounded-[20px] bg-white p-3.5 shadow-[0_2px_8px_rgba(16,35,35,0.03)]"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-pearl-aqua-900">
                                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-pearl-aqua-50 text-[11px] font-extrabold text-pearl-aqua-800 tabular-nums">
                                      {idx + 1}
                                    </span>
                                    {singular} {idx + 1}
                                  </span>
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        addChildRow(parentRowId, singleChildRg.record_group_id)
                                      }
                                      className="rounded-full bg-pearl-aqua-50 px-2.5 py-0.5 text-[11px] font-bold text-pearl-aqua-900 hover:bg-jasmine-100"
                                    >
                                      + {formatGroupLabel(singleChildRg.name)}
                                    </button>
                                    {parentRowIds.length > 1 && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          removeTopRow(rg.record_group_id, parentRowId)
                                        }
                                        aria-label={`Remove ${singular} ${idx + 1}`}
                                        className="flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold text-pearl-aqua-600 transition hover:bg-pearl-aqua-50 hover:text-floral-white-800"
                                      >
                                        ✕
                                      </button>
                                    )}
                                  </div>
                                </div>

                                <div className="divide-y divide-pearl-aqua-100">
                                  {cRowIds.map((childRowId, childIdx) => (
                                    <div
                                      key={childRowId}
                                      className="flex items-start gap-2 pt-2.5 first:pt-0"
                                    >
                                      {renderAdaptiveRowFields(tableProps, childRowId)}
                                      {cRowIds.length > 1 && (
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
                                          className="mt-5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-pearl-aqua-500 transition hover:bg-pearl-aqua-50 hover:text-floral-white-800"
                                        >
                                          ✕
                                        </button>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )
                    ) : (
                      /* Mixed parent properties + child groups fallback */
                      <div className="space-y-2.5">
                        {parentRowIds.map((parentRowId, idx) => (
                          <div
                            key={parentRowId}
                            className="space-y-2.5 rounded-[20px] bg-white p-3.5 shadow-[0_2px_8px_rgba(16,35,35,0.03)]"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-extrabold text-pearl-aqua-900">
                                {singular} {idx + 1}
                              </span>
                              <div className="flex items-center gap-1.5">
                                {childRgs.map((childRg) => (
                                  <button
                                    key={childRg.record_group_id}
                                    type="button"
                                    onClick={() => addChildRow(parentRowId, childRg.record_group_id)}
                                    className="rounded-full bg-pearl-aqua-50 px-2.5 py-0.5 text-[11px] font-bold text-pearl-aqua-900 hover:bg-jasmine-100"
                                  >
                                    + {formatGroupLabel(childRg.name)}
                                  </button>
                                ))}
                                {parentRowIds.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() => removeTopRow(rg.record_group_id, parentRowId)}
                                    className="flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold text-pearl-aqua-500 hover:bg-pearl-aqua-50"
                                  >
                                    ✕
                                  </button>
                                )}
                              </div>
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
                                  {cIds.map((cId, cIdx) => (
                                    <div key={cId} className="flex items-start gap-2">
                                      <span className="mt-6 w-4 text-xs font-bold text-pearl-aqua-500">
                                        {cIdx + 1}.
                                      </span>
                                      {renderAdaptiveRowFields(cProps, cId)}
                                      {cIds.length > 1 && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            removeChildRow(
                                              parentRowId,
                                              childRg.record_group_id,
                                              cId
                                            )
                                          }
                                          className="mt-5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-pearl-aqua-500 hover:bg-pearl-aqua-50"
                                        >
                                          ✕
                                        </button>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              );
                            })}
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Bottom Add button so you never have to scroll back up while logging */}
                    <button
                      type="button"
                      onClick={() => addTopRow(rg.record_group_id)}
                      className="w-full rounded-full bg-pearl-aqua-900 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-pearl-aqua-800 active:scale-[0.99]"
                    >
                      + Add {singular}
                    </button>
                  </div>
                );
              })}

              {/* Flags Section */}
              {availableFlags.length > 0 && (
                <div className="space-y-2">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-pearl-aqua-900">
                    Flags
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {availableFlags.map((flag) => {
                      const selected = selectedFlags[flag.flag_id];
                      return (
                        <div key={flag.flag_id} className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => toggleFlag(flag.flag_id)}
                            className={`rounded-full px-3 py-1 text-xs font-bold transition ${
                              selected
                                ? 'bg-jasmine-200 text-jasmine-950 ring-1 ring-royal-gold-400'
                                : 'bg-pearl-aqua-100/90 text-pearl-aqua-900 hover:bg-pearl-aqua-200/70'
                            }`}
                          >
                            {flag.name}
                          </button>
                          {selected && (
                            <button
                              type="button"
                              onClick={() => toggleFlagFullDay(flag.flag_id)}
                              className={`rounded-full border px-2 py-0.5 text-[10px] font-bold transition ${
                                selected.fullDay
                                  ? 'border-royal-gold-500 bg-royal-gold-400 text-royal-gold-950'
                                  : 'border-jasmine-300 bg-white text-jasmine-800'
                              }`}
                              title="Apply flag to entire day"
                            >
                              {selected.fullDay ? 'all day' : 'entry'}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Tags (subtle) & Optional Note */}
              <div className="space-y-2 pt-0.5">
                {tags.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {tags.map((tag) => (
                      <span
                        key={tag.tag_id}
                        className="rounded-full bg-white px-2.5 py-0.5 text-[10px] font-bold text-powder-blue-700"
                      >
                        #{tag.name}
                      </span>
                    ))}
                  </div>
                )}

                <input
                  data-entry-input="true"
                  type="text"
                  placeholder="Optional note..."
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className="w-full rounded-full border border-pearl-aqua-200/80 bg-white px-3.5 py-2 text-xs font-medium text-pearl-aqua-900 placeholder:text-pearl-aqua-600/55 focus:border-pearl-aqua-500 focus:outline-none"
                />
              </div>

              {error && (
                <p className="rounded-2xl bg-floral-white-100 px-3.5 py-2 text-xs font-semibold text-floral-white-900">
                  {error}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Sticky Footer Actions */}
        <div className="mt-3.5 flex shrink-0 items-center gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="w-[38%] rounded-full border border-pearl-aqua-200 bg-white py-3 text-sm font-extrabold text-pearl-aqua-900 transition hover:bg-pearl-aqua-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="flex-1 rounded-full bg-pearl-aqua-900 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-pearl-aqua-800 disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Log Entry'}
          </button>
        </div>
      </form>
    </div>
  );

  return createPortal(modalContent, document.body);
}
