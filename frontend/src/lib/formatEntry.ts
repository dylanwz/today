import type { Property, RecordGroup, TodayEntry } from './types';

export interface StructuredLine {
  label: string;
  value: string;
}

export function formatChatTimestamp(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  const weekday = dt.toLocaleDateString('en-US', { weekday: 'short' });
  const day = dt.getDate();
  const month = dt.toLocaleDateString('en-US', { month: 'short' });
  const time = dt.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
  return `${weekday} ${day} ${month}, ${time}`;
}

function formatSingleProp(prop: Property | undefined, val: TodayEntry['values'][number]): string {
  if (val.num_val !== null && val.num_val !== undefined) {
    const num = Number(val.num_val);
    return prop?.unit ? `${num} ${prop.unit}` : `${num}`;
  }
  if (val.bool_val !== null && val.bool_val !== undefined) {
    return `${prop?.label ?? 'Value'}: ${val.bool_val ? 'Yes' : 'No'}`;
  }
  if (val.text_val) {
    return val.text_val;
  }
  return '';
}

function formatRowChunk(
  rowId: string,
  values: TodayEntry['values'],
  propMap: Map<string, Property>
): string {
  const rowVals = values
    .filter((v) => v.row_id === rowId)
    .sort((a, b) => {
      const sa = propMap.get(a.property_id)?.sort_order ?? Number.MAX_SAFE_INTEGER;
      const sb = propMap.get(b.property_id)?.sort_order ?? Number.MAX_SAFE_INTEGER;
      return sa - sb;
    });

  // Compact macro formatting (e.g. 32p · 48c · 12f) when macro keys are present
  const keys = new Set(rowVals.map((v) => propMap.get(v.property_id)?.key));
  const isMacroRow = keys.has('protein') || keys.has('carbs') || keys.has('fat');

  return rowVals
    .map((v) => {
      const prop = propMap.get(v.property_id);
      if (
        isMacroRow &&
        prop &&
        ['protein', 'carbs', 'fat'].includes(prop.key) &&
        v.num_val !== null &&
        v.num_val !== undefined
      ) {
        return `${Number(v.num_val)}${prop.key[0]}`;
      }
      return formatSingleProp(prop, v);
    })
    .filter(Boolean)
    .join(' · ');
}

