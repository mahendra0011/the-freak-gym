import type { Metadata } from "next";
import LegalShell from "@/components/legal/LegalShell";
import { site } from "@/data/site";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description:
    "How The Freak Gym, Jabalpur collects and uses the information you submit through our website.",
};

export default function PrivacyPage() {
  return (
    <LegalShell title="Privacy Policy">
      <p>
        THE FREAK GYM (&quot;we&quot;, &quot;us&quot;) respects your privacy. This
        page explains what information we collect through{" "}
        <span className="text-foreground">thefreakgym.in</span> and how we use it.
      </p>

      <h2>Information we collect</h2>
      <p>
        When you submit the free-trial or contact form, we collect your name,
        phone number, fitness goal and any optional message you write. When you
        create a member account we also store the email address or phone number
        you sign in with, and the fitness details you add to your profile. We
        do not store card numbers on this website.
      </p>

      <h2>How we use it</h2>
      <p>
        Your details are used only to contact you about your trial, membership,
        offers or queries, and to run your gym account. We do not sell your
        data.
      </p>

      <h2>Payments</h2>
      <p>
        Online payments, when enabled, are processed by Razorpay. We receive
        only the payment status and reference ID — never your full card or UPI
        credentials.
      </p>

      <h2>Analytics</h2>
      <p>
        We may use privacy-friendly analytics to understand how visitors use the
        site (pages viewed, buttons clicked). This data is aggregated and does
        not personally identify you.
      </p>

      <h2>Cookies</h2>
      <p>
        We use cookies and local storage to remember small preferences such as
        theme and language. You can clear these from your browser settings.
      </p>

      <h2>Your choices</h2>
      <p>
        You can ask us to delete your submitted details at any time by calling
        or messaging us on {site.phone}.
      </p>

      <h2>Contact</h2>
      <p>
        {site.address}
        <br />
        Phone / WhatsApp: {site.phone}
      </p>
    </LegalShell>
  );
}
