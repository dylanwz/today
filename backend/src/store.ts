import { pool } from './db.js';

export interface Group {
  group_id: string;
  parent_id: string | null;
  name: string;
  sort_order: number | null;
}

export interface Trackable {
  trackable_id: string;
  group_id: string;
  name: string;
  emoji: string | null;
  pinned_meta: string | null;
  sort_order: number | null;
}

export interface RecordGroup {
  record_group_id: string;
  trackable_id: string;
  parent_record_group_id: string | null;
  name: string;
  sort_order: number | null;
}

export interface Property {
  property_id: string;
  trackable_id: string;
  record_group_id: string | null;
  key: string;
  label: string;
  data_type: 'number' | 'boolean' | 'text';
  unit: string | null;
  sort_order: number | null;
}

export interface Tag {
  tag_id: string;
  name: string;
}

export interface TagAssignment {
  trackable_id: string;
  tag_id: string;
}

export interface Flag {
  flag_id: string;
  name: string;
}

export interface EntryFlag {
  flag_id: string;
  entry_id: string;
  target_date: string | null;
  name: string;
}

export interface EntryRowInput {
  row_id: string;
  record_group_id: string;
  parent_row_id?: string | null;
  position: number;
}

export interface EntryValueInput {
  value_id: string;
  property_id: string;
  row_id: string | null;
  num_val: number | null;
  bool_val: boolean | null;
  text_val: string | null;
}

export interface EntryFlagInput {
  flag_id: string;
  target_date?: string | null;
}

export interface CreateEntryInput {
  entry_id: string;
  trackable_id: string;
  logged_date: string;
  logged_at?: string;
  note?: string | null;
  rows?: EntryRowInput[];
  values?: EntryValueInput[];
  flags?: EntryFlagInput[];
}

export async function getTrackableById(trackableId: string): Promise<Trackable | null> {
  const res = await pool.query<Trackable>(
    `SELECT trackable_id, group_id, name, emoji, pinned_meta, sort_order
     FROM trackables
     WHERE trackable_id = $1`,
    [trackableId]
  );
  return res.rows[0] ?? null;
}

export async function updateTrackableEmoji(
  trackableId: string,
  emoji: string | null
): Promise<Trackable | null> {
  const res = await pool.query<Trackable>(
    `UPDATE trackables
     SET emoji = $2
     WHERE trackable_id = $1
     RETURNING trackable_id, group_id, name, emoji, pinned_meta, sort_order`,
    [trackableId, emoji]
  );
  return res.rows[0] ?? null;
}

export async function getTrackableSchema(trackableId: string) {
  const trackable = await getTrackableById(trackableId);
  if (!trackable) return null;

  const [recordGroupsRes, propertiesRes, tagsRes] = await Promise.all([
    pool.query<RecordGroup>(
      `SELECT record_group_id, trackable_id, parent_record_group_id, name, sort_order
       FROM record_groups
       WHERE trackable_id = $1
       ORDER BY parent_record_group_id NULLS FIRST, sort_order ASC NULLS LAST, name ASC`,
      [trackableId]
    ),
    pool.query<Property>(
      `SELECT property_id, trackable_id, record_group_id, key, label, data_type, unit, sort_order
       FROM properties
       WHERE trackable_id = $1
       ORDER BY sort_order ASC NULLS LAST, key ASC`,
      [trackableId]
    ),
    pool.query<Tag>(
      `SELECT t.tag_id, t.name
       FROM tag_assignments ta
       JOIN tags t ON t.tag_id = ta.tag_id
       WHERE ta.trackable_id = $1
       ORDER BY t.name ASC`,
      [trackableId]
    ),
  ]);

  return {
    trackable,
    record_groups: recordGroupsRes.rows,
    properties: propertiesRes.rows,
    tags: tagsRes.rows,
  };
}

