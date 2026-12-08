import { test, expect } from "../fixtures/base";
import { blockPersistingReads, blockWriteRequests } from "../fixtures/network";

test.describe("fixtures de rede (P1)", () => {
  test("origem externa é abortada e registrada", async ({ page, blockedExternal }) => {
    await page.goto("/");

    // A navegação passa pela rota do contexto (fetch de página esbarraria antes na CSP).
    await expect(page.goto("https://example.com/recurso")).rejects.toThrow(/ERR_BLOCKED_BY_CLIENT/);

    expect(blockedExternal).toContain("https://example.com/recurso");
  });

  test("guarda de escrita aborta POST antes de sair do browser e permite GET", async ({ page, context }) => {
    const attempts = await blockWriteRequests(context);
    await page.goto("/");

    const outcome = await page.evaluate(async () => {
      const post = await fetch("/api/nps/responses", { method: "POST", body: "{}" }).then(
        () => "enviado",
        () => "abortado",
      );
      const get = await fetch("/nginx-health").then((r) => r.status);
      return { post, get };
    });

    expect(outcome).toEqual({ post: "abortado", get: 200 });
    expect(attempts).toHaveLength(1);
    expect(attempts[0]).toMatch(/^POST .*\/api\/nps\/responses$/);
  });

  test("GET que persiste no servidor (clima atual) é abortado; leitura comum passa", async ({ page, context }) => {
    const skipped = await blockPersistingReads(context);
    await page.goto("/");

    const outcome = await page.evaluate(async () => {
      const current = await fetch("/api/weather/current?city=Recife").then(
        () => "enviado",
        () => "abortado",
      );
      const health = await fetch("/api/health").then((r) => r.status);
      return { current, health };
    });

    expect(outcome).toEqual({ current: "abortado", health: 200 });
    expect(skipped).toEqual(["GET /api/weather/current"]);
  });
});
