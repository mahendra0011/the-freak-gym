import type { Metadata } from "next";
import LegalShell from "@/components/legal/LegalShell";
import { site } from "@/data/site";

export const metadata: Metadata = {
  title: "Cancellation & Refund Policy",
  description:
    "Cancellation, freeze and refund rules for memberships and services at The Freak Gym.",
};

export default function RefundPage() {
  return (
    <LegalShell title="Cancellation & Refund Policy">
      <p>
        This policy explains how cancellations, freezes and refunds are handled
        for memberships paid at THE FREAK GYM.
      </p>

      <h2>Cooling-off period</h2>
      <p>
        If you change your mind within <strong>3 days</strong> of paying and have
        not used the gym floor or a personal-training session, you can request a
        refund. Joining fees are non-refundable.
      </p>

      <h2>After the cooling-off period</h2>
      <p>
        Membership fees are generally non-refundable. If you need a break for
        medical or personal reasons, you can request a plan freeze instead —
        where your plan includes freeze days — and your end date is extended by
        the frozen period.
      </p>

      <h2>Duplicate or failed payments</h2>
      <p>
        If you were charged twice, or an online payment succeeded but your
        membership was not activated, contact us with your receipt or payment
        reference. Verified duplicate or failed charges are refunded to the
        original payment method, usually within 5–7 working days.
      </p>

      <h2>Refund method</h2>
      <p>
        Approved refunds are made through the same channel used for the payment
        (cash, UPI, card or payment gateway). Cash payments are refunded at
        reception against the original receipt.
      </p>

      <h2>How to request</h2>
      <p>
        Call or WhatsApp {site.phone}, or visit reception with your receipt.
        <br />
        {site.address}
      </p>
    </LegalShell>
  );
}
