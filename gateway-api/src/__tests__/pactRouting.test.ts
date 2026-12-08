jest.mock("../config/env", () => ({
  env: {
    port: 4000,
    weatherApiUrl: "http://weather-api:8080",
    npsApiUrl: "http://nps-api:3001",
  },
}));

import fs from "node:fs";
import path from "node:path";
import { resolveUpstream } from "../config/routeConfig";
import { isProtected } from "../config/protectedRoutes";

// Os pacts (contracts/pacts) usam o path público /api/...; os provedores verificam com
// o rewrite abaixo aplicado. Este teste amarra o PATH_REWRITES real ao que os provedores esperam.
const PACTS_DIR = path.resolve(__dirname, "../../../contracts/pacts");

interface PactInteraction {
  description: string;
  request: { method: string; path: string };
}
interface PactFile {
  consumer: { name: string };
  provider: { name: string };
  interactions: PactInteraction[];
}

// Upstream e prefixo interno que cada provedor aplica no filtro de requisição.
const PROVIDERS: Record<
  string,
  { publicPrefix: string; internalPrefix: string; baseUrl: string }
> = {
  "weather-api": {
    publicPrefix: "/api/weather/",
    internalPrefix: "/api/v1/weather/",
    baseUrl: "http://weather-api:8080",
  },
  "nps-api": {
    publicPrefix: "/api/nps/",
    internalPrefix: "/api/v1/nps/",
    baseUrl: "http://nps-api:3001",
  },
};

function loadPacts(): PactFile[] {
  return fs
    .readdirSync(PACTS_DIR)
    .filter((f) => f.endsWith(".json"))
    .map((f) => JSON.parse(fs.readFileSync(path.join(PACTS_DIR, f), "utf8")));
}

const pacts = loadPacts();

describe("pactRouting — pacts × PATH_REWRITES do gateway", () => {
  it("encontra um pact para cada provedor com interações", () => {
    expect(pacts.map((p) => p.provider.name).sort()).toEqual([
      "nps-api",
      "weather-api",
    ]);
    for (const pact of pacts) {
      expect(pact.interactions.length).toBeGreaterThan(0);
    }
  });

  describe.each(pacts.map((p) => [p.provider.name, p] as const))(
    "pact frontend → %s",
    (providerName, pact) => {
      const expected = PROVIDERS[providerName];

      it.each(pact.interactions.map((i) => [i.request.path, i] as const))(
        "path %s resolve para o upstream e o prefixo interno do provedor",
        (requestPath, interaction) => {
          expect(requestPath.startsWith(expected.publicPrefix)).toBe(true);

          const resolved = resolveUpstream(requestPath);

          expect(resolved).not.toBeNull();
          expect(resolved!.baseUrl).toBe(expected.baseUrl);
          expect(resolved!.rewrittenPath).toBe(
            requestPath.replace(expected.publicPrefix, expected.internalPrefix),
          );
          expect(interaction.request.method).toMatch(/^[A-Z]+$/);
        },
      );

      it("todas as interações são públicas (sem exigir JWT no gateway)", () => {
        const protectedOnes = pact.interactions
          .filter((i) => isProtected(i.request.method, i.request.path))
          .map((i) => `${i.request.method} ${i.request.path}`);

        expect(protectedOnes).toEqual([]);
      });
    },
  );
});
