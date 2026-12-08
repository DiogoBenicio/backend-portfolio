import { expect, type BrowserContext, type Page } from "@playwright/test";

/** Aborta toda requisição para origem diferente da aplicação e devolve a lista das abortadas. */
export async function blockExternalOrigins(context: BrowserContext, appOrigin: string): Promise<string[]> {
  const blocked: string[] = [];
  await context.route("**/*", async (route) => {
    const url = route.request().url();
    if (url.startsWith("data:") || url.startsWith("blob:") || new URL(url).origin === appOrigin) {
      await route.fallback();
      return;
    }
    blocked.push(url);
    await route.abort("blockedbyclient");
  });
  return blocked;
}

const READ_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/** Aborta qualquer método de escrita antes de sair do browser e devolve as tentativas. */
export async function blockWriteRequests(context: BrowserContext): Promise<string[]> {
  const attempts: string[] = [];
  await context.route("**/*", async (route) => {
    const req = route.request();
    if (READ_METHODS.has(req.method())) {
      await route.fallback();
      return;
    }
    attempts.push(`${req.method()} ${req.url()}`);
    await route.abort("blockedbyclient");
  });
  return attempts;
}

/**
 * GETs que, no servidor, gravam no banco (clima atual e sensores fazem upsert/gap-fill).
 * Em produção o smoke os aborta: continua só GET, mas sem efeito de escrita nos dados.
 */
const PERSISTING_READS = /^\/api\/weather\/(current|sensors)(\/|$)/;

/** Aborta GETs que persistem dados no servidor e devolve o que foi abortado (não é falha). */
export async function blockPersistingReads(context: BrowserContext): Promise<string[]> {
  const skipped: string[] = [];
  await context.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (!PERSISTING_READS.test(url.pathname)) {
      await route.fallback();
      return;
    }
    skipped.push(`${route.request().method()} ${url.pathname}`);
    await route.abort("blockedbyclient");
  });
  return skipped;
}

/** Espera a resposta de uma chamada de API disparada por `action` (nunca waitForTimeout). */
export async function responseAfter(
  page: Page,
  pathPart: string,
  action: () => Promise<unknown>,
  status = 200,
) {
  const pending = page.waitForResponse(
    (r) => new URL(r.url()).pathname.includes(pathPart) && r.request().method() === "GET",
  );
  await action();
  const response = await pending;
  expect(response.status()).toBe(status);
  return response;
}
