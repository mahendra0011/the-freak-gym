import type { Metadata } from "next";
import LegalShell from "@/components/legal/LegalShell";
import { site } from "@/data/site";

export const metadata: Metadata = {
  title: "Terms & Conditions",
  description:
    "Terms and conditions for using The Freak Gym website, member app and gym services.",
};

export default function TermsPage() {
  return (
    <LegalShell title="Terms & Conditions">
      <p>
        By using thefreakgym.in, booking a free trial, or taking a membership at
        THE FREAK GYM, you agree to these terms.
      </p>

      <h2>Membership</h2>
      <p>
        Memberships are personal to the member and cannot be shared. The plan
        period, price, freeze allowance and benefits are the ones shown on your
        invoice at the time of joining. Some plans may be frozen or transferred
        only where the plan rules allow and with owner approval.
      </p>

      <h2>Payments</h2>
      <p>
        Membership fees, joining fees and personal-training fees are payable in
        advance. Online payments, when available, are processed by our payment
        gateway partner. Invoices are issued in INR.
      </p>

      <h2>Gym rules &amp; safety</h2>
      <p>
        Re-rack weights, use a towel, and follow trainer instructions on the gym
        floor. Entry may be denied if your dues are unpaid, your membership is
        expired or your behaviour puts other members at risk. You should
        consult a doctor before starting any exercise or nutrition programme;
        information on this website and in the member app is general guidance,
        not medical advice.
      </p>

      <h2>Accounts</h2>
      <p>
        You are responsible for keeping your login OTP and QR check-in code
        private. Do not share your QR code — attendance recorded under your
        account belongs to you.
      </p>

      <h2>Website content</h2>
      <p>
        Content, branding and photographs on this site belong to THE FREAK GYM.
        Prices and timings shown on the website may change; the displayed price
        at reception or on your invoice is final.
      </p>

      <h2>Contact</h2>
      <p>
        Questions about these terms? Call or WhatsApp {site.phone}.
        <br />
        {site.address}
      </p>
    </LegalShell>
  );
}
