import { expect, test, type Page } from "@playwright/test";

// Estes testes NÃO falam com a Elfsight: o pedido ao script é interceptado e respondido por um script de teste.
// O que depende do widget real (domínios, cookies, localStorage, links) está em docs/INTEGRATIONS.md.
// Pausado: /avaliacoes voltou à Google Places API. Reative removendo a linha abaixo se o widget voltar à página.
test.skip(true, "widget da Elfsight não é usado em /avaliacoes");

const ELFSIGHT = /(^|\.)elfsight(cdn)?\.com$/;
const PLATFORM = "https://elfsightcdn.com/platform.js";
const SHOW = "Aceitar e visualizar avaliações";

const stubWidget = (page: Page, heightPx = 333) =>
  page.route(PLATFORM, (route) =>
    route.fulfill({
      contentType: "application/javascript",
      body: `document.querySelector('[class^="elfsight-app-"]').innerHTML = '<div style="height:${heightPx}px">widget de teste</div>';`,
    }),
  );

const trackElfsight = (page: Page) => {
  const hits: string[] = [];
  page.on("request", (r) => {
    if (ELFSIGHT.test(new URL(r.url()).hostname)) hits.push(r.url());
  });
  return hits;
};

test.describe("avaliações: carregamento só após o clique", () => {
  test("antes do clique não há iframe nem conexão com a Elfsight", async ({ page }) => {
    const hits = trackElfsight(page);
    await page.goto("/avaliacoes");
    await expect(page.getByRole("button", { name: SHOW })).toBeVisible();
    await expect(page.getByText(/Elfsight/).first()).toBeVisible(); // o aviso nomeia o fornecedor
    await expect(page.getByRole("link", { name: "Ver o Studio no Google Maps" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Continuar sem carregar" })).toBeVisible();
    await page.waitForTimeout(600);
    expect(hits).toEqual([]);
    await expect(page.locator("iframe")).toHaveCount(0);
  });

  test("o clique abre um único iframe isolado e ajusta a altura", async ({ page }) => {
    await stubWidget(page);
    await page.goto("/avaliacoes");
    await page.getByRole("button", { name: SHOW }).click();
    const frame = page.locator("iframe");
    await expect(frame).toHaveCount(1);
    // Isolamento: scripts liberados e popups para os links; NUNCA allow-same-origin.
    await expect(frame).toHaveAttribute("sandbox", "allow-scripts allow-popups allow-popups-to-escape-sandbox");
    expect(await frame.getAttribute("sandbox")).not.toContain("allow-same-origin");
    await expect.poll(() => frame.evaluate((el) => el.getBoundingClientRect().height)).toBeGreaterThan(320);
    await expect(page.getByRole("button", { name: "Ocultar avaliações" })).toBeVisible();
  });

  test("ocultar remove o iframe e voltar à página não duplica scripts nem iframes", async ({ page }) => {
    await stubWidget(page);
    const hits = trackElfsight(page);
    await page.goto("/avaliacoes");
    await page.getByRole("button", { name: SHOW }).click();
    await expect(page.locator("iframe")).toHaveCount(1);
    await expect.poll(() => hits.length).toBe(1);

    await page.getByRole("button", { name: "Ocultar avaliações" }).click();
    await expect(page.locator("iframe")).toHaveCount(0);

    // Navegação interna (sem recarregar) para fora e de volta: a escolha não é memorizada.
    await page.locator('a[href="/"]').first().click();
    await expect(page).toHaveURL(/\/$/);
    await page.goBack();
    await expect(page.getByRole("button", { name: SHOW })).toBeVisible();
    await expect(page.locator("iframe")).toHaveCount(0);
    expect(hits.length).toBe(1); // nada novo foi carregado sem clique

    await page.getByRole("button", { name: SHOW }).click();
    await expect(page.locator("iframe")).toHaveCount(1);
    await expect.poll(() => hits.length).toBe(2); // um clique, um carregamento
  });

  test("mensagens que não vieram do iframe são ignoradas", async ({ page }) => {
    await page.route(PLATFORM, (route) => route.abort()); // o widget nunca responde sozinho
    await page.goto("/avaliacoes");
    await page.getByRole("button", { name: SHOW }).click();
    const frame = page.locator("iframe");
    await expect(frame).toHaveCount(1);
    // A própria janela da página enviando uma mensagem "válida": a origem não é a do iframe.
    await page.evaluate(() => window.postMessage({ type: "ml-reviews-frame", v: 1, height: 900 }, "*"));
    await page.waitForTimeout(400);
    const h = await frame.evaluate((el) => el.getBoundingClientRect().height);
    expect(h).toBeLessThan(300);
    await expect(page.getByText("Carregando avaliações…")).toBeVisible();
  });

  test("sem resposta do serviço, explica o problema e oferece o Google Maps", async ({ page }) => {
    test.setTimeout(45_000);
    await page.route(PLATFORM, (route) => route.abort());
    await page.goto("/avaliacoes");
    await page.getByRole("button", { name: SHOW }).click();
    await expect(page.getByRole("heading", { name: "Não foi possível carregar as avaliações" })).toBeVisible({ timeout: 20_000 });
    await expect(page.locator("iframe")).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Ver o Studio no Google Maps" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Tentar novamente" })).toBeVisible();
  });
});

test.describe("avaliações: cabeçalhos de segurança", () => {
  test("só o documento isolado do widget libera a Elfsight", async ({ request }) => {
    const page = await request.get("/avaliacoes");
    const pageCsp = page.headers()["content-security-policy"] ?? "";
    expect(pageCsp).not.toMatch(/elfsight/i);
    expect(pageCsp).not.toMatch(/fonts\.(googleapis|gstatic)\.com/);
    expect(pageCsp).toMatch(/frame-src 'self'/);
    expect(page.headers()["x-frame-options"]).toBe("DENY");

    const doc = await request.get("/widgets/elfsight-reviews.html");
    expect(doc.status()).toBe(200);
    const docCsp = doc.headers()["content-security-policy"] ?? "";
    expect(docCsp).toMatch(/elfsightcdn\.com/);
    expect(docCsp).toMatch(/frame-ancestors 'self'/);
    expect(docCsp).not.toMatch(/fonts\.(googleapis|gstatic)\.com/);
    expect(doc.headers()["x-frame-options"]).toBe("SAMEORIGIN");
  });
});
