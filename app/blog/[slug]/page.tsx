import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { posts, getPost } from "@/data/blog";

export function generateStaticParams() {
  return posts.map((post) => ({ slug: post.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const post = getPost(slug);
  if (!post) return { title: "Post not found" };
  return { title: post.title, description: post.excerpt };
}

export default async function BlogPost({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const post = getPost(slug);
  if (!post) notFound();

  return (
    <main className="mx-auto max-w-3xl px-4 pt-32 pb-24 md:px-6">
      <Link
        href="/blog"
        className="font-accent text-xs font-bold tracking-widest text-[#0a8cff] uppercase hover:underline"
      >
        ← All posts
      </Link>
      <span className="mt-6 block font-accent text-[11px] tracking-widest text-muted-foreground uppercase">
        {post.date} · {post.readMins} min read
      </span>
      <h1 className="mt-2 font-display text-4xl uppercase text-foreground md:text-6xl">
        {post.title}
      </h1>

      <div className="mt-8 space-y-5 text-base leading-relaxed text-muted-foreground">
        {post.body.map((p, i) => (
          <p key={i}>{p}</p>
        ))}
      </div>

      <div className="mt-12 rounded-2xl border border-[#0a8cff]/40 bg-card p-6">
        <p className="font-display text-2xl uppercase text-foreground">
          Ready to start?
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          Book a free trial at The Freak Gym, Sadar — meet our certified coaches.
        </p>
        <Link
          href="/#pricing"
          className="mt-4 inline-flex rounded-full bg-[#0a8cff] px-6 py-3 font-accent text-xs font-bold tracking-wider text-white uppercase hover:bg-[#0077e6]"
        >
          View Plans
        </Link>
      </div>
    </main>
  );
}
