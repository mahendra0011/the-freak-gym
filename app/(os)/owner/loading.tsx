export default function OwnerLoading() {
  return (
    <div className="mx-auto max-w-7xl animate-pulse space-y-5">
      <div className="h-9 w-56 rounded-lg bg-white/[0.05]" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        {Array.from({ length: 6 }).map((_, i) => (
          <div
            key={i}
            className="h-[104px] rounded-xl border border-white/[0.06] bg-white/[0.025]"
          />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="h-[320px] rounded-xl border border-white/[0.06] bg-white/[0.025] lg:col-span-2" />
        <div className="h-[320px] rounded-xl border border-white/[0.06] bg-white/[0.025]" />
      </div>
    </div>
  );
}
