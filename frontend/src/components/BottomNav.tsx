'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { buildRouteHref, TAB_LIST, TABS } from '../lib/routes';

export function BottomNav() {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // Inside a trackable chat on `/`, the Discord composer bar replaces the bottom nav
  if (pathname === TABS.logs.href && searchParams.get('t')) {
    return null;
  }

  const date = searchParams.get('date') ?? undefined;
  const week = searchParams.get('week') ?? undefined;

  return (
    <nav
      aria-label="Primary navigation"
      className="fixed bottom-[calc(1rem+env(safe-area-inset-bottom))] left-1/2 z-40 w-[calc(100%-2rem)] max-w-[408px] -translate-x-1/2 rounded-full border border-pearl-aqua-100/90 bg-white/95 p-1.5 shadow-[0_10px_32px_rgba(16,35,35,0.10)] backdrop-blur-md"
    >
      <div className="grid grid-cols-4 items-center gap-1">
        {TAB_LIST.map((tab) => {
          const isActive =
            tab.href === '/'
              ? pathname === '/'
              : pathname === tab.href || pathname.startsWith(`${tab.href}/`);

          return (
            <Link
              key={tab.href}
              href={buildRouteHref(tab.href, { date, week })}
              scroll={false}
              className={`rounded-full py-2.5 text-center text-[13px] font-bold transition ${
                isActive
                  ? 'bg-pearl-aqua-900 text-white shadow-xs'
                  : 'text-pearl-aqua-700/80 hover:text-pearl-aqua-900'
              }`}
            >
              {tab.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
