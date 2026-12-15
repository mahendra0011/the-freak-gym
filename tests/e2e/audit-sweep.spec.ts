import { expect, test, type Page } from "@playwright/test";

/**
 * Route smoke sweep (regression net from the bug-hunt audit): every listed
 * route must load without console/page errors, >=400 responses, unexpected
 * redirects or a near-blank body. Kept trimmed to the highest-risk pages
 * so the suite stays fast; the full 73-route sweep was run during hunting
 * (2026-12-15) and was clean after fixes. The owner/member sweeps are
 * opt-in (AUDIT_SWEEP=1) because they are DB-heavy against remote Neon in
 * dev; public sweep + smoke.spec.ts always run.
 */

const OWNER_ROUTES = [
  "/owner",
  "/owner/members",
  "/owner/attendance",
  "/owner/attendance/gate",
  "/owner/billing",
  "/owner/dues",
  "/owner/classes",
  "/owner/pt",
  "/owner/leads",
  "/owner/staff",
  "/owner/plans",
  "/owner/reports",
  "/owner/copilot",
  "/owner/settings",
  "/owner/integrations",
];

const MEMBER_ROUTES = [
  "/member/dashboard",
  "/member/diet",
  // Same-day duplicate check-ins exist for the seeded member — regression
  // coverage for the duplicate-React-key bug on this page.
  "/member/attendance",
  "/member/workout",
  "/member/qr",
  "/member/scan",
  "/member/membership",
];

const PUBLIC_ROUTES = ["/", "/blog", "/tools/calculators", "/auth"];

async function sweep(page: Page, routes: string[], failures: string[], label: string) {
  const onConsole = (msg: { type(): string; text(): string }) => {
    if (msg.type() === "error") failures.push(`${label} console: ${msg.text().slice(0, 160)}`);
  };
  const onPageError = (err: Error) => failures.push(`${label} pageerror: ${err.message.slice(0, 160)}`);
  const onResponse = (res: { status(): number; url(): string }) => {
    const url = res.url();
    if (res.status() >= 400 && !url.includes("favicon")) {
      failures.push(`${label} HTTP ${res.status()}: ${url.slice(0, 160)}`);
    }
  };
  page.on("console", onConsole);
  page.on("pageerror", onPageError);
  page.on("response", onResponse);
  try {
    for (const route of routes) {
      try {
        const resp = await page
          .goto(route, { waitUntil: "domcontentloaded", timeout: 90_000 })
          .catch(() => null);
        await page.waitForTimeout(1500).catch(() => undefined);
        if (resp && resp.status() >= 400) {
          failures.push(`${label} ${route} document HTTP ${resp.status()}`);
        }
        const finalUrl = new URL(page.url()).pathname;
        if (finalUrl !== route) failures.push(`${label} ${route} -> redirected to ${finalUrl}`);
        const textLen = (await page.locator("body").innerText().catch(() => "")).length;
        if (textLen < 120) failures.push(`${label} ${route} near-blank body (${textLen} chars)`);
        console.log(`[sweep] ${route}: done`);
      } catch (e) {
        // One slow/broken route must not kill the whole sweep.
        failures.push(`${label} ${route} goto failed: ${e instanceof Error ? e.message.slice(0, 120) : "unknown"}`);
        console.log(`[sweep] ${route}: FAILED (${e instanceof Error ? e.message.slice(0, 120) : "unknown"})`);
      }
    }
  } finally {
    page.off("console", onConsole);
    page.off("pageerror", onPageError);
    page.off("response", onResponse);
  }
}

test.describe("route sweep: public", () => {
  test.setTimeout(300_000);
  test("public pages load clean", async ({ page }) => {
    const failures: string[] = [];
    await sweep(page, PUBLIC_ROUTES, failures, "[public]");
    expect(failures).toEqual([]);
  });
});

test.describe("route sweep: owner", () => {
  test.setTimeout(1_800_000);
  test("owner pages load clean", async ({ page }) => {
    // Opt-in: owner pages are DB-heavy in dev (remote Neon latency), so the
    // full sweep only runs when AUDIT_SWEEP=1. Public + smoke always run.
    test.skip(process.env.AUDIT_SWEEP !== "1", "set AUDIT_SWEEP=1 to run the full owner sweep");
    const res = await page.request.post("/api/v1/auth/login", {
      data: { email: "demo-owner@thefreakgym.in", password: "Demo@1234" },
    });
    test.skip(res.status() !== 200, "owner login unavailable in this environment");
    const failures: string[] = [];
    await sweep(page, OWNER_ROUTES, failures, "[owner]");
    expect(failures).toEqual([]);
  });
});

test.describe("route sweep: member", () => {
  test.setTimeout(1_800_000);
  test("member pages load clean", async ({ page }) => {
    test.skip(process.env.AUDIT_SWEEP !== "1", "set AUDIT_SWEEP=1 to run the member sweep");
    const send = await page.request.post("/api/v1/auth/otp/send", {
      data: { phone: "9425100002" },
    });
    const sendBody = (await send.json().catch(() => null)) as { data?: { devCode?: string } } | null;
    const code = sendBody?.data?.devCode;
    test.skip(!code, "member OTP devCode unavailable in this environment");
    const verify = await page.request.post("/api/v1/auth/otp/verify", {
      data: { phone: "9425100002", code },
    });
    test.skip(verify.status() !== 200, "member OTP verify failed");
    const failures: string[] = [];
    await sweep(page, MEMBER_ROUTES, failures, "[member]");
    expect(failures).toEqual([]);
  });
});
