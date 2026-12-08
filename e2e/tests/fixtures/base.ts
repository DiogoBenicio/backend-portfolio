import { test as base, expect } from "@playwright/test";
import { blockExternalOrigins } from "./network";

type Fixtures = { blockedExternal: string[] };

/** Teste base: o browser só fala com a origem da aplicação (tiles, IBGE, fontes etc. abortados). */
export const test = base.extend<Fixtures>({
  blockedExternal: [
    async ({ context, baseURL }, use) => {
      await use(await blockExternalOrigins(context, new URL(baseURL!).origin));
    },
    { auto: true },
  ],
});

export { expect };
