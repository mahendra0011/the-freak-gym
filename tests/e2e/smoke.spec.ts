import { expect, test } from "@playwright/test";

test("home page loads with brand + APK button", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle(/FREAK GYM/i);
  await expect(page.getByRole("link", { name: /download apk/i }).first()).toBeVisible();
});

test("auth page offers Email OTP login", async ({ page }) => {
  await page.goto("/auth");
  await page.getByRole("tab", { name: /email otp/i }).click();
  await expect(page.getByPlaceholder(/you@example\.com/i)).toBeVisible();
  await expect(page.getByRole("button", { name: /send code to email/i })).toBeVisible();
});

test("owner login lands on CRM dashboard", async ({ page }) => {
  const res = await page.request.post("/api/v1/auth/login", {
    data: { email: "demo-owner@thefreakgym.in", password: "Demo@1234" },
  });
  test.skip(res.status() !== 200, "demo owner login unavailable in this environment");
  await page.goto("/owner");
  await expect(page).toHaveURL(/\/owner$/);
  await expect(page.getByText(/needs attention/i).first()).toBeVisible({ timeout: 30_000 });
});

test("member pages require login (redirect to auth)", async ({ page }) => {
  await page.goto("/member/dashboard");
  await expect(page).toHaveURL(/\/auth/);
});
