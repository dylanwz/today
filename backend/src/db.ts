import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { Pool } from 'pg';

dotenv.config({ path: fileURLToPath(new URL('../../.env', import.meta.url)) });

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS groups (
  group_id UUID PRIMARY KEY,
  parent_id UUID REFERENCES groups(group_id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  sort_order INT
);

CREATE TABLE IF NOT EXISTS trackables (
  trackable_id UUID PRIMARY KEY,
  group_id UUID NOT NULL REFERENCES groups(group_id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  emoji TEXT,
  pinned_meta TEXT,
  sort_order INT
);

CREATE TABLE IF NOT EXISTS record_groups (
  record_group_id UUID PRIMARY KEY,
  trackable_id UUID NOT NULL REFERENCES trackables(trackable_id) ON DELETE CASCADE,
  parent_record_group_id UUID REFERENCES record_groups(record_group_id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  sort_order INT,
  UNIQUE (trackable_id, name)
);

CREATE TABLE IF NOT EXISTS properties (
  property_id UUID PRIMARY KEY,
  trackable_id UUID NOT NULL REFERENCES trackables(trackable_id) ON DELETE CASCADE,
  record_group_id UUID REFERENCES record_groups(record_group_id) ON DELETE CASCADE,
  key TEXT NOT NULL,
  label TEXT NOT NULL,
  data_type TEXT NOT NULL CHECK (data_type IN ('number', 'boolean', 'text')),
  unit TEXT,
  sort_order INT,
  UNIQUE (trackable_id, key)
);

CREATE TABLE IF NOT EXISTS entries (
  entry_id UUID PRIMARY KEY,
  trackable_id UUID NOT NULL REFERENCES trackables(trackable_id) ON DELETE CASCADE,
  logged_date DATE NOT NULL,
  logged_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  note TEXT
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
  text_val TEXT,
  UNIQUE (entry_id, property_id, row_id)
);

CREATE TABLE IF NOT EXISTS tags (
  tag_id UUID PRIMARY KEY,
  name TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS tag_assignments (
  trackable_id UUID NOT NULL REFERENCES trackables(trackable_id) ON DELETE CASCADE,
  tag_id UUID NOT NULL REFERENCES tags(tag_id) ON DELETE CASCADE,
  PRIMARY KEY (trackable_id, tag_id)
);

CREATE TABLE IF NOT EXISTS flags (
  flag_id UUID PRIMARY KEY,
  name TEXT NOT NULL UNIQUE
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

const SEED = {
  gymGroupId: '11111111-1111-4111-8111-111111111101',
  pushGroupId: '11111111-1111-4111-8111-111111111103',
  nutritionGroupId: '11111111-1111-4111-8111-111111111102',
  cardioGroupId: '11111111-1111-4111-8111-111111111104',

  // Lift trackable: record_group "set" -> child record_group "drop" -> weight (kg), reps (reps)
  liftTrackableId: '22222222-2222-4222-8222-222222222201',
  setRecordGroupId: '33333333-3333-4333-8333-333333333301',
  dropRecordGroupId: '33333333-3333-4333-8333-333333333302',
  weightPropertyId: '33333333-3333-4333-8333-333333333303',
  repsPropertyId: '33333333-3333-4333-8333-333333333304',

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

  // Tags
  chestTagId: '55555555-5555-4555-8555-555555555501',
  pushTagId: '55555555-5555-4555-8555-555555555502',
  cardioTagId: '55555555-5555-4555-8555-555555555503',

  // Flags
  badSleepFlagId: '66666666-6666-4666-8666-666666666601',
  hadCoffeeFlagId: '66666666-6666-4666-8666-666666666602',
};

export async function runMigrations() {
  await pool.query(SCHEMA_SQL);
}

export async function runSeed() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    await client.query(
      `INSERT INTO groups (group_id, parent_id, name, sort_order)
       VALUES
         ($1, NULL, 'Gym', 0),
         ($2, $1, 'Push', 0),
         ($3, NULL, 'Nutrition', 1),
         ($4, NULL, 'Cardio', 2)
       ON CONFLICT (group_id) DO NOTHING`,
      [SEED.gymGroupId, SEED.pushGroupId, SEED.nutritionGroupId, SEED.cardioGroupId]
    );

    await client.query(
      `INSERT INTO trackables (trackable_id, group_id, name, emoji, pinned_meta, sort_order)
       VALUES
         ($1, $2, 'Dumbbell Incline Press', '🏋️', 'kg', 0),
         ($3, $4, 'Meal', '🍽️', 'g', 0),
         ($5, $6, 'Running', '🏃', 'km', 0)
       ON CONFLICT (trackable_id) DO NOTHING`,
      [
        SEED.liftTrackableId,
        SEED.pushGroupId,
        SEED.mealTrackableId,
        SEED.nutritionGroupId,
        SEED.runningTrackableId,
        SEED.cardioGroupId,
      ]
    );

    // Record groups (parent groups first, then nested child groups)
    await client.query(
      `INSERT INTO record_groups (record_group_id, trackable_id, parent_record_group_id, name, sort_order)
       VALUES
         ($1, $2, NULL, 'set', 0),
         ($3, $4, NULL, 'food_item', 0),
         ($5, $6, NULL, 'split', 0)
       ON CONFLICT DO NOTHING`,
      [
        SEED.setRecordGroupId,
        SEED.liftTrackableId,
        SEED.foodItemRecordGroupId,
        SEED.mealTrackableId,
        SEED.splitRecordGroupId,
        SEED.runningTrackableId,
      ]
    );

    await client.query(
      `INSERT INTO record_groups (record_group_id, trackable_id, parent_record_group_id, name, sort_order)
       VALUES
         ($1, $2, $3, 'drop', 0)
       ON CONFLICT DO NOTHING`,
      [SEED.dropRecordGroupId, SEED.liftTrackableId, SEED.setRecordGroupId]
    );

    // Lift properties (attached to nested "drop" group inside "set")
    await client.query(
      `INSERT INTO properties (property_id, trackable_id, record_group_id, key, label, data_type, unit, sort_order)
       VALUES
         ($1, $2, $3, 'weight', 'Weight', 'number', 'kg', 0),
         ($4, $2, $3, 'reps', 'Reps', 'number', 'reps', 1)
       ON CONFLICT DO NOTHING`,
      [SEED.weightPropertyId, SEED.liftTrackableId, SEED.dropRecordGroupId, SEED.repsPropertyId]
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

    // Example tags & assignments
    await client.query(
      `INSERT INTO tags (tag_id, name)
       VALUES
         ($1, 'chest'),
         ($2, 'push'),
         ($3, 'cardio')
       ON CONFLICT DO NOTHING`,
      [SEED.chestTagId, SEED.pushTagId, SEED.cardioTagId]
    );

    await client.query(
      `INSERT INTO tag_assignments (trackable_id, tag_id)
       VALUES
         ($1, $2),
         ($1, $3),
         ($4, $5)
       ON CONFLICT (trackable_id, tag_id) DO NOTHING`,
      [
        SEED.liftTrackableId,
        SEED.chestTagId,
        SEED.pushTagId,
        SEED.runningTrackableId,
        SEED.cardioTagId,
      ]
    );

    // Example flags
    await client.query(
      `INSERT INTO flags (flag_id, name)
       VALUES
         ($1, 'bad sleep'),
         ($2, 'had coffee')
       ON CONFLICT DO NOTHING`,
      [SEED.badSleepFlagId, SEED.hadCoffeeFlagId]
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
