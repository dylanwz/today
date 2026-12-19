export function DashboardSkeleton() {
  return (
    <div className="space-y-3.5">
      <div className="h-10 animate-pulse rounded-full bg-white" />

      <div className="space-y-3 rounded-[24px] border border-pearl-aqua-100 bg-white p-4">
        <div className="h-3.5 w-20 animate-pulse rounded-full bg-pearl-aqua-100" />
        <div className="space-y-2 pl-3">
          <div className="h-7 w-full animate-pulse rounded-xl bg-pearl-aqua-50" />
          <div className="h-7 w-4/5 animate-pulse rounded-xl bg-pearl-aqua-50" />
          <div className="h-7 w-3/4 animate-pulse rounded-xl bg-pearl-aqua-50" />
        </div>
        <div className="h-3.5 w-24 animate-pulse rounded-full bg-pearl-aqua-100 pt-2" />
        <div className="space-y-2 pl-3">
          <div className="h-7 w-2/3 animate-pulse rounded-xl bg-pearl-aqua-50" />
        </div>
      </div>
    </div>
  );
}
