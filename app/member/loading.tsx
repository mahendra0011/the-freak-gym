export default function MemberLoading() {
  return (
    <div className="space-y-4" aria-busy="true">
      <div className="h-8 w-40 animate-pulse rounded-lg bg-os-raised" />
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="h-24 animate-pulse rounded-2xl bg-os-surface" />
        <div className="h-24 animate-pulse rounded-2xl bg-os-surface" />
        <div className="h-24 animate-pulse rounded-2xl bg-os-surface" />
      </div>
      <div className="h-48 animate-pulse rounded-2xl bg-os-surface" />
      <div className="h-32 animate-pulse rounded-2xl bg-os-surface" />
    </div>
  );
}
