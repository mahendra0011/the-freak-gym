import type { Metadata } from "next";
import Link from "next/link";
import { site } from "@/data/site";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description:
    "How The Freak Gym, Jabalpur collects and uses the information you submit through our website.",
};

export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-3xl px-4 pt-32 pb-24 md:px-6">
      <Link
        href="/"
        className="font-accent text-xs font-bold tracking-widest text-[#0a8cff] uppercase hover:underline"
      >
        ← Back to home
      </Link>
      <h1 className="mt-6 font-display text-5xl uppercase text-white md:text-6xl">
        Privacy Policy
      </h1>
      <p className="mt-3 text-sm text-[#8a96a3]">
        Last updated: {new Date().getFullYear()}
      </p>

      <div className="mt-10 space-y-6 text-sm leading-relaxed text-white/75">
        <p>
          THE FREAK GYM (&quot;we&quot;, &quot;us&quot;) respects your privacy. This
          page explains what information we collect through{" "}
          <span className="text-white">thefreakgym.in</span> and how we use it.
        </p>

        <h2 className="font-display text-2xl uppercase text-white">
          Information we collect
        </h2>
        <p>
          When you submit the free-trial or contact form, we collect your name,
          phone number, fitness goal and any optional message you write. We do
          not collect payment information on this website.
        </p>

        <h2 className="font-display text-2xl uppercase text-white">How we use it</h2>
        <p>
          Your details are used only to contact you about your trial, membership,
          offers or queries. We may store submissions in a private Google Sheet
          accessible to the gym team. We do not sell your data.
        </p>

        <h2 className="font-display text-2xl uppercase text-white">Analytics</h2>
        <p>
          We may use Google Analytics to understand how visitors use the site
          (pages viewed, buttons clicked). This data is aggregated and does not
          personally identify you.
        </p>

        <h2 className="font-display text-2xl uppercase text-white">Cookies</h2>
        <p>
          We use local storage to remember small preferences such as language and
          a dismissed offer popup. You can clear these from your browser settings.
        </p>

        <h2 className="font-display text-2xl uppercase text-white">Your choices</h2>
        <p>
          You can ask us to delete your submitted details at any time by calling
          or messaging us on {site.phone}.
        </p>

        <h2 className="font-display text-2xl uppercase text-white">Contact</h2>
        <p>
          {site.address}
          <br />
          Phone / WhatsApp: {site.phone}
        </p>
      </div>
    </main>
  );
}
