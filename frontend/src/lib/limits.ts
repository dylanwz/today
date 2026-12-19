export const LIMITS = {
  entityName: 32,     // groups, trackables, record_groups, property keys/labels
  tagOrFlagName: 24,  // compact pill badges (tags, flags)
  unit: 16,           // property units (e.g. "kg", "min/km")
  emoji: 16,          // supports multi-codepoint ZWJ emojis
  pinnedMeta: 160,    // concise persistent cue banner
  entryNote: 280,     // short micro-note per logged entry
  textValue: 120,     // text property values (e.g. food description)
} as const;