export async function getLatestEntryForTrackable(trackableId: string) {
  const trackable = await getTrackableById(trackableId);
  if (!trackable) return { found: false as const, entry: null };

  const entryRes = await pool.query(
    `SELECT entry_id, trackable_id, logged_date, logged_at, note
     FROM entries
     WHERE trackable_id = $1
     ORDER BY logged_at DESC, logged_date DESC
     LIMIT 1`,
    [trackableId]
  );

  const entry = entryRes.rows[0];
  if (!entry) return { found: true as const, entry: null };

  const [rowsRes, valuesRes, flagsRes] = await Promise.all([
    pool.query(
      `SELECT row_id, entry_id, record_group_id, parent_row_id, position
       FROM entry_rows
       WHERE entry_id = $1
       ORDER BY parent_row_id NULLS FIRST, record_group_id ASC, position ASC`,
      [entry.entry_id]
    ),
    pool.query(
      `SELECT value_id, entry_id, property_id, row_id, num_val, bool_val, text_val
       FROM entry_values
       WHERE entry_id = $1`,
      [entry.entry_id]
    ),
    pool.query<EntryFlag>(
      `SELECT fa.flag_id, fa.entry_id, fa.target_date, f.name
       FROM flag_assignments fa
       JOIN flags f ON f.flag_id = fa.flag_id
       WHERE fa.entry_id = $1
       ORDER BY f.name ASC`,
      [entry.entry_id]
    ),
  ]);

  return {
    found: true as const,
    entry: {
      ...entry,
      rows: rowsRes.rows,
      values: valuesRes.rows,
      flags: flagsRes.rows,
    },
  };
}

