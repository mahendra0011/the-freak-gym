const facts = [
  "4.8★ Rated on Google",
  "64+ Member Reviews",
  "Air-Conditioned Training Floor",
  "Open 6 Days a Week",
  "Sadar Main Road, Jabalpur",
  "Certified Personal Coaching",
];

export default function MarqueeBands() {
  const track = [...facts, ...facts];

  return (
    <div className="relative overflow-hidden border-y border-border bg-white dark:bg-card/50">
      <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-12 bg-gradient-to-r from-white to-transparent dark:from-background" />
      <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-12 bg-gradient-to-l from-white to-transparent dark:from-background" />

      <div className="animate-marquee flex w-max items-center gap-10 py-3.5">
        {track.map((fact, idx) => (
          <span
            key={`${fact}-${idx}`}
            className="flex shrink-0 items-center gap-2.5 text-xs font-medium text-muted-foreground"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-primary" />
            {fact}
          </span>
        ))}
      </div>
    </div>
  );
}
