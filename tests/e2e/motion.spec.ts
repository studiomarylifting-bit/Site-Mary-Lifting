import { expect, test } from "@playwright/test";

test.describe("efeitos de rolagem e hover", () => {
  test("névoa fixa no pé da tela não bloqueia cliques e some no fim da página", async ({ page }) => {
    await page.goto("/");
    const blur = page.locator(".bottom-blur");
    await expect(blur).toHaveCSS("position", "fixed");
    await expect(blur).toHaveCSS("pointer-events", "none");
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect(blur).toHaveCSS("opacity", "0");
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(blur).toHaveCSS("opacity", "1");
  });

  test("blocos abaixo da dobra aparecem ao rolar", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator('[data-rv="0"]').first()).toBeAttached();
    const height = await page.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0; y <= height; y += 400) {
      await page.evaluate((top) => window.scrollTo(0, top), y);
      await page.waitForTimeout(40);
    }
    await expect(page.locator('[data-rv="0"]')).toHaveCount(0);
  });

});

test.describe("reduzir movimento", () => {
  test.use({ reducedMotion: "reduce" });
  test("nada fica escondido", async ({ page }) => {
    await page.goto("/");
    await page.waitForTimeout(500);
    await expect(page.locator("[data-rv]")).toHaveCount(0);
  });
});
