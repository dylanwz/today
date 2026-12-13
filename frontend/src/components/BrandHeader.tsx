import type { ReactNode } from 'react';

interface Props {
  action?: ReactNode;
}

export function BrandHeader({ action }: Props) {
  return (
    <header className="flex items-center justify-between">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-floral-white-500 shadow-[0_4px_12px_rgba(255,195,0,0.32)]">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            className="h-5 w-5 text-pearl-aqua-950"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M5 13l4 4L19 7" />
          </svg>
        </div>
        <div>
          <h1 className="text-[21px] font-extrabold leading-none tracking-tight text-pearl-aqua-900">
            today
          </h1>
          <p className="mt-0.5 text-[11px] font-medium text-pearl-aqua-700/80">
            habits, one tap at a time
          </p>
        </div>
      </div>

      {action}
    </header>
  );
}
