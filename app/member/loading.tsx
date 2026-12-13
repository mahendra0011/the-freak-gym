export default function MemberLoading() {
  return (
    <div className="space-y-4">
      <div className="os-skeleton h-8 w-44 rounded-lg" />
      <div className="os-skeleton h-40 rounded-2xl" />
      <div className="grid grid-cols-2 gap-3">
        <div className="os-skeleton h-24 rounded-xl" />
        <div className="os-skeleton h-24 rounded-xl" />
      </div>
      <div className="os-skeleton h-52 rounded-xl" />
    </div>
  );
}
