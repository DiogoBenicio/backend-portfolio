import { test as base, expect } from "./base";
import { blockPersistingReads, blockWriteRequests } from "./network";

type Fixtures = { writeAttempts: string[]; skippedPersistingReads: string[] };

/**
 * Teste da suíte @smoke: além do bloqueio de origens externas, qualquer método diferente de
 * GET/HEAD/OPTIONS é abortado no browser e faz o teste falhar ao final. GETs que gravam no
 * servidor (clima atual, sensores) também são abortados, sem falhar o teste.
 */
export const test = base.extend<Fixtures>({
  skippedPersistingReads: [
    async ({ context }, use) => {
      await use(await blockPersistingReads(context));
    },
    { auto: true },
  ],
  writeAttempts: [
    async ({ context }, use) => {
      const attempts = await blockWriteRequests(context);
      await use(attempts);
      expect(attempts, "requisições de escrita emitidas durante o smoke").toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
