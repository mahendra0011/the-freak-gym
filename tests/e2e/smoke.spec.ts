import { expect, test } from "@playwright/test";

test("home page loads with brand + APK button", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle(/FREAK GYM/i);
  await expect(page.getByRole("link", { name: /download apk/i }).first()).toBeVisible();
});

test("auth page offers Email + Password and Phone OTP (SMS) only", async ({ page }) => {
  await page.goto("/auth");
  await expect(page.getByRole("tab", { name: /email \+ password/i })).toBeVisible();
  await expect(page.getByRole("tab", { name: /phone otp \(sms\)/i })).toBeVisible();
  await expect(page.getByRole("tab", { name: /email otp/i })).toHaveCount(0);
  // Email + Password is the default tab with the password form.
  await expect(page.getByPlaceholder(/you@example\.com/i)).toBeVisible();
  await page.getByRole("tab", { name: /phone otp \(sms\)/i }).click();
  await expect(page.getByRole("button", { name: /send sms code/i })).toBeVisible();
});

test("email signup requires email verification OTP before sign-in", async ({ page }) => {
  test.skip(process.env.NODE_ENV === "production", "dev verification code only");
  const email = `verify-test-${Date.now()}@example.com`;
  await page.goto("/auth");
  await page.getByRole("button", { name: /create an account/i }).click();
  await page.getByLabel(/full name/i).fill("Verify Test");
  await page.getByPlaceholder(/you@example\.com/i).fill(email);
  await page.getByLabel(/password/i).first().fill("TestPass123");
  await page.getByRole("button", { name: /create account/i }).click();
  await expect(page.getByText(/verify your email/i)).toBeVisible({ timeout: 30_000 });
  const devCodeText = await page.getByText(/verification code:/i).innerText();
  const code = devCodeText.match(/\d{6}/)?.[0];
  expect(code, "dev verification code shown").toBeTruthy();
  await page.getByPlaceholder(/6-digit code/i).fill(code!);
  await page.getByRole("button", { name: /verify & sign in/i }).click();
  await expect(page).toHaveURL(/\/(dashboard|member\/dashboard|owner)/, { timeout: 30_000 });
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
