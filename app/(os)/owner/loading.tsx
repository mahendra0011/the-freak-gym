export default function OwnerLoading() {
  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <div className="os-skeleton h-9 w-56 rounded-lg" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="os-skeleton h-[104px] rounded-xl" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="os-skeleton h-[320px] rounded-xl lg:col-span-2" />
        <div className="os-skeleton h-[320px] rounded-xl" />
      </div>
    </div>
  );
}
