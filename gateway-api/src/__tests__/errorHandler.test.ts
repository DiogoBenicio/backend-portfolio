jest.mock("../config/env", () => ({
  env: {
    port: 4000,
    weatherApiUrl: "http://weather-api:8080",
    npsApiUrl: "http://nps-api:3001",
  },
}));

jest.mock("../services/ProxyService", () => ({
  proxyService: {
    forward: jest.fn().mockResolvedValue({
      status: 200,
      headers: {},
      data: { ok: true },
    }),
  },
}));

import Fastify, { FastifyInstance } from "fastify";
import rateLimit from "@fastify/rate-limit";
import { registerProxyRoutes } from "../routes/proxyRoutes";
import { errorHandler } from "../middleware/errorHandler";

// Monta o gateway como o server.ts faz: rate limit global + error handler real.
async function buildApp(globalMax = 500): Promise<FastifyInstance> {
  const app = Fastify({ logger: false });
  await app.register(rateLimit, {
    global: true,
    max: globalMax,
    timeWindow: "1 minute",
    errorResponseBuilder: (_req, context) => ({
      status: 429,
      error: "Too Many Requests",
      message: "Muitas requisições. Aguarde antes de tentar novamente.",
      retryAfter: context.after,
      retryAfterMs: context.ttl,
    }),
  });
  registerProxyRoutes(app);
  app.get("/boom", async () => {
    throw new Error("detalhe interno do banco");
  });
  app.setErrorHandler(errorHandler);
  await app.ready();
  return app;
}

describe("errorHandler do gateway", () => {
  let app: FastifyInstance;

  afterEach(async () => {
    await app.close();
  });

  it("devolve 429 com o contrato de rate limit quando o limite de cota estoura", async () => {
    app = await buildApp();
    for (let i = 0; i < 60; i++) {
      await app.inject({ method: "GET", url: "/api/weather/geocode?q=sao" });
    }

    const res = await app.inject({
      method: "GET",
      url: "/api/weather/geocode?q=sao",
    });

    expect(res.statusCode).toBe(429);
    const body = res.json();
    expect(body.status).toBe(429);
    expect(body.error).toBe("Too Many Requests");
    expect(body.message).toBe(
      "Muitas requisições. Aguarde antes de tentar novamente.",
    );
    expect(typeof body.retryAfter).toBe("string");
    expect(body.retryAfterMs).toBeGreaterThan(0);
    expect(res.headers["retry-after"]).toBeDefined();
  });

  it("devolve 429 também no limite global", async () => {
    app = await buildApp(2);
    await app.inject({ method: "GET", url: "/api/weather/current?city=x" });
    await app.inject({ method: "GET", url: "/api/weather/current?city=x" });

    const res = await app.inject({
      method: "GET",
      url: "/api/weather/current?city=x",
    });

    expect(res.statusCode).toBe(429);
    expect(res.json().status).toBe(429);
  });

  it("esconde o detalhe de erros 5xx", async () => {
    app = await buildApp();

    const res = await app.inject({ method: "GET", url: "/boom" });

    expect(res.statusCode).toBe(500);
    expect(res.json()).toEqual({
      status: 500,
      error: "Error",
      message: "Erro interno do servidor",
    });
  });
});
