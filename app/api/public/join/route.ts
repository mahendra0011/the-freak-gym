import { NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { and, asc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb, withTenant } from "@/lib/db/client";
import { gyms, leads, members, membershipPlans, users } from "@/lib/db/schema";
import { clientKey, rateLimited } from "@/lib/auth/rate-limit";
import { todayIST } from "@/lib/os/membership";

export const runtime = "nodejs";

const joinSchema = z.object({
  name: z.string().min(2, "Enter your full name"),
  phone: z.string().regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit mobile number"),
  email: z.string().email("Enter a valid email address"),
  dob: z.string().min(8, "Select date of birth"),
  gender: z.enum(["male", "female", "other"]),
  address: z.string().min(3, "Enter your address"),
  emergencyName: z.string().min(2, "Enter emergency contact name"),
  emergencyPhone: z.string().regex(/^[6-9]\d{9}$/, "Enter valid emergency phone"),
  emergencyRelation: z.string().optional(),
  bloodGroup: z.string().optional(),
  goal: z.string().min(2, "Select your fitness goal"),
  medicalNotes: z.string().optional(),
  timing: z.string().optional(),
  planId: z.string().min(1, "Select a membership plan"),
  planName: z.string().optional(),
  startDate: z.string().optional(),
  totalAmount: z.coerce.number().min(0),
  paidAmount: z.coerce.number().min(1, "Enter paid amount"),
  paidAt: z.string().optional(),
  utr: z.string().trim().min(6, "Enter valid UTR / Transaction ID").max(40),
  paymentApp: z.string().optional(),
  proofDataUrl: z
    .string()
    .max(6_000_000)
    .optional(),
  qrSource: z.string().max(60).optional(),
  consent: z.boolean().refine((v) => v, "Consent is required"),
  website: z.string().optional(), // honeypot (filled = bot)
});

async function uploadToCloudinaryIfConfigured(dataUrl: string): Promise<string | null> {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
  const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();
  if (!cloudName || !apiKey || !apiSecret) return null;

  try {
    const timestamp = Math.floor(Date.now() / 1000);
    const folder = "freak-gym/join-proofs";
    const sigBase = `folder=${folder}&timestamp=${timestamp}${apiSecret}`;
    const signature = createHash("sha1").update(sigBase).digest("hex");
    const form = new FormData();
    form.set("file", dataUrl);
    form.set("api_key", apiKey);
    form.set("timestamp", String(timestamp));
    form.set("folder", folder);
    form.set("signature", signature);
    const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/${dataUrl.startsWith("data:application/pdf") ? "raw" : "image"}/upload`, {
      method: "POST",
      body: form,
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return null;
    const json = (await res.json().catch(() => ({}))) as { secure_url?: string };
    return json.secure_url ?? null;
  } catch {
    return null;
  }
}

export async function POST(req: Request) {
  try {
    if (rateLimited(`public-join:${clientKey(req)}`, 15, 10 * 60_000)) {
      return NextResponse.json({ ok: false, error: "Bahut zyada requests. 10 minute baad try karein." }, { status: 429 });
    }
    const body = await req.json();
    const parsed = joinSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: parsed.error.issues[0]?.message ?? "Please check your application details." },
        { status: 400 }
      );
    }

    if (parsed.data.website) {
      return NextResponse.json({ ok: true, appNo: "APP-OK" });
    }

    const db = getDb();
    if (!db) {
      return NextResponse.json(
        { ok: false, error: "Service unavailable right now. Please contact gym reception." },
        { status: 503 }
      );
    }

    const [gym] = await db.select({ id: gyms.id }).from(gyms).orderBy(asc(gyms.createdAt)).limit(1);
    if (!gym) {
      return NextResponse.json({ ok: false, error: "Gym not configured yet." }, { status: 404 });
    }

    const d = parsed.data;
    const normEmail = d.email.trim().toLowerCase();

    // Real plan id bheja hai to plan exist + active hona chahiye (retired plan
    // par payment lena band). Static fallback ids ("monthly" etc.) allowed hain.
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(d.planId)) {
      const [planOk] = await db
        .select({ id: membershipPlans.id })
        .from(membershipPlans)
        .where(
          and(
            eq(membershipPlans.id, d.planId),
            eq(membershipPlans.gymId, gym.id),
            eq(membershipPlans.active, true)
          )
        )
        .limit(1);
      if (!planOk) {
        return NextResponse.json(
          { ok: false, error: "Selected plan is no longer available. Please choose another plan." },
          { status: 422 }
        );
      }
    }

    // Duplicate phone: block normal users, but let an existing QR application that
    // needs correction (or is payment-pending) resubmit without creating a new one.
    const [existingUser] = await db.select({ id: users.id }).from(users).where(eq(users.phone, d.phone)).limit(1);
    let resubmit: { memberId: string; userId: string; appNo: string; cf: Record<string, string> } | null = null;
    if (existingUser) {
      const [m] = await db
        .select({ id: members.id, status: members.status, customFieldsJson: members.customFieldsJson })
        .from(members)
        .where(and(eq(members.gymId, gym.id), eq(members.userId, existingUser.id)))
        .limit(1);
      const cf = (m?.customFieldsJson as Record<string, string> | null) ?? {};
      if (
        m &&
        (cf.applicationStatus === "need_correction" ||
          cf.applicationStatus === "payment_pending" ||
          cf.applicationStatus === "rejected")
      ) {
        resubmit = { memberId: m.id, userId: existingUser.id, appNo: cf.appNo || m.id.slice(0, 8), cf };
      } else {
        return NextResponse.json(
          { ok: false, error: "This phone number is already registered. Please Login to Dashboard or track your status." },
          { status: 409 }
        );
      }
    }

    const [dupEmail] = await db
      .select({ id: users.id })
      .from(users)
      .where(and(sql`lower(${users.email}) = ${normEmail}`, existingUser ? sql`${users.id} <> ${existingUser.id}` : sql`true`))
      .limit(1);
    if (dupEmail) {
      return NextResponse.json(
        { ok: false, error: "This email is already registered. Please Login to Dashboard." },
        { status: 409 }
      );
    }

    // Check duplicate UTR across pending/existing join requests (own resubmission excluded)
    const dupUtrRows = await db
      .select({ id: members.id })
      .from(members)
      .where(
        and(
          eq(members.gymId, gym.id),
          sql`${members.customFieldsJson}->>'utr' = ${d.utr}`,
          resubmit ? sql`${members.id} <> ${resubmit.memberId}` : sql`true`
        )
      )
      .limit(1);
    if (dupUtrRows.length > 0) {
      return NextResponse.json(
        { ok: false, error: "This UTR / Transaction ID has already been submitted." },
        { status: 409 }
      );
    }

    let proofUrl: string | null = null;
    if (d.proofDataUrl) {
      // UI "attached ✓" dikha sakta hai, isliye silently drop mat karo.
      if (!/^data:(image\/(png|jpeg|webp|avif)|application\/pdf);base64,/i.test(d.proofDataUrl)) {
        return NextResponse.json(
          { ok: false, error: "Payment proof image (PNG/JPEG/WebP) ya PDF hona chahiye. Kripya dobara upload karein." },
          { status: 400 }
        );
      }
      proofUrl = (await uploadToCloudinaryIfConfigured(d.proofDataUrl)) ?? d.proofDataUrl;
    }

    // Resubmission after "need correction" / payment pending: update the same application.
    const rs = resubmit;
    if (rs) {
      await withTenant(gym.id, async (tx) => {
        await tx
          .update(users)
          .set({ name: d.name.trim(), email: normEmail, dob: d.dob, gender: d.gender })
          .where(eq(users.id, rs.userId));
        await tx
          .update(members)
          .set({
            // Rejected application "blocked" hoti hai - resubmission pending queue me wapas aani chahiye.
            status: "trial",
            emergencyContactJson: {
              name: d.emergencyName.trim(),
              phone: d.emergencyPhone,
              relation: d.emergencyRelation?.trim() || "Family",
            },
            medicalFlagsJson: { conditions: d.medicalNotes?.trim() || "" },
            customFieldsJson: {
              ...rs.cf,
              applicationStatus: "pending_approval",
              correctionNote: "",
              rejectionReason: "",
              trainingType: d.goal,
              address: d.address.trim(),
              bloodGroup: d.bloodGroup ?? "",
              timing: d.timing ?? "",
              joinPlanId: d.planId,
              joinPlanName: d.planName ?? rs.cf.joinPlanName ?? "Membership Plan",
              startDate: d.startDate || todayIST(),
              totalAmount: String(d.totalAmount),
              paidAmount: String(d.paidAmount),
              utr: d.utr,
              paymentApp: d.paymentApp ?? "UPI",
              proofUrl: proofUrl ?? rs.cf.proofUrl ?? "",
              paidAt: d.paidAt || todayIST(),
              consentAt: new Date().toISOString(),
              consentVersion: "v1",
              submittedAt: new Date().toISOString(),
            },
            updatedAt: new Date(),
          })
          .where(eq(members.id, rs.memberId));
      });
      try {
        const { notifyGymTeam } = await import("@/lib/os/notifications");
        await notifyGymTeam(gym.id, { title: "Membership application resubmitted", body: `${d.name.trim()} · correction ke baad review ke liye` });
      } catch {
        /* notification best-effort */
      }
      return NextResponse.json({ ok: true, appNo: rs.appNo, resubmitted: true });
    }

    const year = todayIST().slice(0, 4);
    const rand = Math.floor(1000 + Math.random() * 9000);
    const appNo = `APP-${year}-${rand}`;

    const result = await withTenant(gym.id, async (tx) => {
      // Resolve plan name from DB if valid UUID
      let resolvedPlanName = d.planName ?? "Selected Plan";
      const uuidOk = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(d.planId);
      if (uuidOk) {
        const [p] = await tx
          .select({ name: membershipPlans.name })
          .from(membershipPlans)
          .where(and(eq(membershipPlans.id, d.planId), eq(membershipPlans.gymId, gym.id)))
          .limit(1);
        if (p) resolvedPlanName = p.name;
      }

      const [createdUser] = await tx
        .insert(users)
        .values({
          gymId: gym.id,
          name: d.name.trim(),
          phone: d.phone,
          email: normEmail,
          gender: d.gender,
          dob: d.dob,
          role: "member",
        })
        .returning({ id: users.id });

      const [createdMember] = await tx
        .insert(members)
        .values({
          gymId: gym.id,
          userId: createdUser.id,
          memberCode: appNo,
          status: "trial",
          joinedOn: d.startDate && /^\d{4}-\d{2}-\d{2}$/.test(d.startDate) ? d.startDate : todayIST(),
          source: "self-signup",
          emergencyContactJson: {
            name: d.emergencyName.trim(),
            phone: d.emergencyPhone,
            relation: d.emergencyRelation?.trim() || "Family",
          },
          medicalFlagsJson: {
            conditions: d.medicalNotes?.trim() || "",
          },
          customFieldsJson: {
            appNo,
            applicationStatus: "pending_approval",
            trainingType: d.goal,
            address: d.address.trim(),
            bloodGroup: d.bloodGroup ?? "",
            timing: d.timing ?? "",
            joinPlanId: d.planId,
            joinPlanName: resolvedPlanName,
            startDate: d.startDate || todayIST(),
            totalAmount: String(d.totalAmount),
            paidAmount: String(d.paidAmount),
            utr: d.utr,
            paymentApp: d.paymentApp ?? "UPI",
            proofUrl: proofUrl ?? "",
            qrSource: d.qrSource || "qr",
            paidAt: d.paidAt || todayIST(),
            consentAt: new Date().toISOString(),
            consentVersion: "v1",
            submittedAt: new Date().toISOString(),
          },
          notes: `QR Join Request (${appNo}) · ${resolvedPlanName} · UTR: ${d.utr}`,
        })
        .returning({ id: members.id });

      // If lead with same phone exists, mark joined
      await tx
        .update(leads)
        .set({ stage: "joined" })
        .where(and(eq(leads.gymId, gym.id), eq(leads.phone, d.phone)));

      return { memberId: createdMember.id, appNo };
    });

    try {
      const { notifyGymTeam } = await import("@/lib/os/notifications");
      await notifyGymTeam(gym.id, { title: "New membership request", body: `${d.name.trim()} · ₹${d.paidAmount} paid · approval pending` });
    } catch {
      /* notification best-effort */
    }
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    console.error("[public/join] failed", err);
    return NextResponse.json(
      { ok: false, error: "Could not submit your application. Please try again." },
      { status: 500 }
    );
  }
}
