import type { Property, RecordGroup, TodayEntry } from './types';

function formatSingleValue(
  prop: Property | undefined,
  val: TodayEntry['values'][number]
): string {
  const label = prop?.label ?? 'Value';
  const unit = prop?.unit ? ` ${prop.unit}` : '';

  if (val.num_val !== null && val.num_val !== undefined) {
    return `${Number(val.num_val)}${unit} ${label.toLowerCase()}`.trim();
  }
  if (val.bool_val !== null && val.bool_val !== undefined) {
    return `${label}: ${val.bool_val ? 'Yes' : 'No'}`;
  }
  if (val.text_val) {
    return val.text_val;
  }
  return '';
}

function formatRowValues(
  rowId: string,
  entryValues: TodayEntry['values'],
  propMap: Map<string, Property>
): string[] {
  return entryValues
    .filter((v) => v.row_id === rowId)
    .sort((a, b) => {
      const sa = propMap.get(a.property_id)?.sort_order ?? Number.MAX_SAFE_INTEGER;
      const sb = propMap.get(b.property_id)?.sort_order ?? Number.MAX_SAFE_INTEGER;
      return sa - sb;
    })
    .map((v) => {
      const prop = propMap.get(v.property_id);
      if (prop?.data_type === 'text' && v.text_val) {
        return v.text_val;
      }
      if (prop?.data_type === 'number' && v.num_val !== null && v.num_val !== undefined) {
        const unit = prop.unit ? `${prop.unit}` : '';
        return `${Number(v.num_val)}${unit} ${prop.label.toLowerCase()}`;
      }
      return formatSingleValue(prop, v);
    })
    .filter(Boolean);
}

function formatRecordGroupName(name: string) {
  return name.replace(/_/g, ' ');
}

export function formatEntrySummary(
  entry: TodayEntry,
  allProperties: Property[],
  allRecordGroups: RecordGroup[]
): string[] {
  const propMap = new Map(allProperties.map((p) => [p.property_id, p]));
  const rgMap = new Map(allRecordGroups.map((rg) => [rg.record_group_id, rg]));
  const lines: string[] = [];

  // 1. Top-level property values (row_id is null)
  const topVals = entry.values
    .filter((v) => !v.row_id)
    .sort((a, b) => {
      const sa = propMap.get(a.property_id)?.sort_order ?? Number.MAX_SAFE_INTEGER;
      const sb = propMap.get(b.property_id)?.sort_order ?? Number.MAX_SAFE_INTEGER;
      return sa - sb;
    });

  if (topVals.length > 0) {
    const parts = topVals
      .map((v) => formatSingleValue(propMap.get(v.property_id), v))
      .filter(Boolean);
    if (parts.length > 0) lines.push(parts.join(' · '));
  }

  // 2. Partition rows into level-1 rows and level-2 child rows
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

  const multipleGroups = orderedGroupIds.length > 1;

  for (const rgId of orderedGroupIds) {
    const rg = rgMap.get(rgId);
    const orderedRows = [...(topRowsByGroup.get(rgId) ?? [])].sort(
      (a, b) => a.position - b.position
    );

    orderedRows.forEach((row, idx) => {
      const prefix =
        multipleGroups && rg ? `${formatRecordGroupName(rg.name)} #${idx + 1}` : `#${idx + 1}`;
      const parentParts = formatRowValues(row.row_id, entry.values, propMap);

      const childRows = [...(childrenByParent.get(row.row_id) ?? [])].sort((a, b) => {
        const ga = rgMap.get(a.record_group_id)?.sort_order ?? Number.MAX_SAFE_INTEGER;
        const gb = rgMap.get(b.record_group_id)?.sort_order ?? Number.MAX_SAFE_INTEGER;
        if (ga !== gb) return ga - gb;
        return a.position - b.position;
      });

      const childSummaries = childRows
        .map((child) => formatRowValues(child.row_id, entry.values, propMap).join(' · '))
        .filter(Boolean);

      if (parentParts.length > 0 && childSummaries.length > 0) {
        lines.push(`${prefix} (${parentParts.join(' · ')}): ${childSummaries.join(' → ')}`);
      } else if (childSummaries.length > 0) {
        lines.push(`${prefix}: ${childSummaries.join(' → ')}`);
      } else if (parentParts.length > 0) {
        lines.push(`${prefix}: ${parentParts.join(' · ')}`);
      }
    });
  }

  return lines;
}
