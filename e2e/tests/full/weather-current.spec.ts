import { test, expect } from "../fixtures/base";
import { responseAfter } from "../fixtures/network";
import { RECIFE, SAO_PAULO } from "../fixtures/data";

test.describe("clima atual (P0)", () => {
  test("buscar cidade e ver clima atual com os valores do provedor simulado", async ({ page }) => {
    await page.goto("/dashboard/weather");
    await expect(page.getByRole("heading", { name: SAO_PAULO.heading })).toBeVisible();

    const search = page.getByPlaceholder("Buscar cidade...");
    await responseAfter(page, "/api/weather/geocode", () => search.fill(RECIFE.query));

    const current = page.waitForResponse(
      (r) => new URL(r.url()).pathname.endsWith("/api/weather/current") && r.url().includes("Recife"),
    );
    await page.getByRole("button", { name: /Recife/ }).click();
    expect((await current).status()).toBe(200);

    await expect(page.getByRole("heading", { name: RECIFE.heading })).toBeVisible();
    await expect(page.getByTestId("current-weather-temperature")).toHaveText(RECIFE.temperature);
    await expect(page.getByText(RECIFE.feelsLike)).toBeVisible();
    await expect(page.getByText(RECIFE.humidity)).toBeVisible();
    await expect(page.getByText(RECIFE.wind)).toBeVisible();
    await expect(page.getByText(RECIFE.pressure)).toBeVisible();
    await expect(page.getByText("Application error")).toHaveCount(0);
  });
});
