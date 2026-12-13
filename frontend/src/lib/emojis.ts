export interface EmojiEntry {
  emoji: string;
  keywords: string;
}

export interface EmojiCategory {
  id: string;
  label: string;
  icon: string;
  items: readonly EmojiEntry[];
}

export const EMOJI_CATEGORIES: readonly EmojiCategory[] = [
  {
    id: 'activity',
    label: 'Activity & Fitness',
    icon: '🏋️',
    items: [
      { emoji: '🏋️', keywords: 'gym lift weights workout strength barbell press' },
      { emoji: '🏃', keywords: 'run cardio jog sprint marathon' },
      { emoji: '🚶', keywords: 'walk steps stroll outdoor' },
      { emoji: '🚴', keywords: 'bike cycle cycling ride spin' },
      { emoji: '🏊', keywords: 'swim pool water laps' },
      { emoji: '🧘', keywords: 'yoga stretch meditate mindfulness mobility' },
      { emoji: '🤸', keywords: 'calisthenics stretch gymnastics mobility' },
      { emoji: '💪', keywords: 'muscle flex arms strength bicep' },
      { emoji: '🔥', keywords: 'fire streak burn calories intense' },
      { emoji: '⚽', keywords: 'soccer football sport' },
      { emoji: '🏀', keywords: 'basketball hoop sport' },
      { emoji: '🎾', keywords: 'tennis racket sport' },
      { emoji: '🥊', keywords: 'boxing punch bag sparring' },
      { emoji: '🥾', keywords: 'hike trail mountain boots' },
      { emoji: '⏱️', keywords: 'timer stopwatch interval hiit' },
      { emoji: '🏆', keywords: 'trophy pr goal win personal record' },
    ],
  },
  {
    id: 'food',
    label: 'Food & Drink',
    icon: '🍽️',
    items: [
      { emoji: '🍽️', keywords: 'meal dinner lunch plate food eat' },
      { emoji: '🥗', keywords: 'salad greens veggies healthy bowl' },
      { emoji: '🥩', keywords: 'steak meat beef protein' },
      { emoji: '🍗', keywords: 'chicken poultry protein' },
      { emoji: '🥚', keywords: 'egg breakfast protein' },
      { emoji: '🍳', keywords: 'cooking fried egg breakfast' },
      { emoji: '🥑', keywords: 'avocado fat healthy' },
      { emoji: '🍎', keywords: 'apple fruit snack' },
      { emoji: '🍌', keywords: 'banana fruit carbs potassium' },
      { emoji: '🫐', keywords: 'berries blueberry antioxidant' },
      { emoji: '🥣', keywords: 'oats oatmeal cereal bowl breakfast' },
      { emoji: '🥤', keywords: 'shake protein smoothie drink' },
      { emoji: '💧', keywords: 'water hydrate hydration drink' },
      { emoji: '☕', keywords: 'coffee espresso caffeine latte' },
      { emoji: '🍵', keywords: 'tea matcha green calm' },
      { emoji: '🧃', keywords: 'juice electrolyte drink' },
    ],
  },
  {
    id: 'health',
    label: 'Health & Mind',
    icon: '😴',
    items: [
      { emoji: '😴', keywords: 'sleep rest nap tired bed' },
      { emoji: '🛏️', keywords: 'bed bedtime sleep wake' },
      { emoji: '💊', keywords: 'vitamins supplements pills meds creatine' },
      { emoji: '🩺', keywords: 'health doctor checkup vitals' },
      { emoji: '🧠', keywords: 'brain focus mental clarity study' },
      { emoji: '❤️', keywords: 'heart rate cardio love health' },
      { emoji: '⚖️', keywords: 'weight scale bodyweight mass' },
      { emoji: '🚿', keywords: 'shower cold plunge hygiene' },
      { emoji: '🪥', keywords: 'brush teeth dental floss' },
      { emoji: '🧴', keywords: 'skincare sunscreen lotion' },
      { emoji: '🌿', keywords: 'calm nature herbs wellness' },
      { emoji: '🕯️', keywords: 'relax unwind evening journal' },
      { emoji: '😌', keywords: 'mood calm peace happy' },
      { emoji: '⚡', keywords: 'energy mood focus alert' },
      { emoji: '🌡️', keywords: 'temp temperature sick fever' },
      { emoji: '🩹', keywords: 'recovery injury sore rest' },
    ],
  },
  {
    id: 'work',
    label: 'Work & Study',
    icon: '📚',
    items: [
      { emoji: '📚', keywords: 'read books study library learning' },
      { emoji: '📖', keywords: 'reading pages book chapter' },
      { emoji: '📝', keywords: 'journal write notes diary log' },
      { emoji: '💻', keywords: 'code programming work laptop dev' },
      { emoji: '⌨️', keywords: 'typing keyboard coding' },
      { emoji: '🎯', keywords: 'goal target focus deep work' },
      { emoji: '✅', keywords: 'check done habit task complete' },
      { emoji: '📊', keywords: 'stats analytics chart progress' },
      { emoji: '🗓️', keywords: 'calendar schedule plan' },
      { emoji: '⏰', keywords: 'alarm morning wake routine' },
      { emoji: '💡', keywords: 'idea creative brainstorm' },
      { emoji: '🔬', keywords: 'science research lab' },
      { emoji: '🎨', keywords: 'art draw design paint' },
      { emoji: '🎸', keywords: 'guitar music practice instrument' },
      { emoji: '🎹', keywords: 'piano music keys practice' },
      { emoji: '🗣️', keywords: 'language speaking practice anki' },
    ],
  },
  {
    id: 'lifestyle',
    label: 'Lifestyle & Misc',
    icon: '✨',
    items: [
      { emoji: '☀️', keywords: 'sun morning daylight vitamin d' },
      { emoji: '🌙', keywords: 'moon night evening wind down' },
      { emoji: '⭐', keywords: 'star favorite highlight' },
      { emoji: '✨', keywords: 'sparkle default magic clean' },
      { emoji: '🌱', keywords: 'grow habit plant sprout' },
      { emoji: '🌸', keywords: 'flower bloom spring' },
      { emoji: '🐾', keywords: 'pet dog walk cat' },
      { emoji: '🏠', keywords: 'home chores house' },
      { emoji: '🧹', keywords: 'clean tidy chores' },
      { emoji: '🧺', keywords: 'laundry chores clothes' },
      { emoji: '💰', keywords: 'money budget finance save spend' },
      { emoji: '✈️', keywords: 'travel flight trip' },
      { emoji: '🚗', keywords: 'drive commute car' },
      { emoji: '🎮', keywords: 'gaming play leisure' },
      { emoji: '📷', keywords: 'photo camera capture' },
      { emoji: '🎧', keywords: 'podcast audiobook music listen' },
    ],
  },
];

export const ALL_EMOJIS: readonly EmojiEntry[] = EMOJI_CATEGORIES.flatMap((c) => c.items);

export function filterEmojiCategories(query: string): EmojiCategory[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...EMOJI_CATEGORIES];

  return EMOJI_CATEGORIES.map((category) => ({
    ...category,
    items: category.items.filter(
      (item) =>
        item.emoji.includes(q) ||
        item.keywords.includes(q) ||
        category.label.toLowerCase().includes(q)
    ),
  })).filter((category) => category.items.length > 0);
}

export function pickRandomEmoji(exclude?: string | null): string {
  const pool = ALL_EMOJIS.filter((item) => item.emoji !== exclude);
  const idx = Math.floor(Math.random() * pool.length);
  return pool[idx]?.emoji ?? '✨';
}

export function looksLikeEmoji(input: string): boolean {
  const trimmed = input.trim();
  if (!trimmed || trimmed.length > 16) return false;
  return /\p{Extended_Pictographic}/u.test(trimmed);
}
