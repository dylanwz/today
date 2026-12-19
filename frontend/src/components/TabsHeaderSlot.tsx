'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import type { ReactNode } from 'react';
import { TABS } from '../lib/routes';

interface Props {
  children: ReactNode;
}

/** Hides the global BrandHeader while viewing an individual trackable chat on `/`. */
export function TabsHeaderSlot({ children }: Props) {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  if (pathname === TABS.logs.href && searchParams.get('t')) {
    return null;
  }

  return <>{children}</>;
}
