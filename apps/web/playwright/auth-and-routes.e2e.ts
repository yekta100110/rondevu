import { expect, test } from "@playwright/test";

test.describe("Auth & Panel Route Smoke QA", () => {
  test("Login page renders cleanly with 0 console/server errors", async ({ page }) => {
    const pageErrors: string[] = [];
    const serverErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));
    page.on("response", (res) => {
      if (res.status() >= 500) serverErrors.push(`${res.status()} ${res.url()}`);
    });

    const res = await page.goto("/auth/login", { waitUntil: "domcontentloaded" });
    expect(res?.status()).toBe(200);
    await expect(page.locator("input[type='email'], input[name='email']").first()).toBeVisible();
    await expect(page.locator("input[type='password']").first()).toBeVisible();

    expect(pageErrors).toEqual([]);
    expect(serverErrors).toEqual([]);
  });

  test("Protected panel routes enforce auth redirect without 500 errors", async ({ page }) => {
    const serverErrors: string[] = [];
    page.on("response", (res) => {
      if (res.status() >= 500) serverErrors.push(`${res.status()} ${res.url()}`);
    });

    const protectedRoutes = [
      "/bugun",
      "/musteriler",
      "/musteriler/geri-bildirim",
      "/istatistik",
      "/kasa",
      "/settings/my-account/general",
      "/settings/my-account/profile",
      "/ekip",
    ];

    for (const route of protectedRoutes) {
      const res = await page.goto(route, { waitUntil: "domcontentloaded" });
      expect(res?.status()).toBeLessThan(500);
      await page.waitForURL(/\/(auth\/login|pricing|settings\/billing)/, { timeout: 15_000 });
    }

    expect(serverErrors).toEqual([]);
  });
});
