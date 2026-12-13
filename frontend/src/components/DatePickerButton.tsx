'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { getTrailingDays, localTodayIso } from '../lib/dates';
import { buildRouteHref, TABS } from '../lib/routes';

export function DatePickerButton() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();

  const paramDate = searchParams.get('date');
  const paramWeek = searchParams.get('week');
  const tag = searchParams.get('tag');

  // On the home page, show the clean profile avatar circle matching the mockup
  if (pathname === TABS.today.href) {
    return (
      <Link
        href={TABS.tags.href}
        aria-label="Directory and profile"
        title="Directory"
        className="flex h-10 w-10 items-center justify-center rounded-full bg-floral-white-100 text-pearl-aqua-900 shadow-xs ring-1 ring-floral-white-200/80 transition hover:bg-floral-white-200"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          className="h-5 w-5"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="12" cy="8.5" r="3.2" />
          <path d="M5.5 19.2c1.4-2.8 3.9-4.2 6.5-4.2s5.1 1.4 6.5 4.2" />
        </svg>
      </Link>
    );
  }

  function handleChange(newDate: string) {
    if (!newDate) return;
    const today = localTodayIso();
    const currentWeekAnchor = paramWeek ?? paramDate ?? today;
    const windowDays = getTrailingDays(currentWeekAnchor, 7);
    const nextWeek = windowDays.some((d) => d.iso === newDate) ? currentWeekAnchor : newDate;

    const href = buildRouteHref(pathname, {
      date: newDate === today ? undefined : newDate,
      week: nextWeek === today && newDate === today ? undefined : nextWeek,
      tag: pathname === '/' ? tag : null,
    });
    router.push(href, { scroll: false });
  }

  return (
    <label
      className="relative flex h-10 w-10 cursor-pointer items-center justify-center overflow-hidden rounded-full bg-jasmine-100 text-sm font-extrabold text-jasmine-900 shadow-xs transition hover:bg-jasmine-200"
      title="Pick a date"
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        className="h-4.5 w-4.5 text-jasmine-900"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <rect x="3" y="4" width="18" height="18" rx="4" />
        <path d="M16 2v4M8 2v4M3 10h18" />
      </svg>
      <input
        type="date"
        value={paramDate ?? ''}
        onChange={(e) => handleChange(e.target.value)}
        aria-label="Choose date"
        className="absolute inset-0 cursor-pointer opacity-0"
      />
    </label>
  );
}