export async function createEntryAtomic(input: CreateEntryInput) {
  const trackable = await getTrackableById(input.trackable_id);
  if (!trackable) {
    return { ok: false as const, reason: 'TRACKABLE_NOT_FOUND' as const };
  }

  const allRows = input.rows ?? [];
  const parentRows = allRows.filter((r) => !r.parent_row_id);
  const childRows = allRows.filter((r) => Boolean(r.parent_row_id));
  const parentRowIds = new Set(parentRows.map((r) => r.row_id));

  // Enforce max 2 levels: every child row must reference a top-level parent row in this entry
  for (const child of childRows) {
    if (!child.parent_row_id || !parentRowIds.has(child.parent_row_id)) {
      return { ok: false as const, reason: 'INVALID_ROW_NESTING' as const };
    }
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    await client.query(
      `INSERT INTO entries (entry_id, trackable_id, logged_date, logged_at, note)
       VALUES ($1, $2, $3, COALESCE($4::timestamptz, now()), $5)`,
      [
        input.entry_id,
        input.trackable_id,
        input.logged_date,
        input.logged_at ?? null,
        input.note ?? null,
      ]
    );

    for (const row of [...parentRows, ...childRows]) {
      await client.query(
        `INSERT INTO entry_rows (row_id, entry_id, record_group_id, parent_row_id, position)
         VALUES ($1, $2, $3, $4, $5)`,
        [
          row.row_id,
          input.entry_id,
          row.record_group_id,
          row.parent_row_id ?? null,
          row.position,
        ]
      );
    }

    for (const val of input.values ?? []) {
      await client.query(
        `INSERT INTO entry_values (value_id, entry_id, property_id, row_id, num_val, bool_val, text_val)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          val.value_id,
          input.entry_id,
          val.property_id,
          val.row_id ?? null,
          val.num_val ?? null,
          val.bool_val ?? null,
          val.text_val ?? null,
        ]
      );
    }

    for (const flag of input.flags ?? []) {
      await client.query(
        `INSERT INTO flag_assignments (flag_id, entry_id, target_date)
         VALUES ($1, $2, $3)
         ON CONFLICT (flag_id, entry_id) DO UPDATE SET target_date = EXCLUDED.target_date`,
        [flag.flag_id, input.entry_id, flag.target_date ?? null]
      );
    }

    await client.query('COMMIT');
    return { ok: true as const, entry_id: input.entry_id };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function getTodayData(dateStr: string) {
  const [
    groupsRes,
    trackablesRes,
    recordGroupsRes,
    propertiesRes,
    tagsRes,
    tagAssignmentsRes,
    flagsRes,
    dayFlagsRes,
    entriesRes,
    lastLoggedRes,
  ] = await Promise.all([
    pool.query<Group>(
      `SELECT group_id, parent_id, name, sort_order
       FROM groups
       ORDER BY sort_order ASC NULLS LAST, name ASC`
    ),
    pool.query<Trackable>(
      `SELECT trackable_id, group_id, name, emoji, pinned_meta, sort_order
       FROM trackables
       ORDER BY sort_order ASC NULLS LAST, name ASC`
    ),
    pool.query<RecordGroup>(
      `SELECT record_group_id, trackable_id, parent_record_group_id, name, sort_order
       FROM record_groups
       ORDER BY parent_record_group_id NULLS FIRST, sort_order ASC NULLS LAST, name ASC`
    ),
    pool.query<Property>(
      `SELECT property_id, trackable_id, record_group_id, key, label, data_type, unit, sort_order
       FROM properties
       ORDER BY sort_order ASC NULLS LAST, key ASC`
    ),
    pool.query<Tag>(`SELECT tag_id, name FROM tags ORDER BY name ASC`),
    pool.query<TagAssignment>(`SELECT trackable_id, tag_id FROM tag_assignments`),
    pool.query<Flag>(`SELECT flag_id, name FROM flags ORDER BY name ASC`),
    pool.query<EntryFlag>(
      `SELECT fa.flag_id, fa.entry_id, fa.target_date, f.name
       FROM flag_assignments fa
       JOIN flags f ON f.flag_id = fa.flag_id
       WHERE fa.target_date = $1
       ORDER BY f.name ASC`,
      [dateStr]
    ),
    pool.query(
      `SELECT e.entry_id, e.trackable_id, t.name AS trackable_name, e.logged_date, e.logged_at, e.note
       FROM entries e
       JOIN trackables t ON t.trackable_id = e.trackable_id
       WHERE e.logged_date = $1
       ORDER BY e.logged_at DESC`,
      [dateStr]
    ),
    pool.query<{ trackable_id: string; last_logged_date: string }>(
      `SELECT trackable_id, MAX(logged_date)::text AS last_logged_date
       FROM entries
       WHERE logged_date <= $1
       GROUP BY trackable_id`,
      [dateStr]
    ),
  ]);

  const entryIds = entriesRes.rows.map((e) => e.entry_id);
  const rowsByEntry = new Map<
    string,
    Array<{
      row_id: string;
      entry_id: string;
      record_group_id: string;
      parent_row_id: string | null;
      position: number;
    }>
  >();
  const valuesByEntry = new Map<
    string,
    Array<{
      value_id: string;
      entry_id: string;
      property_id: string;
      row_id: string | null;
      num_val: string | null;
      bool_val: boolean | null;
      text_val: string | null;
    }>
  >();
  const flagsByEntry = new Map<string, EntryFlag[]>();

  if (entryIds.length > 0) {
    const [rowsRes, valsRes, entryFlagsRes] = await Promise.all([
      pool.query(
        `SELECT row_id, entry_id, record_group_id, parent_row_id, position
         FROM entry_rows
         WHERE entry_id = ANY($1::uuid[])
         ORDER BY parent_row_id NULLS FIRST, record_group_id ASC, position ASC`,
        [entryIds]
      ),
      pool.query(
        `SELECT value_id, entry_id, property_id, row_id, num_val, bool_val, text_val
         FROM entry_values
         WHERE entry_id = ANY($1::uuid[])`,
        [entryIds]
      ),
      pool.query<EntryFlag>(
        `SELECT fa.flag_id, fa.entry_id, fa.target_date, f.name
         FROM flag_assignments fa
         JOIN flags f ON f.flag_id = fa.flag_id
         WHERE fa.entry_id = ANY($1::uuid[])
         ORDER BY f.name ASC`,
        [entryIds]
      ),
    ]);

    for (const row of rowsRes.rows) {
      const list = rowsByEntry.get(row.entry_id) ?? [];
      list.push(row);
      rowsByEntry.set(row.entry_id, list);
    }

    for (const v of valsRes.rows) {
      const list = valuesByEntry.get(v.entry_id) ?? [];
      list.push(v);
      valuesByEntry.set(v.entry_id, list);
    }

    for (const f of entryFlagsRes.rows) {
      const list = flagsByEntry.get(f.entry_id) ?? [];
      list.push(f);
      flagsByEntry.set(f.entry_id, list);
    }
  }

  const propertySums: Record<string, number> = {};
  for (const vals of valuesByEntry.values()) {
    for (const v of vals) {
      if (v.num_val !== null && v.num_val !== undefined) {
        propertySums[v.property_id] = (propertySums[v.property_id] ?? 0) + Number(v.num_val);
      }
    }
  }

  const enrichedEntries = entriesRes.rows.map((e) => ({
    ...e,
    rows: rowsByEntry.get(e.entry_id) ?? [],
    values: valuesByEntry.get(e.entry_id) ?? [],
    flags: flagsByEntry.get(e.entry_id) ?? [],
  }));

  const lastLoggedDates: Record<string, string> = {};
  for (const row of lastLoggedRes.rows) {
    lastLoggedDates[row.trackable_id] = row.last_logged_date;
  }

  return {
    date: dateStr,
    groups: groupsRes.rows,
    trackables: trackablesRes.rows,
    record_groups: recordGroupsRes.rows,
    properties: propertiesRes.rows,
    tags: tagsRes.rows,
    tag_assignments: tagAssignmentsRes.rows,
    flags: flagsRes.rows,
    day_flags: dayFlagsRes.rows,
    last_logged_dates: lastLoggedDates,
    entries: enrichedEntries,
    rollups: {
      entry_count: enrichedEntries.length,
      property_sums: propertySums,
    },
  };
}

export async function listEntries(filters: {
  trackableId?: string;
  date?: string;
  from?: string;
  to?: string;
  tagId?: string;
  flagId?: string;
}) {
  const conditions: string[] = [];
  const params: unknown[] = [];

  if (filters.trackableId) {
    params.push(filters.trackableId);
    conditions.push(`e.trackable_id = $${params.length}`);
  }
  if (filters.date) {
    params.push(filters.date);
    conditions.push(`e.logged_date = $${params.length}`);
  }
  if (filters.from) {
    params.push(filters.from);
    conditions.push(`e.logged_date >= $${params.length}`);
  }
  if (filters.to) {
    params.push(filters.to);
    conditions.push(`e.logged_date <= $${params.length}`);
  }
  if (filters.tagId) {
    params.push(filters.tagId);
    conditions.push(
      `EXISTS (SELECT 1 FROM tag_assignments ta WHERE ta.trackable_id = e.trackable_id AND ta.tag_id = $${params.length})`
    );
  }
  if (filters.flagId) {
    params.push(filters.flagId);
    conditions.push(
      `EXISTS (SELECT 1 FROM flag_assignments fa WHERE fa.entry_id = e.entry_id AND fa.flag_id = $${params.length})`
    );
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const res = await pool.query(
    `SELECT e.entry_id, e.trackable_id, e.logged_date, e.logged_at, e.note
     FROM entries e
     ${where}
     ORDER BY e.logged_at DESC`,
    params
  );
  return res.rows;
}

export async function getEntryById(entryId: string) {
  const entryRes = await pool.query(
    `SELECT entry_id, trackable_id, logged_date, logged_at, note
     FROM entries
     WHERE entry_id = $1`,
    [entryId]
  );
  const entry = entryRes.rows[0];
  if (!entry) return null;

  const [rowsRes, valuesRes, flagsRes] = await Promise.all([
    pool.query(
      `SELECT row_id, entry_id, record_group_id, parent_row_id, position
       FROM entry_rows
       WHERE entry_id = $1
       ORDER BY parent_row_id NULLS FIRST, record_group_id ASC, position ASC`,
      [entryId]
    ),
    pool.query(
      `SELECT value_id, entry_id, property_id, row_id, num_val, bool_val, text_val
       FROM entry_values
       WHERE entry_id = $1`,
      [entryId]
    ),
    pool.query<EntryFlag>(
      `SELECT fa.flag_id, fa.entry_id, fa.target_date, f.name
       FROM flag_assignments fa
       JOIN flags f ON f.flag_id = fa.flag_id
       WHERE fa.entry_id = $1
       ORDER BY f.name ASC`,
      [entryId]
    ),
  ]);

  return {
    entry,
    rows: rowsRes.rows,
    values: valuesRes.rows,
    flags: flagsRes.rows,
  };
}

export async function deleteEntryById(entryId: string) {
  const res = await pool.query(`DELETE FROM entries WHERE entry_id = $1`, [entryId]);
  return (res.rowCount ?? 0) > 0;
}

export async function listTags(): Promise<Tag[]> {
  const res = await pool.query<Tag>(`SELECT tag_id, name FROM tags ORDER BY name ASC`);
  return res.rows;
}

export async function createTag(tagId: string, name: string): Promise<Tag> {
  const res = await pool.query<Tag>(
    `INSERT INTO tags (tag_id, name)
     VALUES ($1, $2)
     ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name
     RETURNING tag_id, name`,
    [tagId, name]
  );
  return res.rows[0];
}

export async function assignTagToTrackable(trackableId: string, tagId: string) {
  const trackable = await getTrackableById(trackableId);
  if (!trackable) return { ok: false as const, reason: 'TRACKABLE_NOT_FOUND' as const };

  const tagRes = await pool.query(`SELECT tag_id FROM tags WHERE tag_id = $1`, [tagId]);
  if (tagRes.rowCount === 0) return { ok: false as const, reason: 'TAG_NOT_FOUND' as const };

  await pool.query(
    `INSERT INTO tag_assignments (trackable_id, tag_id)
     VALUES ($1, $2)
     ON CONFLICT (trackable_id, tag_id) DO NOTHING`,
    [trackableId, tagId]
  );
  return { ok: true as const };
}

export async function removeTagFromTrackable(trackableId: string, tagId: string) {
  const res = await pool.query(
    `DELETE FROM tag_assignments WHERE trackable_id = $1 AND tag_id = $2`,
    [trackableId, tagId]
  );
  return (res.rowCount ?? 0) > 0;
}

export async function listFlags(): Promise<Flag[]> {
  const res = await pool.query<Flag>(`SELECT flag_id, name FROM flags ORDER BY name ASC`);
  return res.rows;
}

export async function createFlag(flagId: string, name: string): Promise<Flag> {
  const res = await pool.query<Flag>(
    `INSERT INTO flags (flag_id, name)
     VALUES ($1, $2)
     ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name
     RETURNING flag_id, name`,
    [flagId, name]
  );
  return res.rows[0];
}

export async function assignFlagToEntry(
  entryId: string,
  flagId: string,
  targetDate: string | null = null
) {
  const entryRes = await pool.query(`SELECT entry_id FROM entries WHERE entry_id = $1`, [entryId]);
  if (entryRes.rowCount === 0) return { ok: false as const, reason: 'ENTRY_NOT_FOUND' as const };

  const flagRes = await pool.query(`SELECT flag_id FROM flags WHERE flag_id = $1`, [flagId]);
  if (flagRes.rowCount === 0) return { ok: false as const, reason: 'FLAG_NOT_FOUND' as const };

  await pool.query(
    `INSERT INTO flag_assignments (flag_id, entry_id, target_date)
     VALUES ($1, $2, $3)
     ON CONFLICT (flag_id, entry_id) DO UPDATE SET target_date = EXCLUDED.target_date`,
    [flagId, entryId, targetDate]
  );
  return { ok: true as const };
}

export async function removeFlagFromEntry(entryId: string, flagId: string) {
  const res = await pool.query(
    `DELETE FROM flag_assignments WHERE entry_id = $1 AND flag_id = $2`,
    [entryId, flagId]
  );
  return (res.rowCount ?? 0) > 0;
}
