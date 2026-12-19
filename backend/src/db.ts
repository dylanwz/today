import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { Pool } from 'pg';

dotenv.config({ path: fileURLToPath(new URL('../../.env', import.meta.url)) });

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

export const LIMITS = {
  entityName: 32,     // groups, trackables, record_groups, property keys/labels
  tagOrFlagName: 24,  // compact pill badges (tags, flags)
  unit: 16,           // property units (e.g. "kg", "min/km")
  emoji: 16,          // supports multi-codepoint ZWJ emojis
  pinnedMeta: 160,    // concise persistent cue banner
  entryNote: 280,     // short micro-note per logged entry
  textValue: 120,     // text property values (e.g. food description)
} as const;

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS groups (
  group_id UUID PRIMARY KEY,
  parent_id UUID REFERENCES groups(group_id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(name) <= ${LIMITS.entityName}),
  sort_order INT
);

CREATE TABLE IF NOT EXISTS trackables (
  trackable_id UUID PRIMARY KEY,
  group_id UUID NOT NULL REFERENCES groups(group_id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(name) <= ${LIMITS.entityName}),
  emoji TEXT CHECK (emoji IS NULL OR char_length(emoji) <= ${LIMITS.emoji}),
  pinned_meta TEXT CHECK (pinned_meta IS NULL OR char_length(pinned_meta) <= ${LIMITS.pinnedMeta}),
  sort_order INT
);

CREATE TABLE IF NOT EXISTS record_groups (
  record_group_id UUID PRIMARY KEY,
  trackable_id UUID NOT NULL REFERENCES trackables(trackable_id) ON DELETE CASCADE,
  parent_record_group_id UUID REFERENCES record_groups(record_group_id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(name) <= ${LIMITS.entityName}),
  sort_order INT,
  UNIQUE (trackable_id, name)
);

CREATE TABLE IF NOT EXISTS properties (
  property_id UUID PRIMARY KEY,
  trackable_id UUID NOT NULL REFERENCES trackables(trackable_id) ON DELETE CASCADE,
  record_group_id UUID REFERENCES record_groups(record_group_id) ON DELETE CASCADE,
  key TEXT NOT NULL CHECK (char_length(key) <= ${LIMITS.entityName}),
  label TEXT NOT NULL CHECK (char_length(label) <= ${LIMITS.entityName}),
  data_type TEXT NOT NULL CHECK (data_type IN ('number', 'boolean', 'text')),
  unit TEXT CHECK (unit IS NULL OR char_length(unit) <= ${LIMITS.unit}),
  sort_order INT,
  UNIQUE (trackable_id, key)
);

CREATE TABLE IF NOT EXISTS entries (
  entry_id UUID PRIMARY KEY,
  trackable_id UUID NOT NULL REFERENCES trackables(trackable_id) ON DELETE CASCADE,
  logged_date DATE NOT NULL,
  logged_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  note TEXT CHECK (note IS NULL OR char_length(note) <= ${LIMITS.entryNote})
);

CREATE TABLE IF NOT EXISTS entry_rows (
  row_id UUID PRIMARY KEY,
  entry_id UUID NOT NULL REFERENCES entries(entry_id) ON DELETE CASCADE,
  record_group_id UUID NOT NULL REFERENCES record_groups(record_group_id) ON DELETE CASCADE,
  parent_row_id UUID REFERENCES entry_rows(row_id) ON DELETE CASCADE,
  position INT NOT NULL,
  UNIQUE NULLS NOT DISTINCT (entry_id, record_group_id, parent_row_id, position)
);

CREATE TABLE IF NOT EXISTS entry_values (
  value_id UUID PRIMARY KEY,
  entry_id UUID NOT NULL REFERENCES entries(entry_id) ON DELETE CASCADE,
  property_id UUID NOT NULL REFERENCES properties(property_id) ON DELETE CASCADE,
  row_id UUID REFERENCES entry_rows(row_id) ON DELETE CASCADE,
  num_val NUMERIC,
  bool_val BOOLEAN,
  text_val TEXT CHECK (text_val IS NULL OR char_length(text_val) <= ${LIMITS.textValue}),
  UNIQUE (entry_id, property_id, row_id)
);

CREATE TABLE IF NOT EXISTS tags (
  tag_id UUID PRIMARY KEY,
  name TEXT NOT NULL UNIQUE CHECK (char_length(name) <= ${LIMITS.tagOrFlagName})
);

CREATE TABLE IF NOT EXISTS tag_assignments (
  trackable_id UUID NOT NULL REFERENCES trackables(trackable_id) ON DELETE CASCADE,
  tag_id UUID NOT NULL REFERENCES tags(tag_id) ON DELETE CASCADE,
  PRIMARY KEY (trackable_id, tag_id)
);

