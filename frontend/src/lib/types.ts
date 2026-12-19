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

export interface EntryFlagPayload {
  flag_id: string;
  target_date?: string | null;
}

export interface EntryRowPayload {
  row_id: string;
  record_group_id: string;
  parent_row_id: string | null;
  position: number;
}

export interface EntryValuePayload {
  value_id: string;
  property_id: string;
  row_id: string | null;
  num_val: number | null;
  bool_val: boolean | null;
  text_val: string | null;
}

export interface TrackableSchema {
  trackable_id: string;
  record_groups: RecordGroup[];
  properties: Property[];
  tags: Tag[];
}

export interface LatestEntry {
  entry_id: string;
  trackable_id: string;
  logged_date: string;
  logged_at: string;
  note: string | null;
  rows: EntryRowPayload[];
  values: Array<{
    value_id: string;
    property_id: string;
    row_id: string | null;
    num_val: number | string | null;
    bool_val: boolean | null;
    text_val: string | null;
  }>;
  flags: EntryFlag[];
}

export interface TodayEntry {
  entry_id: string;
  trackable_id: string;
  trackable_name: string;
  logged_date: string;
  logged_at: string;
  note: string | null;
  rows: EntryRowPayload[];
  values: Array<{
    value_id: string;
    property_id: string;
    row_id: string | null;
    num_val: string | null;
    bool_val: boolean | null;
    text_val: string | null;
  }>;
  flags: EntryFlag[];
}

export interface TodayData {
  date: string;
  groups: Group[];
  trackables: Trackable[];
  record_groups: RecordGroup[];
  properties: Property[];
  tags: Tag[];
  tag_assignments: TagAssignment[];
  flags: Flag[];
  day_flags: EntryFlag[];
  last_logged_dates: Record<string, string>;
  total_entry_counts: Record<string, number>;
  entries: TodayEntry[];
  rollups: {
    entry_count: number;
    property_sums: Record<string, number>;
  };
}

export interface TrackableEntriesResponse {
  trackable: Trackable;
  record_groups: RecordGroup[];
  properties: Property[];
  tags: Tag[];
  total_count: number;
  entries: TodayEntry[];
}