export function buildStructuredLines(
  entry: TodayEntry,
  properties: Property[],
  recordGroups: RecordGroup[]
): StructuredLine[] {
  const propMap = new Map(properties.map((p) => [p.property_id, p]));
  const rgMap = new Map(recordGroups.map((rg) => [rg.record_group_id, rg]));
  const lines: StructuredLine[] = [];

  // 1. Top-level properties (row_id is null)
  const topVals = entry.values
    .filter((v) => !v.row_id)
    .sort((a, b) => {
      const sa = propMap.get(a.property_id)?.sort_order ?? Number.MAX_SAFE_INTEGER;
      const sb = propMap.get(b.property_id)?.sort_order ?? Number.MAX_SAFE_INTEGER;
      return sa - sb;
    });

  for (const v of topVals) {
    const prop = propMap.get(v.property_id);
    const formatted = formatSingleProp(prop, v);
    if (formatted) {
      lines.push({
        label: (prop?.label ?? 'value').toLowerCase(),
        value: formatted,
      });
    }
  }

  // 2. Level-1 rows + optional nested level-2 child rows
  const topRowsByGroup = new Map<string, TodayEntry['rows']>();
  const childrenByParent = new Map<string, TodayEntry['rows']>();

  for (const row of entry.rows ?? []) {
    if (row.parent_row_id) {
      const list = childrenByParent.get(row.parent_row_id) ?? [];
      list.push(row);
      childrenByParent.set(row.parent_row_id, list);
    } else {
      const list = topRowsByGroup.get(row.record_group_id) ?? [];
      list.push(row);
      topRowsByGroup.set(row.record_group_id, list);
    }
  }

  const orderedGroupIds = Array.from(topRowsByGroup.keys()).sort((a, b) => {
    const sa = rgMap.get(a)?.sort_order ?? Number.MAX_SAFE_INTEGER;
    const sb = rgMap.get(b)?.sort_order ?? Number.MAX_SAFE_INTEGER;
    return sa - sb;
  });

  for (const rgId of orderedGroupIds) {
    const rg = rgMap.get(rgId);
    const rgLabel = (rg?.name ?? 'row').replace(/_/g, ' ');
    const orderedRows = [...(topRowsByGroup.get(rgId) ?? [])].sort(
      (a, b) => a.position - b.position
    );

    orderedRows.forEach((row, idx) => {
      const parentChunk = formatRowChunk(row.row_id, entry.values, propMap);
      const childRows = [...(childrenByParent.get(row.row_id) ?? [])].sort((a, b) => {
        const ga = rgMap.get(a.record_group_id)?.sort_order ?? Number.MAX_SAFE_INTEGER;
        const gb = rgMap.get(b.record_group_id)?.sort_order ?? Number.MAX_SAFE_INTEGER;
        if (ga !== gb) return ga - gb;
        return a.position - b.position;
      });
      const childChunks = childRows
        .map((c) => formatRowChunk(c.row_id, entry.values, propMap))
        .filter(Boolean);

      let value = '';
      if (parentChunk && childChunks.length > 0) {
        value = `${parentChunk} · ${childChunks.join(' → ')}`;
      } else if (childChunks.length > 0) {
        value = childChunks.join(' → ');
      } else {
        value = parentChunk;
      }

      if (value) {
        lines.push({
          label: `${rgLabel} ${idx + 1}`,
          value,
        });
      }
    });
  }

  return lines;
}

export function formatEntrySummary(
  entry: TodayEntry,
  allProperties: Property[],
  allRecordGroups: RecordGroup[]
): string[] {
  return buildStructuredLines(entry, allProperties, allRecordGroups).map(
    (line) => `${line.label}: ${line.value}`
  );
}

export function computeHeadlineMetric(entry: TodayEntry, properties: Property[]): string | null {
  const propMap = new Map(properties.map((p) => [p.property_id, p]));
  const numValuesByKey = new Map<string, { prop: Property; nums: number[] }>();

  for (const v of entry.values) {
    if (v.num_val === null || v.num_val === undefined) continue;
    const prop = propMap.get(v.property_id);
    if (!prop) continue;
    const num = Number(v.num_val);
    if (Number.isNaN(num)) continue;
    const bucket = numValuesByKey.get(prop.key) ?? { prop, nums: [] };
    bucket.nums.push(num);
    numValuesByKey.set(prop.key, bucket);
  }

  if (numValuesByKey.has('weight')) {
    const { prop, nums } = numValuesByKey.get('weight')!;
    const max = Math.max(...nums);
    return `max weight: ${Number(max.toFixed(2))}${prop.unit ? ` ${prop.unit}` : ''}`;
  }
  if (numValuesByKey.has('distance')) {
    const { prop, nums } = numValuesByKey.get('distance')!;
    const sum = nums.reduce((a, b) => a + b, 0);
    return `distance: ${Number(sum.toFixed(2))}${prop.unit ? ` ${prop.unit}` : ''}`;
  }
  if (numValuesByKey.has('protein')) {
    const { prop, nums } = numValuesByKey.get('protein')!;
    const sum = nums.reduce((a, b) => a + b, 0);
    return `protein: ${Number(sum.toFixed(1))}${prop.unit ? ` ${prop.unit}` : ''}`;
  }

  const first = Array.from(numValuesByKey.values())[0];
  if (!first) return null;
  const sum = first.nums.reduce((a, b) => a + b, 0);
  return `${first.prop.label.toLowerCase()}: ${Number(sum.toFixed(2))}${
    first.prop.unit ? ` ${first.prop.unit}` : ''
  }`;
}
