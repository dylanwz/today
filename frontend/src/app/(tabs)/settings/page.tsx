import Link from 'next/link';

export default function SettingsPage() {
  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-[24px] font-extrabold tracking-tight text-pearl-aqua-900">Settings</h2>
        <p className="text-xs font-medium text-pearl-aqua-700/80">
          Keyboard macros, gestures, and quick links
        </p>
      </div>

      <div className="rounded-[24px] border border-pearl-aqua-100 bg-white p-4 shadow-[0_4px_16px_rgba(16,35,35,0.04)]">
        <p className="text-[11px] font-extrabold uppercase tracking-wider text-royal-gold-700">
          Web Macros & Gestures
        </p>
        <div className="mt-3 space-y-2.5 text-xs font-medium text-pearl-aqua-800">
          <div className="flex items-center justify-between gap-2">
            <span>Toggle Directory ↔ Active Chat</span>
            <kbd className="rounded-lg bg-pearl-aqua-50 px-2 py-1 font-mono text-[11px] font-bold text-pearl-aqua-900">
              ⌘\ or [ / ]
            </kbd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span>Jump to Directory & search trackables</span>
            <kbd className="rounded-lg bg-pearl-aqua-50 px-2 py-1 font-mono text-[11px] font-bold text-pearl-aqua-900">
              ⌘K
            </kbd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span>Open New entry in active channel</span>
            <kbd className="rounded-lg bg-pearl-aqua-50 px-2 py-1 font-mono text-[11px] font-bold text-pearl-aqua-900">
              N
            </kbd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span>Filter channel entries (text, date, flags)</span>
            <kbd className="rounded-lg bg-pearl-aqua-50 px-2 py-1 font-mono text-[11px] font-bold text-pearl-aqua-900">
              /
            </kbd>
          </div>
          <div className="flex items-center justify-between gap-2 border-t border-pearl-aqua-100 pt-2.5">
            <span>Mobile swipe gesture</span>
            <span className="font-bold text-pearl-aqua-900">Swipe left / right</span>
          </div>
        </div>
      </div>

      <div className="rounded-[24px] border border-pearl-aqua-100 bg-white p-4 shadow-[0_4px_16px_rgba(16,35,35,0.04)]">
        <p className="text-[11px] font-extrabold uppercase tracking-wider text-powder-blue-600">
          All-Day Feed
        </p>
        <p className="mt-1 text-xs font-medium text-pearl-aqua-700/80">
          View all entries logged across every trackable on a single date.
        </p>
        <Link
          href="/log"
          className="mt-3 inline-block rounded-full bg-pearl-aqua-900 px-4 py-2 text-xs font-bold text-white transition hover:bg-pearl-aqua-800"
        >
          Open Daily Log Feed
        </Link>
      </div>
    </section>
  );
}
