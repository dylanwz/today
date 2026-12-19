export const TABS = {
  logs: { key: 'logs', href: '/', label: 'Logs' },
  insights: { key: 'insights', href: '/stats', label: 'Insights' },
  setup: { key: 'setup', href: '/tags', label: 'Set-up' },
  settings: { key: 'settings', href: '/settings', label: 'Settings' },
} as const;

export type TabKey = (typeof TABS)[keyof typeof TABS]['key'];
export type TabHref = (typeof TABS)[keyof typeof TABS]['href'];

export const TAB_LIST = Object.values(TABS);

export interface DateQueryState {
  date?: string;
  week?: string;
  tag?: string | null;
  t?: string | null;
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
  if (next.t) params.set('t', next.t);
  const qs = params.toString();
  return qs ? `${basePath}?${qs}` : basePath;
}