CREATE TABLE IF NOT EXISTS flags (
  flag_id UUID PRIMARY KEY,
  name TEXT NOT NULL UNIQUE CHECK (char_length(name) <= ${LIMITS.tagOrFlagName})
);

CREATE TABLE IF NOT EXISTS flag_assignments (
  flag_id UUID NOT NULL REFERENCES flags(flag_id) ON DELETE CASCADE,
  entry_id UUID NOT NULL REFERENCES entries(entry_id) ON DELETE CASCADE,
  target_date DATE,
  PRIMARY KEY (flag_id, entry_id)
);

CREATE INDEX IF NOT EXISTS idx_record_groups_trackable ON record_groups(trackable_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_record_groups_parent ON record_groups(parent_record_group_id);
CREATE INDEX IF NOT EXISTS idx_properties_trackable ON properties(trackable_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_properties_record_group ON properties(record_group_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_entries_trackable_logged_at ON entries(trackable_id, logged_at DESC);
CREATE INDEX IF NOT EXISTS idx_entries_logged_date ON entries(logged_date);
CREATE INDEX IF NOT EXISTS idx_entry_rows_entry ON entry_rows(entry_id, record_group_id, position);
CREATE INDEX IF NOT EXISTS idx_entry_rows_parent ON entry_rows(parent_row_id);
CREATE INDEX IF NOT EXISTS idx_entry_values_entry ON entry_values(entry_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_entry_values_top_level
  ON entry_values(entry_id, property_id)
  WHERE row_id IS NULL;
CREATE INDEX IF NOT EXISTS idx_tag_assignments_tag ON tag_assignments(tag_id);
CREATE INDEX IF NOT EXISTS idx_flag_assignments_entry ON flag_assignments(entry_id);
CREATE INDEX IF NOT EXISTS idx_flag_assignments_target_date
  ON flag_assignments(target_date)
  WHERE target_date IS NOT NULL;
`;

function seedUuid(groupHex: string, index: number): string {
  const tail = index.toString(16).padStart(12, '0');
  return `${groupHex}-${groupHex.slice(0, 4)}-4${groupHex.slice(0, 3)}-8${groupHex.slice(0, 3)}-${tail}`;
}

const GROUPS = {
  gym: '11111111-1111-4111-8111-111111111101',
  nutrition: '11111111-1111-4111-8111-111111111102',
  push: '11111111-1111-4111-8111-111111111103',
  cardio: '11111111-1111-4111-8111-111111111104',
  pull: '11111111-1111-4111-8111-111111111105',
} as const;

const TAGS = {
  chest: '55555555-5555-4555-8555-555555555501',
  push: '55555555-5555-4555-8555-555555555502',
  cardio: '55555555-5555-4555-8555-555555555503',
  pull: '55555555-5555-4555-8555-555555555504',
  shoulders: '55555555-5555-4555-8555-555555555505',
  triceps: '55555555-5555-4555-8555-555555555506',
  back: '55555555-5555-4555-8555-555555555507',
  biceps: '55555555-5555-4555-8555-555555555508',
} as const;

type TagName = keyof typeof TAGS;

interface LiftSeedDef {
  idIndex: number;
  groupId: string;
  name: string;
  emoji: string;
  sortOrder: number;
  tags: TagName[];
}

// Collapsed Push (A+B) & Pull (A+B); each uses 2-level set -> drop -> (weight, reps)
const LIFT_TRACKABLES: LiftSeedDef[] = [
  // Push
  { idIndex: 1, groupId: GROUPS.push, name: 'Incline Press', emoji: '🏋️', sortOrder: 0, tags: ['push', 'chest'] },
  { idIndex: 2, groupId: GROUPS.push, name: 'Pec Deck Flye', emoji: '💪', sortOrder: 1, tags: ['push', 'chest'] },
  { idIndex: 3, groupId: GROUPS.push, name: 'Dips', emoji: '🔥', sortOrder: 2, tags: ['push', 'chest', 'triceps'] },
  { idIndex: 4, groupId: GROUPS.push, name: 'Cable Lat Raise', emoji: '⚡', sortOrder: 3, tags: ['push', 'shoulders'] },
  { idIndex: 5, groupId: GROUPS.push, name: 'Tricep Pushdown', emoji: '💪', sortOrder: 4, tags: ['push', 'triceps'] },
  { idIndex: 6, groupId: GROUPS.push, name: 'Overhead Tricep Extension', emoji: '💪', sortOrder: 5, tags: ['push', 'triceps'] },

  // Pull
  { idIndex: 7, groupId: GROUPS.pull, name: 'Lat Pulldown / Pull-Up', emoji: '🏋️', sortOrder: 0, tags: ['pull', 'back'] },
  { idIndex: 8, groupId: GROUPS.pull, name: 'Elbows-Flared Row', emoji: '💪', sortOrder: 1, tags: ['pull', 'back'] },
  { idIndex: 9, groupId: GROUPS.pull, name: 'Close Grip Row', emoji: '💪', sortOrder: 2, tags: ['pull', 'back'] },
  { idIndex: 10, groupId: GROUPS.pull, name: 'Lat Prayer', emoji: '🔥', sortOrder: 3, tags: ['pull', 'back'] },
  { idIndex: 11, groupId: GROUPS.pull, name: 'Rear Delt', emoji: '⚡', sortOrder: 4, tags: ['pull', 'shoulders'] },
  { idIndex: 12, groupId: GROUPS.pull, name: 'Bicep Curl', emoji: '💪', sortOrder: 5, tags: ['pull', 'biceps'] },
  { idIndex: 13, groupId: GROUPS.pull, name: 'Hammer Curl', emoji: '💪', sortOrder: 6, tags: ['pull', 'biceps'] },
];

const SEED = {
  // Meal trackable: record_group "food_item" -> name (text), protein/carbs/fat (number, g)
  mealTrackableId: '22222222-2222-4222-8222-222222222202',
  foodItemRecordGroupId: '44444444-4444-4444-8444-444444444401',
  foodNamePropertyId: '44444444-4444-4444-8444-444444444403',
  proteinPropertyId: '44444444-4444-4444-8444-444444444405',
  carbsPropertyId: '44444444-4444-4444-8444-444444444406',
  fatPropertyId: '44444444-4444-4444-8444-444444444407',

  // Running trackable: top-level avg_hr (bpm) + record_group "split" -> distance (km), pace (min/km)
  runningTrackableId: '22222222-2222-4222-8222-222222222203',
  splitRecordGroupId: '77777777-7777-4777-8777-777777777701',
  avgHrPropertyId: '77777777-7777-4777-8777-777777777702',
  distancePropertyId: '77777777-7777-4777-8777-777777777703',
  pacePropertyId: '77777777-7777-4777-8777-777777777704',

  // Flags
  badSleepFlagId: '66666666-6666-4666-8666-666666666601',
  hadCoffeeFlagId: '66666666-6666-4666-8666-666666666602',
  newPrFlagId: '66666666-6666-4666-8666-666666666603',
};

export async function runMigrations() {
  await pool.query(SCHEMA_SQL);
}

export async function runSeed() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Groups
    await client.query(
      `INSERT INTO groups (group_id, parent_id, name, sort_order)
       VALUES
         ($1, NULL, 'Gym', 0),
         ($2, $1, 'Push', 0),
         ($3, $1, 'Pull', 1),
         ($4, NULL, 'Nutrition', 1),
         ($5, NULL, 'Cardio', 2)
       ON CONFLICT (group_id) DO NOTHING`,
      [GROUPS.gym, GROUPS.push, GROUPS.pull, GROUPS.nutrition, GROUPS.cardio]
    );

    // Tags
    for (const [name, tagId] of Object.entries(TAGS)) {
      await client.query(
        `INSERT INTO tags (tag_id, name) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [tagId, name]
      );
    }

    // Lifting trackables (each has set -> drop -> weight, reps)
    for (const lift of LIFT_TRACKABLES) {
      const trackableId = seedUuid('22222222', 100 + lift.idIndex);
      const setRgId = seedUuid('33333333', lift.idIndex * 10 + 1);
      const dropRgId = seedUuid('33333333', lift.idIndex * 10 + 2);
      const weightPropId = seedUuid('33333333', lift.idIndex * 10 + 3);
      const repsPropId = seedUuid('33333333', lift.idIndex * 10 + 4);

      await client.query(
        `INSERT INTO trackables (trackable_id, group_id, name, emoji, pinned_meta, sort_order)
         VALUES ($1, $2, $3, $4, 'kg', $5)
         ON CONFLICT (trackable_id) DO NOTHING`,
        [trackableId, lift.groupId, lift.name, lift.emoji, lift.sortOrder]
      );

      await client.query(
        `INSERT INTO record_groups (record_group_id, trackable_id, parent_record_group_id, name, sort_order)
         VALUES ($1, $2, NULL, 'set', 0)
         ON CONFLICT DO NOTHING`,
        [setRgId, trackableId]
      );

      await client.query(
        `INSERT INTO record_groups (record_group_id, trackable_id, parent_record_group_id, name, sort_order)
         VALUES ($1, $2, $3, 'drop', 0)
         ON CONFLICT DO NOTHING`,
        [dropRgId, trackableId, setRgId]
      );

      await client.query(
        `INSERT INTO properties (property_id, trackable_id, record_group_id, key, label, data_type, unit, sort_order)
         VALUES
           ($1, $2, $3, 'weight', 'Weight', 'number', 'kg', 0),
           ($4, $2, $3, 'reps', 'Reps', 'number', 'reps', 1)
         ON CONFLICT DO NOTHING`,
        [weightPropId, trackableId, dropRgId, repsPropId]
      );

      for (const tagName of lift.tags) {
        await client.query(
          `INSERT INTO tag_assignments (trackable_id, tag_id)
           VALUES ($1, $2)
           ON CONFLICT (trackable_id, tag_id) DO NOTHING`,
          [trackableId, TAGS[tagName]]
        );
      }
    }

    // Nutrition (Meal) & Cardio (Running)
    await client.query(
      `INSERT INTO trackables (trackable_id, group_id, name, emoji, pinned_meta, sort_order)
       VALUES
         ($1, $2, 'Meal', '🍽️', 'g', 0),
         ($3, $4, 'Running', '🏃', 'km', 0)
       ON CONFLICT (trackable_id) DO NOTHING`,
      [SEED.mealTrackableId, GROUPS.nutrition, SEED.runningTrackableId, GROUPS.cardio]
    );

    await client.query(
      `INSERT INTO record_groups (record_group_id, trackable_id, parent_record_group_id, name, sort_order)
       VALUES
         ($1, $2, NULL, 'food_item', 0),
         ($3, $4, NULL, 'split', 0)
       ON CONFLICT DO NOTHING`,
      [
        SEED.foodItemRecordGroupId,
        SEED.mealTrackableId,
        SEED.splitRecordGroupId,
        SEED.runningTrackableId,
      ]
    );

    // Meal properties
    await client.query(
      `INSERT INTO properties (property_id, trackable_id, record_group_id, key, label, data_type, unit, sort_order)
       VALUES
         ($1, $2, $3, 'name', 'Food', 'text', NULL, 0),
         ($4, $2, $3, 'protein', 'Protein', 'number', 'g', 1),
         ($5, $2, $3, 'carbs', 'Carbs', 'number', 'g', 2),
         ($6, $2, $3, 'fat', 'Fat', 'number', 'g', 3)
       ON CONFLICT DO NOTHING`,
      [
        SEED.foodNamePropertyId,
        SEED.mealTrackableId,
        SEED.foodItemRecordGroupId,
        SEED.proteinPropertyId,
        SEED.carbsPropertyId,
        SEED.fatPropertyId,
      ]
    );

    // Running properties: top-level avg_hr + split-level distance & pace
    await client.query(
      `INSERT INTO properties (property_id, trackable_id, record_group_id, key, label, data_type, unit, sort_order)
       VALUES
         ($1, $2, NULL, 'avg_hr', 'Avg HR', 'number', 'bpm', 0),
         ($3, $2, $4, 'distance', 'Distance', 'number', 'km', 0),
         ($5, $2, $4, 'pace', 'Pace', 'number', 'min/km', 1)
       ON CONFLICT DO NOTHING`,
      [
        SEED.avgHrPropertyId,
        SEED.runningTrackableId,
        SEED.distancePropertyId,
        SEED.splitRecordGroupId,
        SEED.pacePropertyId,
      ]
    );

    await client.query(
      `INSERT INTO tag_assignments (trackable_id, tag_id)
       VALUES ($1, $2)
       ON CONFLICT (trackable_id, tag_id) DO NOTHING`,
      [SEED.runningTrackableId, TAGS.cardio]
    );

    // Example flags
    await client.query(
      `INSERT INTO flags (flag_id, name)
       VALUES
         ($1, 'bad sleep'),
         ($2, 'had coffee'),
         ($3, 'new PR')
       ON CONFLICT DO NOTHING`,
      [SEED.badSleepFlagId, SEED.hadCoffeeFlagId, SEED.newPrFlagId]
    );

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

const cmd = process.argv[2];
if (cmd === 'migrate' || cmd === 'seed') {
  (async () => {
    try {
      await runMigrations();
      if (cmd === 'seed') {
        await runSeed();
      }
      console.log(`Completed: ${cmd}`);
    } catch (err) {
      console.error(err);
      process.exitCode = 1;
    } finally {
      await pool.end();
    }
  })();
}
