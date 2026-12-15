export default function EmptyState({
  title = "No data yet",
  description = "Records will appear here once added.",
}: {
  title?: string;
  description?: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-os-line bg-os-inset/40 px-6 py-10 text-center">
      <img
        src="/images/generated/empty-state-gym.jpg"
        alt={title}
        className="h-24 w-24 rounded-2xl object-cover ring-1 ring-os-accent/25"
      />
      <h3 className="mt-3 text-sm font-semibold text-os-text">{title}</h3>
      <p className="mt-1 max-w-xs text-xs text-os-muted">{description}</p>
    </div>
  );
}
