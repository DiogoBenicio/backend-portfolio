import { test, expect } from "../fixtures/base";
import { ADMIN, uniqueName } from "../fixtures/data";

// Só na stack efêmera do CI/local, com a credencial descartável do docker-compose.e2e.yml.
// Nunca entra no smoke de produção.
test.describe("admin (P1)", () => {
  test("DELETE anônimo de avaliação responde 401", async ({ request }) => {
    const response = await request.delete("/api/nps/responses/00000000-0000-0000-0000-000000000000");

    expect(response.status()).toBe(401);
  });

  test("login em /admin e remoção da avaliação criada pelo teste", async ({ page }) => {
    const name = uniqueName("e2e-admin");

    // Cria a avaliação pela interface pública.
    await page.goto("/dashboard/nps");
    await page.getByRole("button", { name: "Nota 3 de 10" }).click();
    await page.getByPlaceholder("Como posso te chamar?").fill(name);
    await page.getByRole("button", { name: "Enviar Avaliação" }).click();
    await expect(page.getByText("Obrigado pelo feedback!")).toBeVisible();
    await expect(page.getByTestId("nps-response-card").first()).toContainText(name);

    // Login e remoção.
    await page.goto("/admin");
    await page.getByRole("textbox", { name: "Usuário" }).fill(ADMIN.username);
    await page.getByLabel("Senha").fill(ADMIN.password);
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page.getByRole("heading", { name: "Administração" })).toBeVisible();

    const row = page.getByRole("listitem").filter({ hasText: name });
    await expect(row).toHaveCount(1);
    await row.getByRole("button", { name: /Apagar avaliação/ }).click();
    await expect(page.getByRole("status").filter({ hasText: "Concluído." })).toBeVisible();
    await expect(row).toHaveCount(0);

    // Some da lista pública.
    await page.goto("/dashboard/nps");
    await expect(page.getByTestId("nps-total-responses")).toBeVisible();
    await expect(page.getByText(name)).toHaveCount(0);
  });

  test("senha errada mostra erro e não entra no painel", async ({ page }) => {
    await page.goto("/admin");
    await page.getByRole("textbox", { name: "Usuário" }).fill(ADMIN.username);
    await page.getByLabel("Senha").fill("senha-incorreta");
    await page.getByRole("button", { name: "Entrar" }).click();

    await expect(page.getByRole("alert").filter({ hasText: "Usuário ou senha inválidos." })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Administração" })).toHaveCount(0);
  });
});
