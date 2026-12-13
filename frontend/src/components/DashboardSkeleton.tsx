export function DashboardSkeleton() {
  return (
    <div className="space-y-4">
      <div className="space-y-2 pt-1">
        <div className="h-3.5 w-24 animate-pulse rounded-full bg-pearl-aqua-100" />
        <div className="h-9 w-52 animate-pulse rounded-2xl bg-pearl-aqua-100" />
      </div>

      <div className="h-10 animate-pulse rounded-2xl bg-white" />

      <div className="flex items-center justify-between gap-4 pt-1">
        <div className="flex-1 space-y-2">
          <div className="flex gap-6">
            <div className="h-5 w-28 animate-pulse rounded-full bg-pearl-aqua-100" />
            <div className="h-5 w-16 animate-pulse rounded-full bg-pearl-aqua-100" />
          </div>
          <div className="h-[3px] w-full rounded-full bg-pearl-aqua-200" />
        </div>
        <div className="h-8 w-8 animate-pulse rounded-full bg-floral-white-100" />
      </div>

      <div className="grid grid-cols-2 gap-3.5 pt-1">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div
            key={i}
            className="h-[clamp(116px,16dvh,144px)] animate-pulse rounded-[26px] bg-white/85"
          />
        ))}
      </div>
    </div>
  );
}
