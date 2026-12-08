import { test, expect } from "../fixtures/readOnly";

// Suíte somente leitura contra produção: só GET/HEAD/OPTIONS; qualquer escrita falha o teste
// (fixture readOnly). Sem login, sem envio de avaliação, sem popular datas.
test.describe("smoke de produção @smoke", () => {
  test("landing carrega sem erro @smoke", async ({ page }) => {
    const response = await page.goto("/");

    expect(response?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1, name: "Diogo Silveira Benício" })).toBeVisible();
    await expect(page.getByText("Application error")).toHaveCount(0);
  });

  test("/dashboard/nps mostra resumo e lista de avaliações @smoke", async ({ page }) => {
    await page.goto("/dashboard/nps");

    await expect(page.getByText("NPS Score")).toBeVisible();
    await expect(page.getByTestId("nps-total-responses")).toHaveText(/^\d+$/);
    await expect(page.getByRole("heading", { name: "Avaliações recentes" })).toBeVisible();
    await expect(page.getByTestId("nps-response-card").first()).toBeVisible();
    await expect(page.getByText("Application error")).toHaveCount(0);
  });

  test("/dashboard/ecosystem mostra os serviços @smoke", async ({ page }) => {
    await page.goto("/dashboard/ecosystem");

    for (const service of ["Nginx", "Gateway-API", "Weather-API", "NPS-API"]) {
      await expect(page.getByText(service, { exact: true }).first()).toBeVisible();
    }
    await expect(page.getByText("Application error")).toHaveCount(0);
  });

  test("autocomplete de cidade devolve sugestões @smoke", async ({ page }) => {
    // /dashboard/map tem a busca sem disparar GET /current (que grava no servidor).
    await page.goto("/dashboard/map");

    const geocode = page.waitForResponse(
      (r) => new URL(r.url()).pathname.endsWith("/api/weather/geocode") && r.request().method() === "GET",
    );
    await page.getByPlaceholder("Buscar cidade...").fill("Recife");

    expect((await geocode).status()).toBe(200);
    await expect(page.getByRole("button", { name: /Recife/ }).first()).toBeVisible();
    await expect(page.getByText("Application error")).toHaveCount(0);
  });
});
