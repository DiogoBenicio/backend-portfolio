import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Verifier } from "@pact-foundation/pact";
import type { FastifyInstance } from "fastify";
import { PrismaNpsResponseRepository } from "../adapter/out/database/PrismaNpsResponseRepository";
import { registerNpsRoutes } from "../adapter/in/http/NpsController";
import { GetNpsSummaryService } from "../domain/service/GetNpsSummaryService";
import { ListNpsResponsesService } from "../domain/service/ListNpsResponsesService";
import { SubmitNpsScoreService } from "../domain/service/SubmitNpsScoreService";
import { buildServer } from "../server";
import { startTestDatabase, TestDatabase } from "./postgresContainer";

const PACT_FILE = path.resolve(
  __dirname,
  "../../../contracts/pacts/frontend-nps-api.json",
);

// Mesma regra do gateway (PATH_REWRITES em gateway-api/src/config/routeConfig.ts):
// o pact usa o path público; o provedor recebe o path interno. O teste pactRouting
// do gateway garante que as duas pontas continuam iguais.
const rewriteToInternal = (url: string): string =>
  url.replace(/^\/api\/nps\/(.*)/, "/api/v1/nps/$1");

describe("verificação do pact frontend → nps-api", () => {
  let db: TestDatabase;
  let server: FastifyInstance;
  let baseUrl: string;

  beforeAll(async () => {
    db = await startTestDatabase();
    const repository = new PrismaNpsResponseRepository(db.prisma);
    server = await buildServer();
    registerNpsRoutes(
      server,
      new SubmitNpsScoreService(repository),
      new GetNpsSummaryService(repository),
      new ListNpsResponsesService(repository),
      repository,
    );
    baseUrl = await server.listen({ port: 0, host: "127.0.0.1" });
  });

  afterAll(async () => {
    await server.close();
    await db.stop();
  });

  it("a nps-api cumpre todas as interações do consumidor", async () => {
    const output = await new Verifier({
      provider: "nps-api",
      providerBaseUrl: baseUrl,
      pactUrls: [PACT_FILE],
      logLevel: "warn",
      requestFilter: (
        req: { url: string },
        _res: unknown,
        next: () => void,
      ) => {
        req.url = rewriteToInternal(req.url);
        next();
      },
      beforeEach: async () => {
        await db.prisma.npsResponse.deleteMany();
      },
      stateHandlers: {
        "existem respostas NPS na página portfolio": async () => {
          await db.prisma.npsResponse.createMany({
            data: [10, 9, 7, 3].map((score, i) => ({
              score,
              comment: `comentário ${score}`,
              page: "portfolio",
              createdAt: new Date(Date.UTC(2025, 7, 1, 12, i)),
            })),
          });
        },
      },
    }).verifyProvider();

    const { interactionResults } = JSON.parse(output) as {
      interactionResults: { description: string; result: string }[];
    };
    expect(
      interactionResults.map((r) => [r.description, r.result]).sort(),
    ).toEqual([
      ["list responses", "OK"],
      ["submit", "OK"],
      ["summary", "OK"],
    ]);
  });
});
