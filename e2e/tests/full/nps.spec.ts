import { test, expect } from "../fixtures/base";
import { uniqueName } from "../fixtures/data";

test.describe("avaliação NPS (P0)", () => {
  test("enviar avaliação e vê-la na lista (mais nova primeiro) e no resumo", async ({ page }) => {
    const name = uniqueName("e2e-nps");
    const comment = `comentário de ${name}`;

    await page.goto("/dashboard/nps");
    const total = page.getByTestId("nps-total-responses");
    await expect(total).toBeVisible();
    const before = Number(await total.innerText());

    await page.getByRole("button", { name: "Nota 9 de 10" }).click();
    await page.getByPlaceholder("Como posso te chamar?").fill(name);
    await page.getByPlaceholder(/O que achou do portfólio/).fill(comment);
    await page.getByRole("button", { name: "Enviar Avaliação" }).click();
    await expect(page.getByText("Obrigado pelo feedback!")).toBeVisible();

    await expect(total).toHaveText(String(before + 1));
    const newest = page.getByTestId("nps-response-card").first();
    await expect(newest).toContainText(name);
    await expect(newest).toContainText(comment);
    await expect(newest).toContainText("9");
    expect(await page.getByTestId("nps-response-card").count()).toBeLessThanOrEqual(20);
  });
});
