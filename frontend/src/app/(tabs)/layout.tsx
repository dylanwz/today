import { Suspense, type ReactNode } from 'react';
import { BottomNav } from '../../components/BottomNav';
import { BrandHeader } from '../../components/BrandHeader';
import { DatePickerButton } from '../../components/DatePickerButton';
import { TabsHeaderSlot } from '../../components/TabsHeaderSlot';
import { TAB_LIST } from '../../lib/routes';

function BottomNavFallback() {
  return (
    <div
      aria-hidden="true"
      className="fixed bottom-[calc(1rem+env(safe-area-inset-bottom))] left-1/2 z-40 w-[calc(100%-2rem)] max-w-[408px] -translate-x-1/2 rounded-full border border-pearl-aqua-100/90 bg-white/95 p-1.5 shadow-[0_10px_32px_rgba(16,35,35,0.10)] backdrop-blur-md"
    >
      <div className="grid grid-cols-4 items-center gap-1">
        {TAB_LIST.map((tab) => (
          <div
            key={tab.href}
            className="rounded-full py-2.5 text-center text-[13px] font-bold text-pearl-aqua-700/60"
          >
            {tab.label}
          </div>
        ))}
      </div>
    </div>
  );
}

export default function TabsLayout({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-[100dvh] flex-col bg-background text-pearl-aqua-900">
      <div className="mx-auto flex w-full max-w-[440px] flex-1 flex-col gap-4 px-5 pt-[calc(1.25rem+env(safe-area-inset-top))] pb-[calc(6.5rem+env(safe-area-inset-bottom))]">
        {/* Persistent header stays mounted across tabs, hides inside trackable chat */}
        <Suspense
          fallback={
            <BrandHeader
              action={
                <div className="h-10 w-10 rounded-full bg-jasmine-100" aria-hidden="true" />
              }
            />
          }
        >
          <TabsHeaderSlot>
            <BrandHeader action={<DatePickerButton />} />
          </TabsHeaderSlot>
        </Suspense>

        {children}
      </div>

      {/* Persistent floating bottom navigation bar */}
      <Suspense fallback={<BottomNavFallback />}>
        <BottomNav />
      </Suspense>
    </main>
  );
}
