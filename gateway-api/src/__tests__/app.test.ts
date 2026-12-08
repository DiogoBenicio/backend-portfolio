import axios from "axios";
import MockAdapter from "axios-mock-adapter";
import type { FastifyInstance } from "fastify";
import { buildServer } from "../app";
import {
  ADMIN_PASSWORD,
  ADMIN_USERNAME,
  makeConfig,
} from "./helpers/authTestUtils";

// P0 — admin-auth: fiação real do servidor (buildServer de app.ts, o mesmo do server.ts).

describe("buildServer — fiação real", () => {
  let app: FastifyInstance;
  let upstream: MockAdapter;

  beforeEach(async () => {
    upstream = new MockAdapter(axios);
    upstream.onAny().reply(200, { ok: true });
    app = await buildServer({
      authConfig: makeConfig(),
      corsOrigins: ["https://site.example"],
    });
    await app.ready();
  });
  afterEach(async () => {
    upstream.restore();
    await app.close();
  });

  it("deve responder 401 em DELETE /api/nps/responses/x sem token e sem chamar o upstream", async () => {
    const res = await app.inject({
      method: "DELETE",
      url: "/api/nps/responses/x",
    });

    expect(res.statusCode).toBe(401);
    expect(upstream.history.delete).toHaveLength(0);
    expect(upstream.history.get).toHaveLength(0);
  });

  it("deve aplicar o CORS real (origem permitida e origem estranha)", async () => {
    const ok = await app.inject({
      method: "OPTIONS",
      url: "/api/auth/login",
      headers: {
        origin: "https://site.example",
        "access-control-request-method": "POST",
      },
    });
    expect(ok.headers["access-control-allow-origin"]).toBe(
      "https://site.example",
    );
    expect(ok.headers["access-control-allow-credentials"]).toBe("true");

    const bad = await app.inject({
      method: "OPTIONS",
      url: "/api/auth/login",
      headers: {
        origin: "https://evil.example",
        "access-control-request-method": "POST",
      },
    });
    expect(bad.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("deve usar X-Forwarded-For como IP do rate limit do login (trustProxy)", async () => {
    const attempt = (ip: string) =>
      app.inject({
        method: "POST",
        url: "/api/auth/login",
        headers: { "x-forwarded-for": ip },
        payload: { username: ADMIN_USERNAME, password: "errada" },
      });

    for (let i = 0; i < 5; i++) {
      expect((await attempt("203.0.113.10")).statusCode).toBe(401);
    }
    expect((await attempt("203.0.113.10")).statusCode).toBe(429);
    // Outro cliente atrás do proxy não é afetado.
    expect((await attempt("203.0.113.11")).statusCode).toBe(401);
  });

  it("deve permitir login válido e acessar rota protegida com o token", async () => {
    const login = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { username: ADMIN_USERNAME, password: ADMIN_PASSWORD },
    });
    expect(login.statusCode).toBe(200);
    const { accessToken } = login.json() as { accessToken: string };

    const res = await app.inject({
      method: "DELETE",
      url: "/api/nps/responses/x",
      headers: { authorization: `Bearer ${accessToken}` },
    });
    expect(res.statusCode).toBe(200);
    expect(upstream.history.delete).toHaveLength(1);
  });
});

describe("buildServer — corpo inválido em /api/auth/*", () => {
  let app: FastifyInstance;
  let spies: jest.SpyInstance[];

  beforeEach(async () => {
    spies = [
      jest.spyOn(console, "log").mockImplementation(() => undefined),
      jest.spyOn(console, "warn").mockImplementation(() => undefined),
      jest.spyOn(console, "error").mockImplementation(() => undefined),
    ];
    app = await buildServer({ authConfig: makeConfig() });
    await app.ready();
  });
  afterEach(async () => {
    spies.forEach((s) => s.mockRestore());
    await app.close();
  });

  it.each(["/api/auth/login", "/api/auth/refresh", "/api/auth/logout"])(
    "deve responder 400 genérico e não vazar o corpo nem logá-lo em %s",
    async (url) => {
      const res = await app.inject({
        method: "POST",
        url,
        headers: { "content-type": "application/json" },
        payload: "password=segredo123",
      });

      expect(res.statusCode).toBe(400);
      expect(res.json()).toEqual({
        status: 400,
        error: "Bad Request",
        message: "Corpo da requisição inválido",
      });
      expect(res.body).not.toContain("segredo");
      const logged = spies
        .flatMap((s) => s.mock.calls)
        .map((c) => c.map(String).join(" "))
        .join("\n");
      expect(logged).not.toContain("segredo");
      expect(logged).toContain("Corpo inválido");
    },
  );
});
