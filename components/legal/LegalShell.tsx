import Link from "next/link";

export default function LegalShell({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <main className="mx-auto max-w-3xl px-4 pt-32 pb-24 md:px-6">
      <Link
        href="/"
        className="font-accent text-xs font-bold tracking-widest text-[#0a8cff] uppercase hover:underline"
      >
        ← Back to home
      </Link>
      <h1 className="mt-6 font-display text-5xl uppercase text-foreground md:text-6xl">
        {title}
      </h1>
      <p className="mt-3 text-sm text-muted-foreground">
        Last updated: {new Date().getFullYear()}
      </p>

      <div className="mt-10 space-y-6 text-sm leading-relaxed text-muted-foreground [&_h2]:font-display [&_h2]:text-2xl [&_h2]:uppercase [&_h2]:text-foreground [&_strong]:text-foreground">
        {children}
      </div>
    </main>
  );
}
