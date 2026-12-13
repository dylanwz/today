export const TABS = {
  today: { key: 'today', href: '/', label: 'Today' },
  log: { key: 'log', href: '/log', label: 'Log' },
  stats: { key: 'stats', href: '/stats', label: 'Stats' },
  tags: { key: 'tags', href: '/tags', label: 'Tags' },
} as const;

export type TabKey = (typeof TABS)[keyof typeof TABS]['key'];
export type TabHref = (typeof TABS)[keyof typeof TABS]['href'];

export const TAB_LIST = Object.values(TABS);

export interface DateQueryState {
  date?: string;
  week?: string;
  tag?: string | null;
}

export function buildRouteHref(
  basePath: string,
  current: DateQueryState = {},
  patch: Partial<DateQueryState> = {}
): string {
  const next: DateQueryState = { ...current, ...patch };
  const params = new URLSearchParams();
  if (next.date) params.set('date', next.date);
  if (next.week && next.week !== next.date) params.set('week', next.week);
  if (next.tag) params.set('tag', next.tag);
  const qs = params.toString();
  return qs ? `${basePath}?${qs}` : basePath;
}
