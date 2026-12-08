import { test, expect } from "../fixtures/base";
import { SAO_PAULO } from "../fixtures/data";

test.describe("resiliência a falhas de API (P1)", () => {
  test("erro de API no clima atual mostra erro recuperável sem derrubar o painel", async ({ page }) => {
    await page.route("**/api/weather/current**", (route) =>
      route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({ status: 500, error: "Internal Server Error", message: "falha simulada" }),
      }),
    );

    await page.goto("/dashboard/weather");

    // O Next injeta um role=alert próprio (route announcer): filtra pelo bloco de erro.
    const alert = page.getByRole("alert").filter({ hasText: "Cidade não encontrada" });
    await expect(alert).toContainText("Cidade não encontrada ou erro na API");
    await expect(alert.getByRole("button", { name: "Tentar novamente" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Painel de Clima" })).toBeVisible();
    await expect(page.getByText("Application error")).toHaveCount(0);

    // A busca de cidade continua utilizável.
    const search = page.getByPlaceholder("Buscar cidade...");
    await expect(search).toBeEnabled();
    await search.fill("Rec");
    await expect(search).toHaveValue("Rec");

    // Recuperação: removida a falha, "Tentar novamente" traz o clima.
    await page.unroute("**/api/weather/current**");
    await alert.getByRole("button", { name: "Tentar novamente" }).click();
    await expect(page.getByRole("heading", { name: SAO_PAULO.heading })).toBeVisible();
    await expect(alert).toHaveCount(0);
  });
});
