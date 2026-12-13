'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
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
  accentBgClass?: string;
  emoji?: string;
  onSaved: () => void;
  onCancel: () => void;
}

type ValueMap = Record<string, string | boolean>;
type TopRowsMap = Record<string, string[]>; // level1RecordGroupId -> parentRowId[]
type ChildRowsMap = Record<string, string[]>; // `${parentRowId}:${childRecordGroupId}` -> childRowId[]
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

export function EntryForm({
  trackable,
  date,
  availableFlags,
  accentBgClass = 'bg-pearl-aqua-100',
  emoji,
  onSaved,
  onCancel,
}: Props) {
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
  const formRef = useRef<HTMLFormElement>(null);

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
          fetchTrackableSchema(trackable.trackable_id),
          fetchLatestEntry(trackable.trackable_id),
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

        // Ensure every level-1 record group starts with at least 1 row,
        // and every level-1 row has at least 1 row per child record group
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
  }, [trackable.trackable_id]);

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

    // Initialize 1 child row per child group, pre-filled from the previous parent's first child row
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

      // 1. Top-level regular properties (record_group_id === null)
      for (const prop of topLevelProperties) {
        pushPropertyValue(payloadValues, prop, null);
      }

      // 2. Level-1 record groups and their optional level-2 child record groups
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
        trackable_id: trackable.trackable_id,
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

  function renderPropertyInput(prop: Property, rowId: string | null) {
    const key = valKey(rowId, prop.property_id);
    const val = values[key];

    if (prop.data_type === 'boolean') {
      return (
        <label
          key={key}
          className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-white px-3.5 py-2 text-sm font-semibold text-pearl-aqua-900 shadow-xs ring-1 ring-pearl-aqua-200/80"
        >
          <input
            type="checkbox"
            checked={Boolean(val)}
            onChange={(e) => setValues((prev) => ({ ...prev, [key]: e.target.checked }))}
            className="h-4 w-4 rounded accent-pearl-aqua-600"
          />
          {prop.label}
        </label>
      );
    }

    return (
      <label key={key} className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="text-[11px] font-semibold tracking-wide text-pearl-aqua-700">
          {prop.label}
          {prop.unit ? ` (${prop.unit})` : ''}
        </span>
        <input
          data-entry-input="true"
          type={prop.data_type === 'number' ? 'number' : 'text'}
          step="any"
          inputMode={prop.data_type === 'number' ? 'decimal' : 'text'}
          value={typeof val === 'string' ? val : ''}
          onKeyDown={handleKeyDown}
          onChange={(e) => setValues((prev) => ({ ...prev, [key]: e.target.value }))}
          className="w-full min-w-[76px] rounded-xl border border-pearl-aqua-200 bg-white px-3 py-2 text-sm font-semibold text-pearl-aqua-900 placeholder:text-pearl-aqua-400 focus:border-pearl-aqua-500 focus:ring-2 focus:ring-pearl-aqua-200 focus:outline-none"
        />
      </label>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-pearl-aqua-950/35 p-3 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <form
        ref={formRef}
        onSubmit={handleSubmit}
        className="w-full max-w-[440px] max-h-[88vh] overflow-y-auto rounded-[30px] border border-pearl-aqua-100 bg-white p-5 shadow-[0_24px_60px_rgba(16,35,35,0.18)]"
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-pearl-aqua-200 sm:hidden" />

        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-xl leading-none ${accentBgClass}`}
            >
              <span role="img" aria-hidden="true">
                {emoji ?? trackable.emoji ?? '✨'}
              </span>
            </div>
            <div>
              <h2 className="text-lg font-extrabold tracking-tight text-pearl-aqua-900">
                {trackable.name}
              </h2>
              <p className="text-xs font-medium text-pearl-aqua-700/80">
                Pre-filled from last log · Enter jumps next
              </p>
              {tags.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {tags.map((tag) => (
                    <span
                      key={tag.tag_id}
                      className="rounded-full bg-powder-blue-50 px-2 py-0.5 text-[11px] font-semibold text-powder-blue-700"
                    >
                      #{tag.name}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onCancel}
            aria-label="Close form"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-pearl-aqua-50 text-sm font-bold text-pearl-aqua-800 transition hover:bg-pearl-aqua-100"
          >
            ✕
          </button>
        </div>

        {loading ? (
          <div className="py-10 text-center text-sm font-medium text-pearl-aqua-700">
            Loading fields...
          </div>
        ) : (
          <div className="space-y-4">
            {/* Top-level regular properties (e.g. Avg HR on Running) */}
            {topLevelProperties.length > 0 && (
              <div className="space-y-2">
                {topLevelGroups.length > 0 && (
                  <span className="text-xs font-bold uppercase tracking-wider text-pearl-aqua-700">
                    Details
                  </span>
                )}
                <div className="flex flex-wrap gap-3 rounded-2xl border border-pearl-aqua-100 bg-pearl-aqua-50/70 p-3.5">
                  {topLevelProperties.map((prop) => renderPropertyInput(prop, null))}
                </div>
              </div>
            )}

            {/* Level-1 repeatable record groups (+ optional level-2 nested groups) */}
            {topLevelGroups.map((rg) => {
              const rgProps = properties.filter((p) => p.record_group_id === rg.record_group_id);
              const childRgs = childGroupsByParent.get(rg.record_group_id) ?? [];
              const parentRowIds = topRows[rg.record_group_id] ?? [];
              const label = formatGroupLabel(rg.name);

              return (
                <div key={rg.record_group_id} className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-pearl-aqua-700">
                      {label}
                    </span>
                    <button
                      type="button"
                      onClick={() => addTopRow(rg.record_group_id)}
                      className="rounded-full bg-pearl-aqua-900 px-3 py-1 text-xs font-bold text-white transition hover:bg-pearl-aqua-800"
                    >
                      + Add {label}
                    </button>
                  </div>

                  <div className="space-y-2.5">
                    {parentRowIds.map((parentRowId, idx) => (
                      <div
                        key={parentRowId}
                        className="space-y-2.5 rounded-2xl border border-pearl-aqua-100 bg-pearl-aqua-50/70 p-3"
                      >
                        {childRgs.length === 0 ? (
                          /* Flat 1-level row (e.g. Split, Food Item) */
                          <div className="flex items-end gap-2.5">
                            <span className="mb-2 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white text-[11px] font-bold text-pearl-aqua-700 shadow-xs">
                              {idx + 1}
                            </span>
                            <div className="flex min-w-0 flex-1 flex-wrap gap-2.5">
                              {rgProps.map((prop) => renderPropertyInput(prop, parentRowId))}
                            </div>
                            {parentRowIds.length > 1 && (
                              <button
                                type="button"
                                onClick={() => removeTopRow(rg.record_group_id, parentRowId)}
                                className="mb-1.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold text-pearl-aqua-600 transition hover:bg-white hover:text-floral-white-800"
                                aria-label={`Remove ${label} ${idx + 1}`}
                              >
                                ✕
                              </button>
                            )}
                          </div>
                        ) : (
                          /* Nested 2-level card (e.g. Set containing 1+ Drop rows) */
                          <>
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white text-[11px] font-bold text-pearl-aqua-700 shadow-xs">
                                  {idx + 1}
                                </span>
                                <span className="text-xs font-extrabold text-pearl-aqua-900">
                                  {label} {idx + 1}
                                </span>
                              </div>

                              <div className="flex items-center gap-1.5">
                                {childRgs.map((childRg) => (
                                  <button
                                    key={childRg.record_group_id}
                                    type="button"
                                    onClick={() => addChildRow(parentRowId, childRg.record_group_id)}
                                    className="rounded-full bg-white px-2.5 py-1 text-[11px] font-bold text-pearl-aqua-900 shadow-xs ring-1 ring-pearl-aqua-200/80 transition hover:bg-jasmine-100"
                                  >
                                    + {formatGroupLabel(childRg.name)}
                                  </button>
                                ))}
                                {parentRowIds.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() => removeTopRow(rg.record_group_id, parentRowId)}
                                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold text-pearl-aqua-600 transition hover:bg-white hover:text-floral-white-800"
                                    aria-label={`Remove ${label} ${idx + 1}`}
                                  >
                                    ✕
                                  </button>
                                )}
                              </div>
                            </div>

                            {/* Optional level-1 properties on the parent row */}
                            {rgProps.length > 0 && (
                              <div className="flex flex-wrap gap-2.5">
                                {rgProps.map((prop) => renderPropertyInput(prop, parentRowId))}
                              </div>
                            )}

                            {/* Level-2 child rows inside this parent card */}
                            {childRgs.map((childRg) => {
                              const childProps = properties.filter(
                                (p) => p.record_group_id === childRg.record_group_id
                              );
                              const cRowIds =
                                childRows[childRowsKey(parentRowId, childRg.record_group_id)] ?? [];

                              return (
                                <div key={childRg.record_group_id} className="space-y-2">
                                  {cRowIds.map((childRowId, childIdx) => (
                                    <div
                                      key={childRowId}
                                      className="flex items-end gap-2 rounded-xl bg-white/75 p-2.5 ring-1 ring-pearl-aqua-100"
                                    >
                                      {cRowIds.length > 1 && (
                                        <span className="mb-2 w-5 shrink-0 text-center font-mono text-[11px] font-bold text-pearl-aqua-600">
                                          {childIdx + 1}.
                                        </span>
                                      )}
                                      <div className="flex min-w-0 flex-1 flex-wrap gap-2.5">
                                        {childProps.map((prop) =>
                                          renderPropertyInput(prop, childRowId)
                                        )}
                                      </div>
                                      {cRowIds.length > 1 && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            removeChildRow(
                                              parentRowId,
                                              childRg.record_group_id,
                                              childRowId
                                            )
                                          }
                                          className="mb-1.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-pearl-aqua-600 transition hover:bg-pearl-aqua-50 hover:text-floral-white-800"
                                          aria-label={`Remove ${formatGroupLabel(childRg.name)} ${childIdx + 1}`}
                                        >
                                          ✕
                                        </button>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              );
                            })}
                          </>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}

            {availableFlags.length > 0 && (
              <div className="space-y-2">
                <span className="text-xs font-bold uppercase tracking-wider text-pearl-aqua-700">
                  Flags
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  {availableFlags.map((flag) => {
                    const selected = selectedFlags[flag.flag_id];
                    return (
                      <div key={flag.flag_id} className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => toggleFlag(flag.flag_id)}
                          className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
                            selected
                              ? 'border-royal-gold-400 bg-jasmine-100 text-jasmine-900'
                              : 'border-powder-blue-100 bg-powder-blue-50 text-powder-blue-700 hover:border-powder-blue-200'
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
                            {selected.fullDay ? 'all day' : 'entry only'}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div>
              <input
                data-entry-input="true"
                type="text"
                placeholder="Optional note..."
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="w-full rounded-2xl border border-pearl-aqua-200 bg-pearl-aqua-50/50 px-3.5 py-2.5 text-sm font-medium text-pearl-aqua-900 placeholder:text-pearl-aqua-600/60 focus:border-pearl-aqua-500 focus:bg-white focus:outline-none"
              />
            </div>

            {error && (
              <p className="rounded-xl bg-floral-white-100 px-3 py-2 text-xs font-semibold text-floral-white-900">
                {error}
              </p>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onCancel}
                className="rounded-full px-4 py-2.5 text-sm font-semibold text-pearl-aqua-700 transition hover:bg-pearl-aqua-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-full bg-pearl-aqua-900 px-6 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-pearl-aqua-800 disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Log Entry'}
              </button>
            </div>
          </div>
        )}
      </form>
    </div>
  );
}
