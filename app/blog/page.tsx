import type { Metadata } from "next";
import Link from "next/link";
import { posts } from "@/data/blog";

export const metadata: Metadata = {
  title: "Fitness Blog",
  description:
    "Practical fitness, fat-loss and training guides for Jabalpur — from The Freak Gym, Sadar.",
};

export default function BlogIndex() {
  return (
    <main className="mx-auto max-w-4xl px-4 pt-32 pb-24 md:px-6">
      <Link
        href="/"
        className="font-accent text-xs font-bold tracking-widest text-[#0a8cff] uppercase hover:underline"
      >
        ← Back to home
      </Link>
      <span className="mt-6 block font-accent text-xs font-bold tracking-[0.25em] text-[#0a8cff] uppercase">
        THE FREAK GYM · BLOG
      </span>
      <h1 className="mt-2 font-display text-5xl uppercase text-foreground md:text-7xl">
        Train Smarter
      </h1>

      <div className="mt-12 space-y-4">
        {posts.map((post) => (
          <Link
            key={post.slug}
            href={`/blog/${post.slug}`}
            className="group block rounded-2xl border border-border bg-card p-6 transition hover:border-[#0a8cff]/50 md:p-8"
          >
            <span className="font-accent text-[11px] tracking-widest text-muted-foreground uppercase">
              {post.date} · {post.readMins} min read
            </span>
            <h2 className="mt-2 font-display text-3xl uppercase text-foreground transition group-hover:text-[#0a8cff] md:text-4xl">
              {post.title}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              {post.excerpt}
            </p>
          </Link>
        ))}
      </div>
    </main>
  );
}
