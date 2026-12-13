export interface CardTheme {
  bg: string;
  dot: string;
  defaultEmoji: string;
}

export const CARD_THEMES: CardTheme[] = [
  { bg: 'bg-powder-blue-100', dot: 'bg-powder-blue-500', defaultEmoji: '💧' },
  { bg: 'bg-jasmine-200', dot: 'bg-pearl-aqua-900', defaultEmoji: '⚡' },
  { bg: 'bg-pearl-aqua-200', dot: 'bg-pearl-aqua-600', defaultEmoji: '🌿' },
  { bg: 'bg-floral-white-100', dot: 'bg-royal-gold-500', defaultEmoji: '☀️' },
  { bg: 'bg-powder-blue-200/75', dot: 'bg-powder-blue-700', defaultEmoji: '🎯' },
  { bg: 'bg-jasmine-100', dot: 'bg-pearl-aqua-800', defaultEmoji: '✨' },
];
