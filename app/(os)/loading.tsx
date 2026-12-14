export default function OsLoading() {
  return (
    <div className="space-y-4" aria-busy="true">
      <div className="h-9 w-56 animate-pulse rounded-lg bg-os-raised" />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="h-24 animate-pulse rounded-2xl bg-os-surface" />
        <div className="h-24 animate-pulse rounded-2xl bg-os-surface" />
        <div className="h-24 animate-pulse rounded-2xl bg-os-surface" />
        <div className="h-24 animate-pulse rounded-2xl bg-os-surface" />
      </div>
      <div className="h-72 animate-pulse rounded-2xl bg-os-surface" />
    </div>
  );
}
