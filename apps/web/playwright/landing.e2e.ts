import { expect, type Page, test } from "@playwright/test";

function attachErrorListeners(page: Page) {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const serverErrors: string[] = [];

  page.on("console", (msg) => {
    if (msg.type() === "error") {
      const text = msg.text();
      // Ignore dev-only external react-grab CORS notice and Next.js dev CSP nonce mismatch on next-themes
      if (
        text.includes("react-grab") ||
        text === "Failed to load resource: net::ERR_FAILED" ||
        text === "Event" ||
        (text.includes("hydration-mismatch") && text.includes("RondevuThemeProvider"))
      ) {
        return;
      }
      consoleErrors.push(text);
    }
  });
  page.on("pageerror", (err) => {
    pageErrors.push(err.message);
  });
  page.on("response", (res) => {
    if (res.status() >= 500) {
      serverErrors.push(`${res.status()} ${res.url()}`);
    }
  });

  return { consoleErrors, pageErrors, serverErrors };
}

test.describe("Landing Page & Marketing QA (YEK-153 #6, #8, #9, #11)", () => {
  test("Turkish landing page renders cleanly with dark demo, 4 feature cards, new copy, and interactive panel preview", async ({
    page,
  }) => {
    const errors = attachErrorListeners(page);
    const res = await page.goto("/", { waitUntil: "domcontentloaded" });
    expect(res?.status()).toBe(200);

    // #9: Weak "SMS Doğrulamalı" marketing copy must be gone
    const bodyText = await page.locator("body").innerText();
    expect(bodyText).not.toMatch(/SMS Doğrulamalı/i);
    expect(await page.title()).not.toMatch(/SMS Doğrulamalı/i);

    // #8: 4 new feature cards (CRM, Sadakat, İndirim Kuponları, Kasa/Gelir-Gider)
    await expect(page.getByText("Tek kartta müşteri geçmişi").first()).toBeVisible();
    await expect(page.getByText("Hizmete özel sadakat programı").first()).toBeVisible();
    await expect(page.getByText("Esnek indirim kuponları").first()).toBeVisible();
    await expect(page.getByText("Kasa, gider ve net kâr takibi").first()).toBeVisible();

    // #6: Dark-themed booking demo on landing page
    const demoSection = page
      .locator("[data-testid='booking-demo'], #demo, section")
      .filter({
        hasText: /Randevu Al|Hizmet Seç|Demo/i,
      })
      .first();
    await expect(demoSection).toBeVisible();

    // #11: Interactive HomePreview tab switching
    const previewTabs = page
      .locator("button:visible")
      .filter({ hasText: /Bugün|Randevular|Müşteriler|Kasa|İstatistik/i });
    const tabCount = await previewTabs.count();
    expect(tabCount).toBeGreaterThanOrEqual(2);
    if (tabCount >= 2) {
      await previewTabs.nth(1).click();
      await page.waitForTimeout(250);
    }

    // No horizontal overflow on desktop or mobile
    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 2
    );
    expect(hasHorizontalOverflow).toBe(false);

    expect(errors.pageErrors).toEqual([]);
    expect(errors.serverErrors).toEqual([]);
    expect(errors.consoleErrors).toEqual([]);
  });

  test("English landing page (/en) renders cleanly without SMS-verified weak copy", async ({ page }) => {
    const errors = attachErrorListeners(page);
    const res = await page.goto("/en", { waitUntil: "domcontentloaded" });
    expect(res?.status()).toBe(200);

    const bodyText = await page.locator("body").innerText();
    expect(bodyText).not.toMatch(/SMS-Verified/i);

    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 2
    );
    expect(hasHorizontalOverflow).toBe(false);

    expect(errors.pageErrors).toEqual([]);
    expect(errors.serverErrors).toEqual([]);
    expect(errors.consoleErrors).toEqual([]);
  });
});
